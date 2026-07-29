"""Tests for the caching work: HTTP cache-policy StaticFiles, tile access-log
filter config plumbing, and the SMB filesystem-discovery cache in
server/routes/series.py.

Deviation from the original spec sketch: httpx is not installed in this
project's venv (only fastapi/starlette/pytest/anyio are), so
starlette.testclient.TestClient cannot be imported here. Rather than add a
new test-only dependency, the route/ASGI-app tests below call the async
route functions and CacheControlStaticFiles.get_response() directly via
asyncio.run() — the same style tests/test_export_helpers.py already uses
(plain function calls, no HTTP client), and it exercises exactly the code
path under test (the get_response() override).
"""
import asyncio
import json
from pathlib import Path

import pytest

from server.config import Settings
from server.routes import series as series_routes
from server.static import CacheControlStaticFiles


DZI_TEMPLATE = """<?xml version="1.0" encoding="UTF-8"?>
<Image TileSize="256" Overlap="1" Format="jpg" xmlns="http://schemas.microsoft.com/deepzoom/2008">
    <Size Width="{width}" Height="{height}"/>
</Image>
"""


def _write_state(state_dir: Path, img_name: str = "image", width: int = 1024, height: int = 768) -> Path:
    """Build a minimal valid state dir: one .dzi file + tile files at a range
    of levels (covers whatever level the thumbnail endpoint's log2 math picks
    for these dimensions, without having to reproduce that math here)."""
    state_dir.mkdir(parents=True, exist_ok=True)
    dzi_path = state_dir / f"{img_name}.dzi"
    dzi_path.write_text(DZI_TEMPLATE.format(width=width, height=height), encoding="utf-8")

    files_dir = state_dir / f"{img_name}_files"
    for level in range(2, 12):
        level_dir = files_dir / str(level)
        level_dir.mkdir(parents=True, exist_ok=True)
        (level_dir / "0_0.jpg").write_bytes(b"\xff")
    return dzi_path


@pytest.fixture
def image_root(tmp_path):
    series_dir = tmp_path / "SeriesA"
    _write_state(series_dir / "state01")
    _write_state(series_dir / "state02")
    return tmp_path


@pytest.fixture(autouse=True)
def _reset_discovery_caches():
    """The discovery/thumbnail caches in server.routes.series are
    module-level (process-global) dicts keyed by series_id / dzi-path
    strings, not by image_root. Without a reset, cached state from one
    test's tmp_path could leak into the next test. Clear before and after
    every test."""

    def _clear():
        series_routes._series_cache["series"] = None
        series_routes._series_cache["ts"] = 0.0
        series_routes._states_cache.clear()
        series_routes._dzi_meta_cache.clear()
        series_routes._thumb_path_cache.clear()

    _clear()
    yield
    _clear()


@pytest.fixture
def patch_settings(monkeypatch, image_root):
    settings = Settings(image_root=image_root)
    monkeypatch.setattr(series_routes, "get_settings", lambda: settings)
    return settings


# ---------------------------------------------------------------------------
# (a) list_series
# ---------------------------------------------------------------------------

def test_list_series_returns_seriesa(patch_settings):
    result = asyncio.run(series_routes.list_series())
    assert result == [{"id": "SeriesA", "display": "SeriesA"}]


# ---------------------------------------------------------------------------
# (b) list_states
# ---------------------------------------------------------------------------

def test_list_states_returns_both_states_with_dzi_url(patch_settings):
    result = asyncio.run(series_routes.list_states("SeriesA"))
    ids = [r["id"] for r in result]
    assert ids == ["state01", "state02"]
    for r in result:
        assert r["dzi_url"] == f"/tiles/SeriesA/{r['id']}/image.dzi"


# ---------------------------------------------------------------------------
# (c) discovery caching: TTL holds stale results, then expires
# ---------------------------------------------------------------------------

def test_discovery_cache_ttl_then_expiry(patch_settings, image_root):
    # Prime the cache.
    first = asyncio.run(series_routes.list_states("SeriesA"))
    assert [s["id"] for s in first] == ["state01", "state02"]

    # Add a new state dir on disk after the cache is warm.
    _write_state(image_root / "SeriesA" / "state03")

    # Immediate re-fetch must NOT see it yet (TTL cache).
    second = asyncio.run(series_routes.list_states("SeriesA"))
    assert "state03" not in [s["id"] for s in second]

    # Force-expire the cache entry by reaching into the module's cache dict.
    cached = series_routes._states_cache["SeriesA"]
    cached["ts"] -= (series_routes.DISCOVERY_TTL + 1)

    # Now it must appear.
    third = asyncio.run(series_routes.list_states("SeriesA"))
    assert "state03" in [s["id"] for s in third]


# ---------------------------------------------------------------------------
# (d) reorder freshness: project.json ordering is never cached
# ---------------------------------------------------------------------------

def test_reorder_order_is_never_cached(patch_settings, image_root):
    # Prime the discovery cache (states themselves ARE cached).
    primed = asyncio.run(series_routes.list_states("SeriesA"))
    assert [s["id"] for s in primed] == ["state01", "state02"]

    # Simulate the reorder feature: write project.json reversing the order.
    project_json = {"series_order": {"SeriesA": ["state02", "state01"]}}
    (image_root / "project.json").write_text(json.dumps(project_json), encoding="utf-8")

    # The very next call (well within the discovery TTL) must reflect the
    # new order — proving saved_order is read fresh every time.
    result = asyncio.run(series_routes.list_states("SeriesA"))
    assert [s["id"] for s in result] == ["state02", "state01"]


# ---------------------------------------------------------------------------
# (e) thumbnail: 200 + Cache-Control header
# ---------------------------------------------------------------------------

def test_thumbnail_returns_200_with_cache_control(patch_settings):
    response = asyncio.run(series_routes.get_thumbnail("SeriesA", "state01"))
    assert response.status_code == 200
    # Thumbnails switched from "public" to "private": with the tile cache now
    # session-scoped and local, "public" (shared-cache-eligible) no longer
    # matches the museum data-hygiene policy for these image responses.
    assert response.headers["cache-control"] == "private, max-age=86400"


def test_thumbnail_cache_hit_reuses_resolved_tile_path(patch_settings):
    """Second call for the same state should hit the resolved-tile-path
    cache and still return the same headers/content-type."""
    first = asyncio.run(series_routes.get_thumbnail("SeriesA", "state01"))
    assert len(series_routes._thumb_path_cache) == 1

    second = asyncio.run(series_routes.get_thumbnail("SeriesA", "state01"))
    assert second.status_code == 200
    assert second.headers["cache-control"] == "private, max-age=86400"
    assert second.media_type == first.media_type


# ---------------------------------------------------------------------------
# (f) CacheControlStaticFiles sets the header on GET
# ---------------------------------------------------------------------------

def test_cache_control_static_files_sets_header_on_tiles_policy(tmp_path):
    (tmp_path / "hello.txt").write_text("hello", encoding="utf-8")
    app = CacheControlStaticFiles(
        directory=str(tmp_path),
        cache_control="public, max-age=31536000, immutable",
    )
    scope = {"method": "GET", "headers": []}
    response = asyncio.run(app.get_response("hello.txt", scope))
    assert response.status_code == 200
    assert response.headers["cache-control"] == "public, max-age=31536000, immutable"


def test_cache_control_static_files_sets_header_on_frontend_policy(tmp_path):
    (tmp_path / "index.html").write_text("<html></html>", encoding="utf-8")
    app = CacheControlStaticFiles(directory=str(tmp_path), html=True, cache_control="no-cache")
    scope = {"method": "GET", "headers": [], "path": "/"}
    response = asyncio.run(app.get_response("", scope))
    assert response.status_code == 200
    assert response.headers["cache-control"] == "no-cache"

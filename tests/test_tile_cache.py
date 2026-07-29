"""Tests for the session-scoped, local, read-through tile cache
(server/routes/tiles.py).

Deviation from the original spec sketch: httpx is not installed in this
project's venv (only fastapi/starlette/pytest/anyio are), so
starlette.testclient.TestClient cannot be imported here. As in
tests/test_caching.py, the route function is called directly via
asyncio.run() rather than through a real ASGI/HTTP client.
"""
import asyncio

import pytest
from fastapi import HTTPException

from server.config import Settings
from server.routes import tiles as tiles_routes


TILE_REL = "SeriesA/state01/image_files/10/0_0.jpg"


@pytest.fixture
def image_root(tmp_path):
    """A fake image_root: one cacheable tile, one .dzi, and one non-cacheable
    JSON file living alongside it."""
    root = tmp_path / "image_root"
    tile_dir = root / "SeriesA" / "state01" / "image_files" / "10"
    tile_dir.mkdir(parents=True)
    (tile_dir / "0_0.jpg").write_bytes(b"original-tile-bytes")

    dzi_path = root / "SeriesA" / "state01" / "image.dzi"
    dzi_path.write_text(
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<Image TileSize="256" Overlap="1" Format="jpg" '
        'xmlns="http://schemas.microsoft.com/deepzoom/2008">'
        '<Size Width="1024" Height="768"/></Image>',
        encoding="utf-8",
    )

    (root / "SeriesA" / "state01" / "meta.json").write_text(
        '{"note": "not a tile"}', encoding="utf-8"
    )

    return root


@pytest.fixture
def cache_root(tmp_path):
    """Separate tmp dir standing in for the local (non-image_root) cache
    location. Deliberately NOT created here — code under test must create
    it on demand."""
    return tmp_path / "cache_root"


@pytest.fixture
def patch_settings(monkeypatch, image_root, cache_root):
    """tile_cache=True, tile_cache_dir pointed at the separate local
    cache_root fixture — mirrors how config.toml's tile_cache_dir override
    would be used. get_tile() reads get_settings() at request time (not
    import time), so this monkeypatch takes effect per-call."""
    settings = Settings(image_root=image_root, tile_cache=True, tile_cache_dir=cache_root)
    monkeypatch.setattr(tiles_routes, "get_settings", lambda: settings)
    return settings


# ---------------------------------------------------------------------------
# (a) miss: served + materialized in cache with identical bytes
# ---------------------------------------------------------------------------

def test_miss_serves_and_materializes_cache(patch_settings, image_root, cache_root):
    response = asyncio.run(tiles_routes.get_tile(TILE_REL))
    assert response.status_code == 200

    cache_file = cache_root / TILE_REL
    assert cache_file.is_file()
    assert cache_file.read_bytes() == (image_root / TILE_REL).read_bytes()
    assert response.path == str(cache_file)


# ---------------------------------------------------------------------------
# (b) hit: source mutated after first request, second request still serves
#     the ORIGINAL bytes (proves no SMB round-trip / re-copy on hit)
# ---------------------------------------------------------------------------

def test_hit_serves_cached_bytes_not_mutated_source(patch_settings, image_root, cache_root):
    asyncio.run(tiles_routes.get_tile(TILE_REL))
    cache_file = cache_root / TILE_REL
    original_bytes = cache_file.read_bytes()
    assert original_bytes == b"original-tile-bytes"

    (image_root / TILE_REL).write_bytes(b"mutated-on-source-only")

    second = asyncio.run(tiles_routes.get_tile(TILE_REL))
    assert second.status_code == 200
    assert second.path == str(cache_file)
    assert cache_file.read_bytes() == original_bytes  # unchanged by source mutation


# ---------------------------------------------------------------------------
# (b2) hit path is fully source-independent: once cached, the tile serves
#      even if the source file is GONE — proves zero network-drive syscalls
#      (no safe_path resolve, no is_file stat) on the hit fast path
# ---------------------------------------------------------------------------

def test_hit_survives_source_deletion(patch_settings, image_root, cache_root):
    asyncio.run(tiles_routes.get_tile(TILE_REL))
    (image_root / TILE_REL).unlink()

    second = asyncio.run(tiles_routes.get_tile(TILE_REL))
    assert second.status_code == 200
    assert second.path == str(cache_root / TILE_REL)
    assert (cache_root / TILE_REL).read_bytes() == b"original-tile-bytes"


# ---------------------------------------------------------------------------
# (c) Cache-Control header on both hit and miss
# ---------------------------------------------------------------------------

def test_cache_control_header_on_miss_and_hit(patch_settings):
    miss = asyncio.run(tiles_routes.get_tile(TILE_REL))
    assert miss.headers["cache-control"] == "private, max-age=86400"

    hit = asyncio.run(tiles_routes.get_tile(TILE_REL))
    assert hit.headers["cache-control"] == "private, max-age=86400"


# ---------------------------------------------------------------------------
# (d) path traversal -> 400 from safe_path
# ---------------------------------------------------------------------------

def test_path_traversal_raises_400(patch_settings):
    with pytest.raises(HTTPException) as exc_info:
        asyncio.run(tiles_routes.get_tile("../secret"))
    assert exc_info.value.status_code == 400


# ---------------------------------------------------------------------------
# (e) missing file -> 404
# ---------------------------------------------------------------------------

def test_missing_file_raises_404(patch_settings):
    with pytest.raises(HTTPException) as exc_info:
        asyncio.run(tiles_routes.get_tile("SeriesA/state01/does-not-exist.jpg"))
    assert exc_info.value.status_code == 404


# ---------------------------------------------------------------------------
# (f) tile_cache=False -> served from source, cache_root stays empty
# ---------------------------------------------------------------------------

def test_tile_cache_disabled_serves_source_and_cache_stays_empty(monkeypatch, image_root, cache_root):
    settings = Settings(image_root=image_root, tile_cache=False, tile_cache_dir=cache_root)
    monkeypatch.setattr(tiles_routes, "get_settings", lambda: settings)

    response = asyncio.run(tiles_routes.get_tile(TILE_REL))
    assert response.status_code == 200
    assert response.path == str(image_root / TILE_REL)
    assert not cache_root.exists() or list(cache_root.iterdir()) == []


# ---------------------------------------------------------------------------
# (g) non-cacheable suffix -> served, NOT cached
# ---------------------------------------------------------------------------

def test_non_cacheable_suffix_served_but_not_cached(patch_settings, image_root, cache_root):
    response = asyncio.run(tiles_routes.get_tile("SeriesA/state01/meta.json"))
    assert response.status_code == 200
    assert response.path == str(image_root / "SeriesA" / "state01" / "meta.json")
    assert not (cache_root / "SeriesA" / "state01" / "meta.json").exists()


# ---------------------------------------------------------------------------
# (h) ensure_cache_root: RuntimeError inside image_root, success outside it
# ---------------------------------------------------------------------------

def test_ensure_cache_root_rejects_dir_inside_image_root(image_root):
    inside = image_root / "tile-cache"
    settings = Settings(image_root=image_root, tile_cache=True, tile_cache_dir=inside)
    with pytest.raises(RuntimeError):
        tiles_routes.ensure_cache_root(settings)


def test_ensure_cache_root_creates_dir_outside_image_root(image_root, cache_root):
    settings = Settings(image_root=image_root, tile_cache=True, tile_cache_dir=cache_root)
    assert not cache_root.exists()

    result = tiles_routes.ensure_cache_root(settings)

    assert result == cache_root
    assert cache_root.is_dir()


# ---------------------------------------------------------------------------
# (i) purge_cache removes the tree
# ---------------------------------------------------------------------------

def test_purge_cache_removes_tree(cache_root):
    (cache_root / "sub").mkdir(parents=True)
    (cache_root / "sub" / "file.jpg").write_bytes(b"x")

    tiles_routes.purge_cache(cache_root)

    assert not cache_root.exists()

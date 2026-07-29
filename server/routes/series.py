import json
import math
import time
import xml.etree.ElementTree as ET
from pathlib import Path

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse

from server.config import get_settings

router = APIRouter(prefix="/api")

# --- Filesystem-discovery cache -------------------------------------------
# image_root lives on an SMB network mount, so every iterdir()/glob() is a
# network round-trip. Discovery (which series dirs exist, which state dirs
# exist per series, which .dzi file each state has) is cached for
# DISCOVERY_TTL seconds. Only discovery is cached: project.json (saved_order,
# read in list_states) is NEVER cached, because the reorder feature writes
# project.json and immediately refetches states — a cached ordering would
# make the UI show stale order right after a reorder.
DISCOVERY_TTL = 30  # seconds

_series_cache = {"ts": 0.0, "series": None}          # -> list[str]
_states_cache = {}                                     # series_id -> {"ts": float, "states": [(name, dzi_name), ...]}

# --- Thumbnail metadata cache ----------------------------------------------
# Tiles/DZI files are immutable research data, so these are unbounded dicts
# with no TTL (dozens of entries at most — one per state).
_dzi_meta_cache = {}    # str(dzi_path) -> {"width", "height", "tile_size", "fmt", "img_name"}
_thumb_path_cache = {}  # str(dzi_path) -> resolved thumbnail tile Path


def safe_path(root: Path, *parts: str) -> Path:
    """Resolve path and assert it stays within root. Raises HTTP 400 if not."""
    target = (root / Path(*parts)).resolve()
    # is_relative_to() avoids the str.startswith() prefix-collision bug where
    # /data/images-extra would pass a startswith("/data/images") check.
    if not target.is_relative_to(root.resolve()):
        raise HTTPException(status_code=400, detail="Invalid path")
    return target


def _scan_series(image_root: Path) -> list:
    """Non-hidden subdir names of image_root, sorted. One SMB iterdir()."""
    return [d.name for d in sorted(image_root.iterdir()) if d.is_dir() and not d.name.startswith(".")]


def _get_cached_series(image_root: Path) -> list:
    now = time.monotonic()
    if _series_cache["series"] is None or now - _series_cache["ts"] > DISCOVERY_TTL:
        series = _scan_series(image_root)
        if not series:
            # Never cache an empty scan — a still-mounting drive would otherwise
            # pin "no series" for DISCOVERY_TTL and make the UI's Retry look broken.
            _series_cache["series"] = None
            return []
        _series_cache["series"] = series
        _series_cache["ts"] = now
    return _series_cache["series"]


def _scan_states(series_dir: Path) -> list:
    """Immediate subdirs of series_dir that contain a .dzi file, paired with
    the first .dzi filename found — one iterdir() + one glob() per state dir."""
    states = []
    for d in sorted(series_dir.iterdir()):
        if not d.is_dir():
            continue
        dzi_files = list(d.glob("*.dzi"))
        if dzi_files:
            states.append((d.name, dzi_files[0].name))
    return states


def _get_cached_states(series_id: str, series_dir: Path) -> list:
    now = time.monotonic()
    cached = _states_cache.get(series_id)
    if cached is None or now - cached["ts"] > DISCOVERY_TTL:
        states = _scan_states(series_dir)
        if not states:
            # Never cache an empty scan (drive may still be mounting) — see above.
            _states_cache.pop(series_id, None)
            return []
        cached = {"ts": now, "states": states}
        _states_cache[series_id] = cached
    return cached["states"]


@router.get("/series")
async def list_series():
    settings = get_settings()
    return [{"id": name, "display": name} for name in _get_cached_series(settings.image_root)]


@router.get("/series/{series_id}/states")
async def list_states(series_id: str):
    settings = get_settings()
    series_dir = safe_path(settings.image_root, series_id)
    if not series_dir.is_dir():
        raise HTTPException(status_code=404, detail=f"Series not found: {series_id}")

    # Load order from project.json if present (D-15 fallback: filesystem numeric order)
    # NOT cached — the reorder feature writes project.json and immediately
    # refetches states, so this must always see the latest saved order.
    project_json_path = settings.image_root / "project.json"
    saved_order = None
    if project_json_path.exists():
        try:
            data = json.loads(project_json_path.read_text(encoding="utf-8"))
            saved_order = data.get("series_order", {}).get(series_id)
        except (json.JSONDecodeError, OSError):
            saved_order = None

    # Discover state dirs: immediate subdirs containing at least one .dzi file (cached)
    discovered = _get_cached_states(series_id, series_dir)
    dzi_names = dict(discovered)
    state_dirs = [name for name, _ in discovered]

    # Apply saved order; append any undiscovered states at end (D-15)
    if saved_order:
        ordered = [s for s in saved_order if s in state_dirs]
        ordered += [s for s in state_dirs if s not in ordered]
    else:
        ordered = state_dirs

    return [
        {
            "id": s,
            "display": s,
            "dzi_url": f"/tiles/{series_id}/{s}/{dzi_names.get(s, '')}",
        }
        for s in ordered
    ]


@router.get("/thumbnail/{series_id}/{state_id}")
async def get_thumbnail(series_id: str, state_id: str):
    settings = get_settings()
    state_dir = safe_path(settings.image_root, series_id, state_id)
    if not state_dir.is_dir():
        raise HTTPException(status_code=404, detail="State not found")

    dzi_files = list(state_dir.glob("*.dzi"))
    if not dzi_files:
        raise HTTPException(status_code=404, detail="No .dzi file found for this state")

    dzi_path = dzi_files[0]
    cache_key = str(dzi_path)
    thumb_headers = {"Cache-Control": "private, max-age=86400"}

    # Fast path: tile already resolved for this DZI and still on disk.
    cached_tile_path = _thumb_path_cache.get(cache_key)
    if cached_tile_path is not None and cached_tile_path.exists():
        fmt = _dzi_meta_cache[cache_key]["fmt"]
        return FileResponse(str(cached_tile_path), media_type=f"image/{fmt}", headers=thumb_headers)

    meta = _dzi_meta_cache.get(cache_key)
    if meta is None:
        # Parse DZI XML to determine thumbnail level
        # DZI namespace: http://schemas.microsoft.com/deepzoom/2008
        try:
            tree = ET.parse(dzi_path)
        except ET.ParseError as exc:
            raise HTTPException(status_code=500, detail=f"Malformed DZI XML: {exc}") from exc
        root_elem = tree.getroot()
        ns = {"dz": "http://schemas.microsoft.com/deepzoom/2008"}
        size = root_elem.find("dz:Size", ns)
        if size is None:
            # Namespace-less fallback
            size = root_elem.find("Size")
        if size is None:
            raise HTTPException(status_code=500, detail="Cannot parse DZI dimensions")

        try:
            width = int(size.get("Width"))
            height = int(size.get("Height"))
            tile_size = int(root_elem.get("TileSize", 256))
        except (TypeError, ValueError) as exc:
            raise HTTPException(status_code=500, detail=f"Invalid DZI dimension values: {exc}") from exc
        raw_fmt = root_elem.get("Format", "jpg")
        fmt = raw_fmt if raw_fmt in ("jpg", "jpeg", "png") else "jpg"
        img_name = dzi_path.stem  # e.g. "image" from "image.dzi"

        meta = {"width": width, "height": height, "tile_size": tile_size, "fmt": fmt, "img_name": img_name}
        _dzi_meta_cache[cache_key] = meta

    width = meta["width"]
    height = meta["height"]
    tile_size = meta["tile_size"]
    fmt = meta["fmt"]
    img_name = meta["img_name"]

    # Compute thumbnail level: level where the image fits in ~1 tile on its longest edge
    # Level 0 is a 1x1 pixel tile — never use it for thumbnails (Pitfall 4)
    max_level = math.ceil(math.log2(max(width, height)))
    thumb_level = max(0, max_level - math.ceil(math.log2(max(width, height) / tile_size)))

    tile_path = state_dir / f"{img_name}_files" / str(thumb_level) / f"0_0.{fmt}"
    if not tile_path.exists():
        # Fallback: try one level higher (larger image, but better than 1px)
        fallback_level = min(thumb_level + 1, max_level)
        tile_path = state_dir / f"{img_name}_files" / str(fallback_level) / f"0_0.{fmt}"
    if not tile_path.exists():
        raise HTTPException(status_code=404, detail="Thumbnail tile not found")

    _thumb_path_cache[cache_key] = tile_path

    return FileResponse(str(tile_path), media_type=f"image/{fmt}", headers=thumb_headers)

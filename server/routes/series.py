import json
import math
import xml.etree.ElementTree as ET
from pathlib import Path

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse

from server.config import get_settings

router = APIRouter(prefix="/api")


def safe_path(root: Path, *parts: str) -> Path:
    """Resolve path and assert it stays within root. Raises HTTP 400 if not."""
    target = (root / Path(*parts)).resolve()
    # is_relative_to() avoids the str.startswith() prefix-collision bug where
    # /data/images-extra would pass a startswith("/data/images") check.
    if not target.is_relative_to(root.resolve()):
        raise HTTPException(status_code=400, detail="Invalid path")
    return target


@router.get("/series")
async def list_series():
    settings = get_settings()
    image_root = settings.image_root
    result = []
    for d in sorted(image_root.iterdir()):
        if d.is_dir() and not d.name.startswith("."):
            result.append({"id": d.name, "display": d.name})
    return result


@router.get("/series/{series_id}/states")
async def list_states(series_id: str):
    settings = get_settings()
    series_dir = safe_path(settings.image_root, series_id)
    if not series_dir.is_dir():
        raise HTTPException(status_code=404, detail=f"Series not found: {series_id}")

    # Load order from project.json if present (D-15 fallback: filesystem numeric order)
    project_json_path = settings.image_root / "project.json"
    saved_order = None
    if project_json_path.exists():
        try:
            data = json.loads(project_json_path.read_text(encoding="utf-8"))
            saved_order = data.get("series_order", {}).get(series_id)
        except (json.JSONDecodeError, OSError):
            saved_order = None

    # Discover state dirs: immediate subdirs containing at least one .dzi file
    state_dirs = []
    for d in sorted(series_dir.iterdir()):
        if d.is_dir() and list(d.glob("*.dzi")):
            state_dirs.append(d.name)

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
            "dzi_url": f"/tiles/{series_id}/{s}/{_find_dzi_name(series_dir / s)}",
        }
        for s in ordered
    ]


def _find_dzi_name(state_dir: Path) -> str:
    dzi_files = list(state_dir.glob("*.dzi"))
    return dzi_files[0].name if dzi_files else ""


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

    return FileResponse(str(tile_path), media_type=f"image/{fmt}")

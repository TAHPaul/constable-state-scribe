import csv
import io
import math
import zipfile
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, HTTPException
from fastapi.responses import Response, StreamingResponse

from server.config import get_settings
from server.routes.series import safe_path
from server.routes.annotations import _load_annotations

router = APIRouter(prefix="/api")


def _merge_linked_pairs(annotations: list) -> list:
    """Return list of merged rows for CSV writing.

    Linked annotation pairs (each pointing to the other via linked_annotation_id)
    are collapsed to ONE row using the primary (first-created) record's coordinates.
    Orphaned linked records (partner missing) appear as individual rows with type="LA".
    Independent annotations appear as individual rows with type="IA".

    Each returned dict also carries the internal key _primary_state_id — used by the
    ZIP thumbnail loop to determine which state's DZI pyramid to read tiles from.
    """
    by_id = {a["id"]: a for a in annotations}
    emitted = set()
    rows = []

    for ann in annotations:
        if ann["id"] in emitted:
            continue

        partner_id = ann.get("linked_annotation_id")
        if partner_id and partner_id in by_id:
            partner = by_id[partner_id]
            # Primary = lower created timestamp (ISO string comparison works for UTC)
            if ann["created"] <= partner["created"]:
                primary, secondary = ann, partner
            else:
                primary, secondary = partner, ann

            if primary["id"] in emitted:
                # Already emitted this pair from the partner's perspective
                continue

            rows.append({
                "annotation_id": primary["fields"].get("title", primary["id"]),
                "type": "LA",
                "state_ids": f"{primary['state_id']}, {secondary['state_id']}",
                "linked_to_id": "",
                "x": primary["coords"]["x"],
                "y": primary["coords"]["y"],
                "width": primary["coords"]["w"],   # rename w -> width (D-05)
                "height": primary["coords"]["h"],  # rename h -> height (D-05)
                "tags": "; ".join(primary["fields"].get("tags", [])),
                "note": primary["fields"].get("note", ""),
                "created": primary["created"],
                "modified": max(primary["modified"], secondary["modified"]),
                "_primary_state_id": primary["state_id"],
            })
            emitted.add(primary["id"])
            emitted.add(secondary["id"])
        else:
            # Independent annotation OR orphaned linked record (partner missing)
            is_linked = bool(partner_id)  # linked_annotation_id set but partner not in by_id
            rows.append({
                "annotation_id": ann["fields"].get("title", ann["id"]),
                "type": "LA" if is_linked else "IA",
                "state_ids": ann["state_id"],
                "linked_to_id": partner_id or "",
                "x": ann["coords"]["x"],
                "y": ann["coords"]["y"],
                "width": ann["coords"]["w"],   # rename w -> width (D-05)
                "height": ann["coords"]["h"],  # rename h -> height (D-05)
                "tags": "; ".join(ann["fields"].get("tags", [])),
                "note": ann["fields"].get("note", ""),
                "created": ann["created"],
                "modified": ann["modified"],
                "_primary_state_id": ann["state_id"],
            })
            emitted.add(ann["id"])

    return rows


def _build_csv(annotations: list) -> str:
    """Build a CSV string for all annotations in D-06 column order.

    Linked pairs are merged to one row by _merge_linked_pairs.
    Returns the CSV text as a string (UTF-8, no BOM).
    """
    buf = io.StringIO()
    writer = csv.writer(buf)
    # D-06 column order — exact header
    writer.writerow([
        "annotation_id", "type", "state_ids", "linked_to_id",
        "x", "y", "width", "height", "tags", "note", "created", "modified",
    ])
    for row in _merge_linked_pairs(annotations):
        writer.writerow([
            row["annotation_id"],
            row["type"],
            row["state_ids"],
            row["linked_to_id"],
            row["x"],
            row["y"],
            row["width"],
            row["height"],
            row["tags"],
            row["note"],
            row["created"],
            row["modified"],
        ])
    return buf.getvalue()


def _build_thumbnail(
    image_root: Path,
    series_id: str,
    state_id: str,
    coords: dict,
    padding: float = 0.2,
    target_w: int = 400,
    target_h: int = 300,
) -> bytes | None:
    """Generate a JPEG thumbnail for an annotation bounding box.

    Reads DZI pyramid tiles for the annotation region, stitches them with Pillow,
    applies 20% padding, crops to the padded box, and resizes to target dimensions.

    coords: {"x": int, "y": int, "w": int, "h": int} — image pixel space.
    Returns JPEG bytes, or None if tiles are not found or any OSError occurs.
    """
    try:
        # 1. Find DZI file
        state_dir = image_root / series_id / state_id
        dzi_files = list(state_dir.glob("*.dzi"))
        if not dzi_files:
            return None
        dzi_path = dzi_files[0]
        img_name = dzi_path.stem  # e.g. "image" from "image.dzi"

        # 2. Parse DZI XML (pattern from series.py lines 94-116)
        try:
            tree = ET.parse(dzi_path)
        except ET.ParseError as exc:
            raise HTTPException(status_code=500, detail=f"Malformed DZI XML: {exc}") from exc
        root_el = tree.getroot()
        ns = {"dz": "http://schemas.microsoft.com/deepzoom/2008"}
        size_el = root_el.find("dz:Size", ns)
        if size_el is None:
            size_el = root_el.find("Size")  # namespace-less fallback
        if size_el is None:
            raise HTTPException(status_code=500, detail="Cannot parse DZI dimensions")

        full_w = int(size_el.get("Width"))
        full_h = int(size_el.get("Height"))
        tile_size = int(root_el.get("TileSize", 256))
        overlap = int(root_el.get("Overlap", 1))
        raw_fmt = root_el.get("Format", "jpg")
        fmt = raw_fmt if raw_fmt in ("jpg", "jpeg", "png") else "jpg"
        max_level = math.ceil(math.log2(max(full_w, full_h)))

        # 3. Apply 20% padding and clamp to image bounds (Pitfall 2)
        ann_x = coords["x"]
        ann_y = coords["y"]
        ann_w = coords["w"]
        ann_h = coords["h"]
        pad_x = ann_w * padding
        pad_y = ann_h * padding
        crop_x0 = max(0, int(ann_x - pad_x))
        crop_y0 = max(0, int(ann_y - pad_y))
        crop_x1 = min(full_w, int(ann_x + ann_w + pad_x))
        crop_y1 = min(full_h, int(ann_y + ann_h + pad_y))
        crop_w = crop_x1 - crop_x0
        crop_h = crop_y1 - crop_y0

        # 4. Choose zoom level: first level where padded crop >= target_w at level resolution
        # Iterate from level 1 upward (never use level 0 — Pitfall 1)
        chosen_level = max_level  # fallback: full resolution
        for lvl in range(1, max_level + 1):
            scale = 2 ** (max_level - lvl)
            if (crop_w / scale) >= target_w:
                chosen_level = lvl
                break
        scale = 2 ** (max_level - chosen_level)

        # 5. Convert padded crop box to level-pixel coords
        lx0 = int(crop_x0 / scale)
        ly0 = int(crop_y0 / scale)
        lx1 = math.ceil(crop_x1 / scale)
        ly1 = math.ceil(crop_y1 / scale)

        # 6. Determine tile grid coverage
        col_start = lx0 // tile_size
        col_end = math.ceil(lx1 / tile_size)
        row_start = ly0 // tile_size
        row_end = math.ceil(ly1 / tile_size)

        # 7. Build canvas covering the full tile grid region
        from PIL import Image  # local import keeps top-level import optional until needed
        canvas_w = (col_end - col_start) * tile_size
        canvas_h = (row_end - row_start) * tile_size
        canvas = Image.new("RGB", (canvas_w, canvas_h), (255, 255, 255))

        tile_dir = state_dir / f"{img_name}_files" / str(chosen_level)
        for row in range(row_start, row_end):
            for col in range(col_start, col_end):
                tile_path = tile_dir / f"{col}_{row}.{fmt}"
                if not tile_path.exists():
                    continue  # missing tile: leave canvas white (not an error)
                with Image.open(tile_path) as tile_img:
                    # Pitfall 4: interior tiles include overlap pixels on leading edges.
                    # Crop overlap from left/top for non-zero col/row before pasting.
                    tile_crop_left = overlap if col > 0 else 0
                    tile_crop_top = overlap if row > 0 else 0
                    tile_cropped = tile_img.crop((
                        tile_crop_left,
                        tile_crop_top,
                        tile_img.width,
                        tile_img.height,
                    ))
                    paste_x = (col - col_start) * tile_size
                    paste_y = (row - row_start) * tile_size
                    canvas.paste(tile_cropped, (paste_x, paste_y))

        # 8. Crop canvas to the annotation region
        canvas_crop_x0 = lx0 - col_start * tile_size
        canvas_crop_y0 = ly0 - row_start * tile_size
        canvas_crop_x1 = canvas_crop_x0 + (lx1 - lx0)
        canvas_crop_y1 = canvas_crop_y0 + (ly1 - ly0)
        cropped = canvas.crop((canvas_crop_x0, canvas_crop_y0, canvas_crop_x1, canvas_crop_y1))

        # 9. Resize to target output (Pillow thumbnail preserves aspect ratio)
        cropped.thumbnail((target_w, target_h), Image.Resampling.LANCZOS)

        # 10. RGBA guard: JPEG does not support alpha (Pitfall 3)
        if cropped.mode != "RGB":
            cropped = cropped.convert("RGB")

        # 11. Save as JPEG bytes
        out = io.BytesIO()
        cropped.save(out, format="JPEG", quality=85)
        out.seek(0)
        return out.read()

    except HTTPException:
        raise  # re-raise FastAPI exceptions (DZI parse errors)
    except OSError:
        return None  # missing tiles, bad image data — ZIP builder skips


def _thumbnail_filename(row: dict) -> str:
    """Return the base filename (without .jpg extension) for a thumbnail ZIP entry.

    Linked pairs: use title alone (e.g. "LA001") — globally unique within a series.
    Independent / orphaned annotations: prefix with state_id to prevent collisions
    across states that share the same auto-number title (Pitfall 8 mitigation).
    """
    if row["type"] == "LA" and not row["linked_to_id"]:
        # Fully merged linked pair — title is globally unique
        return row["annotation_id"]
    else:
        # Independent or orphaned: state-prefixed for uniqueness
        return f"{row['_primary_state_id']}_{row['annotation_id']}"


def _build_readme(series_id: str, annotations: list) -> str:
    """Build the README.txt text for the ZIP archive."""
    merged = _merge_linked_pairs(annotations)
    exported_at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    return (
        f"Series: {series_id}\n"
        f"Exported: {exported_at}\n"
        f"Annotations: {len(annotations)} records ({len(merged)} rows after linked-pair merge)\n"
        "\n"
        "Thumbnails:\n"
        "  Linked pairs: {title}.jpg (one thumbnail covers both states)\n"
        "  Independent:  {state_id}_{title}.jpg\n"
        "\n"
        "Generated by Constable State Scribe\n"
    )


@router.get("/series/{series_id}/export/csv")
async def export_csv(series_id: str, scope: str = "series", state_id: str = ""):
    """Export all annotations for a series as a downloadable CSV file.

    Query params:
      scope: "series" (default) — all annotations; "state" — single state only
      state_id: required when scope="state"
    """
    settings = get_settings()
    safe_path(settings.image_root, series_id)   # HTTP 400 on traversal
    if scope == "state" and not state_id:
        raise HTTPException(status_code=400, detail="state_id required when scope=state")
    annotations = _load_annotations(series_id)
    if scope == "state":
        annotations = [a for a in annotations if a.get("state_id") == state_id]
    csv_text = _build_csv(annotations)
    date_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    filename = f"{series_id}_{date_str}.csv"
    return Response(
        content=csv_text,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/series/{series_id}/export/zip")
async def export_zip(series_id: str, scope: str = "series", state_id: str = ""):
    """Export a ZIP archive containing annotations.csv, thumbnails/, and README.txt.

    Thumbnails are generated server-side from DZI pyramid tiles via Pillow stitching.
    The ZIP is built in-memory and streamed as application/zip.

    Query params:
      scope: "series" (default) — all annotations; "state" — single state only
      state_id: required when scope="state"
    """
    settings = get_settings()
    safe_path(settings.image_root, series_id)   # HTTP 400 on traversal
    if scope == "state" and not state_id:
        raise HTTPException(status_code=400, detail="state_id required when scope=state")
    annotations = _load_annotations(series_id)
    if scope == "state":
        annotations = [a for a in annotations if a.get("state_id") == state_id]

    # Build CSV text (reused in ZIP)
    csv_text = _build_csv(annotations)

    # Collect unique rows: _merge_linked_pairs collapses linked pairs to one row,
    # so iterating merged generates exactly one thumbnail per logical annotation.
    merged = _merge_linked_pairs(annotations)

    # Build in-memory ZIP
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("annotations.csv", csv_text)
        for row in merged:
            # Reconstruct coords dict with single-letter keys expected by _build_thumbnail
            primary_coords = {
                "x": row["x"],
                "y": row["y"],
                "w": row["width"],
                "h": row["height"],
            }
            jpeg_bytes = _build_thumbnail(
                settings.image_root, series_id, row["_primary_state_id"], primary_coords
            )
            if jpeg_bytes:
                fname = _thumbnail_filename(row)
                zf.writestr(f"thumbnails/{fname}.jpg", jpeg_bytes)
        readme_text = _build_readme(series_id, annotations)
        zf.writestr("README.txt", readme_text)
    buf.seek(0)

    date_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    filename = f"{series_id}_{date_str}.zip"
    return StreamingResponse(
        content=iter([buf.read()]),
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )

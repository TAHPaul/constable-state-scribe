import csv
import hashlib
import io
import json
import math
import re
import zipfile
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, HTTPException
from fastapi.responses import Response, StreamingResponse

from server.config import get_settings
from server.routes.series import safe_path
from server.routes.annotations import _load_annotations, _read_annotations_file
from server.routes.project import _DEFAULT_STATE_METADATA_FIELDS

router = APIRouter(prefix="/api")


def _merge_linked_pairs(annotations: list) -> list:
    """Return rows for crop generation (ZIP loop) — two rows per linked pair.

    Linked pairs: two rows, each with own state_id, coords, crop_filename.
    Independent/orphaned: one row, crop_filename from D-02 naming.
    _primary_state_id retained for backward compatibility with existing callers.

    D-01: linked pair crop_filename = "{annotation_id}_{state_id}.jpg"
    D-02: independent/orphan crop_filename = "{state_id}_{title}.jpg"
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

            ann_id = primary["fields"].get("title", primary["id"])
            safe_ann = _sanitize_zip_component(ann_id)

            pair_id = primary["id"]  # UUID unique per pair — used as CSV dedup key (CR-02)
            # Row 1: primary annotation (own state_id, own coords)
            rows.append({
                "annotation_id": ann_id,
                "type": "LA",
                "state_ids": f"{primary['state_id']}, {secondary['state_id']}",
                "linked_to_id": "",
                "x": primary["coords"]["x"],
                "y": primary["coords"]["y"],
                "coords": primary["coords"],
                "tags": "; ".join(primary["fields"].get("tags", [])),
                "note": primary["fields"].get("note", ""),
                "created": primary["created"],
                "modified": max(primary["modified"], secondary["modified"]),
                "_primary_state_id": primary["state_id"],
                "_is_linked": True,
                "_pair_id": pair_id,
                "crop_filename": f"{safe_ann}_{_sanitize_zip_component(primary['state_id'])}.jpg",
            })
            # Row 2: secondary annotation (own state_id, own coords)
            rows.append({
                "annotation_id": ann_id,
                "type": "LA",
                "state_ids": f"{primary['state_id']}, {secondary['state_id']}",
                "linked_to_id": "",
                "x": secondary["coords"]["x"],
                "y": secondary["coords"]["y"],
                "coords": secondary["coords"],
                "tags": "; ".join(primary["fields"].get("tags", [])),
                "note": primary["fields"].get("note", ""),
                "created": primary["created"],
                "modified": max(primary["modified"], secondary["modified"]),
                "_primary_state_id": secondary["state_id"],
                "_is_linked": True,
                "_pair_id": pair_id,
                "crop_filename": f"{safe_ann}_{_sanitize_zip_component(secondary['state_id'])}.jpg",
            })
            emitted.add(primary["id"])
            emitted.add(secondary["id"])
        else:
            # Independent annotation OR orphaned linked record (partner missing)
            is_linked = bool(partner_id)
            safe_state = _sanitize_zip_component(str(ann["state_id"]))
            safe_title = _sanitize_zip_component(ann["fields"].get("title", ann["id"]))
            rows.append({
                "annotation_id": ann["fields"].get("title", ann["id"]),
                "type": "LA" if is_linked else "IA",
                "state_ids": ann["state_id"],
                "linked_to_id": partner_id or "",
                "x": ann["coords"]["x"],
                "y": ann["coords"]["y"],
                "coords": ann["coords"],
                "tags": "; ".join(ann["fields"].get("tags", [])),
                "note": ann["fields"].get("note", ""),
                "created": ann["created"],
                "modified": ann["modified"],
                "_primary_state_id": ann["state_id"],
                "_is_linked": False,
                "crop_filename": f"{safe_state}_{safe_title}.jpg",
            })
            emitted.add(ann["id"])

    return rows


def _build_csv(annotations: list) -> str:
    """Build a CSV string for all annotations in D-06 column order plus crop_filename.

    Linked pairs are re-merged to one CSV row by _merge_linked_pairs.
    crop_filename column (D-03): two filenames joined by "; " for linked pairs;
    single filename for independent annotations.
    Returns the CSV text as a string (UTF-8, no BOM).
    """
    buf = io.StringIO()
    writer = csv.writer(buf)
    # D-06 column order with crop_filename appended (D-03)
    writer.writerow([
        "annotation_id", "type", "state_ids", "linked_to_id",
        "x", "y", "width", "height", "tags", "note", "created", "modified",
        "crop_filename",
    ])
    # _merge_linked_pairs returns 2 rows per linked pair; collapse back to 1 CSV row
    # Keyed by _pair_id (UUID) not annotation_id (title) to avoid data loss when two
    # linked pairs share the same title (CR-02).
    seen_csv: dict = {}   # _pair_id → first row (linked pairs accumulate filenames)
    for row in _merge_linked_pairs(annotations):
        if row["_is_linked"]:
            pair_id = row["_pair_id"]
            if pair_id not in seen_csv:
                seen_csv[pair_id] = dict(row)
                seen_csv[pair_id]["_crop_filenames"] = [row["crop_filename"]]
            else:
                seen_csv[pair_id]["_crop_filenames"].append(row["crop_filename"])
        else:
            # Independent annotation: emit immediately
            writer.writerow([
                row["annotation_id"],
                row["type"],
                row["state_ids"],
                row["linked_to_id"],
                row["x"],
                row["y"],
                row["coords"].get("w", ""),
                row["coords"].get("h", ""),
                row["tags"],
                row["note"],
                row["created"],
                row["modified"],
                row["crop_filename"],
            ])
    # Emit collected linked-pair rows (one per annotation_id, filenames joined by "; ")
    for ann_id, r in seen_csv.items():
        writer.writerow([
            r["annotation_id"],
            r["type"],
            r["state_ids"],
            r["linked_to_id"],
            r["x"],
            r["y"],
            r["coords"].get("w", ""),
            r["coords"].get("h", ""),
            r["tags"],
            r["note"],
            r["created"],
            r["modified"],
            "; ".join(r["_crop_filenames"]),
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
    quality: int = 85,
) -> bytes | None:
    """Generate a JPEG thumbnail for an annotation bounding box.

    Reads DZI pyramid tiles for the annotation region, stitches them with Pillow,
    applies 20% padding, crops to the padded box, and resizes to target dimensions.

    coords: {"x": int, "y": int, "w": int, "h": int} — image pixel space.
    quality: JPEG compression quality (1-95). Default 85.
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
        ann_w = coords.get("w")
        ann_h = coords.get("h")
        if not ann_w or not ann_h:
            return None  # point annotations have no bounding box; skip thumbnail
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
                    # WR-01 fix: interior tiles include overlap pixels on leading edges.
                    # Crop overlap from left/top for non-zero col/row before pasting.
                    # paste_x/paste_y must account for the narrower cropped width.
                    tile_crop_left = overlap if col > 0 else 0
                    tile_crop_top = overlap if row > 0 else 0
                    tile_cropped = tile_img.crop((
                        tile_crop_left,
                        tile_crop_top,
                        tile_img.width,
                        tile_img.height,
                    ))
                    # WR-01 fix: subtract accumulated overlap for interior tiles
                    n_col = col - col_start
                    n_row = row - row_start
                    paste_x = n_col * tile_size - max(0, n_col - 1) * overlap
                    paste_y = n_row * tile_size - max(0, n_row - 1) * overlap
                    canvas.paste(tile_cropped, (paste_x, paste_y))

        # 8. Crop canvas to the annotation region (canvas_crop formulas unchanged)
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
        cropped.save(out, format="JPEG", quality=quality)
        out.seek(0)
        return out.read()

    except HTTPException:
        raise  # re-raise FastAPI exceptions (DZI parse errors)
    except OSError:
        return None  # missing tiles, bad image data — ZIP builder skips


_ZIP_UNSAFE = re.compile(r'[/\\:*?"<>|]|\.\.+')


def _sanitize_zip_component(s: str) -> str:
    """Strip characters that could produce path traversal in a ZIP entry name."""
    return _ZIP_UNSAFE.sub("_", s)


def _build_readme(series_id: str, annotations: list, state_metadata_fields: list | None = None) -> str:
    """Build the README.txt text for the ZIP archive.

    Describes the Phase 7 folder hierarchy and file contents.
    """
    merged = _merge_linked_pairs(annotations)
    exported_at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    field_keys = [f["key"] for f in state_metadata_fields] if state_metadata_fields else []
    field_note = (
        f"  Columns: state_id, {', '.join(field_keys)}, notes"
        if field_keys
        else "  Columns: state_id, notes"
    )
    return (
        f"Series: {series_id}\n"
        f"Exported: {exported_at}\n"
        f"Annotations: {len(annotations)} records ({len(set(r['annotation_id'] for r in merged))} logical annotations)\n"
        "\n"
        "Archive structure:\n"
        "\n"
        "  csv/annotations.csv\n"
        "      All annotations in CSV format. The crop_filename column lists the\n"
        "      corresponding JPEG crop(s) in crops/. Linked pairs list two filenames\n"
        "      separated by '; '; independent annotations list one filename.\n"
        "\n"
        "  crops/\n"
        "      Per-annotation JPEG crops stitched from DZI pyramid tiles.\n"
        "      Linked pairs: two crops — {annotation_id}_{state_id}.jpg (one per state).\n"
        "      Independent: one crop — {state_id}_{title}.jpg.\n"
        "      Missing crops indicate a missing DZI pyramid for that state.\n"
        "\n"
        "  metadata/states.csv\n"
        "      State metadata and notes. One row per state.\n"
        f"{field_note}\n"
        "      The column schema reflects the project's state_metadata_fields configuration.\n"
        "\n"
        "  metadata/series_notes.txt\n"
        "      Series-level notes (free text). Present even if empty.\n"
        "\n"
        "  README.txt\n"
        "      This file.\n"
        "\n"
        "  manifest.txt\n"
        "      SHA-256 checksums for all files in this archive (except manifest.txt itself).\n"
        "      Verify integrity with:\n"
        "        Linux:  sha256sum -c manifest.txt\n"
        "        macOS:  shasum -a 256 -c manifest.txt\n"
        "\n"
        "Generated by Constable State Scribe\n"
    )


def _get_state_metadata_fields(settings) -> list[dict]:
    """Read state_metadata_fields from project.json, falling back to defaults."""
    pj_path = settings.image_root / "project.json"
    if pj_path.exists():
        try:
            data = json.loads(pj_path.read_text(encoding="utf-8"))
            return data.get("state_metadata_fields", _DEFAULT_STATE_METADATA_FIELDS)
        except (json.JSONDecodeError, OSError):
            pass
    return _DEFAULT_STATE_METADATA_FIELDS


def _get_series_states(settings, series_id: str) -> list[str]:
    """Return ordered state_ids for a series (mirrors series.py list_states logic).

    Respects project.json series_order for the series. Falls back to filesystem
    alphabetical order. Uses safe_path for traversal protection.
    """
    series_dir = safe_path(settings.image_root, series_id)
    pj_path = settings.image_root / "project.json"
    saved_order = None
    if pj_path.exists():
        try:
            data = json.loads(pj_path.read_text(encoding="utf-8"))
            saved_order = data.get("series_order", {}).get(series_id)
        except (json.JSONDecodeError, OSError):
            pass
    state_dirs = [d.name for d in sorted(series_dir.iterdir())
                  if d.is_dir() and list(d.glob("*.dzi"))]
    if saved_order:
        ordered = [s for s in saved_order if s in state_dirs]
        ordered += [s for s in state_dirs if s not in ordered]
        return ordered
    return state_dirs


def _build_states_csv(
    states: list[str],
    state_notes: dict,
    state_metadata_fields: list[dict],
) -> str:
    """Build states.csv text for /metadata/states.csv in the ZIP archive.

    One row per state_id in states order.
    Column order: state_id, then fields from state_metadata_fields in key order, then notes.
    Absent states (no notes ever saved) appear with blank field values.
    """
    buf = io.StringIO()
    writer = csv.writer(buf)
    field_keys = [f["key"] for f in state_metadata_fields]
    writer.writerow(["state_id"] + field_keys + ["notes"])
    for state_id in states:
        entry = state_notes.get(state_id, {})
        field_vals = [entry.get("fields", {}).get(k, "") for k in field_keys]
        writer.writerow([state_id] + field_vals + [entry.get("notes", "")])
    return buf.getvalue()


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
async def export_zip(
    series_id: str,
    scope: str = "series",
    state_id: str = "",
    quality: int = 85,
):
    """Export a scholarly ZIP archive with per-annotation crops, metadata, and SHA-256 manifest.

    Produces a D-11 folder hierarchy:
      csv/annotations.csv, crops/, metadata/states.csv,
      metadata/series_notes.txt, README.txt, manifest.txt

    Query params:
      scope: "series" (default) — all annotations; "state" — single state only
      state_id: required when scope="state"
      quality: JPEG crop quality (default 85; Low=75, Medium=85, High=95)
    """
    settings = get_settings()
    safe_path(settings.image_root, series_id)   # HTTP 400 on traversal
    if scope == "state" and not state_id:
        raise HTTPException(status_code=400, detail="state_id required when scope=state")

    # Read full data dict (annotations + state_notes + series_notes) — Pitfall 3
    full_data = _read_annotations_file(series_id)
    annotations = full_data["annotations"]
    state_notes = full_data["state_notes"]
    series_notes = full_data["series_notes"]

    if scope == "state":
        annotations = [a for a in annotations if a.get("state_id") == state_id]
        # Open Question 2 resolution: per-state export emits only scoped state row in states.csv
        states_for_csv = [state_id]
    else:
        states_for_csv = _get_series_states(settings, series_id)

    state_metadata_fields = _get_state_metadata_fields(settings)

    csv_text = _build_csv(annotations)
    expanded_rows = _merge_linked_pairs(annotations)   # 2 rows per linked pair
    states_csv_text = _build_states_csv(states_for_csv, state_notes, state_metadata_fields)
    readme_text = _build_readme(series_id, annotations, state_metadata_fields)

    # manifest_entries is a LOCAL variable (not module-level) — thread-safe (T-07P1-06)
    manifest_entries: dict[str, str] = {}

    def _zf_add(zf, path: str, content) -> None:
        """Add content to ZIP and record its SHA-256 in manifest_entries."""
        b = content.encode("utf-8") if isinstance(content, str) else content
        manifest_entries[path] = hashlib.sha256(b).hexdigest()
        zf.writestr(path, content)

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
        _zf_add(zf, "csv/annotations.csv", csv_text)
        for row in expanded_rows:
            jpeg_bytes = _build_thumbnail(
                settings.image_root, series_id, row["_primary_state_id"],
                row["coords"], quality=quality,
            )
            if jpeg_bytes:
                _zf_add(zf, f"crops/{row['crop_filename']}", jpeg_bytes)
        _zf_add(zf, "metadata/states.csv", states_csv_text)
        _zf_add(zf, "metadata/series_notes.txt", series_notes or "")
        _zf_add(zf, "README.txt", readme_text)
        # manifest.txt is LAST — not added via _zf_add (D-12: not included in its own entries)
        manifest_lines = [f"{h}  {p}" for p, h in sorted(manifest_entries.items())]
        zf.writestr("manifest.txt", "\n".join(manifest_lines) + "\n")

    buf.seek(0)
    date_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    filename = f"{series_id}_{date_str}.zip"
    return StreamingResponse(
        content=iter([buf.read()]),
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )

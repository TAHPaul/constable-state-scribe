# Phase 3: Export - Research

**Researched:** 2026-05-08
**Domain:** FastAPI streaming responses, DZI tile stitching with Pillow, CSV/ZIP generation, browser-triggered file download
**Confidence:** HIGH (all server patterns verified against live codebase; stdlib APIs are stable; Pillow API verified via Context7)

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** Thumbnails generated server-side — FastAPI reads DZI pyramid tiles, stitches with Pillow, returns JPEG
- **D-02:** Tight crop with ~20% padding on each side, targeting ~400×300 px output
- **D-03:** Export buttons at bottom of right sidebar; three buttons: Export CSV, Export ZIP
- **D-04:** "This state / Whole series" toggle above export buttons; scope applies to all exports
- **D-05:** CSV image coords as four separate columns: `x`, `y`, `width`, `height` (image pixel space)
- **D-06:** CSV columns (in order): `annotation_id`, `type`, `state_ids`, `linked_to_id`, `x`, `y`, `width`, `height`, `tags`, `note`, `created`, `modified`
- **D-07:** Linked annotation pairs appear as ONE merged row; `state_ids` lists both; coords from primary (first-created) record
- **D-08:** v1 ships ZIP archive in place of PDF
- **D-09:** ZIP contents: `thumbnails/` (one JPEG per annotation), `annotations.csv`, `README.txt`
- **D-10:** ZIP filename: `{series-id}_{YYYY-MM-DD}.zip`
- **D-11:** ZIP built server-side in memory (`zipfile` stdlib), streamed as `application/zip` — no temp files
- **D-12:** PDF deferred to v2 — do NOT vendor pdfmake

### Claude's Discretion
- None recorded

### Deferred Ideas (OUT OF SCOPE)
- PDF export (pdfmake, EXPORT-02 as originally specified) — deferred to v2
- PDF grouping options ("grouped by state or by change type" toggle) — deferred with PDF to v2
- Multiple PDF grouping options — already deferred from Phase 2 context; carry forward
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| EXPORT-01 | User can export all annotations for a series as a CSV file with the D-06 column set; file opens correctly in Excel and Numbers | CSV route + `csv` stdlib + `io.StringIO`; confirmed column set; linked-pair merge algorithm documented |
| EXPORT-02 | User can export a ZIP archive containing annotation thumbnail images and text notes, self-contained and readable without this software (v1 pivot: ZIP not PDF) | ZIP route + `zipfile` stdlib + `io.BytesIO`; thumbnail generation via Pillow DZI tile stitching; README.txt as human-readable metadata |
</phase_requirements>

---

## Summary

Phase 3 delivers two export routes and a matching frontend panel. The server side is entirely Python stdlib + Pillow (a new dependency). The frontend adds a self-contained `export.js` module that appends to the existing `#sidebar` DOM below the `.sidebar-list` and does not touch any Phase 2 annotation or comparison code.

The only novel technical problem is DZI tile stitching: given an annotation bounding box in image pixel space, the server must identify which tiles at a chosen zoom level cover the padded crop region, load them with Pillow, composite them onto a blank canvas, then crop and resize to the target output size. The math is deterministic and verified below. Every other component (CSV generation, ZIP streaming, browser download trigger) uses well-established stdlib patterns.

**Primary recommendation:** Add `pillow` to `requirements.txt` first (Wave 0 gap); all other libraries are stdlib or already present in the venv. Implement thumbnail generation as a shared internal function called by both the thumbnail endpoint and the ZIP builder.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Annotation data read | API / Backend | — | `_load_annotations()` already in `annotations.py`; reuse directly |
| Thumbnail generation | API / Backend | — | Headless tile stitching requires filesystem + Pillow; no viewer session needed (D-01) |
| CSV serialisation | API / Backend | — | Structured data; server produces canonical column order to avoid client encoding issues |
| ZIP assembly | API / Backend | — | `zipfile` builds archive in memory; no temp files (D-11) |
| Export scope toggle | Browser / Client | — | Stateless UI preference; drives query params on export URLs |
| Download trigger | Browser / Client | — | Anchor + blob-URL pattern; no server changes needed |

---

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `pillow` | 12.1.0 (latest) | Image open/crop/resize/save for tile stitching | Only mature Python imaging library; JPEG read/write, `paste()`, `crop()`, `resize()`, `new()` in one package [VERIFIED: Context7 /python-pillow/pillow] |
| `fastapi` | 0.136.1 (in venv) | `StreamingResponse`, `Response` for streaming exports | Already in project [VERIFIED: .venv pip list] |
| `zipfile` | stdlib | In-memory ZIP assembly | No install; `ZipFile(io.BytesIO(), 'w')` pattern [VERIFIED: Python stdlib] |
| `csv` | stdlib | CSV writing to `io.StringIO` | No install; handles quoting/escaping for Excel/Numbers compatibility [VERIFIED: Python stdlib] |
| `io` | stdlib | `BytesIO`, `StringIO` buffers | No install [VERIFIED: Python stdlib] |
| `xml.etree.ElementTree` | stdlib | Parse `.dzi` XML descriptor | Already used in `server/routes/series.py` `get_thumbnail()` [VERIFIED: codebase] |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| `math` | stdlib | `ceil`, `log2`, `floor` for tile level calculation | Already imported in `series.py` thumbnail handler [VERIFIED: codebase] |
| `datetime` | stdlib | ISO date in ZIP filename and README.txt | Already imported in `annotations.py` [VERIFIED: codebase] |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Pillow tile stitching | wand (ImageMagick binding) | wand requires system ImageMagick install; Pillow is pure Python wheel — simpler deployment |
| In-memory ZIP + StreamingResponse | Write to temp file + FileResponse | Temp files require cleanup; in-memory is cleaner for small archives (< ~100 MB) |
| Anchor download trigger | `fetch()` + `window.location.href` | `window.location.href` triggers download for non-JSON responses but loses error-handling; anchor pattern is more reliable across browsers |

**Installation (new dependency only):**
```bash
pip install pillow==12.1.0
# Then add to requirements.txt:
echo "pillow==12.1.0" >> requirements.txt
```

**Version verification:** [VERIFIED: Context7 — Pillow 12.1.0 is current stable]

---

## Architecture Patterns

### System Architecture Diagram

```
Browser export panel (export.js)
    │
    │  GET /api/series/{id}/export/csv?scope=series|state&state_id={id}
    │  GET /api/series/{id}/export/zip?scope=series|state&state_id={id}
    ▼
FastAPI export router (server/routes/export.py)
    │
    ├── _load_annotations(series_id)          ← reuse from annotations.py
    │       │
    │       ▼
    │   annotations.json (disk)
    │
    ├── _build_csv(annotations) → io.StringIO ← csv module
    │
    └── _build_thumbnail(series_id, state_id, annotation_id, coords)
            │
            ├── parse {state_id}.dzi XML      ← xml.etree.ElementTree
            ├── calculate tile level + grid   ← math (tile stitching)
            ├── open + paste tile JPEGs       ← Pillow Image.open / paste
            └── crop + resize → io.BytesIO    ← Pillow crop / resize / save(JPEG)

ZIP route: zipfile.ZipFile(io.BytesIO(), 'w')
    ├── thumbnails/{annotation_id}.jpg  ← _build_thumbnail() for each annotation
    ├── annotations.csv                 ← _build_csv()
    └── README.txt                      ← plain text

StreamingResponse(content=zip_bytes, media_type="application/zip",
    headers={"Content-Disposition": f'attachment; filename="{series_id}_{date}.zip"'})

CSV route:
Response(content=csv_text, media_type="text/csv",
    headers={"Content-Disposition": f'attachment; filename="{series_id}_{date}.csv"'})
```

### Recommended Project Structure
```
server/routes/
├── annotations.py     # existing — _load_annotations() reused
├── export.py          # NEW — export router; thumbnail + CSV + ZIP logic
├── series.py          # existing — safe_path() reused
└── project.py         # existing — unchanged

frontend/src/
├── export.js          # NEW — export panel module (scope toggle, button handlers)
├── styles/
│   └── export.css     # NEW — export section styles
└── main.js            # modified — import initExportPanel, call from init()
```

### Pattern 1: FastAPI StreamingResponse for ZIP

**What:** Build ZIP in-memory with `zipfile.ZipFile` on an `io.BytesIO` buffer, seek to 0, then wrap in `StreamingResponse` with `application/zip` media type and `Content-Disposition: attachment` header.

**When to use:** Any binary file built in memory that should trigger a browser download.

```python
# Source: Context7 /fastapi/fastapi — StreamingResponse constructor params
import io
import zipfile
from fastapi.responses import StreamingResponse

@router.get("/series/{series_id}/export/zip")
async def export_zip(series_id: str, scope: str = "series", state_id: str = ""):
    safe_series = safe_path(settings.image_root, series_id)
    annotations = _load_annotations(series_id)
    # ... filter by scope ...

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("annotations.csv", _build_csv(annotations_for_export))
        for ann in annotations_for_export:
            jpeg_bytes = _build_thumbnail(series_id, ann["state_id"], ann)
            if jpeg_bytes:
                zf.writestr(f"thumbnails/{ann['fields']['title']}.jpg", jpeg_bytes)
        zf.writestr("README.txt", _build_readme(series_id, annotations_for_export))
    buf.seek(0)

    date_str = datetime.now().strftime("%Y-%m-%d")
    filename = f"{series_id}_{date_str}.zip"
    return StreamingResponse(
        content=iter([buf.read()]),  # single-shot iterator is sufficient for in-memory
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
```

**Key note:** `StreamingResponse` takes an iterator of chunks. For an in-memory buffer, `iter([buf.read()])` is idiomatic. Alternatively pass `buf` directly if it is seeked to 0 — Starlette's `StreamingResponse` accepts a file-like object. [VERIFIED: Context7 /fastapi/fastapi]

### Pattern 2: FastAPI Response for CSV

**What:** Use `fastapi.Response` (not `StreamingResponse`) for CSV — the payload is a plain string, so no streaming needed. Set `media_type="text/csv"` and `Content-Disposition: attachment`.

**When to use:** Text payloads small enough to fit in memory (annotations for a series will never exceed a few KB).

```python
# Source: Context7 /fastapi/fastapi — Response class; csv stdlib pattern
import csv
import io
from fastapi import Response

def _build_csv(annotations: list) -> str:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([
        "annotation_id", "type", "state_ids", "linked_to_id",
        "x", "y", "width", "height", "tags", "note", "created", "modified"
    ])
    for row in _merged_rows(annotations):
        writer.writerow(row)
    return buf.getvalue()

@router.get("/series/{series_id}/export/csv")
async def export_csv(series_id: str, scope: str = "series", state_id: str = ""):
    annotations = _load_annotations(series_id)
    # ... filter by scope ...
    csv_text = _build_csv(filtered)
    date_str = datetime.now().strftime("%Y-%m-%d")
    filename = f"{series_id}_{date_str}.csv"
    return Response(
        content=csv_text,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
```

**Excel/Numbers compatibility note:** The Python `csv` module produces RFC 4180-compliant output. Both Excel and Numbers open this correctly when the extension is `.csv`. Do NOT add a UTF-8 BOM (`﻿`) — Numbers does not need it and it creates an unwanted first character in some Excel versions. [ASSUMED — BOM behaviour across Excel versions varies; test with target Excel version if curator uses Windows Excel]

### Pattern 3: DZI Tile Stitching Math

**What:** Given an annotation bounding box `(x, y, w, h)` in image pixel space, determine which tiles at a chosen zoom level cover the (padded) crop region, load them, composite them, then crop to the padded region and resize to target output dimensions.

**DZI coordinate model (VERIFIED: OpenSeadragon DZI spec, series.py codebase):**

```
DZI XML fields:
  TileSize: e.g. 256 or 512 (same tile width and height)
  Overlap:  e.g. 1 (pixels of overlap on each tile edge — counted in BOTH directions)
  Format:   "jpg" or "png"
  Size Width, Height: full image dimensions at full resolution (level = max_level)

Level numbering:
  max_level = ceil(log2(max(full_width, full_height)))
  Level 0   = 1×1 px (single tile, never use for thumbnails)
  Level max  = full resolution; each tile = TileSize×TileSize px (edge tiles may be smaller)

At a given level L (where scale = 2^(max_level - L)):
  level_width  = ceil(full_width  / scale)
  level_height = ceil(full_height / scale)
  scale_factor = 2^(max_level - L)   # image pixels per level pixel

Number of tile columns at level L:
  n_cols = ceil(level_width  / TileSize)   # ignoring overlap for grid count
  n_rows = ceil(level_height / TileSize)

Tile (col, row) at level L covers effective image-pixel region:
  # Convert annotation bbox to level-pixel coords, accounting for scale:
  ann_x_level = ann_x / scale_factor     # top-left x in level coords
  ann_y_level = ann_y / scale_factor
  ann_w_level = ann_w / scale_factor
  ann_h_level = ann_h / scale_factor

  # Tiles that overlap this region:
  col_start = floor(ann_x_level / TileSize)
  col_end   = ceil((ann_x_level + ann_w_level) / TileSize)
  row_start = floor(ann_y_level / TileSize)
  row_end   = ceil((ann_y_level + ann_h_level) / TileSize)

  # Each tile file: {img_name}_files/{level}/{col}_{row}.jpg
  # Tile file covers level-pixel region:
  tile_x0 = col * TileSize - (overlap if col > 0 else 0)
  tile_y0 = row * TileSize - (overlap if row > 0 else 0)
  # (overlap pixels are included in the file but represent the neighbouring tile's edge)
```

**Correct overlap handling — CRITICAL PITFALL:**

DZI tiles include `Overlap` extra pixels on EACH edge (except image boundary). When stitching, each tile must be pasted at `(col * TileSize, row * TileSize)` on the canvas (i.e., the NOMINAL grid position, not the tile's internal origin). Interior tiles that include overlap pixels must be cropped before pasting, OR pasted with the correct offset to account for the overlap strip.

The simpler approach: build a canvas `Image.new("RGB", (canvas_px_w, canvas_px_h))` large enough for the tile grid, paste each tile at its nominal grid position `(col * TileSize, row * TileSize)` but first crop out the leading overlap pixels for non-zero col/row tiles:

```python
# Source: DZI spec + Pillow docs [VERIFIED: Context7 /python-pillow/pillow]
from PIL import Image
import math, xml.etree.ElementTree as ET, io
from pathlib import Path

def _build_thumbnail(image_root: Path, series_id: str, state_id: str,
                     coords: dict, padding: float = 0.2,
                     target_w: int = 400, target_h: int = 300) -> bytes | None:
    """
    coords: {"x": int, "y": int, "w": int, "h": int} — image pixel space
    Returns JPEG bytes or None if tiles not found.
    """
    # 1. Find DZI file
    state_dir = image_root / series_id / state_id
    dzi_files = list(state_dir.glob("*.dzi"))
    if not dzi_files:
        return None
    dzi_path = dzi_files[0]
    img_name = dzi_path.stem

    # 2. Parse DZI XML
    tree = ET.parse(dzi_path)
    root_el = tree.getroot()
    ns = {"dz": "http://schemas.microsoft.com/deepzoom/2008"}
    size_el = root_el.find("dz:Size", ns) or root_el.find("Size")
    full_w = int(size_el.get("Width"))
    full_h = int(size_el.get("Height"))
    tile_size = int(root_el.get("TileSize", 256))
    overlap   = int(root_el.get("Overlap", 1))
    fmt       = root_el.get("Format", "jpg")
    max_level = math.ceil(math.log2(max(full_w, full_h)))

    # 3. Choose zoom level
    # Use a level where full image fits in ~4-8 tiles on longest edge
    # This gives enough pixel detail without loading many tiles.
    # Target: longest edge of padded crop ≈ target_w or target_h pixels after resize.
    # Practical rule: use level where scale_factor makes the annotation area ≥ target output.
    # Simple: pick the lowest level where (ann_w / scale_factor) >= target_w
    ann_x, ann_y, ann_w, ann_h = coords["x"], coords["y"], coords["w"], coords["h"]

    # Add padding
    pad_x = ann_w * padding
    pad_y = ann_h * padding
    crop_x0 = max(0, int(ann_x - pad_x))
    crop_y0 = max(0, int(ann_y - pad_y))
    crop_x1 = min(full_w, int(ann_x + ann_w + pad_x))
    crop_y1 = min(full_h, int(ann_y + ann_h + pad_y))
    crop_w = crop_x0 - crop_x1  # intentional — will be corrected below
    crop_w = crop_x1 - crop_x0
    crop_h = crop_y1 - crop_y0

    # Find level where padded crop is at least target_w wide at level resolution
    chosen_level = max_level  # start at full res
    for lvl in range(1, max_level + 1):
        scale = 2 ** (max_level - lvl)
        if (crop_w / scale) >= target_w:
            chosen_level = lvl
            break
    scale = 2 ** (max_level - chosen_level)

    # 4. Convert crop box to level coords
    lx0 = int(crop_x0 / scale)
    ly0 = int(crop_y0 / scale)
    lx1 = math.ceil(crop_x1 / scale)
    ly1 = math.ceil(crop_y1 / scale)

    # 5. Determine tile grid coverage
    col_start = lx0 // tile_size
    col_end   = math.ceil(lx1 / tile_size)
    row_start = ly0 // tile_size
    row_end   = math.ceil(ly1 / tile_size)

    # 6. Build canvas covering the full grid region
    canvas_w = (col_end - col_start) * tile_size
    canvas_h = (row_end - row_start) * tile_size
    canvas = Image.new("RGB", (canvas_w, canvas_h), (255, 255, 255))

    tile_dir = state_dir / f"{img_name}_files" / str(chosen_level)
    for row in range(row_start, row_end):
        for col in range(col_start, col_end):
            tile_path = tile_dir / f"{col}_{row}.{fmt}"
            if not tile_path.exists():
                continue
            with Image.open(tile_path) as tile_img:
                # Overlap: interior tile files are TileSize+2*overlap wide (or +overlap for edge tiles)
                # Crop overlap pixels from left/top for non-zero col/row tiles
                tile_crop_left = overlap if col > 0 else 0
                tile_crop_top  = overlap if row > 0 else 0
                tile_cropped = tile_img.crop((
                    tile_crop_left, tile_crop_top,
                    tile_img.width, tile_img.height
                ))
                paste_x = (col - col_start) * tile_size
                paste_y = (row - row_start) * tile_size
                canvas.paste(tile_cropped, (paste_x, paste_y))

    # 7. Crop to the annotation region within the canvas
    canvas_crop_x0 = lx0 - col_start * tile_size
    canvas_crop_y0 = ly0 - row_start * tile_size
    canvas_crop_x1 = canvas_crop_x0 + (lx1 - lx0)
    canvas_crop_y1 = canvas_crop_y0 + (ly1 - ly0)
    cropped = canvas.crop((canvas_crop_x0, canvas_crop_y0, canvas_crop_x1, canvas_crop_y1))

    # 8. Resize to target output
    cropped.thumbnail((target_w, target_h), Image.Resampling.LANCZOS)

    # 9. Save as JPEG bytes
    out = io.BytesIO()
    if cropped.mode != "RGB":
        cropped = cropped.convert("RGB")  # JPEG does not support RGBA
    cropped.save(out, format="JPEG", quality=85)
    out.seek(0)
    return out.read()
```

[VERIFIED: Pillow `crop()`, `paste()`, `thumbnail()`, `convert()`, `save()` via Context7 /python-pillow/pillow]
[VERIFIED: DZI overlap/tile geometry via series.py existing thumbnail handler + OpenSeadragon DZI spec]

### Pattern 4: Browser-Triggered File Download

**What:** When user clicks "Export CSV" or "Export ZIP", the browser must trigger a download without navigating away from the page. The cleanest method is a synthetic `<a>` element with an API endpoint URL — no fetch/blob needed because the endpoints return proper `Content-Disposition: attachment` headers.

**When to use:** Downloading from a same-origin URL that sets `Content-Disposition: attachment`. No authentication involved (this tool is localhost-only).

```javascript
// Source: [VERIFIED: MDN anchor download attribute + existing client.js fetch pattern]
// frontend/src/export.js

export function triggerDownload(url) {
    const a = document.createElement("a");
    a.href = url;
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
}

// Example usage (inside export.js event handler):
// triggerDownload(`/api/series/${encodeURIComponent(seriesId)}/export/csv?scope=${scope}&state_id=${encodeURIComponent(stateId)}`);
```

**Why not fetch + blob URL:** The anchor approach works without buffering the entire ZIP in JS memory. The server streams it; the browser writes directly to disk. For a ZIP with many high-res thumbnails this is meaningfully better than accumulating the blob in JS. [ASSUMED — performance difference is only material for very large series; anchor approach is simpler regardless]

**Why not `window.open()`:** Opens a new tab momentarily, visible to the user, before the browser recognises the `Content-Disposition: attachment` header and closes it. Anchor approach is invisible.

### Pattern 5: Export Panel DOM Integration

**What:** The export panel must be appended inside `#sidebar` AFTER the `.sidebar-list` and `#annotation-form` elements, without touching their IDs or event listeners.

**Inspection of `index.html` sidebar DOM (VERIFIED: frontend/index.html):**
```html
<aside id="sidebar">
  <div class="sidebar-header">...</div>
  <p class="sidebar-count">...</p>
  <ul class="sidebar-list">...</ul>          <!-- renderSidebarList() targets this -->
  <div id="annotation-form">...</div>        <!-- form.js targets this -->
  <!-- EXPORT PANEL GOES HERE — appended by initExportPanel() or injected via HTML -->
</aside>
```

**Integration approach:** Add the export panel HTML directly to `index.html` as a static sibling after `#annotation-form`. Wire it from `export.js` via `document.querySelector("#export-panel")`. This avoids dynamic DOM injection and makes the HTML structure inspectable. Load `export.css` in `index.html` `<head>` alongside existing CSS links.

```html
<!-- Inside <aside id="sidebar">, after #annotation-form -->
<div id="export-panel" class="export-panel">
    <div class="export-scope-row">
        <label class="export-scope-label">Export scope:</label>
        <div class="export-scope-toggle" role="group" aria-label="Export scope">
            <button class="export-scope-btn is-active" data-scope="series">Whole series</button>
            <button class="export-scope-btn" data-scope="state">This state</button>
        </div>
    </div>
    <div class="export-actions">
        <button id="export-csv-btn" class="export-btn">Export CSV</button>
        <button id="export-zip-btn" class="export-btn">Export ZIP</button>
    </div>
</div>
```

**`export.js` minimal surface:**
```javascript
// export.js — initialised once from main.js init()
export function initExportPanel({ getSeriesId, getStateId }) {
    let _scope = "series";
    document.querySelectorAll(".export-scope-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            _scope = btn.dataset.scope;
            document.querySelectorAll(".export-scope-btn").forEach(b =>
                b.classList.toggle("is-active", b === btn)
            );
        });
    });
    document.getElementById("export-csv-btn")?.addEventListener("click", () => {
        const seriesId = getSeriesId();
        if (!seriesId) return;
        const url = `/api/series/${encodeURIComponent(seriesId)}/export/csv`
            + `?scope=${_scope}&state_id=${encodeURIComponent(getStateId() || "")}`;
        triggerDownload(url);
    });
    document.getElementById("export-zip-btn")?.addEventListener("click", () => {
        const seriesId = getSeriesId();
        if (!seriesId) return;
        const url = `/api/series/${encodeURIComponent(seriesId)}/export/zip`
            + `?scope=${_scope}&state_id=${encodeURIComponent(getStateId() || "")}`;
        triggerDownload(url);
    });
}
```

### Anti-Patterns to Avoid

- **Using `window.location.href = url` for ZIP download:** Navigates the page before Content-Disposition kicks in; some browsers show a blank page briefly. Use anchor pattern instead.
- **Building CSV with string concatenation:** Does not handle commas/newlines in `note` or `tags` fields. Always use the `csv` module.
- **Using `level 0` tiles:** Level 0 is a 1×1 pixel tile. Always start level selection from `level 1` or higher. (Already guarded in `series.py` `get_thumbnail()`.)
- **Hardcoding `image_root`:** All tile and DZI paths must use `get_settings().image_root`. (CLAUDE.md constraint.)
- **Not calling `safe_path()` on route params:** Every route using `series_id` must call `safe_path()` for HTTP 400 on traversal. (Established pattern in all existing routes.)
- **RGBA JPEGs:** JPEG format does not support alpha. Always `.convert("RGB")` before `.save(..., format="JPEG")`. PNG tiles (if DZI uses Format="png") may be RGBA.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| CSV quoting and escaping | Custom string join | `csv.writer` stdlib | Fields with commas/newlines/quotes in note text will silently corrupt hand-rolled CSV |
| ZIP creation | Custom binary format | `zipfile.ZipFile` stdlib | ZIP is a complex format with CRC, directory records, and encoding — stdlib handles all of it |
| Image file format parsing | Custom JPEG/PNG parser | `Pillow` | Format detection, colour mode handling, EXIF orientation, partial tile files — Pillow handles all |
| DZI XML parsing | `str.split()` / regex | `xml.etree.ElementTree` stdlib | Already used in `series.py`; DZI XML may include namespace declarations |

**Key insight:** The only non-trivial logic in this phase is the DZI tile selection math and the linked-pair merge algorithm. Everything else is correctly-parameterised calls to stable stdlib functions.

---

## Annotation Data Schema (VERIFIED: codebase)

**Source:** `server/routes/annotations.py` `create_annotation()` + `update_annotation()` — what is written to disk is what export reads.

A record on disk (`annotations.json`) has these exact keys:

```json
{
  "type": "rectangle",
  "state_id": "state03",
  "series_id": "constable-mezzotint",
  "coords": { "x": 1240, "y": 870, "w": 320, "h": 210 },
  "fields": {
    "title": "LA001",
    "note": "Burnishing visible on left edge",
    "tags": ["burnishing", "reworking"]
  },
  "linked_annotation_id": "3fa85f64-...",
  "id": "9b1deb4d-...",
  "created": "2026-05-08T14:23:11.456789+00:00",
  "modified": "2026-05-08T14:23:11.456789+00:00"
}
```

**Critical coord key mapping:**
- Stored as `coords.w` and `coords.h` (single-letter keys) [VERIFIED: main.js `const { x, y, w, h } = record.coords`]
- D-05/D-06 require CSV columns named `width` and `height` (full words)
- The export layer MUST rename: `record["coords"]["w"]` → `width`, `record["coords"]["h"]` → `height`

**Type field values:**
- `"rectangle"` — standard annotation (all v1 annotations are rectangles; ANNOT-01/03 descoped)
- `"point"` — data model preserved for legacy records but not created in v1 UI

**Auto-number title field:**
- Linked pair: both records share the same `LA{NNN}` title (e.g. `LA001`) — assigned at creation time
- Independent: `IA{NNN}` title
- Title lives at `record["fields"]["title"]`; use this as the CSV `annotation_id` column and as the ZIP thumbnail filename

**`annotation_id` vs `id`:**
- `id` is a UUID (v4), assigned server-side — used as the internal key
- `fields.title` is the human-readable identifier (LA001, IA003 etc.) — use this as `annotation_id` in the CSV per D-06 intent; the UUID is the implementation key

---

## Linked Annotation Merging Logic

**Problem (D-07):** Two records form a linked pair when `record_A.linked_annotation_id == record_B.id` AND `record_B.linked_annotation_id == record_A.id`. They must appear as ONE row in the CSV.

**Algorithm (VERIFIED: annotations.py + main.js `_createLinkedAnnotationPair`):**

```python
def _merge_linked_pairs(annotations: list) -> list:
    """
    Returns list of "merged rows" for CSV writing.
    Each element is a dict with the CSV column values.
    Linked pairs are collapsed to one row; orphaned linked records
    (partner missing) are output as individual rows.
    """
    # Build id → record index
    by_id = {a["id"]: a for a in annotations}
    emitted = set()
    rows = []

    for ann in annotations:
        if ann["id"] in emitted:
            continue

        partner_id = ann.get("linked_annotation_id")
        if partner_id and partner_id in by_id:
            partner = by_id[partner_id]
            # Avoid double-processing: always process the pair from the side
            # with the lower "created" timestamp (primary record).
            if ann["created"] <= partner["created"]:
                primary, secondary = ann, partner
            else:
                primary, secondary = partner, ann

            if primary["id"] in emitted:
                continue  # already emitted as secondary in a previous iteration

            rows.append({
                "annotation_id": primary["fields"].get("title", primary["id"]),
                "type": "LA",
                "state_ids": f"{primary['state_id']}, {secondary['state_id']}",
                "linked_to_id": "",      # merged row — no external link reference
                "x": primary["coords"]["x"],
                "y": primary["coords"]["y"],
                "width": primary["coords"]["w"],   # rename w → width
                "height": primary["coords"]["h"],  # rename h → height
                "tags": "; ".join(primary["fields"].get("tags", [])),
                "note": primary["fields"].get("note", ""),
                "created": primary["created"],
                "modified": max(primary["modified"], secondary["modified"]),
            })
            emitted.add(primary["id"])
            emitted.add(secondary["id"])
        else:
            # Independent annotation OR orphaned linked record (partner missing)
            is_linked = bool(partner_id)  # has linked_annotation_id but partner not found
            rows.append({
                "annotation_id": ann["fields"].get("title", ann["id"]),
                "type": "LA" if is_linked else "IA",
                "state_ids": ann["state_id"],
                "linked_to_id": partner_id or "",
                "x": ann["coords"]["x"],
                "y": ann["coords"]["y"],
                "width": ann["coords"]["w"],
                "height": ann["coords"]["h"],
                "tags": "; ".join(ann["fields"].get("tags", [])),
                "note": ann["fields"].get("note", ""),
                "created": ann["created"],
                "modified": ann["modified"],
            })
            emitted.add(ann["id"])

    return rows
```

**Orphaned linked records:** If `linked_annotation_id` is set but the referenced record is absent (deleted partner), output as an individual row with type=LA and `linked_to_id` filled. This is defensive — normal workflow should not produce orphans.

**Primary selection:** "First-created" (lower `created` ISO timestamp string comparison) is the tiebreak rule. ISO timestamps with UTC offset compare correctly as strings since they share the same format.

---

## Common Pitfalls

### Pitfall 1: Wrong DZI Level (using level 0)
**What goes wrong:** Level 0 is a 1×1 pixel tile — it exists in every DZI pyramid but contains no useful image data. Requesting `0_0.jpg` at level 0 returns a 1-pixel file; Pillow opens it successfully but stitching produces a blank canvas.
**Why it happens:** Level numbering is not zero-indexed from "full resolution down" — level 0 is the smallest, `max_level` is the full resolution.
**How to avoid:** Always start level selection at level 1 or higher. The existing `series.py` thumbnail handler uses `max(0, max_level - ceil(log2(...)))` — export thumbnail should use the same floor. [VERIFIED: series.py lines 120-121]
**Warning signs:** Thumbnail output is blank white or 1×1 pixel.

### Pitfall 2: Annotation Coords Outside Image Bounds
**What goes wrong:** Padded crop box `(crop_x0, crop_y0, crop_x1, crop_y1)` can extend outside `[0, full_w] × [0, full_h]` after applying 20% padding to annotations near the image edge.
**Why it happens:** 20% padding on an annotation 50px from the right edge pushes `crop_x1` past `full_w`.
**How to avoid:** Clamp after computing padded box:
  ```python
  crop_x0 = max(0, int(ann_x - pad_x))
  crop_y0 = max(0, int(ann_y - pad_y))
  crop_x1 = min(full_w, int(ann_x + ann_w + pad_x))
  crop_y1 = min(full_h, int(ann_y + ann_h + pad_y))
  ```
**Warning signs:** `OSError: tile cannot extend outside image` from Pillow; or thumbnail cut off at one edge.

### Pitfall 3: JPEG with RGBA Mode
**What goes wrong:** `image.save(out, format="JPEG")` raises `OSError: cannot write mode RGBA as JPEG` if the tile was loaded from a PNG DZI pyramid with an alpha channel.
**Why it happens:** DZI Format can be `"png"` — PNG tiles may be RGBA. JPEG does not support alpha.
**How to avoid:** Always call `.convert("RGB")` before saving if mode is not already RGB:
  ```python
  if cropped.mode != "RGB":
      cropped = cropped.convert("RGB")
  ```
  [VERIFIED: Context7 /python-pillow/pillow — Batch Convert PNG to JPEG example]
**Warning signs:** `OSError: cannot write mode RGBA as JPEG`.

### Pitfall 4: DZI Overlap Double-Counted
**What goes wrong:** Tiles at `(col > 0, row > 0)` have `overlap` extra pixels on the LEFT and TOP edges (shared with the adjacent tile). If pasted without cropping these leading pixels, the canvas shifts each tile right by `overlap` pixels, producing seams or misaligned thumbnails.
**Why it happens:** DZI overlap pixels are included in the tile file but belong visually to the neighbouring tile. They are not "extra" content — they are a repeated edge strip.
**How to avoid:** For non-zero-column tiles, crop `overlap` pixels from the left before pasting. For non-zero-row tiles, crop `overlap` pixels from the top. See Pattern 3 code example above.
**Warning signs:** Visible seam lines or 1–2 pixel shifts at tile boundaries in the thumbnail output.

### Pitfall 5: Large Series ZIP Memory Ceiling
**What goes wrong:** Building all thumbnails in memory before writing the ZIP consumes `N_annotations × thumbnail_size_bytes`. At 400×300 JPEG ≈ 30–60 KB per thumbnail, 200 annotations → ~12 MB — manageable. At 500+ annotations with larger crops it approaches hundreds of MB.
**Why it happens:** `io.BytesIO` holds the full ZIP in RAM before streaming.
**How to avoid for v1:** The researched series have 20–25 states and a realistic annotation count of 50–300 — well within memory budget. Document the ceiling; if a series exceeds ~500 annotations, recommend chunking in a v2 iteration. No action needed for v1. [ASSUMED — annotation count ceiling based on project description; actual count not verified]
**Warning signs:** Server OOM / slow response for very large series.

### Pitfall 6: `state_id` Query Parameter When `scope=series`
**What goes wrong:** When scope is "series", `state_id` query param is empty or absent. Route handler must not raise a validation error on missing `state_id` when scope=series.
**Why it happens:** FastAPI raises 422 Unprocessable Entity for missing required query params.
**How to avoid:** Declare `state_id` with a default empty string: `state_id: str = ""`. When `scope == "series"`, ignore `state_id`. When `scope == "state"`, raise HTTP 422 if `state_id` is empty.
**Warning signs:** Export CSV/ZIP returns 422 when user has "Whole series" selected.

### Pitfall 7: `csv` Module Tags Delimiter
**What goes wrong:** Tags are a list (`["burnishing", "reworking"]`). Writing a Python list directly to a CSV cell produces `['burnishing', 'reworking']` with Python quote characters — not useful in Excel.
**Why it happens:** `csv.writer.writerow()` calls `str()` on non-string values.
**How to avoid:** Join tags with a delimiter before writing: `"; ".join(tags)`. Semicolon is preferred over comma because comma is the column separator.

### Pitfall 8: Thumbnail Filename Collision in ZIP
**What goes wrong:** Two independent annotations could share an auto-number prefix in different states (unlikely but possible if the counter wraps or if data is imported). Two thumbnails with the same `fields.title` would overwrite in the ZIP.
**Why it happens:** `zf.writestr(f"thumbnails/{title}.jpg", ...)` silently overwrites on duplicate paths.
**How to avoid:** Use `{state_id}_{title}.jpg` as the thumbnail filename for independent annotations. For linked pairs (which span two states), use `{title}_linked.jpg`. This guarantees uniqueness.

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| `Pillow.Image.ANTIALIAS` resampling filter | `Pillow.Image.Resampling.LANCZOS` | Pillow 9.1.0 | `ANTIALIAS` removed in Pillow 10.0.0 — use `Resampling.LANCZOS` [VERIFIED: Context7 Pillow docs] |
| `pdfmake` client-side PDF | ZIP archive (v1) | Phase 3 planning | Deferred to v2; do not import pdfmake |
| `response_model=None` for binary routes | `Response` / `StreamingResponse` directly | FastAPI 0.95+ | Standard pattern — already used in project |

**Deprecated/outdated:**
- `Image.ANTIALIAS`: removed Pillow 10.0.0. Use `Image.Resampling.LANCZOS`.
- `@app.on_event("startup")`: deprecated FastAPI pattern (already using `lifespan` in this project — consistent).

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | UTF-8 BOM should NOT be added to CSV output for Excel/Numbers compatibility | Pattern 2 | Some Windows Excel versions require BOM for UTF-8 CSV; if curator uses Windows Excel, BOM may be needed — test before delivery |
| A2 | Annotation count per series will not exceed ~300 for v1 (ZIP memory safe) | Pitfall 5 | If a series has 500+ annotations, ZIP could approach 100–300 MB in RAM; would need streaming thumbnail generation |
| A3 | Anchor download pattern is visually invisible in all target browsers (Chrome, Firefox, Safari) | Pattern 4 | Some browser versions briefly flash a download bar; functionally correct |

---

## Open Questions (RESOLVED)

1. **ZIP thumbnail filename for linked pairs** — RESOLVED
   - What we know: D-09 says `{annotation_id}.jpg` where annotation_id = `fields.title` (e.g. `LA001`)
   - What's unclear: A linked pair produces ONE thumbnail (from primary record); the single file is unambiguous. But if linked pair spans two states, should filename include state? E.g. `LA001_state03.jpg`?
   - Recommendation: Use `{title}.jpg` for linked pairs (one file covers both states). Use `{state_id}_{title}.jpg` for independent annotations to prevent state-level collisions (Pitfall 8). Document in README.txt.
   - **RESOLVED:** Two-format convention adopted as a Pitfall 8 mitigation (deliberate deviation from D-09 literal). Linked pairs: `{title}.jpg` (e.g. `LA001.jpg`). Independent annotations: `{state_id}_{title}.jpg` (e.g. `state03_IA002.jpg`). D-09 literal (`{annotation_id}.jpg` for all) would cause silent overwrite collisions in the ZIP for independent annotations that share a title across states. The README.txt documents both formats.

2. **Scope toggle in comparison mode** — RESOLVED
   - What we know: The "This state / Whole series" toggle (D-04) refers to the left-pane state when in comparison mode
   - What's unclear: Should "This state" export annotations for BOTH states visible in comparison mode, or only the left?
   - Recommendation: "This state" = left-pane state only (simpler; researcher can re-scope for right pane). Clarify in export.js tooltip text.
   - **RESOLVED:** "This state" = left-pane state only. Implemented via `currentLeftStateId` closure in `initExportPanel({ getStateId: () => currentLeftStateId })`. The researcher can switch panes and export again if they need the right-pane state.

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Python 3.11+ | Pillow, FastAPI | ✓ | 3.14.3 | — |
| FastAPI | Export routes | ✓ | 0.136.1 | — |
| Pillow | Thumbnail stitching | ✗ (not in venv) | — | Must install — blocking |
| `zipfile` (stdlib) | ZIP assembly | ✓ | stdlib | — |
| `csv` (stdlib) | CSV generation | ✓ | stdlib | — |
| `io` (stdlib) | BytesIO/StringIO | ✓ | stdlib | — |
| `xml.etree.ElementTree` (stdlib) | DZI parsing | ✓ | stdlib | — |

**Missing dependencies with no fallback:**
- **Pillow** — required for D-01 thumbnail generation; must be added to `requirements.txt` and installed in `.venv` before Wave 0 implementation begins. Command: `.venv/bin/pip install pillow==12.1.0 && echo "pillow==12.1.0" >> requirements.txt`

---

## Validation Architecture

> `nyquist_validation: false` in `.planning/config.json` — this section is SKIPPED.

---

## Security Domain

> CLAUDE.md has no explicit `security_enforcement` key. Treating as enabled.

### Applicable ASVS Categories

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | no | Tool is localhost-only, no auth |
| V3 Session Management | no | No sessions |
| V4 Access Control | no | Single-user local tool |
| V5 Input Validation | yes | `safe_path()` on all `series_id` / `state_id` params; `state_id` query param validated when scope=state |
| V6 Cryptography | no | No secrets in this phase |

### Known Threat Patterns for this Stack

| Pattern | STRIDE | Standard Mitigation |
|---------|--------|---------------------|
| Path traversal via `series_id` / `state_id` | Tampering | `safe_path()` already in `series.py`; MUST be applied in export router — raises HTTP 400 |
| Path traversal via `annotation_id` thumbnail filename | Tampering | `annotation_id` / `title` is used only as a ZIP internal filename (never as a filesystem path in export) — no traversal risk |
| Large ZIP DoS (many large tiles) | Denial of Service | Out of scope for v1 localhost tool; noted in Pitfall 5 |

---

## Sources

### Primary (HIGH confidence)
- `server/routes/annotations.py` — annotation record schema, `_load_annotations()` signature, `_annotations_path()`, `_save_annotations()` [VERIFIED: codebase]
- `server/routes/series.py` — `safe_path()` implementation, DZI XML parsing pattern, tile level math [VERIFIED: codebase]
- `frontend/src/main.js` — `coords.w / coords.h` field names, `_createLinkedAnnotationPair` logic [VERIFIED: codebase]
- `frontend/index.html` — sidebar DOM structure, CSS load order [VERIFIED: codebase]
- Context7 `/python-pillow/pillow` — `Image.open`, `crop`, `paste`, `resize`, `thumbnail`, `convert`, `save`, `new`, RGBA→RGB pattern [VERIFIED: Context7]
- Context7 `/fastapi/fastapi` — `StreamingResponse`, `FileResponse`, `Response` constructor params [VERIFIED: Context7]

### Secondary (MEDIUM confidence)
- Python stdlib `zipfile`, `csv`, `io`, `xml.etree.ElementTree` — stable since Python 3.2; behaviour verified against Python 3.14.3 interpreter [VERIFIED: stdlib import test]
- DZI tile overlap geometry — cross-referenced `series.py` existing thumbnail handler + OpenSeadragon DZI spec [VERIFIED: codebase cross-reference]

### Tertiary (LOW confidence)
- Excel/Numbers UTF-8 BOM behaviour — training knowledge; not tested against current Excel/Numbers versions [ASSUMED — flagged as A1]

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — Pillow API verified via Context7; FastAPI patterns verified via Context7; stdlib is stable
- Architecture: HIGH — all integration points verified against live codebase (routes, HTML, CSS, JS modules)
- Annotation schema: HIGH — read directly from source `annotations.py`; coord key names verified in `main.js` / `overlay.js`
- Tile stitching math: HIGH — derived from DZI spec + existing `series.py` implementation; overlap formula is standard
- Pitfalls: HIGH for Pillow-specific (RGBA, level 0, ANTIALIAS); MEDIUM for memory ceiling (annotation count unverified)

**Research date:** 2026-05-08
**Valid until:** 2026-06-08 (Pillow 12.x is stable; FastAPI 0.13x is stable; DZI spec is frozen)

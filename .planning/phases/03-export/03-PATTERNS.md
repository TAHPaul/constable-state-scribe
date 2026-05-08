# Phase 3: Export - Pattern Map

**Mapped:** 2026-05-08
**Files analyzed:** 5 (3 new, 2 modified)
**Analogs found:** 5 / 5

---

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `server/routes/export.py` | route/service | request-response (binary streaming) | `server/routes/annotations.py` + `server/routes/series.py` | role-match (composite) |
| `server/main.py` | config | — | `server/main.py` itself (modify) | exact (self) |
| `frontend/src/export.js` | module/controller | request-response (download trigger) | `frontend/src/annotations/sidebar.js` + `frontend/src/api/client.js` | role-match |
| `frontend/src/styles/export.css` | styles | — | `frontend/src/styles/sidebar.css` + `frontend/src/styles/annotation.css` | role-match |
| `frontend/index.html` | config/layout | — | `frontend/index.html` itself (modify) | exact (self) |

---

## Pattern Assignments

### `server/routes/export.py` (route, request-response / binary streaming)

**Primary analog:** `server/routes/annotations.py`
**Secondary analog:** `server/routes/series.py`

**Imports pattern** — from `server/routes/annotations.py` lines 1-14 and `server/routes/series.py` lines 1-9:

```python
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
```

**Router declaration pattern** — from `server/routes/annotations.py` line 31 and `server/routes/series.py` line 11:

```python
router = APIRouter(prefix="/api")
```

Both existing route modules use this identical one-liner. Export router copies it exactly.

**safe_path guard pattern** — from `server/routes/series.py` lines 14-21 and its usage at lines 38-43:

```python
def safe_path(root: Path, *parts: str) -> Path:
    """Resolve path and assert it stays within root. Raises HTTP 400 if not."""
    target = (root / Path(*parts)).resolve()
    if not target.is_relative_to(root.resolve()):
        raise HTTPException(status_code=400, detail="Invalid path")
    return target

# Usage pattern in every route that accepts a series_id param:
settings = get_settings()
series_dir = safe_path(settings.image_root, series_id)
if not series_dir.is_dir():
    raise HTTPException(status_code=404, detail=f"Series not found: {series_id}")
```

Apply this guard as the FIRST action in both export route handlers before any file I/O.

**_load_annotations reuse pattern** — from `server/routes/annotations.py` lines 47-55:

```python
def _load_annotations(series_id: str) -> list:
    """Load annotations list from disk. Returns [] when no file exists."""
    path = _annotations_path(series_id)
    if not path.exists():
        return []
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError) as e:
        raise HTTPException(status_code=500, detail=f"Cannot read annotations.json: {e}")
```

Import and call directly — do not copy or re-implement. The export router's two handlers both start with `annotations = _load_annotations(series_id)`.

**DZI XML parsing pattern** — from `server/routes/series.py` lines 94-116 (the existing `get_thumbnail` handler):

```python
try:
    tree = ET.parse(dzi_path)
except ET.ParseError as exc:
    raise HTTPException(status_code=500, detail=f"Malformed DZI XML: {exc}") from exc
root_elem = tree.getroot()
ns = {"dz": "http://schemas.microsoft.com/deepzoom/2008"}
size = root_elem.find("dz:Size", ns)
if size is None:
    size = root_elem.find("Size")      # namespace-less fallback
if size is None:
    raise HTTPException(status_code=500, detail="Cannot parse DZI dimensions")

width  = int(size.get("Width"))
height = int(size.get("Height"))
tile_size = int(root_elem.get("TileSize", 256))
raw_fmt = root_elem.get("Format", "jpg")
fmt = raw_fmt if raw_fmt in ("jpg", "jpeg", "png") else "jpg"
img_name = dzi_path.stem
```

Copy this block verbatim into `_build_thumbnail()`. The namespace handling (`ns` dict + fallback `find("Size")`) is required — the real HIROX DZI files may or may not include the namespace prefix.

**Level computation pattern** — from `server/routes/series.py` lines 120-121:

```python
max_level = math.ceil(math.log2(max(width, height)))
thumb_level = max(0, max_level - math.ceil(math.log2(max(width, height) / tile_size)))
```

The existing thumbnail endpoint computes `max_level` the same way. For the annotation thumbnail, use `max_level` as the base and iterate down from it to find the first level where the padded crop exceeds target output dimensions (see RESEARCH.md Pattern 3 for the full level-selection loop).

**get_settings() usage pattern** — from `server/routes/series.py` lines 36-38:

```python
settings = get_settings()
series_dir = safe_path(settings.image_root, series_id)
```

Never hardcode `image_root`. All tile and DZI path construction derives from `get_settings().image_root` (CLAUDE.md constraint).

**Route handler structure for CSV** — copy `Response` pattern (no streaming needed for text):

```python
@router.get("/series/{series_id}/export/csv")
async def export_csv(series_id: str, scope: str = "series", state_id: str = ""):
    settings = get_settings()
    safe_path(settings.image_root, series_id)   # HTTP 400 on traversal
    annotations = _load_annotations(series_id)
    # ... filter by scope, build CSV ...
    date_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    filename = f"{series_id}_{date_str}.csv"
    return Response(
        content=csv_text,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
```

**Route handler structure for ZIP** — `StreamingResponse` with in-memory `zipfile`:

```python
@router.get("/series/{series_id}/export/zip")
async def export_zip(series_id: str, scope: str = "series", state_id: str = ""):
    settings = get_settings()
    safe_path(settings.image_root, series_id)   # HTTP 400 on traversal
    annotations = _load_annotations(series_id)
    # ... filter by scope, build thumbnails, build CSV ...
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("annotations.csv", csv_text)
        for ann in filtered:
            jpeg_bytes = _build_thumbnail(settings.image_root, series_id, ann["state_id"], ann["coords"])
            if jpeg_bytes:
                zf.writestr(f"thumbnails/{thumbnail_filename(ann)}.jpg", jpeg_bytes)
        zf.writestr("README.txt", readme_text)
    buf.seek(0)
    date_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    filename = f"{series_id}_{date_str}.zip"
    return StreamingResponse(
        content=iter([buf.read()]),
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
```

**Error handling pattern** — from `server/routes/annotations.py` lines 52-55 and `server/routes/series.py` lines 95-100:

```python
# File read errors: wrap with try/except (OSError) and raise HTTPException
try:
    return json.loads(path.read_text(encoding="utf-8"))
except (json.JSONDecodeError, OSError) as e:
    raise HTTPException(status_code=500, detail=f"Cannot read annotations.json: {e}")

# XML parse errors: ET.ParseError → 500
try:
    tree = ET.parse(dzi_path)
except ET.ParseError as exc:
    raise HTTPException(status_code=500, detail=f"Malformed DZI XML: {exc}") from exc
```

For `_build_thumbnail`, return `None` (not an exception) when tile files are missing — the ZIP builder skips thumbnails that return `None` rather than aborting the whole archive.

**Annotation data field access** — VERIFIED field names from `server/routes/annotations.py` and `frontend/src/main.js` line 172:

```python
# Coord keys are single-letter: w and h (NOT width/height)
# Verified: frontend/src/main.js line 172 uses `const { x, y, w, h } = record.coords`
ann["coords"]["x"]   # image-pixel x
ann["coords"]["y"]   # image-pixel y
ann["coords"]["w"]   # image-pixel width  — RENAME to "width" in CSV
ann["coords"]["h"]   # image-pixel height — RENAME to "height" in CSV

ann["fields"]["title"]   # human-readable ID: LA001, IA003 etc.
ann["fields"]["note"]
ann["fields"]["tags"]    # list[str] — join with "; " for CSV cell
ann["state_id"]
ann["id"]                # UUID — internal key; NOT used as annotation_id in CSV
ann["linked_annotation_id"]  # UUID of partner, or None
ann["created"]
ann["modified"]
```

**state_id query param safety** — declare with default empty string to avoid FastAPI 422 on missing param:

```python
async def export_csv(series_id: str, scope: str = "series", state_id: str = ""):
    if scope == "state" and not state_id:
        raise HTTPException(status_code=422, detail="state_id required when scope=state")
```

---

### `server/main.py` (config — router registration)

**Self-modification. Analog: `server/main.py` lines 6-33.**

**Existing import line to modify** (line 6):

```python
# BEFORE:
from server.routes import series, project as project_routes, annotations as annotation_routes

# AFTER (add export_routes):
from server.routes import series, project as project_routes, annotations as annotation_routes, export as export_routes
```

**Existing include_router block to extend** (lines 31-33):

```python
# BEFORE:
app.include_router(series.router)
app.include_router(project_routes.router)
app.include_router(annotation_routes.router)   # must precede app.mount calls

# AFTER (add export router in same block, before app.mount):
app.include_router(series.router)
app.include_router(project_routes.router)
app.include_router(annotation_routes.router)
app.include_router(export_routes.router)        # must precede app.mount calls
```

The comment on line 29 ("API routers MUST be registered before StaticFiles mounts") is the critical constraint. The export router follows the same pattern as all three existing routers.

---

### `frontend/src/export.js` (module, request-response / download trigger)

**Primary analog:** `frontend/src/annotations/sidebar.js` (module export pattern, DOM wiring)
**Secondary analog:** `frontend/src/api/client.js` (URL construction, `encodeURIComponent`)

**Module structure pattern** — from `frontend/src/annotations/sidebar.js` lines 1-9:

```javascript
// frontend/src/export.js
// Export panel module — scope toggle and download trigger.
// Initialised once from main.js init().

export function initExportPanel({ getSeriesId, getStateId }) {
    // ... wires DOM elements queried from the static HTML in index.html
}
```

Single named export function, no default export. Matches the pattern used by `sidebar.js` (`renderSidebarList`), `form.js` (`initForm`), `overlay.js` (`initOverlay`).

**URL construction pattern** — from `frontend/src/api/client.js` lines 19-22:

```javascript
// Always encodeURIComponent on path segments that come from user data
const r = await fetch(`/api/series/${encodeURIComponent(seriesId)}/states`);
```

Export URLs follow the same pattern:

```javascript
const url = `/api/series/${encodeURIComponent(seriesId)}/export/csv`
    + `?scope=${_scope}&state_id=${encodeURIComponent(getStateId() || "")}`;
```

**DOM event binding pattern** — from `frontend/src/annotations/sidebar.js` lines 58-60 and `frontend/src/main.js` lines 636-643:

```javascript
// Pattern: querySelector once, addEventListener, guard null with optional chaining
document.getElementById("export-csv-btn")?.addEventListener("click", () => {
    const seriesId = getSeriesId();
    if (!seriesId) return;   // guard: no series loaded
    triggerDownload(url);
});

// Toggle group pattern — from main.js lines 636-643:
document.querySelectorAll(".annot-tool-btn").forEach(btn => {
    btn.addEventListener("click", () => {
        // deactivate all, then activate clicked
        document.querySelectorAll(".annot-tool-btn").forEach(b => {
            b.setAttribute("aria-pressed", "false");
        });
        btn.setAttribute("aria-pressed", "true");
    });
});
```

The scope toggle uses `classList.toggle("is-active", b === btn)` (same pattern as `is-active` class toggling in `series/filmstrip.js`).

**Download trigger pattern** — no existing analog in codebase (synthetic anchor approach is new for Phase 3):

```javascript
// No fetch/blob needed — server sets Content-Disposition: attachment
function triggerDownload(url) {
    const a = document.createElement("a");
    a.href = url;
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
}
```

**main.js init wiring pattern** — from `frontend/src/main.js` lines 533-552 (how `initForm`, `initOverlay` are called from `init()`):

```javascript
// From main.js init(): modules are imported at top, called inside init()
import { initExportPanel } from "./export.js";

// Inside async function init():
initExportPanel({
    getSeriesId: () => currentSeriesId,
    getStateId:  () => currentLeftStateId,
});
```

The callbacks `getSeriesId` / `getStateId` are closures over module-level variables `currentSeriesId` and `currentLeftStateId` — the same pattern used for `updateFormContext(currentSeriesId, state.id)` at lines 526-527.

**Error handling pattern** — from `frontend/src/main.js` lines 601-631 and `frontend/src/api/client.js` lines 10-11:

```javascript
// API errors: client.js throws on non-2xx; callers catch in try/catch
try {
    await someApiCall();
} catch (err) {
    console.error("[main] descriptive context:", err);
}

// For download trigger: no try/catch needed — anchor click does not throw;
// the browser handles the HTTP error response (shows nothing or a download failure)
// which is acceptable for a localhost tool with no auth.
```

---

### `frontend/src/styles/export.css` (styles)

**Primary analog:** `frontend/src/styles/sidebar.css` (sidebar section patterns)
**Secondary analog:** `frontend/src/styles/annotation.css` (button patterns)

**CSS file header comment pattern** — from `frontend/src/styles/sidebar.css` line 1 and `frontend/src/styles/annotation.css` line 1:

```css
/* export.css — export panel: scope toggle and download buttons */
```

**Design token usage** — all colors and spacing from `frontend/src/styles/tokens.css`. Tokens to use for the export panel:

```css
/* Spacing */
var(--space-xs)   /* 4px  — gap between toggle buttons */
var(--space-sm)   /* 8px  — padding inside buttons, section padding */
var(--space-md)   /* 16px — section top margin */

/* Colors */
var(--color-surface)          /* panel background */
var(--color-surface-raised)   /* button background (inactive) */
var(--color-border)           /* button border, section top border */
var(--color-border-subtle)    /* separator lines */
var(--color-text-primary)     /* button text */
var(--color-text-secondary)   /* label text */
var(--color-accent)           /* active toggle border + background tint */
var(--color-accent-tint)      /* rgba(200,154,58,0.12) — active toggle fill */
var(--color-accent-text)      /* active toggle text color */
```

**Button pattern for export actions** — from `frontend/src/styles/annotation.css` lines 285-295 (cancel button as baseline):

```css
/* Export action buttons — same size/shape as .annot-cancel-btn */
.export-btn {
  background: var(--color-surface-raised);
  color: var(--color-text-primary);
  border: 1px solid var(--color-border);
  border-radius: 3px;
  padding: 8px 12px;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}

.export-btn:hover {
  background: var(--color-border);
}
```

**Active toggle button pattern** — from `frontend/src/styles/annotation.css` lines 26-30 (`annot-tool-btn[aria-pressed="true"]`):

```css
.export-scope-btn.is-active {
  background: var(--color-accent-tint);
  border-color: var(--color-accent);
  color: var(--color-accent-text);
}
```

**Section separator pattern** — from `frontend/src/styles/sidebar.css` lines 157-169 (`.sidebar-section-header`):

```css
/* Export panel top border separates it from annotation form above */
.export-panel {
  border-top: 2px solid var(--color-border);
  padding: var(--space-sm);
  flex-shrink: 0;
}
```

The sidebar's `.sidebar-list` uses `flex: 1 1 0` and the sidebar is a flex column, so `flex-shrink: 0` on `.export-panel` prevents the export section from being squeezed out when the annotation list is long.

**Label text pattern** — from `frontend/src/styles/annotation.css` lines 122-126 (`.annot-field-label`):

```css
.export-scope-label {
  display: block;
  font-size: 12px;
  font-weight: 500;
  color: var(--color-text-secondary);
  margin-bottom: var(--space-xs);
}
```

---

### `frontend/index.html` (layout — export panel injection)

**Self-modification. Analog: `frontend/index.html` lines 55-82 (existing sidebar DOM).**

**CSS link insertion point** — after line 16 (`comparison.css` link), before the Annotorious CSS link:

```html
<!-- Before: -->
<link rel="stylesheet" href="/src/styles/comparison.css">
<!-- Annotorious CSS ... -->

<!-- After: -->
<link rel="stylesheet" href="/src/styles/comparison.css">
<link rel="stylesheet" href="/src/styles/export.css">
<!-- Annotorious CSS ... -->
```

**Export panel HTML insertion point** — inside `<aside id="sidebar">`, after the closing `</div>` of `#annotation-form` (line 81), before `</aside>` (line 82):

```html
<!-- EXISTING (lines 62-82): -->
<div id="annotation-form" class="annotation-form" ...>
  ...
</div>
<!-- INSERT EXPORT PANEL HERE -->
</aside>

<!-- WHAT TO INSERT: -->
<div id="export-panel" class="export-panel">
    <div class="export-scope-row">
        <span class="export-scope-label">Export scope:</span>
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

**Script tag pattern** — from `frontend/index.html` line 91:

```html
<!-- Only one ES module entry point (main.js). No additional script tag needed for export.js.
     export.js is imported inside main.js using ES module import syntax. -->
<script type="module" src="/src/main.js"></script>
```

Do not add a second `<script type="module">` tag. `export.js` is a named-export module imported by `main.js` — the existing single entry point handles it.

---

## Shared Patterns

### safe_path() on Every Route
**Source:** `server/routes/series.py` lines 14-21
**Apply to:** Both handlers in `server/routes/export.py`

```python
def safe_path(root: Path, *parts: str) -> Path:
    target = (root / Path(*parts)).resolve()
    if not target.is_relative_to(root.resolve()):
        raise HTTPException(status_code=400, detail="Invalid path")
    return target
```

Import from `server.routes.series` — do not copy the function into export.py.

### get_settings() for image_root
**Source:** `server/config.py` lines 12-17
**Apply to:** `server/routes/export.py` — all tile and DZI file path construction

```python
from server.config import get_settings
settings = get_settings()
state_dir = safe_path(settings.image_root, series_id, state_id)
```

### DZI XML Parse + ET Namespace Fallback
**Source:** `server/routes/series.py` lines 94-116
**Apply to:** `_build_thumbnail()` in `server/routes/export.py`

Exact copy of the namespace dict + `size = root_elem.find("dz:Size", ns)` with `find("Size")` fallback. Real HIROX DZI files may use either form.

### encodeURIComponent on URL Path Segments
**Source:** `frontend/src/api/client.js` lines 20-21
**Apply to:** `frontend/src/export.js` — both CSV and ZIP URL construction

### Design Token Variables (no hardcoded colors)
**Source:** `frontend/src/styles/tokens.css`
**Apply to:** `frontend/src/styles/export.css` — all color and spacing declarations use `var(--*)` tokens

### Optional Chaining on DOM Queries
**Source:** `frontend/src/main.js` lines 746, 775 (`?.addEventListener`)
**Apply to:** `frontend/src/export.js` — all `document.getElementById(...)?. addEventListener(...)` calls

```javascript
document.getElementById("export-csv-btn")?.addEventListener("click", handler);
```

Prevents silent failure if the panel HTML is absent.

---

## No Analog Found

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| *(none)* | — | — | All Phase 3 files have close analogs in the codebase |

**Note on `_build_thumbnail`:** The DZI tile stitching function (Pillow multi-tile composite) has no existing analog in the codebase — `series.py` only loads a single `0_0` tile at a low level. The full tile-stitching algorithm must follow RESEARCH.md Pattern 3 directly, not a codebase analog. The DZI parsing and `math.ceil(math.log2(...))` patterns ARE reused from `series.py`.

**Note on `_merge_linked_pairs`:** The linked-pair merging algorithm for CSV has no codebase analog. Follow RESEARCH.md "Linked Annotation Merging Logic" section exactly. The data model (which fields to read, how `linked_annotation_id` relates to `id`) is verified from `server/routes/annotations.py`.

---

## Metadata

**Analog search scope:** `server/routes/`, `server/`, `frontend/src/`, `frontend/`
**Files read:** 12 source files
**Pattern extraction date:** 2026-05-08

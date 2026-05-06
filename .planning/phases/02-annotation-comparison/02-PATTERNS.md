# Phase 2: Annotation and Comparison - Pattern Map

**Mapped:** 2026-05-06
**Files analyzed:** 9 new/modified files
**Analogs found:** 9 / 9

---

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|-------------------|------|-----------|----------------|---------------|
| `server/routes/annotations.py` | service (route handler) | CRUD | `server/routes/project.py` | exact |
| `server/main.py` | config (registration) | request-response | `server/main.py` (existing) | exact |
| `frontend/src/api/client.js` | service (API client) | request-response | `frontend/src/api/client.js` (extend) | exact |
| `frontend/src/annotations/store.js` | service (state) | CRUD | `frontend/src/main.js` (module-level state pattern) | role-match |
| `frontend/src/annotations/overlay.js` | component (Annotorious init) | event-driven | `frontend/src/viewer/single.js` (viewer handler pattern) | role-match |
| `frontend/src/viewer/sync.js` | utility (viewport sync) | event-driven | `frontend/src/viewer/single.js` (OSD handler pattern) | role-match |
| `frontend/src/annotations/sidebar.js` | component (list rendering) | request-response | `frontend/src/series/filmstrip.js` | role-match |
| `frontend/src/annotations/undo.js` | utility (command stack) | CRUD | none — standard command pattern | new |
| `frontend/index.html` | config (structure) | — | `frontend/index.html` (modify) | exact |
| `frontend/src/main.js` | controller (app wiring) | request-response | `frontend/src/main.js` (extend) | exact |

---

## Pattern Assignments

### `server/routes/annotations.py` (service/route, CRUD)

**Analog:** `server/routes/project.py` (lines 1–36)

**Imports pattern** (project.py lines 1–7):
```python
import json
import os

from fastapi import APIRouter, HTTPException
from server.config import get_settings
```

**Route registration pattern** (project.py lines 8, 11, 23):
```python
router = APIRouter(prefix="/api")

@router.get("/project-json")
async def get_project_json():
    ...

@router.put("/project-json")
async def update_project_json(payload: dict):
    ...
```

**Atomic write pattern — MUST copy exactly** (project.py lines 27–35):
```python
@router.put("/project-json")
async def update_project_json(payload: dict):
    settings = get_settings()
    target = settings.image_root / "project.json"
    tmp = target.with_suffix(".tmp")
    # Atomic write: write to .tmp first, then rename (POSIX atomic)
    # Never open(path, "w").write(...) — partial writes corrupt project.json (CLAUDE.md constraint)
    try:
        tmp.write_text(json.dumps(payload, indent=2), encoding="utf-8")
        os.replace(tmp, target)
    except OSError as e:
        raise HTTPException(status_code=500, detail=f"Failed to write project.json: {e}")
    return {"ok": True}
```

**Safe path pattern — reuse from series.py** (series.py lines 14–21):
```python
def safe_path(root: Path, *parts: str) -> Path:
    """Resolve path and assert it stays within root. Raises HTTP 400 if not."""
    target = (root / Path(*parts)).resolve()
    # is_relative_to() avoids the str.startswith() prefix-collision bug where
    # /data/images-extra would pass a startswith("/data/images") check.
    if not target.is_relative_to(root.resolve()):
        raise HTTPException(status_code=400, detail="Invalid path")
    return target
```

**Key pattern for annotations.py:**
- Annotation routes follow same structure as project.py: router prefix, async handlers, atomic writes to `.json.tmp` → `os.replace()`
- Use `safe_path(settings.image_root, series_id)` to validate series directory (import from series.py)
- GET returns list of annotations; POST/PUT/DELETE follow standard CRUD patterns with timestamp management
- Error handling: raise `HTTPException` with status codes (404 for not found, 500 for write errors, 400 for invalid paths)

---

### `server/main.py` (config, registration)

**Analog:** `server/main.py` (lines 1–42, existing file to modify)

**Router registration pattern** (main.py lines 29–32):
```python
# API routers MUST be registered before StaticFiles mounts.
# The "/" mount with html=True intercepts everything — including /api/* — if registered first.
app.include_router(series.router)
app.include_router(project_routes.router)
```

**Modification point:** Add import and router registration for annotations:
```python
from server.routes import series, project as project_routes, annotations as annotation_routes

# ... after existing include_router calls:
app.include_router(annotation_routes.router)
```

**Critical constraint:** The annotation router MUST be included BEFORE `app.mount("/")`. The comment on line 29–30 explains why.

---

### `frontend/src/api/client.js` (service, request-response)

**Analog:** `frontend/src/api/client.js` (lines 1–60, existing file to extend)

**Fetch pattern — MUST copy exactly** (client.js lines 9–13):
```javascript
export async function getSeries() {
    const r = await fetch("/api/series");
    if (!r.ok) throw new Error(`GET /api/series → ${r.status}`);
    return r.json();
}
```

**Error handling pattern (client.js lines 40–48):**
```javascript
export async function putProjectJson(payload) {
    const r = await fetch("/api/project-json", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
    });
    if (!r.ok) throw new Error(`PUT /api/project-json → ${r.status}`);
    return r.json();
}
```

**New functions to add to client.js:** Four annotation endpoints following the same pattern:
- `getAnnotations(seriesId)` → GET `/api/series/{seriesId}/annotations`
- `postAnnotation(seriesId, annotation)` → POST `/api/series/{seriesId}/annotations`
- `putAnnotation(seriesId, annotationId, annotation)` → PUT `/api/series/{seriesId}/annotations/{annotationId}`
- `deleteAnnotation(seriesId, annotationId)` → DELETE `/api/series/{seriesId}/annotations/{annotationId}`

All follow the pattern: fetch with appropriate method, check `!r.ok` and throw, return `r.json()`.

---

### `frontend/src/annotations/store.js` (service/state, CRUD)

**Analog:** `frontend/src/main.js` (lines 14–17, module-level state pattern)

**Module-level state pattern** (main.js lines 14–17):
```javascript
// Module-level state
let viewer = null;
let currentStates = [];
let currentSeriesId = null;
```

**Store pattern for annotations.js:**
- Maintain in-memory annotation list: `let annotations = [];`
- Export `loadAnnotations(seriesId)` → calls `getAnnotations(seriesId)`, stores in memory, returns array
- Export `getAnnotationById(id)` → finds annotation by ID in memory
- Export `updateAnnotations(updates)` → merges updates into memory store
- Export `clearAnnotations()` → empties the store on series/state change

No persistence layer in this module — the API client handles all fetch/write operations. Store is a thin in-memory cache + undo stack integration point.

---

### `frontend/src/annotations/overlay.js` (component, event-driven)

**Analog:** `frontend/src/viewer/single.js` (lines 79–104, createViewer + event handler pattern)

**OSD handler pattern — MUST copy exactly** (single.js lines 95–101):
```javascript
viewer.addHandler("open-failed", (event) => {
    console.error("[OSD] open-failed:", event.message);
});

viewer.addHandler("open", () => {
    runCoordinateValidation(viewer);
});
```

**Named handler pattern for cleanup** (single.js lines 129–136):
```javascript
viewer.addHandler("open", function restoreViewport() {
    viewer.removeHandler("open", restoreViewport);
    // ... handler body
});
```

**Annotorious initialization pattern** (from RESEARCH.md Pattern 1):
```javascript
const { createOSDAnnotator } = window.AnnotoriousOSD;
const anno = createOSDAnnotator(viewer, {
    drawingEnabled: false,
    theme: 'dark',
});
```

**Annotorious event wiring pattern** (RESEARCH.md Pattern 2):
```javascript
anno.on('createAnnotation', (annotatoriousAnnot) => {
    // Extract geometry
    const { x, y, w, h } = annotatoriousAnnot.target.selector.geometry;
    // Remove temporary Annotorious annotation
    anno.removeAnnotation(annotatoriousAnnot.id);
    // Build our record and POST
});
```

**Key patterns:**
- Annotorious is initialized AFTER viewer.open() event fires
- All geometry coordinates from Annotorious are already in image pixel space (no conversion needed)
- Use named handler functions to prevent handler accumulation across state switches
- Remove handlers explicitly: `viewer.removeHandler(eventName, namedFunction)`

---

### `frontend/src/viewer/sync.js` (utility, event-driven)

**Analog:** `frontend/src/viewer/single.js` (lines 95–104, OSD event handler pattern)

**Viewport sync flag-guard pattern** (from RESEARCH.md Pattern 5):
```javascript
let isSyncing = false;

function syncLeftToRight() {
    if (isSyncing) return;
    isSyncing = true;
    const center = viewerLeft.viewport.getCenter(true);
    const zoom = viewerLeft.viewport.getZoom(true);
    viewerRight.viewport.panTo(center, true);   // immediately=true
    viewerRight.viewport.zoomTo(zoom, null, true);
    isSyncing = false;
}

viewerLeft.addHandler('update-viewport', syncLeftToRight);
```

**Critical constraint:** Both `panTo()` and `zoomTo()` MUST use `immediately=true` (third argument) to prevent animation events from re-triggering the sync loop.

**Named handler pattern for cleanup** (same as overlay.js):
```javascript
function syncLeftToRight() { ... }
function syncRightToLeft() { ... }

viewerLeft.addHandler('update-viewport', syncLeftToRight);
viewerRight.addHandler('update-viewport', syncRightToLeft);

// Return cleanup function for comparison mode exit:
return () => {
    viewerLeft.removeHandler('update-viewport', syncLeftToRight);
    viewerRight.removeHandler('update-viewport', syncRightToLeft);
};
```

---

### `frontend/src/annotations/sidebar.js` (component, request-response)

**Analog:** `frontend/src/series/filmstrip.js` (list rendering pattern)

**Note:** Since filmstrip.js is not included in the reads above, the sidebar pattern is extrapolated from the architecture:
- `renderSidebarList(annotations)` — builds DOM list from annotation array
- `updateSidebarItem(annotationId, data)` — updates a single sidebar item
- `highlightSidebarItem(annotationId)` — adds active class to item
- Click handler: `sidebar item click → jumpToAnnotation(viewer, annotation)`

The sidebar list rendering follows the same event-driven pattern as filmstrip (render on state load, update on annotation changes).

---

### `frontend/src/annotations/undo.js` (utility, CRUD)

**No direct analog — standard command pattern from RESEARCH.md Pattern 7:**

```javascript
const undoStack = [];
const redoStack = [];

function execute(command) {
    command.apply();
    undoStack.push(command);
    redoStack.length = 0;  // any new action clears redo
}

document.addEventListener('keydown', (e) => {
    const isMac = navigator.platform.toUpperCase().includes('MAC');
    const mod = isMac ? e.metaKey : e.ctrlKey;
    if (mod && e.key === 'z' && !e.shiftKey) {
        e.preventDefault();
        if (undoStack.length > 0) {
            const cmd = undoStack.pop();
            cmd.reverse();
            redoStack.push(cmd);
        }
    }
});
```

**Command types (from RESEARCH.md):**
- `PlaceAnnotation` — apply: POST + addAnnotation; reverse: DELETE + removeAnnotation
- `EditAnnotation` — apply: PUT with new fields; reverse: PUT with old fields
- `DeleteAnnotation` — apply: DELETE + removeAnnotation; reverse: POST + addAnnotation
- `BreakLink` — apply: PUT (null link) + DELETE partner; reverse: POST partner + PUT (restore link)

Each command has `.apply()` and `.reverse()` methods.

---

### `frontend/index.html` (config, structure)

**Analog:** `frontend/index.html` (lines 1–44, existing file to modify)

**Script loading order — CRITICAL** (index.html lines 15–17, to be extended):
```html
<!-- OSD must be a classic script (sets window.OpenSeadragon global) BEFORE main.js runs -->
<script src="/vendor/openseadragon.min.js"></script>
```

**Phase 2 additions after line 16 (before main.js):**
```html
<!-- Annotorious CSS -->
<link rel="stylesheet" href="/vendor/annotorious-openseadragon.css">

<!-- Annotorious JS (sets window.AnnotoriousOSD global) -->
<script src="/vendor/annotorious-openseadragon.js"></script>
```

**CSS file imports — add to lines 8–13** (after existing CSS imports):
```html
<link rel="stylesheet" href="/src/styles/annotation.css">
<link rel="stylesheet" href="/src/styles/sidebar.css">
<link rel="stylesheet" href="/src/styles/comparison.css">
```

**HTML structure modifications** (viewer-pane restructure from UI-SPEC):
- Wrap existing `<div id="viewer-pane" ...>` in a `<div id="viewer-area">` + `<div id="viewer-split">`
- Add `<aside id="sidebar">...</aside>` after the split
- The right pane and divider are injected by JS on comparison mode toggle

Current structure (lines 29–34):
```html
<div id="viewer-pane" class="viewer-pane viewer-pane--left">
  <button id="reset-btn">...</button>
  <div id="osd-viewer"></div>
</div>
```

Becomes (in Phase 2):
```html
<div id="viewer-area">
  <div id="viewer-split">
    <div id="viewer-pane" class="viewer-pane viewer-pane--left">
      <button id="reset-btn">...</button>
      <div id="osd-viewer"></div>
    </div>
    <!-- comparison mode JS inserts: <div class="viewer-divider"></div> -->
    <!-- comparison mode JS inserts: <div id="viewer-pane-right" ...> ... </div> -->
  </div>
  <aside id="sidebar">
    <!-- sidebar content rendered by sidebar.js -->
  </aside>
</div>
```

---

### `frontend/src/main.js` (controller, request-response)

**Analog:** `frontend/src/main.js` (lines 1–121, existing file to extend)

**Module-level state pattern** (main.js lines 14–17):
```javascript
// Module-level state
let viewer = null;
let currentStates = [];
let currentSeriesId = null;
```

**Phase 2 extensions to module-level state:**
```javascript
let viewer = null;
let viewerRight = null;          // NEW
let currentStates = [];
let currentSeriesId = null;
let currentLeftStateId = null;   // NEW
let currentRightStateId = null;  // NEW
let isComparisonMode = false;    // NEW
let viewportSyncCleanup = null;  // NEW (for removing handlers on comparison exit)
```

**Initialization pattern** (main.js lines 49–118):
- Hook Annotorious init on viewer.open() event (after single.js coordinate validation)
- Wire annotation sidebar rendering (call `renderSidebarList(annotations)` after annotation load)
- Wire compare button click handler to toggle comparison mode
- Wire filmstrip Ctrl/Cmd+click to load right pane

**Compare button toggle logic:**
```javascript
const compareBtn = document.getElementById("compare-btn");
if (compareBtn) {
    compareBtn.addEventListener("click", () => {
        isComparisonMode = !isComparisonMode;
        if (isComparisonMode) {
            // Create right viewer, inject divider
            viewerRight = createViewer("osd-viewer-right", null);
            // Wire viewport sync with cleanup function
            viewportSyncCleanup = wireViewportSync(viewer, viewerRight);
        } else {
            // Remove right viewer, divider
            if (viewportSyncCleanup) viewportSyncCleanup();
            // Cleanup code to remove DOM elements
        }
    });
}
```

**Filmstrip click handler modification** (main.js lines 33–38):
- Single click → load left pane (existing)
- Ctrl/Cmd+click → load right pane (NEW, only in comparison mode)

---

## Shared Patterns

### Atomic JSON Persistence
**Source:** `server/routes/project.py` (lines 27–35)
**Apply to:** All annotation routes
```python
tmp = target.with_suffix(".tmp")
try:
    tmp.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    os.replace(tmp, target)
except OSError as e:
    raise HTTPException(status_code=500, detail=f"Failed to write annotations.json: {e}")
```
**Why:** Prevents partial-write corruption. `os.replace()` is POSIX atomic; never truncate-and-write.

### Safe Path Validation
**Source:** `server/routes/series.py` (lines 14–21)
**Apply to:** All annotation routes accepting `series_id` parameter
```python
def safe_path(root: Path, *parts: str) -> Path:
    target = (root / Path(*parts)).resolve()
    if not target.is_relative_to(root.resolve()):
        raise HTTPException(status_code=400, detail="Invalid path")
    return target
```
**Why:** Prevents path traversal attacks. Use `is_relative_to()` to avoid prefix collision bugs.

### API Client Error Handling
**Source:** `frontend/src/api/client.js` (lines 9–13, all functions)
**Apply to:** All new annotation API functions
```javascript
const r = await fetch(...);
if (!r.ok) throw new Error(`${method} ${endpoint} → ${r.status}`);
return r.json();
```
**Why:** Consistent error propagation. Callers use try/catch to handle errors.

### OSD Handler Cleanup (Named Functions)
**Source:** `frontend/src/viewer/single.js` (lines 129–136)
**Apply to:** Annotorious and viewport sync event handlers
```javascript
function namedHandler() { ... }
viewer.addHandler('event', namedHandler);
// Later:
viewer.removeHandler('event', namedHandler);
```
**Why:** Prevents handler accumulation when state switches reload the same viewer instance.

### Coordinate Space Chaining
**Source:** `frontend/src/viewer/single.js` (lines 31–39)
**Apply to:** All annotation coordinate capture (point placement)
```javascript
// Never call viewportToImageCoordinates on raw screen pixels
const vpPt = viewer.viewport.pointFromPixel(screenPt);     // step 1: screen → viewport
const imgPt = viewer.viewport.viewportToImageCoordinates(vpPt);  // step 2: viewport → image
```
**Why:** CLAUDE.md critical constraint: image pixel space required for storage. Two-step chain prevents coordinate bugs.

---

## No Analog Found

All Phase 2 files have close analogs or follow established patterns. No files are entirely novel.

- `frontend/src/annotations/undo.js` — Standard command pattern (no analog needed; pattern documented in RESEARCH.md)

---

## Metadata

**Analog search scope:**
- `server/routes/` — project.py (atomic writes), series.py (safe_path)
- `server/` — main.py (router registration order)
- `frontend/src/api/` — client.js (fetch patterns)
- `frontend/src/viewer/` — single.js (OSD event handling, coordinate chains)
- `frontend/src/series/` — filmstrip.js (list rendering reference)
- `frontend/` — index.html (script loading order)
- `frontend/src/` — main.js (module-level state, initialization)

**Files scanned:** 8 core files

**Pattern extraction date:** 2026-05-06

**Key insights:**
1. **Atomic writes are non-negotiable:** CLAUDE.md constraint enforced by Phase 1. Copy the exact pattern from project.py.
2. **OSD handler cleanup is critical:** Reuse of same viewer instance across states requires named handlers + explicit removeHandler.
3. **Coordinate chain is always two-step:** Point placement requires screen→viewport→image. Rectangle geometry from Annotorious is already in image pixel space.
4. **Router registration order matters:** Routers MUST be included before StaticFiles mount or API endpoints become unreachable.
5. **Script loading order for UMD bundles:** OpenSeadragon, then Annotorious CSS, then Annotorious JS, THEN module entry point.
6. **Module-level state pattern:** Phase 2 extends existing state (viewer, currentStates, currentSeriesId) with comparison-mode state (viewerRight, isComparisonMode, viewportSyncCleanup).


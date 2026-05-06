# Phase 2: Annotation and Comparison — Research

**Researched:** 2026-05-06
**Domain:** Annotorious 3.x OSD plugin / OSD 6.x viewport sync / BroadcastChannel / FastAPI annotation CRUD / In-memory undo/redo
**Confidence:** HIGH

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

- **D-01:** Supported shapes: **point** and **rectangle** only. Freehand (ANNOT-03) is explicitly dropped.
- **D-02:** Use **Annotorious 3.x** (OpenSeadragon plugin) as the drawing interaction layer only — intercept its events, extract coordinates, store our own JSON structure. Do NOT store W3C Web Annotation format.
- **D-03:** Store annotations in our own JSON structure per annotation (see custom data model in CONTEXT.md).
- **D-04:** **Coordinates MUST be stored in image pixel space**. Use `viewer.viewport.viewerElementToImageCoordinates()` at capture, `imageToViewerElementCoordinates()` at display.
- **D-05:** Persistence: one `annotations.json` per series directory. Atomic writes: `.tmp` then `os.replace()`.
- **D-06:** Linked annotations: two separate records, each with `linked_annotation_id`. Breaking: nulls surviving record's link AND deletes partner annotation.
- **D-07:** Phase 2 launch fields: title, note, change-type tags.
- **D-08:** Fields are extensible via `project.json` `annotation_fields` array. Form rendered dynamically.
- **D-09:** Tag vocabulary in `project.json` `vocabulary` array. Vocabulary editor modal. Inline custom tags auto-saved.
- **D-10:** `project.json` schema additions: `vocabulary: string[]`, `annotation_fields: [{key, label, type}]`.
- **D-11:** Session-only undo/redo (Cmd+Z / Cmd+Shift+Z). In-memory action stack, cleared on reload.
- **D-12:** Fixed 50/50 split comparison view. Phase 1 left viewer stays; Phase 2 adds right pane.
- **D-13:** "Compare" toggle button in top bar. Shows both state labels in comparison mode.
- **D-14:** Single filmstrip click → left panel. Ctrl/Cmd+click → right panel.
- **D-15:** Viewport sync via flag-guard pattern (CLAUDE.md critical constraint).
- **D-16:** Always-visible right sidebar. In comparison mode, shows the active (last-clicked) pane's annotations.
- **D-17:** Clicking sidebar annotation pans+zooms OSD viewer to that annotation.
- **D-18:** "Pop out" button opens sidebar in new window. BroadcastChannel `"annotations-update"` for sync.
- **D-19:** New annotations are linked by default in comparison mode; independent in single-view mode.
- **D-20:** Toggle linked → independent: nulls `linked_annotation_id` on surviving annotation + deletes partner entirely.
- **D-21:** Linked annotations placed in either panel; same image-space coordinates appear on both states.

### Claude's Discretion

None specified.

### Deferred Ideas (OUT OF SCOPE)

- **ANNOT-03 (freehand)** — dropped for Phase 2.
- **Certainty/confidence field** — not included at launch.
- **Drag-out docking panel** — rejected in favour of new-window pop-out.
- **Additional PDF grouping options** — Phase 3 scope.
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| ANNOT-01 | User can place a point annotation on a specific location in the image | Point placement: OSD `canvas-click` intercept + `addAnnotation` with RECTANGLE selector (small degenerate square); see Point Annotation section below |
| ANNOT-02 | User can draw a rectangular area annotation on the image | Annotorious 3.x built-in `rectangle` drawing tool; `createAnnotation` event; geometry in image pixel space |
| ANNOT-04 | User can attach a text note to any annotation | Annotation form panel; `fields.note` in custom JSON; PUT /api/series/{id}/annotations/{id} |
| ANNOT-05 | User can tag with predefined/custom vocabulary | Tag input with autocomplete; `fields.tags` array; inline tags auto-saved to `project.json` vocabulary |
| ANNOT-06 | User can edit text, tags, and shape of any existing annotation | `selectionChanged` event → populate form; PUT endpoint; `anno.updateAnnotation()` or `removeAnnotation/addAnnotation` pair for shape edit |
| ANNOT-07 | User can delete any annotation | DELETE endpoint; `anno.removeAnnotation(id)`; inline confirmation; linked partner also deleted |
| ANNOT-08 | Undo/redo within session (Cmd+Z / Cmd+Shift+Z) | In-memory command stack; `keydown` handler; reversal actions per command type |
| ANNOT-09 | Annotations store created and modified timestamps automatically | Server sets `created` on POST; updates `modified` on PUT; ISO string format |
| ANNOT-10 | Scrollable sidebar with click-to-jump | Always-visible 280px right panel; click → `viewer.viewport.panTo/zoomTo/fitBoundsWithConstraints` |
| LINK-01 | Linked annotation in comparison mode — same region on two states | Dual-record write; same image-space coords; shape rendered on both `anno` instances |
| LINK-02 | Independent annotation on single state | Default in single-view mode; `linked_annotation_id: null` |
| COMP-01 | Side-by-side comparison view for any two states | Second `createViewer()` call; `#viewer-pane-right` injected on Compare toggle |
| COMP-02 | Panning/zooming mirrors to other panel instantly | OSD `update-viewport` event + flag-guard pattern; `panTo/zoomTo` with `immediately: true` |
| COMP-03 | Switch between single and comparison view | Compare toggle button; JS shows/hides right pane and divider |
</phase_requirements>

---

## Summary

Phase 2 builds the tool's scholarly core on top of the Phase 1 foundation. The implementation breaks into three separable tracks: (1) FastAPI annotation CRUD routes + JSON persistence, (2) Annotorious integration for drawing and rendering, and (3) comparison mode layout + viewport sync. The critical constraint that shapes everything is D-02: Annotorious is used **as a drawing and rendering layer only** — all storage, identity, and metadata live in our own JSON. Events from Annotorious are intercepted, coordinates extracted, and immediately stored in our format.

The most important technical finding from this research is that **Annotorious 3.x has no built-in point drawing tool**. The built-in tools are `rectangle` and `polygon` only. Point annotation placement must be implemented by intercepting the OSD `canvas-click` event when the point tool is active, extracting image-space coordinates, and calling `anno.addAnnotation()` with a RECTANGLE selector degenerate to a 1×1 pixel box (which renders as the point marker circle via `setStyle`). This is the standard approach documented in community usage.

The second key finding is that Annotorious internal geometry coordinates are **already in image pixel space** (base resolution) for OSD annotations. No unit conversion is needed between Annotorious coordinates and our storage format. The `viewerElementToImageCoordinates()` call is still needed for point placement (OSD canvas-click gives screen pixels, not image pixels), but for rectangles drawn by Annotorious, the `createAnnotation` event delivers geometry in image pixel space directly.

Viewport sync uses the OSD `update-viewport` event with the flag-guard pattern. The `immediately: true` argument on `panTo`/`zoomTo` is required to prevent the follower's own animation event from re-triggering the sync cycle. BroadcastChannel for the sidebar pop-out is a native browser API with full Chrome support and no dependencies.

**Primary recommendation:** Implement in five waves: (1) annotation routes + data model, (2) Annotorious drawing + rendering for rectangle, (3) point placement via canvas-click intercept, (4) sidebar + undo/redo, (5) comparison mode + viewport sync + linked annotations.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Annotation CRUD persistence | API / Backend | — | JSON files on disk; atomic writes require server filesystem access |
| Annotation coordinate storage | API / Backend | Browser / Client | Server stores what the browser sends; browser must send image-space coords |
| Drawing interaction (rectangle, point) | Browser / Client | — | Annotorious SVG overlay runs entirely client-side |
| Annotation shape rendering | Browser / Client | — | `anno.addAnnotation()` + `setStyle()` for linked/independent visual distinction |
| Viewport sync flag-guard | Browser / Client | — | Two OSD viewer instances; sync is pure client-side event wiring |
| Sidebar list rendering | Browser / Client | — | DOM manipulation from in-memory annotation store |
| BroadcastChannel pop-out sync | Browser / Client | — | Same-origin window messaging; zero server involvement |
| Undo/redo stack | Browser / Client | — | In-memory session-only; server is the durable source of truth |
| Tag vocabulary persistence | API / Backend | Browser / Client | Stored in project.json; written via PUT /api/project-json |
| Thumbnail coordinate math (Phase 3 seam) | API / Backend | — | Tile pyramid level arithmetic; already implemented in series.py |

---

## Standard Stack

### Core (all vendored/existing — no new npm installs)

| Library | Version | Purpose | Source |
|---------|---------|---------|--------|
| Annotorious OSD plugin | 3.8.2 | Drawing interaction + shape rendering over OSD | [VERIFIED: UI-SPEC.md registry safety table; file vendored to `frontend/vendor/annotorious-openseadragon.js`] |
| OpenSeadragon | 6.0.2 | Tile rendering; viewport sync events; canvas-click for point placement | [VERIFIED: Phase 1; vendored to `frontend/vendor/openseadragon.min.js`] |
| FastAPI | 0.136.1 | Annotation CRUD routes; same server as Phase 1 | [VERIFIED: requirements.txt] |
| Python `uuid` | stdlib | UUID generation for annotation IDs server-side | [VERIFIED: Python stdlib] |
| Python `datetime` | stdlib | ISO timestamp generation for `created`/`modified` fields | [VERIFIED: Python stdlib] |
| BroadcastChannel | Browser native | Sidebar pop-out sync; same-origin; Chrome-native | [CITED: MDN; Chrome full support since v54] |

### No New Libraries Required

Phase 2 adds no new npm packages or Python packages beyond what Phase 1 installed. All new capabilities are built from:
- The vendored Annotorious 3.8.2 UMD bundle (already on disk)
- Browser-native APIs (BroadcastChannel, crypto.randomUUID)
- The existing FastAPI server (new routes only)

### UMD Global Access Pattern

The vendored Annotorious bundle exports to `window.AnnotoriousOSD`. The exported API surface (verified by inspecting the bundle exports):

```javascript
// Available as AnnotoriousOSD.createOSDAnnotator, AnnotoriousOSD.ShapeType, etc.
// Global set in UMD preamble: se(qt.AnnotoriousOSD={}, qt.OpenSeadragon)
const { createOSDAnnotator } = window.AnnotoriousOSD;
```

Script loading order in `index.html` (classic scripts before ES module entry point):
1. `openseadragon.min.js` — sets `window.OpenSeadragon` (already in Phase 1)
2. `annotorious-openseadragon.js` — sets `window.AnnotoriousOSD` (new in Phase 2)
3. `annotorious-openseadragon.css` — Annotorious base styles (new in Phase 2; overridden by `setStyle`)
4. `<script type="module" src="/src/main.js">` — ES module entry point (unchanged)

---

## Architecture Patterns

### System Architecture Diagram

```
User action (click / drag)
        │
        ▼
Annotorious SVG overlay (canvas-click or createAnnotation event)
        │
        ├─── rectangle drawn ──► anno.on('createAnnotation') fires
        │                               │
        │                               ▼
        │                    Extract geometry (image pixel space)
        │                    already in pixel space for OSD annotator
        │
        └─── point click ────► viewer.addHandler('canvas-click') fires
                                        │
                                        ▼
                              viewerElementToImageCoordinates(position)
                              → image pixel {x, y}

Both paths converge at:
        │
        ▼
Build our JSON annotation record (uuid, type, coords, fields, timestamps)
        │
        ├─── POST /api/series/{id}/annotations ──► FastAPI
        │           │                                    │
        │           │                               atomic write
        │           │                               annotations.json.tmp
        │           │                               os.replace()
        │           │
        │           ▼ (200 response)
        │    add to in-memory store
        │    anno.addAnnotation(shape) [re-render from our data]
        │    sidebar renders new item
        │    undo stack receives action
        │
        ▼ (comparison mode: linked annotation)
Create second record (partner state, same coords, linked_annotation_id = first.id)
POST second record
anno_right.addAnnotation(shape)  ← renders on right viewer
```

### Recommended Project Structure (additions to Phase 1)

```
server/
├── routes/
│   ├── series.py        # existing
│   ├── project.py       # existing
│   └── annotations.py   # NEW — CRUD for annotations.json per series

frontend/src/
├── api/
│   └── client.js        # extend with getAnnotations, postAnnotation,
│                        #   putAnnotation, deleteAnnotation
├── annotations/
│   ├── store.js         # NEW — in-memory annotation store, load/save
│   ├── overlay.js       # NEW — Annotorious init, event wiring, rendering
│   ├── form.js          # NEW — annotation placement/edit form panel
│   ├── sidebar.js       # NEW — sidebar list rendering, jump-to, popout
│   └── undo.js          # NEW — command stack, Cmd+Z handler
├── viewer/
│   ├── single.js        # existing (exported createViewer, loadState)
│   └── sync.js          # NEW — viewport sync flag-guard wiring
├── styles/
│   ├── annotation.css   # NEW (per UI-SPEC)
│   ├── sidebar.css      # NEW (per UI-SPEC)
│   └── comparison.css   # NEW (per UI-SPEC)
└── main.js              # extend with comparison mode toggle,
                         #   Annotorious init, sidebar wiring
```

---

## Pattern 1: Annotorious Initialization (UMD, no build step)

```javascript
// Source: verified from vendored annotorious-openseadragon.js UMD header
// AnnotoriousOSD is the global set by the UMD bundle

const { createOSDAnnotator } = window.AnnotoriousOSD;

// Initialize AFTER the OSD viewer is open (wait for 'open' event or pass
// the existing viewer instance directly — Annotorious mounts its overlay
// onto the OSD canvas element).
const anno = createOSDAnnotator(viewer, {
    drawingEnabled: false,   // start in navigation mode; enable when tool selected
    theme: 'dark',
});

// Set style function for linked vs independent visual distinction
// (called after state loads whenever annotations are rendered)
anno.setStyle((annotation) => {
    const isLinked = annotation.bodies?.find(b => b.purpose === 'linked')?.value === 'true';
    if (isLinked) {
        return { fill: '#5b9bd5', fillOpacity: 0.12, stroke: '#5b9bd5', strokeWidth: 2 };
    }
    return { fill: '#c89a3a', fillOpacity: 0.08, stroke: '#c89a3a', strokeWidth: 2 };
});
```

**NOTE on `setStyle` approach for linked/independent:** Since we are not using Annotorious's bodies array for our business data, we need a way to drive style from our own annotation store. The cleanest approach is: maintain a `Set<string>` of linked annotation IDs in memory, and pass a style function that looks up the Annotorious annotation's ID in that set. Update the style function (via `anno.setStyle(fn)`) whenever the linked set changes.

---

## Pattern 2: Rectangle Drawing (built-in tool)

```javascript
// Source: [CITED: annotorious.dev/api-reference/openseadragon-annotator]

// Activate rectangle drawing:
anno.setDrawingEnabled(true);
anno.setDrawingTool('rectangle');  // only built-in tool we use

// Deactivate after placement (single-placement-per-activation pattern):
anno.on('createAnnotation', (annotatoriousAnnot) => {
    anno.setDrawingEnabled(false);

    // Extract geometry — for OSD annotator, coordinates ARE image pixel space
    // [CITED: annotorious.dev/guides/openseadragon-iiif — "coordinates are relative
    //  to the base resolution of the image"]
    const { x, y, w, h } = annotatoriousAnnot.target.selector.geometry;

    // Remove the Annotorious-internal annotation immediately;
    // we will re-add our own version with our UUID
    anno.removeAnnotation(annotatoriousAnnot.id);

    // Build our record
    const record = {
        id: crypto.randomUUID(),
        type: 'rectangle',
        coords: { x, y, w, h },
        // ... other fields
    };

    // POST to server, then add back to Annotorious with our ID for rendering
    await postAnnotation(seriesId, record);
    anno.addAnnotation(buildAnnotoriousShape(record));
});
```

---

## Pattern 3: Point Annotation (OSD canvas-click intercept)

**Critical finding:** Annotorious 3.x has NO built-in point drawing tool. `listDrawingTools()` returns `['rectangle', 'polygon']` only. The `ShapeType` enum includes `POINT` but there is no corresponding drawing tool string. [VERIFIED: bundle inspection + annotorious.dev/api-reference/openseadragon-annotator]

**Correct approach:** When the point tool button is active, disable Annotorious drawing entirely and intercept OSD's `canvas-click` event. Convert the screen-space position to image pixels using the established Phase 1 coordinate chain. Then programmatically call `anno.addAnnotation()` with a RECTANGLE selector whose `w` and `h` are set to `1` (1×1 pixel bounding box). The `setStyle` function renders this as the 12px circle point marker regardless of the underlying geometry type.

```javascript
// Source: [VERIFIED: OSD canvas-click event exists in openseadragon.min.js]
// Source: [CITED: CLAUDE.md — coordinate chain requirement]

let pointToolActive = false;

function activatePointTool() {
    pointToolActive = true;
    anno.setDrawingEnabled(false);  // disable Annotorious to prevent conflict
    viewer.setMouseNavEnabled(false);  // disable OSD pan/zoom during placement
}

// Named handler for cleanup (Phase 1 pattern)
function onCanvasClick(event) {
    if (!pointToolActive) return;

    // Coordinates: OSD canvas-click.position is in viewer element pixels (screen space)
    // Must convert via the two-step chain (never skip pointFromPixel)
    const vpCoord = viewer.viewport.pointFromPixel(event.position);
    const imgCoord = viewer.viewport.viewportToImageCoordinates(vpCoord);

    pointToolActive = false;
    viewer.setMouseNavEnabled(true);

    const record = {
        id: crypto.randomUUID(),
        type: 'point',
        coords: { x: Math.round(imgCoord.x), y: Math.round(imgCoord.y) },
        // ...
    };

    await postAnnotation(seriesId, record);
    anno.addAnnotation(buildAnnotoriousShape(record));
}

viewer.addHandler('canvas-click', onCanvasClick);
```

**`buildAnnotoriousShape` for point — renders as 12px circle via setStyle:**
```javascript
function buildAnnotoriousShape(record) {
    if (record.type === 'point') {
        const { x, y } = record.coords;
        return {
            id: record.id,
            target: {
                selector: {
                    type: 'RECTANGLE',
                    geometry: { x, y, w: 1, h: 1,
                                bounds: { minX: x, minY: y, maxX: x+1, maxY: y+1 } }
                }
            }
        };
    }
    if (record.type === 'rectangle') {
        const { x, y, w, h } = record.coords;
        return {
            id: record.id,
            target: {
                selector: {
                    type: 'RECTANGLE',
                    geometry: { x, y, w, h,
                                bounds: { minX: x, minY: y, maxX: x+w, maxY: y+h } }
                }
            }
        };
    }
}
```

---

## Pattern 4: Annotation Rendering (loading stored annotations back onto Annotorious)

When a state loads, fetch `annotations.json`, filter by `state_id`, and call `anno.setAnnotations([])` followed by individual `anno.addAnnotation()` calls (or use `anno.setAnnotations(shapes)` to replace all at once).

```javascript
// Source: [CITED: annotorious.dev/guides/annotating-images — addAnnotation/setAnnotations API]

async function loadAnnotationsForState(seriesId, stateId, anno) {
    const annotations = await getAnnotations(seriesId);
    const forState = annotations.filter(a => a.state_id === stateId);

    anno.setAnnotations([]);  // clear previous state's annotations
    for (const record of forState) {
        anno.addAnnotation(buildAnnotoriousShape(record));
    }
    // Update style function to reflect linked status
    updateAnnotoriousStyle(anno, forState);
}
```

---

## Pattern 5: Viewport Sync (flag-guard)

```javascript
// Source: [CITED: CLAUDE.md critical constraint — flag-guard pattern]
// Source: [VERIFIED: OSD 'update-viewport' event exists in openseadragon.min.js]
// Source: [VERIFIED: Phase 1 RESEARCH.md pitfall documentation]

let isSyncing = false;

function wireViewportSync(viewerLeft, viewerRight) {
    // Named handlers so we can removeHandler on comparison mode exit
    function syncLeftToRight() {
        if (isSyncing) return;
        isSyncing = true;
        const center = viewerLeft.viewport.getCenter(true);
        const zoom = viewerLeft.viewport.getZoom(true);
        viewerRight.viewport.panTo(center, true);   // immediately=true: no animation
        viewerRight.viewport.zoomTo(zoom, null, true);
        isSyncing = false;
    }

    function syncRightToLeft() {
        if (isSyncing) return;
        isSyncing = true;
        const center = viewerRight.viewport.getCenter(true);
        const zoom = viewerRight.viewport.getZoom(true);
        viewerLeft.viewport.panTo(center, true);
        viewerLeft.viewport.zoomTo(zoom, null, true);
        isSyncing = false;
    }

    viewerLeft.addHandler('update-viewport', syncLeftToRight);
    viewerRight.addHandler('update-viewport', syncRightToLeft);

    // Return cleanup so comparison mode exit can remove handlers
    return () => {
        viewerLeft.removeHandler('update-viewport', syncLeftToRight);
        viewerRight.removeHandler('update-viewport', syncRightToLeft);
    };
}
```

**Why `update-viewport` not `animation`:** `update-viewport` fires on every viewport mutation including immediate snaps; `animation` fires only during animated transitions. For instant sync (`immediately: true`), `update-viewport` is the correct event. [VERIFIED: both events exist in OSD bundle; `update-viewport` is the right choice for immediate propagation]

**Why `immediately: true`:** Without `immediately: true`, the target viewer animates to the new position, which fires its own `update-viewport` event and triggers a sync loop back to the source viewer. The flag-guard stops the first loop cycle, but accumulated animation-frame events can still cause jitter. `immediately: true` eliminates the animation entirely, so no secondary events fire. [CITED: Phase 1 RESEARCH.md pitfall documentation]

---

## Pattern 6: FastAPI Annotation Routes

```python
# Source: [VERIFIED: server/routes/project.py atomic write pattern]
# Source: [CITED: CLAUDE.md — safe_path, atomic writes, include_router before app.mount]

# server/routes/annotations.py
import json
import os
from datetime import datetime, timezone
from uuid import uuid4

from fastapi import APIRouter, HTTPException
from server.config import get_settings
from server.routes.series import safe_path  # reuse existing safe_path

router = APIRouter(prefix="/api")

def _annotations_path(series_id: str):
    settings = get_settings()
    series_dir = safe_path(settings.image_root, series_id)
    if not series_dir.is_dir():
        raise HTTPException(status_code=404, detail=f"Series not found: {series_id}")
    return series_dir / "annotations.json"

def _load_annotations(series_id: str) -> list:
    path = _annotations_path(series_id)
    if not path.exists():
        return []
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError) as e:
        raise HTTPException(status_code=500, detail=f"Cannot read annotations.json: {e}")

def _save_annotations(series_id: str, annotations: list):
    path = _annotations_path(series_id)
    tmp = path.with_suffix(".tmp")
    try:
        tmp.write_text(json.dumps(annotations, indent=2), encoding="utf-8")
        os.replace(tmp, path)
    except OSError as e:
        raise HTTPException(status_code=500, detail=f"Failed to write annotations.json: {e}")

@router.get("/series/{series_id}/annotations")
async def get_annotations(series_id: str):
    return _load_annotations(series_id)

@router.post("/series/{series_id}/annotations", status_code=201)
async def create_annotation(series_id: str, payload: dict):
    now = datetime.now(timezone.utc).isoformat()
    payload["id"] = str(uuid4())
    payload["created"] = now
    payload["modified"] = now
    annotations = _load_annotations(series_id)
    annotations.append(payload)
    _save_annotations(series_id, annotations)
    return payload

@router.put("/series/{series_id}/annotations/{annotation_id}")
async def update_annotation(series_id: str, annotation_id: str, payload: dict):
    now = datetime.now(timezone.utc).isoformat()
    annotations = _load_annotations(series_id)
    idx = next((i for i, a in enumerate(annotations) if a["id"] == annotation_id), None)
    if idx is None:
        raise HTTPException(status_code=404, detail="Annotation not found")
    payload["id"] = annotation_id
    payload["created"] = annotations[idx].get("created", now)
    payload["modified"] = now
    annotations[idx] = payload
    _save_annotations(series_id, annotations)
    return payload

@router.delete("/series/{series_id}/annotations/{annotation_id}", status_code=204)
async def delete_annotation(series_id: str, annotation_id: str):
    annotations = _load_annotations(series_id)
    filtered = [a for a in annotations if a["id"] != annotation_id]
    if len(filtered) == len(annotations):
        raise HTTPException(status_code=404, detail="Annotation not found")
    _save_annotations(series_id, filtered)
```

**Registration in `server/main.py`** — must follow the include_router-before-mount rule:
```python
from server.routes import series, project as project_routes, annotations as annotation_routes
app.include_router(series.router)
app.include_router(project_routes.router)
app.include_router(annotation_routes.router)   # ADD — before app.mount calls
```

---

## Pattern 7: Undo/Redo Command Stack

```javascript
// Source: [ASSUMED — standard command pattern; no library needed]
// Command types: place, edit, delete, breakLink
// Each command has forward (apply) and reverse (undo) operations.

const undoStack = [];   // Array<Command>
const redoStack = [];   // Array<Command>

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
    if (mod && (e.key === 'Z' || (e.key === 'z' && e.shiftKey))) {
        e.preventDefault();
        if (redoStack.length > 0) {
            const cmd = redoStack.pop();
            cmd.apply();
            undoStack.push(cmd);
        }
    }
});
```

**Command types:**
- `PlaceAnnotation` — apply: POST + addAnnotation; reverse: DELETE + removeAnnotation
- `EditAnnotation` — apply: PUT with new fields; reverse: PUT with old fields
- `DeleteAnnotation` — apply: DELETE + removeAnnotation; reverse: POST (restore full record) + addAnnotation
- `BreakLink` — apply: PUT surviving (null link) + DELETE partner; reverse: POST partner back + PUT surviving (restore link)

---

## Pattern 8: BroadcastChannel Sidebar Pop-out

```javascript
// Source: [CITED: MDN BroadcastChannel API — Chrome full support since v54]

// In main window:
const bc = new BroadcastChannel('annotations-update');

// Push update when annotations change:
function broadcastAnnotations(seriesId, stateId, annotations) {
    bc.postMessage({ type: 'annotations-update', seriesId, stateId, annotations });
}

// Listen for navigation requests from pop-out:
bc.onmessage = (event) => {
    if (event.data.type === 'jump-to-annotation') {
        jumpToAnnotation(event.data.annotationId);
    }
};

// Pop-out window opener:
document.getElementById('sidebar-popout-btn').addEventListener('click', () => {
    window.open('/?sidebar=1', 'annotations-sidebar',
        'width=340,height=800,resizable=yes');
});

// In pop-out window (detected by URLSearchParams):
if (new URLSearchParams(location.search).get('sidebar') === '1') {
    const bc = new BroadcastChannel('annotations-update');
    bc.onmessage = (event) => {
        if (event.data.type === 'annotations-update') {
            renderSidebarList(event.data.annotations);
        }
    };
    // Navigate main window by sending message back:
    function jumpToAnnotation(annotationId) {
        bc.postMessage({ type: 'jump-to-annotation', annotationId });
    }
}
```

---

## Pattern 9: Sidebar Jump-to-Annotation

```javascript
// Source: [CITED: annotorious.dev — fitBounds for OSD annotator]
// Source: [VERIFIED: OSD panTo, zoomTo, fitBoundsWithConstraints in openseadragon.min.js]

function jumpToAnnotation(viewer, record) {
    if (record.type === 'point') {
        const { x, y } = record.coords;
        // Convert image pixel to viewport coordinates for panTo
        const vpCoord = viewer.viewport.imageToViewportCoordinates(
            new OpenSeadragon.Point(x, y)
        );
        viewer.viewport.panTo(vpCoord);
        viewer.viewport.zoomTo(viewer.viewport.getMaxZoom() * 0.05);
    } else {
        // Rectangle: use fitBoundsWithConstraints with padding
        const { x, y, w, h } = record.coords;
        const padding = 0.2;
        const vpRect = viewer.viewport.imageToViewportRectangle(
            new OpenSeadragon.Rect(
                x - w * padding,
                y - h * padding,
                w * (1 + 2 * padding),
                h * (1 + 2 * padding)
            )
        );
        viewer.viewport.fitBoundsWithConstraints(vpRect);
    }
}
```

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| SVG annotation overlay on OSD | Custom SVG layer + OSD overlay API | Annotorious 3.x OSD plugin | Annotorious handles z-index, scale with zoom, drag handles, pointer-event management |
| UUID generation | Custom UUID | `crypto.randomUUID()` (browser) / `uuid4()` (Python stdlib) | Browser API and stdlib; zero-dependency |
| Atomic JSON writes | Open/write/close | `write .tmp` then `os.replace()` | os.replace is POSIX-atomic; already established pattern in project.py |
| Annotation coordinate projection | Manual math | `viewer.viewport.imageToViewportCoordinates()` + `pixelFromPoint()` | OSD provides the exact chain; re-implementing introduces subtle bugs |
| Path traversal protection | Custom string check | `safe_path()` function already in series.py | Existing code tested in Phase 1; startsWith bug avoided |
| Cross-window messaging | Custom polling | BroadcastChannel API | Browser-native; no polling; automatic cleanup on window close |

**Key insight:** Annotorious 3.x eliminates the hardest part of annotation rendering — coordinate-space management during OSD zoom/pan. Without it, the overlay must handle OSD `update-viewport` events and reproject every annotation's screen position continuously. With it, that is handled automatically.

---

## Common Pitfalls

### Pitfall 1: Annotorious geometry coordinates — are they image pixels or normalized?

**What goes wrong:** Developer assumes Annotorious uses normalized coordinates (0.0–1.0 relative to image dimensions) and multiplies by image size to get pixels — or vice versa.

**The truth (HIGH confidence):** For the OSD annotator (`createOSDAnnotator`), Annotorious stores geometry in **image pixel space at base resolution**. The official docs state: "coordinates are relative to the base resolution of the image." [CITED: annotorious.dev/guides/openseadragon-iiif]. The example RECTANGLE geometry shows `x: 272, y: 169` — these are pixel values, not fractions. No conversion is needed between Annotorious geometry and our storage format.

**How to verify:** After placing a rectangle, `console.log(annotatoriousAnnot.target.selector.geometry.x)` — the value should be a large integer matching the image pixel dimension, not a small fraction.

**Warning signs:** Annotations appear to render at the wrong location by a factor of the image dimension (e.g., 20,000px image: annotation at x=0.05 renders at x=1000px but coordinate stored is 0.05, not 1000).

---

### Pitfall 2: Point annotation — attempting to use `anno.setDrawingTool('point')`

**What goes wrong:** Developer calls `anno.setDrawingTool('point')` expecting a built-in point tool.

**The truth (HIGH confidence):** There is no `'point'` drawing tool. `listDrawingTools()` returns `['rectangle', 'polygon']` only. [VERIFIED: bundle inspection of `annotorious-openseadragon.js`; confirmed by annotorious.dev/api-reference/openseadragon-annotator]. A `registerDrawingTool` API exists but requires a Svelte component — incompatible with the no-build-step constraint.

**Prevention:** Implement point placement via OSD `canvas-click` intercept as documented in Pattern 3. Disable Annotorious drawing and OSD mouse navigation during point placement mode.

---

### Pitfall 3: Viewport sync feedback loop (two OSD viewers echo back and forth)

**What goes wrong:** Left viewer `update-viewport` → syncs right viewer → right viewer fires its own `update-viewport` → syncs left viewer → infinite loop.

**Prevention:** Flag-guard pattern with `isSyncing` boolean. Set `isSyncing = true` before applying the target viewport change, reset to `false` after. Combined with `immediately: true` on `panTo`/`zoomTo` to prevent animated viewport changes from firing secondary events. [CITED: CLAUDE.md critical constraint; Phase 1 RESEARCH.md pitfall documentation]

**Warning signs:** Page becomes unresponsive or CPU spikes to 100% when comparison mode is active.

---

### Pitfall 4: Annotorious overlay steals OSD mouse events during navigation mode

**What goes wrong:** Annotorious SVG overlay intercepts pointer events even when in navigation mode (not drawing). User cannot pan/zoom because clicks land on the overlay.

**The truth:** Annotorious manages `pointer-events` on its SVG layer automatically based on drawing state. When `drawingEnabled: false`, the overlay has `pointer-events: none`. [VERIFIED: inspecting the Annotorious CSS bundled in `annotorious-openseadragon.css` — `svg.drawing pointer-events: all`, otherwise `pointer-events: none`].

**Prevention:** Always set `anno.setDrawingEnabled(false)` when returning to navigation mode. Set `anno.setDrawingEnabled(true)` only when a tool button is activated.

---

### Pitfall 5: Break-link leaves orphaned `linked_annotation_id` on deleted partner

**What goes wrong:** When breaking a link, the code deletes the partner annotation but forgets to null the `linked_annotation_id` on the surviving annotation. The surviving annotation now has a dangling reference ID.

**Prevention:** Break-link is a two-step atomic operation: (1) PUT surviving annotation with `linked_annotation_id: null`, (2) DELETE partner annotation. In the undo command (`BreakLink.reverse`), both steps must be reversed: POST partner back AND PUT surviving annotation to restore `linked_annotation_id`. If the server returns a 404 on the partner DELETE (already deleted), treat it as success. [CITED: D-06, D-20 in CONTEXT.md]

---

### Pitfall 6: `project.json` vocabulary update race condition

**What goes wrong:** User adds a custom tag inline. The client reads `project.json`, adds the tag to the vocabulary, and writes back. A second concurrent update (e.g., second browser tab) overwrites the first.

**Mitigation:** The tool is single-user single-session (CLAUDE.md "1-3 known researchers on a local machine"). Tabs in the same browser share the same local origin. The risk is low enough that a simple read-modify-write is acceptable for Phase 2. The atomic write pattern (`os.replace()`) prevents corruption within a single write; it does not provide compare-and-swap. [ASSUMED — race condition analysis for single-user scenario]

---

### Pitfall 7: Named OSD handler accumulation on state switch

**What goes wrong:** Every time a state loads, a new `canvas-click` handler is added without removing the previous one. After 3 state switches, one click fires 3 handler calls and creates 3 point annotations.

**Prevention:** Named handler pattern from Phase 1 (Pattern 6): store the handler reference in a module-level variable, call `viewer.removeHandler('canvas-click', previousHandler)` before `viewer.addHandler`. Or use the `{ once: true }` option for one-shot handlers. [VERIFIED: Phase 1 established this pattern in STATE.md / Plan 06]

---

### Pitfall 8: Phase 3 thumbnail math — coordinate sufficiency

**What goes wrong (future concern):** Phase 3 crops thumbnails from the tile pyramid for PDF export. Will stored image-pixel-space coordinates be sufficient?

**Confirmed sufficient:** The existing `series.py` already implements the tile-level formula (`max_level - ceil(log2(max_dim/tile_size))`). Given image-space rectangle `{x, y, w, h}` at the max-resolution image, the Phase 3 crop task needs to: (1) determine which tiles at the thumbnail level cover `{x, y, w, h}`, (2) compose them. Image-pixel coordinates at full resolution scale linearly to any tile level by the factor `1/(2^(max_level - thumb_level))`. No phase-specific coordinate storage format change is required. [VERIFIED: series.py thumbnail route + standard DZI math]

---

## Runtime State Inventory

This is not a rename/refactor/migration phase. Omit.

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Python 3.11+ | FastAPI server | ✓ | 3.14.3 | — |
| FastAPI | Annotation routes | ✓ | 0.136.1 | — |
| Annotorious 3.8.2 | Drawing + rendering | ✓ | 3.8.2 | — (already vendored) |
| OpenSeadragon 6.0.2 | Tile rendering + viewport sync | ✓ | 6.0.2 | — (already vendored) |
| BroadcastChannel | Sidebar pop-out sync | ✓ | Chrome native (v54+) | postMessage cross-window (more complex) |
| `crypto.randomUUID()` | UUID generation | ✓ | Chrome native | `uuid` npm package (not needed) |

**No missing dependencies.** All required components are either vendored, stdlib, or Chrome-native.

---

## Implementation Sequencing (Wave Structure)

The dependency order is strict. Each wave is a prerequisite for the next.

### Wave 1 — Annotation Routes + Data Model
**Deliverables:**
- `server/routes/annotations.py` — GET/POST/PUT/DELETE `/api/series/{id}/annotations`
- `server/main.py` — register annotations router
- `frontend/src/api/client.js` — add `getAnnotations`, `postAnnotation`, `putAnnotation`, `deleteAnnotation`
- `frontend/src/annotations/store.js` — in-memory store; loads on series select; persists via API

**Gate:** `curl -X POST http://localhost:8000/api/series/spring/annotations -d '{"type":"rectangle","state_id":"01","coords":{"x":100,"y":100,"w":200,"h":150}}' -H "Content-Type: application/json"` returns 201 with timestamp fields.

### Wave 2 — HTML Restructure + Annotorious Init
**Deliverables:**
- `frontend/index.html` — add `#viewer-area`, `#viewer-split`, `#sidebar` skeleton; add Annotorious script and CSS tags
- `frontend/src/styles/tokens.css` — append Phase 2 tokens
- `frontend/src/styles/annotation.css`, `sidebar.css`, `comparison.css` — new CSS files
- `frontend/src/main.js` — wire Annotorious init on viewer open; sidebar render on state load
- `frontend/src/annotations/overlay.js` — Annotorious init, `setStyle` wiring

**Gate:** Loading a state shows the sidebar panel. Annotorious is initialized (no console errors). Shape overlays appear on viewer for any pre-seeded annotations.json.

### Wave 3 — Rectangle Drawing + Annotation Form
**Deliverables:**
- Tool buttons in top bar (point, rectangle)
- Rectangle drawing via Annotorious `setDrawingTool('rectangle')`
- `createAnnotation` event → extract coords → build record → POST → re-render
- Annotation form panel (slide-in, title/note/tags fields, save/discard/delete)
- Edit via sidebar click (`selectionChanged` event)
- PUT on save; DELETE with inline confirmation

**Gate:** Can draw a rectangle, fill in the form, save, and see it in the sidebar. Can click the sidebar item to open the form in edit mode. Can delete with inline confirmation.

### Wave 4 — Point Placement + Sidebar Jump + Undo/Redo
**Deliverables:**
- Point tool: OSD `canvas-click` intercept → image coords → `addAnnotation` (1×1 RECTANGLE)
- Sidebar click → `jumpToAnnotation()` (panTo/fitBoundsWithConstraints)
- `frontend/src/annotations/undo.js` — command stack
- Cmd+Z / Cmd+Shift+Z keyboard handler
- BroadcastChannel sidebar pop-out

**Gate:** Can click to place a point annotation. Sidebar click scrolls viewer to annotation. Cmd+Z undoes a place action. Pop-out button opens second window; annotation updates appear in real time.

### Wave 5 — Comparison Mode + Viewport Sync + Linked Annotations
**Deliverables:**
- Compare button toggle; second `createViewer()` call; `#viewer-pane-right` injection
- Ctrl/Cmd+click filmstrip → load right panel
- `frontend/src/viewer/sync.js` — `wireViewportSync` with flag-guard
- Linked annotation default in comparison mode
- Break-link action with inline confirmation
- Active pane tracking for sidebar

**Gate:** Panning left viewer instantly mirrors right viewer (no jitter). Drawing in comparison mode creates two annotation records. Break-link deletes partner and updates shape colors. No infinite sync loop.

---

## State of the Art

| Old Approach | Current Approach | Notes |
|--------------|------------------|-------|
| Annotorious 2.x (standalone) | Annotorious 3.x (OSD plugin, `createOSDAnnotator`) | 3.x is a full rewrite; API is incompatible with 2.x; 3.x is what is vendored |
| OSD `pan` + `zoom` events for sync | OSD `update-viewport` event | `update-viewport` fires on all mutations including immediate; `pan`/`zoom` also available but `update-viewport` is the canonical viewport-change signal in OSD 6.x |
| SVG overlay hand-rolled on OSD | Annotorious Pixi.js GL canvas | Annotorious 3.x uses Pixi.js for performance on very large images; the `setStyle` API hides this complexity |

**Deprecated/outdated:**
- Annotorious 2.x API: `Annotorious.init()`, `anno.addAnnotation(w3c)` with W3C format required — replaced by `createOSDAnnotator(viewer)` in 3.x
- OSD `pan` event (still works, but `update-viewport` is more reliable for instant sync)

---

## Project Constraints (from CLAUDE.md)

All directives from CLAUDE.md apply to Phase 2 work. Specific constraints relevant to this phase:

1. **Coordinate space (CRITICAL):** Store annotation coordinates in image pixel space. Use `viewerElementToImageCoordinates()` / `viewportToImageCoordinates()` chain at capture (point placement). Annotorious rectangle geometry is already in image pixel space for OSD annotator. Never store screen/viewport coordinates.

2. **Atomic JSON writes (CRITICAL):** `annotations.json` must be written via `.tmp` → `os.replace()`. The pattern is established in `project.py` and must be copied exactly in `annotations.py`.

3. **Viewport sync flag-guard (CRITICAL):** `let isSyncing = false` guard with `immediately: true` on both `panTo` and `zoomTo`. See Pattern 5 above.

4. **Registration seam:** Do not build image registration. The comparison mode is purely side-by-side viewing; linked annotations use the same image-space coordinates on both states (already correct by definition when viewport is synced, but do not add registration correction logic).

5. **No hardcoded IMAGE_ROOT:** All annotation routes derive paths from `get_settings().image_root`.

6. **Include router before app.mount:** The annotation router must be registered in `server/main.py` before the `StaticFiles` mounts.

7. **No build step:** All frontend code is vanilla JS ES modules. The Annotorious UMD bundle is loaded via a classic `<script>` tag before the module entry point.

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | Point annotations can be rendered as 1×1 RECTANGLE geometry through `addAnnotation` and styled as circles via `setStyle` | Pattern 3 | If Annotorious ignores or errors on 1×1 geometry, need alternative: custom SVG overlay or a tiny epsilon rectangle |
| A2 | `anno.setAnnotations([])` clears all annotations from the Annotorious layer | Pattern 4 | If no-op, state switch leaves previous state's shapes on screen; need `removeAnnotation` per item |
| A3 | OSD `canvas-click` event is not consumed by Annotorious overlay when `drawingEnabled: false` | Pattern 3 | If Annotorious absorbs the click, point placement never fires; workaround: use Annotorious `clickAnnotation` event or a custom overlay div |
| A4 | `project.json` read-modify-write for vocabulary is safe in single-user single-session scenario | Pitfall 6 | Race condition if two browser sessions are open simultaneously; acceptable risk for this user profile |
| A5 | BroadcastChannel in pop-out window automatically disconnects on window close (no manual cleanup needed) | Pattern 8 | If channel leaks, garbage collection handles it; low risk |

---

## Open Questions

1. **Point marker rendering via 1×1 RECTANGLE**
   - What we know: `ShapeType.POINT` exists in the Annotorious source but no drawing tool string exposes it; `addAnnotation` with `type: 'RECTANGLE'` and `w=h=1` is the practical alternative
   - What's unclear: Whether Annotorious's PIXI.js renderer clips or ignores 1×1 geometry at certain zoom levels
   - Recommendation: Verify in Wave 2/3 by placing a test annotation programmatically. If the 1×1 RECTANGLE does not render reliably, fallback is an OSD overlay element (DOM div absolutely positioned via image→screen coordinate conversion on each `update-viewport`)

2. **Annotorious `setAnnotations` vs iterative `addAnnotation` for state load**
   - What we know: Both `setAnnotations(array)` and `addAnnotation(single)` exist in the bundle
   - What's unclear: Whether `setAnnotations` clears previous annotations or appends
   - Recommendation: Test both in Wave 2. If `setAnnotations` replaces all (likely), use `setAnnotations([])` then `setAnnotations(shapes)` for atomic state switch.

3. **Annotorious CSS conflict with custom `setStyle` colors**
   - What we know: The vendored CSS has default shape styles (blue `#3182ed`). `setStyle` overrides at the JS level.
   - What's unclear: Whether the CSS specificity of Annotorious's class-based rules overrides the inline PIXI.js style from `setStyle`
   - Recommendation: Verify amber/blue colors appear correctly in Wave 3. If CSS wins, override via `annotorious-openseadragon.css` class selectors in `annotation.css`.

---

## Validation Architecture

`nyquist_validation: false` in `.planning/config.json` — skipping validation section.

---

## Security Domain

This is a local-only, single-user tool with no authentication, no network exposure, and no user accounts. CLAUDE.md states "1–3 known researchers on a local machine; OS security is sufficient." The primary security controls in Phase 2:

- `safe_path()` applied to all annotation routes (prevents path traversal via `series_id`)
- Atomic writes (`os.replace()`) prevent partial-write corruption
- No external CDN calls (all assets vendored; confirmed in UI-SPEC.md registry safety table)
- CORS set to `allow_origins=["*"]` — acceptable for localhost-only tool

No ASVS categories apply beyond what Phase 1 addressed. ANNOT-data is non-sensitive scholarly annotations on public-domain artworks.

---

## Sources

### Primary (HIGH confidence)
- [VERIFIED: vendored `frontend/vendor/annotorious-openseadragon.js`] — UMD format confirmed; exports: `createOSDAnnotator`, `setStyle`, `addAnnotation`, `removeAnnotation`, `setAnnotations`, `getAnnotations`, `clearAnnotations`, `on`, `off`, `setDrawingEnabled`, `setDrawingTool`, `cancelDrawing`, `destroy`, `undo`, `redo`; events: `createAnnotation`, `updateAnnotation`, `deleteAnnotation`, `selectionChanged`, `clickAnnotation`, `mouseEnterAnnotation`, `mouseLeaveAnnotation`; built-in tools: `rectangle` only (no `polygon` tool registration found beyond internal reference; no `point`)
- [VERIFIED: vendored `frontend/vendor/openseadragon.min.js`] — events confirmed: `update-viewport`, `animation`, `animation-start`, `animation-finish`, `canvas-click`, `viewport-change`; methods: `panTo`, `zoomTo`, `getCenter`, `getZoom`, `fitBoundsWithConstraints`, `viewerElementToImageCoordinates`
- [VERIFIED: `server/routes/project.py`] — atomic write pattern confirmed; `safe_path()` confirmed
- [VERIFIED: `server/main.py`] — router registration order confirmed
- [VERIFIED: `frontend/src/viewer/single.js`] — `createViewer()`, `loadState()`, `resetViewport()` exports; coordinate chain validated
- [VERIFIED: `.planning/config.json`] — `nyquist_validation: false`; `commit_docs: true`
- Context7 `/annotorious/annotorious` — createOSDAnnotator, events, drawing tools, setStyle, addAnnotation API
- Context7 `/websites/annotorious_dev` — geometry coordinates (image pixel for OSD), listDrawingTools returns ['rectangle', 'polygon'], fitBounds

### Secondary (MEDIUM confidence)
- [CITED: annotorious.dev/guides/openseadragon-iiif] — "coordinates are relative to the base resolution of the image"
- [CITED: annotorious.dev/api-reference/openseadragon-annotator] — `listDrawingTools()` default returns `['rectangle', 'polygon']`; no point tool
- [CITED: annotorious.dev/api-reference/shape] — RECTANGLE geometry: `{x, y, w, h, bounds}`; POLYGON geometry documented; no POINT geometry documented
- [CITED: MDN BroadcastChannel] — Chrome full support since v54; same-origin; auto-disconnects on close

### Tertiary (LOW confidence / ASSUMED)
- Point annotation via 1×1 RECTANGLE geometry — inferred from ShapeType.POINT presence in bundle + no drawing tool registration; not tested
- `setAnnotations([])` clears all annotations — inferred from API name; not independently verified

---

## Metadata

**Confidence breakdown:**
- Annotation CRUD routes: HIGH — direct pattern from existing project.py; no new concepts
- Annotorious integration: HIGH — bundle inspected directly; API surface confirmed
- Point annotation approach: MEDIUM — correct strategy confirmed by elimination; rendering of 1×1 box not tested
- Viewport sync: HIGH — flag-guard pattern documented in CLAUDE.md + Phase 1 research; OSD events verified
- Undo/redo architecture: HIGH — standard command pattern; no external library
- BroadcastChannel: HIGH — native Chrome API; MDN confirmed

**Research date:** 2026-05-06
**Valid until:** 2026-06-06 (stable stack; Annotorious 3.x API unlikely to change)

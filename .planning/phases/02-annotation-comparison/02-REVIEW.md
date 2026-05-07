---
phase: 02-annotation-comparison
reviewed: 2026-05-07T00:00:00Z
depth: standard
files_reviewed: 3
files_reviewed_list:
  - frontend/src/main.js
  - frontend/src/viewer/sync.js
  - server/routes/annotations.py
findings:
  critical: 3
  warning: 3
  info: 1
  total: 7
status: issues_found
---

# Phase 02 (Gap-Closure 02-21 – 02-24): Code Review Report

**Reviewed:** 2026-05-07
**Depth:** standard
**Files Reviewed:** 3
**Status:** issues_found

## Summary

Three files from the Phase 2 gap-closure batch (plans 02-21 through 02-24) were reviewed: `sync.js`
(Gap 16 — remove canvas-scroll zoom handlers), `main.js` (Gap 17 — Promise.race dual-viewer draw;
Gap 19 — comparison-mode broadcast and pop-out sidebar), and `annotations.py` (Gap 18 — unique-title
counter for `_next_auto_number`).

The Gap 16 change (animation-finish only, canvas-scroll removed) is architecturally sound. The Gap 18
counter change is a genuine improvement over counting total records. Three blockers were found.

The most serious is in the Gap 17 `Promise.race` implementation: the losing Annotorious instance
retains its `createAnnotation` event listener, so the next rectangle draw on that instance will be
silently consumed. Two further blockers are in `annotations.py`: the PUT route does not strip
`auto_number_prefix` before persisting (left-in transport field corrupts stored records), and the
prefix match in `_next_auto_number` uses `startsWith` rather than a pattern match, meaning any
user-entered title that begins with the prefix (e.g. `"IA — ink wash"`) is counted as an auto-number
slot and inflates the counter.

---

## Critical Issues

### CR-01: Losing `Promise.race` instance retains live `createAnnotation` listener — next draw silently consumed

**File:** `frontend/src/main.js:676-684`

**Issue:** `Promise.race([leftPromise, rightPromise])` resolves when the first viewer fires
`createAnnotation`. The `.then()` handler defensively calls `setDrawingEnabled(false)` on both
instances (lines 681-682). However it never removes the `createAnnotation` listener from the
*losing* instance.

`activateRectangleToolOn` (overlay.js line 88) only removes its own `onCreateAnnotation` listener
from inside the handler itself — there is no external cancellation path. When the race is won by,
say, the left viewer, the right viewer's `anno.on("createAnnotation", onCreateAnnotation)` listener
(overlay.js line 97) is still registered and live. The next time the user draws on the right viewer
(even in a subsequent tool activation), that stale handler fires, consumes the geometry, resolves the
already-abandoned promise, and self-removes. The user's freshly drawn rectangle disappears with no
annotation created and no error surfaced.

**Fix:** Return a `{ promise, cancel }` pair from `activateRectangleToolOn` (and make
`activateRectangleTool` a thin wrapper):

```javascript
// overlay.js
export function activateRectangleToolOn(anno) {
    let onCreateAnnotation;
    const promise = new Promise((resolve, reject) => {
        if (!anno) { reject(new Error("Annotorious instance not provided")); return; }
        anno.setDrawingEnabled(true);
        anno.setDrawingTool("rectangle");
        onCreateAnnotation = (annotatoriousAnnot) => {
            anno.off("createAnnotation", onCreateAnnotation);
            anno.setDrawingEnabled(false);
            anno.removeAnnotation(annotatoriousAnnot.id);
            const { x, y, w, h } = annotatoriousAnnot.target.selector.geometry;
            resolve({ x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) });
        };
        anno.on("createAnnotation", onCreateAnnotation);
    });
    const cancel = () => {
        if (onCreateAnnotation) anno.off("createAnnotation", onCreateAnnotation);
        anno.setDrawingEnabled(false);
    };
    return { promise, cancel };
}

export function activateRectangleTool() {
    return activateRectangleToolOn(_anno);
}

// main.js — race section
const left  = activateRectangleTool();
const right = activateRectangleToolOn(annoRight);
drawPromise = Promise.race([left.promise, right.promise]).then((coords) => {
    left.cancel();   // no-op on the winner (already cleaned up), removes listener on loser
    right.cancel();
    return coords;
});
```

Note: this changes the return type of `activateRectangleTool` and `activateRectangleToolOn`, so the
single-viewer path at line 686 (`drawPromise = activateRectangleTool()`) also needs updating:
```javascript
drawPromise = activateRectangleTool().promise;
```

---

### CR-02: PUT route does not strip `auto_number_prefix` before persisting — transport field written to `annotations.json`

**File:** `server/routes/annotations.py:127-132`

**Issue:** The POST handler correctly strips the transport-only field before saving (line 105):
```python
auto_number_prefix = record.pop("auto_number_prefix", None)
```
The PUT handler omits this step:
```python
record = payload.model_dump()   # line 127 — auto_number_prefix left in dict
record["id"] = annotation_id
record["created"] = annotations[idx].get("created", now)
record["modified"] = now
annotations[idx] = record      # persisted with auto_number_prefix: null
```

`AnnotationPayload.auto_number_prefix` defaults to `None`, so `model_dump()` always includes
`"auto_number_prefix": null`. Every PUT response and every record updated by PUT will carry this
key in `annotations.json` forever. This pollutes the schema, and if any future code path ever
sends `auto_number_prefix` with a non-null value in a PUT (e.g. a client that echoes back a
POST response), `_next_auto_number` would be confused by the stored prefix values.

**Fix:** Add the pop to `update_annotation`, mirroring the POST handler:

```python
async def update_annotation(series_id: str, annotation_id: str, payload: AnnotationPayload):
    now = datetime.now(timezone.utc).isoformat()
    annotations = _load_annotations(series_id)
    idx = next((i for i, a in enumerate(annotations) if a["id"] == annotation_id), None)
    if idx is None:
        raise HTTPException(status_code=404, detail=f"Annotation not found: {annotation_id}")
    record = payload.model_dump()
    record.pop("auto_number_prefix", None)   # transport-only; must not be persisted
    record["id"] = annotation_id
    record["created"] = annotations[idx].get("created", now)
    record["modified"] = now
    annotations[idx] = record
    _save_annotations(series_id, annotations)
    return record
```

---

### CR-03: `_next_auto_number` uses `startsWith` — user-supplied titles that begin with the prefix inflate the counter

**File:** `server/routes/annotations.py:88-96`

**Issue:** The existing-title set is built by matching any title that begins with the prefix:
```python
existing = {
    a.get("fields", {}).get("title", "")
    for a in annotations
    if a.get("fields", {}).get("title", "").startswith(prefix)
}
```
A curator title of `"IA — ink wash"`, `"LA: Lucas retouch"`, or `"IAXYZ"` all match
`startswith("IA")` / `startswith("LA")` and are counted as occupied counter slots. Five such
manual titles using "IA" cause the next auto-generated label to skip to `IA007` instead of
`IA002`. The counter gap is permanent and cannot be closed without manual JSON surgery.

Conversely, a curator who renames `"IA003"` to `"Plate mark left edge"` frees the slot in the
intent model but the renamed title no longer starts with `"IA"` so the counter correctly
reflects one fewer. That direction works — but the false-positive direction (non-auto titles
counted as auto) does not.

**Fix:** Match only the `{prefix}{digits}` pattern:

```python
import re

def _next_auto_number(annotations: list, prefix: str = "IA") -> str:
    pattern = re.compile(r"^" + re.escape(prefix) + r"\d+$")
    existing = {
        a.get("fields", {}).get("title", "")
        for a in annotations
        if pattern.match(a.get("fields", {}).get("title", ""))
    }
    count = len(existing) + 1
    if count <= 999:
        return f"{prefix}{count:03d}"
    return f"{prefix}{count}"
```

---

## Warnings

### WR-01: Pan sync flag guard is cleared synchronously — does not protect against `canvas-drag` fired by `panTo` within the same call stack

**File:** `frontend/src/viewer/sync.js:32-51`

**Issue:** Both `syncPanLeftToRight` and `syncPanRightToLeft` check and set `isPanSyncing`, but
reset it to `false` in the `finally` block within the same synchronous call. The comment justifies
this by saying `panTo()` on the receiving viewer does not re-fire `canvas-drag`. That is correct
for OSD 4.x in its current implementation, but the guard is structurally broken: if OSD ever
delivers a `canvas-drag` event synchronously during `panTo` (or in a microtask that runs before
the `finally` returns in some engine edge-case), the flag would already be cleared. The two
direction-handlers also share a single flag — meaning `syncPanLeftToRight` would block
`syncPanRightToLeft` even though they guard different directions.

This is a latent risk rather than an observed bug. No action is required before shipping, but the
architecture should be noted for the next sync.js revision.

**Fix (low-priority):** Use direction-specific flags to avoid cross-blocking, and document the
OSD-version assumption explicitly:

```javascript
let isSyncingL2R = false;
let isSyncingR2L = false;

function syncPanLeftToRight() {
    if (isSyncingL2R) return;
    isSyncingL2R = true;
    try { viewerRight.viewport.panTo(viewerLeft.viewport.getCenter(true), true); }
    finally { isSyncingL2R = false; }
}

function syncPanRightToLeft() {
    if (isSyncingR2L) return;
    isSyncingR2L = true;
    try { viewerLeft.viewport.panTo(viewerRight.viewport.getCenter(true), true); }
    finally { isSyncingR2L = false; }
}
```

---

### WR-02: Pop-out sidebar fires the same `jump-to-annotation` message for left and right pane clicks — main window always navigates the left viewer

**File:** `frontend/src/main.js:457-463`

**Issue:** In `_initSidebarPopout()`, `renderComparisonSidebarList` receives identical handlers for
both `onLeftItemClick` and `onRightItemClick`:
```javascript
onLeftItemClick:  (record) => { bc.postMessage({ type: "jump-to-annotation", annotationId: record.id }); },
onRightItemClick: (record) => { bc.postMessage({ type: "jump-to-annotation", annotationId: record.id }); },
```
The main window's receiver (line 772-780) unconditionally calls `_jumpToAnnotation(viewer, record)` —
always the left OSD viewer. Clicking a right-pane annotation in the pop-out navigates the left
viewer, which may not contain or display that annotation.

**Fix:** Include `pane` in the message and branch in the receiver:

```javascript
// pop-out:
onLeftItemClick:  (record) => { bc.postMessage({ type: "jump-to-annotation", annotationId: record.id, pane: "left"  }); },
onRightItemClick: (record) => { bc.postMessage({ type: "jump-to-annotation", annotationId: record.id, pane: "right" }); },

// main window receiver:
if (event.data.type === "jump-to-annotation") {
    const record = getAnnotationById(event.data.annotationId);
    if (record) {
        const target = event.data.pane === "right" && viewerRight ? viewerRight : viewer;
        _jumpToAnnotation(target, record);
        highlightSidebarItem(record.id);
        openForm(record);
    }
}
```

---

### WR-03: `_createLinkedAnnotationPair` pushes to in-memory store then immediately issues a full reload — store briefly holds duplicates and broadcasts twice

**File:** `frontend/src/main.js:413-431`

**Issue:** Lines 413-414 explicitly add both new records to the store:
```javascript
addAnnotation(updatedLeft);
addAnnotation(savedRight);
```
`addAnnotation` fires `_broadcast()` each time. Then line 431 calls
`_refreshAnnotations(currentLeftStateId)`, which calls `await loadAnnotations(currentSeriesId)`,
replacing `_annotations` wholesale from the server. At this point the store has had the two records
*twice*: once from `addAnnotation` and once from the reload. The window is brief (one network round
trip) but during it `getAnnotationsForState` would return duplicates if anything reads the store
between the two events. More practically, the pop-out sidebar receives three rapid broadcast
messages (two from `addAnnotation`, one from `loadAnnotations`) and renders three times, the first
two with a doubled list.

**Fix:** Remove the redundant `addAnnotation` calls. `_refreshAnnotations` performs a full
authoritative reload, making them unnecessary:

```javascript
// lines 413-414 — remove these:
// addAnnotation(updatedLeft);  // redundant; _refreshAnnotations reloads from server
// addAnnotation(savedRight);   // redundant; _refreshAnnotations reloads from server

// Keep the shape-render and form calls:
addAnnotoriousShape(updatedLeft);
if (annoRight) {
    const rightShape = buildAnnotoriousShape(savedRight);
    if (rightShape) annoRight.addAnnotation(rightShape);
}
openForm(updatedLeft);
highlightSidebarItem(updatedLeft.id);
_refreshAnnotations(currentLeftStateId);
```

---

## Info

### IN-01: `initBroadcast` is imported from `store.js` in `main.js` but is never called

**File:** `frontend/src/main.js:14`

**Issue:** `initBroadcast` appears in the import at line 14 but is not invoked anywhere in the
file. The main window manages its own `_broadcastChannel` directly. The unused import creates
ambiguity about whether `store.js`'s internal broadcast mechanism is expected to be active.

**Fix:** Remove `initBroadcast` from the import:
```javascript
import { loadAnnotations, getAnnotationsForState, getAnnotationById,
         addAnnotation, updateAnnotation, clearAnnotations } from "./annotations/store.js";
```

---

_Reviewed: 2026-05-07_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_

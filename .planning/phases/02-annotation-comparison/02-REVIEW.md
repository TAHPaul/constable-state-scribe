---
phase: 02-annotation-comparison
reviewed: 2026-05-07T00:00:00Z
depth: standard
files_reviewed: 3
files_reviewed_list:
  - frontend/src/main.js
  - frontend/src/annotations/overlay.js
  - frontend/src/viewer/sync.js
findings:
  critical: 3
  warning: 5
  info: 2
  total: 10
status: issues_found
---

# Phase 02 (Gap-Closure 02-16 – 02-19): Code Review Report

**Reviewed:** 2026-05-07
**Depth:** standard
**Files Reviewed:** 3
**Status:** issues_found

## Summary

Three source files were reviewed for the gap-closure rounds 02-16 through 02-19: `main.js` (app entry
point), `overlay.js` (Annotorious OSD wrapper), and `sync.js` (viewport synchronisation). The overall
architecture is coherent, the flag-guard pattern in `sync.js` is present as required by CLAUDE.md, and
the series-switch comparison-mode exit, form context sync, and pointer-events fix are all correctly
implemented. Three blockers and five warnings were found.

The most serious issue is in `sync.js`: wiring `animation-finish` on both viewers creates a sync loop
that the existing `isSyncing` guard does not prevent, because the guard is cleared in `finally` before
the receiving viewer's own `animation-finish` event fires. Two further blockers in `main.js` cover
unguarded geometry access in the `onAnnotationUpdate` handler (throws on any annotation whose
`target.selector.geometry` is absent) and a stale-callback risk in the right-pane `updateAnnotation`
handler that can fire against null series/state IDs after comparison mode exits.

---

## Critical Issues

### CR-01: `animation-finish` on the receiving viewer creates a sync loop the `isSyncing` guard does not prevent

**File:** `frontend/src/viewer/sync.js:84-91`

**Issue:** `animation-finish` is wired on both viewers. When `syncZoomLeftToRight` runs
(line 55-66), it sets `isSyncing = true`, calls `viewerRight.viewport.zoomTo(...)` and
`viewerRight.viewport.panTo(...)`, then releases `isSyncing = false` in `finally`. Even
with `immediately = true`, OSD 4.x dispatches `animation-finish` on the receiving viewer
after processing the move (the event is fired by the spring animator's update loop on the
frame the animation completes, which can be the same synchronous call stack or one rAF
later depending on OSD version). By the time `animation-finish` fires on `viewerRight`,
`isSyncing` is already `false`, so `syncZoomRightToLeft` runs, calls
`viewerLeft.viewport.panTo(center, true)`, which triggers `animation-finish` on
`viewerLeft`, which calls `syncZoomLeftToRight` again. The result is a 2-way ping-pong
that runs one iteration per animation frame indefinitely.

The `canvas-scroll` path does not exhibit this because `panTo` does not re-fire
`canvas-scroll`. Only the newly-added `animation-finish` path has this property.

**Fix:** Use a separate boolean flag that is held across the entire animation-finish sync
pair, and remove the `animation-finish` handler from the receiving viewer before
calling `zoomTo`/`panTo`, then re-add it after:

```js
let isAnimFinishSyncing = false;

function syncAnimFinishLeftToRight() {
    if (isAnimFinishSyncing || isSyncing) return;
    isAnimFinishSyncing = true;
    // Temporarily remove the right-viewer animation-finish handler to break the loop
    viewerRight.removeHandler("animation-finish", syncAnimFinishRightToLeft);
    try {
        const zoom   = viewerLeft.viewport.getZoom(true);
        const center = viewerLeft.viewport.getCenter(true);
        viewerRight.viewport.zoomTo(zoom, null, true);
        viewerRight.viewport.panTo(center, true);
    } finally {
        viewerRight.addHandler("animation-finish", syncAnimFinishRightToLeft);
        isAnimFinishSyncing = false;
    }
}

function syncAnimFinishRightToLeft() {
    if (isAnimFinishSyncing || isSyncing) return;
    isAnimFinishSyncing = true;
    viewerLeft.removeHandler("animation-finish", syncAnimFinishLeftToRight);
    try {
        const zoom   = viewerRight.viewport.getZoom(true);
        const center = viewerRight.viewport.getCenter(true);
        viewerLeft.viewport.zoomTo(zoom, null, true);
        viewerLeft.viewport.panTo(center, true);
    } finally {
        viewerLeft.addHandler("animation-finish", syncAnimFinishLeftToRight);
        isAnimFinishSyncing = false;
    }
}
```

Use these dedicated functions (not `syncZoomLeftToRight`/`syncZoomRightToLeft`) for the
`animation-finish` handlers, and update the cleanup function to remove/add the correct
named references.

---

### CR-02: Unguarded geometry destructure in `onAnnotationUpdate` throws on absent `target.selector.geometry`

**File:** `frontend/src/main.js:534-539` (left viewer) and `frontend/src/main.js:260-263` (right viewer)

**Issue:** Both `onAnnotationUpdate` callbacks destructure `newAnnot.target.selector.geometry`
without a null guard:

```js
const { x, y, w, h } = newAnnot.target.selector.geometry;
```

Annotorious 3.x fires `updateAnnotation` in at least two situations where `target`,
`target.selector`, or `target.selector.geometry` can be absent or structurally different:

1. A synthetic update fired internally during `setAnnotations()` in some OSD annotator
   builds uses a reduced annotation object without a `selector`.
2. Point annotations are stored as 1×1 rectangle stubs (`overlay.js:130-137`); they are
   draggable, and when dragged, Annotorious fires `updateAnnotation` with a geometry that
   has `w=0` or `w=1` — correct for display, but meaningless as a coordinate update. The
   destructure succeeds but the subsequent `putAnnotation` silently overwrites the stored
   point coords with `{x, y, w:1, h:1}`.

If `target.selector` is `undefined`, the line throws a `TypeError`. The outer `try/catch`
at lines 541-543 catches it and logs, but `updateAnnotation(saved)` is never reached,
leaving the in-memory store inconsistent with the server.

**Fix:** Guard the access and skip point annotations (whose coords are not updated by drag):

```js
onAnnotationUpdate(async (newAnnot) => {
    if (!newAnnot?.target?.selector?.geometry) return;
    const { x, y, w, h } = newAnnot.target.selector.geometry;
    const record = getAnnotationById(newAnnot.id);
    if (!record) return;
    if (record.type === "point") return;  // point coords managed separately; skip drag update
    const updated = {
        ...record,
        coords: { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) },
    };
    try {
        const saved = await putAnnotation(currentSeriesId, updated.id, updated);
        updateAnnotation(saved);
    } catch (err) {
        console.error("[main] annotation move/resize failed:", err);
    }
});
```

Apply the same guard to the right-pane handler at lines 259-273.

---

### CR-03: Right-pane `updateAnnotation` callback fires against null `currentSeriesId`/`currentRightStateId` after comparison mode exits

**File:** `frontend/src/main.js:259-273`

**Issue:** The `annoRight.on("updateAnnotation", ...)` handler is registered inside the
`initAnnoRight` listener (line 259) and is never explicitly removed. When
`_exitComparisonMode` runs (line 302), it sets `currentSeriesId` (still populated —
series does not change on exit) and `currentRightStateId = null` (line 311), then calls
`viewerRight.destroy()` (line 309). However, OSD's `destroy()` does not guarantee that
the Annotorious annotator (`annoRight`) tears down its event listeners synchronously;
Annotorious holds its own listener list. If any in-flight Annotorious event completes
after `destroy()` returns, the handler fires with `currentRightStateId === null`. The
handler does not check `currentRightStateId` before calling `putAnnotation`:

```js
annoRight.on("updateAnnotation", async (newAnnot) => {
    const { x, y, w, h } = newAnnot.target.selector.geometry;
    const record = getAnnotationById(newAnnot.id);
    if (!record) return;
    const updated = { ...record, coords: { ... } };
    // currentSeriesId and currentRightStateId not checked here
    const saved = await putAnnotation(currentSeriesId, updated.id, updated);
    updateAnnotation(saved);
});
```

`putAnnotation` receives a valid `currentSeriesId` (unchanged by exit), but the annotation
`record` from the store may belong to a state that is no longer the right state, potentially
updating the wrong annotation. In the worst case `currentSeriesId` could also be null if a
series switch immediately follows comparison exit.

**Fix:** Add null guards at the start of the right-pane `updateAnnotation` handler, and
call `annoRight.off("updateAnnotation", handler)` in `_exitComparisonMode`. Since
Annotorious requires the exact same function reference for `off()`, use a named variable:

```js
// inside initAnnoRight:
const _rightUpdateHandler = async (newAnnot) => {
    if (!currentSeriesId || !currentRightStateId) return;
    if (!newAnnot?.target?.selector?.geometry) return;
    // ... rest unchanged
};
annoRight.on("updateAnnotation", _rightUpdateHandler);

// store reference for cleanup:
annoRight._rightUpdateHandler = _rightUpdateHandler;
```

In `_exitComparisonMode`, before `viewerRight.destroy()`:
```js
if (annoRight?._rightUpdateHandler) {
    annoRight.off("updateAnnotation", annoRight._rightUpdateHandler);
}
```

---

## Warnings

### WR-01: `_restoreNav` closure captures `osdCanvas` at tool-activation time; stale if OSD re-creates the canvas element during drawing

**File:** `frontend/src/main.js:571-596`

**Issue:** `osdCanvas` is queried once at line 571
(`document.querySelector("#osd-viewer canvas")`) and closed over by `_restoreNav`. If
OSD replaces or resets the canvas element during the async draw operation (e.g., on a
`loadState` call triggered by a concurrent filmstrip click), `_restoreNav` will clear
`pointerEvents` on a detached node. The live canvas retains `pointer-events: none`,
leaving the viewer unresponsive after drawing completes.

**Fix:** Re-query the canvas at restore time rather than capturing the reference:

```js
const _restoreNav = () => {
    viewer.setMouseNavEnabled(true);
    viewer.gestureSettingsMouse.clickToZoom = true;
    viewer.gestureSettingsMouse.scrollToZoom = true;
    const liveCanvas = document.querySelector("#osd-viewer canvas");
    if (liveCanvas) liveCanvas.style.pointerEvents = "";
    if (viewerRight) {
        viewerRight.setMouseNavEnabled(true);
        viewerRight.gestureSettingsMouse.clickToZoom = true;
        viewerRight.gestureSettingsMouse.scrollToZoom = true;
        const liveCanvasRight = document.querySelector("#osd-viewer-right canvas");
        if (liveCanvasRight) liveCanvasRight.style.pointerEvents = "";
    }
    btn.setAttribute("aria-pressed", "false");
    document.getElementById("viewer-pane")?.classList.remove("viewer-pane--tool-active");
};
```

---

### WR-02: Filmstrip reorder callback omits `currentLeftStateId`, `updateFormContext`, and `_refreshAnnotations`

**File:** `frontend/src/main.js:727-733`

**Issue:** The callback passed to `openReorderModal` re-registers the filmstrip click handler
(line 727), but the inner handler only calls `loadState`, `setActiveState`, and
`updateActiveItem`. After a reorder, clicking any filmstrip item loads the tile but does
not update `currentLeftStateId`, does not call `updateFormContext`, and does not call
`_refreshAnnotations`. The annotation overlay, sidebar, and form therefore show stale
data from the state that was active before the reorder.

Compare the primary filmstrip callback at lines 448-452 which does all four updates.

**Fix:**
```js
renderFilmstrip(currentSeriesId, refreshed, activeId, (state) => {
    loadState(viewer, state.dzi_url);
    setActiveState(state.id);
    updateActiveItem(state.id);
    currentLeftStateId = state.id;
    updateFormContext(currentSeriesId, state.id);
    _refreshAnnotations(state.id);
});
```

---

### WR-03: Single-state sidebar fallback in comparison mode omits `updateFormContext` before `openForm`

**File:** `frontend/src/main.js:88-95`

**Issue:** When `isComparisonMode` is `true` but `currentRightStateId` is `null` (right
pane not yet loaded), `_refreshAnnotations` falls through to the single-state `else`
branch and renders the sidebar without calling `updateFormContext`. The comparison
sidebar click handlers at lines 74 and 80 both call `updateFormContext` before
`openForm`, but the fallback path at line 89 does not:

```js
onItemClick: (record) => {
    _jumpToAnnotation(viewer, record);
    // updateFormContext missing here
    openForm(record);
    highlightSidebarItem(record.id);
},
```

If the user loads comparison mode, clicks a sidebar item before loading a right state,
and then edits and saves the annotation, `form.js` uses `_currentStateId` which was
last set during the initial `loadSeries` call and may differ from `currentLeftStateId`
after any subsequent filmstrip click.

**Fix:**
```js
onItemClick: (record) => {
    _jumpToAnnotation(viewer, record);
    updateFormContext(currentSeriesId, currentLeftStateId);
    openForm(record);
    highlightSidebarItem(record.id);
},
```

---

### WR-04: `_createLinkedAnnotationPair` does not await `_refreshAnnotations` before calling `_refreshRightAnnotations`; sidebar render order is non-deterministic

**File:** `frontend/src/main.js:396-401`

**Issue:** At line 396, `_refreshAnnotations(currentLeftStateId)` is called without
`await`. It is async and performs a network request (`loadAnnotations`). At line 399,
`await _refreshRightAnnotations(currentRightStateId)` is called, which also issues
`loadAnnotations`. Both functions re-render the sidebar (comparison sidebar) on
completion. Whichever network response arrives last sets the final sidebar state.
The two concurrent `loadAnnotations` calls can interleave their writes to the shared
in-memory store (`_annotations` in `store.js`), and the sidebar rendered by the earlier
settler is immediately overwritten by the later one — but the overwrite may use a
snapshot that does not include the newly-created records added via `addAnnotation` at
lines 378-379.

**Fix:** Await the left-pane refresh before starting the right-pane refresh:

```js
await _refreshAnnotations(currentLeftStateId);
if (isComparisonMode && currentRightStateId) {
    await _refreshRightAnnotations(currentRightStateId);
}
```

---

### WR-05: `onAnnotationUpdate` and `onAnnotationClick` in `overlay.js` accumulate listeners if called more than once per `_anno` lifetime; no cleanup mechanism is exposed

**File:** `frontend/src/annotations/overlay.js:111-121`

**Issue:** Both exported functions call `_anno.on(...)`, which adds an additional
listener on every call. Annotorious does not deduplicate handlers. In the current
`main.js` flow each is called exactly once (inside the one-shot `initAnnotorious`
handler), so the bug is latent. However:

1. If `initOverlay` is called again (replacing `_anno`), any new call to
   `onAnnotationClick`/`onAnnotationUpdate` silently registers on the new `_anno`
   without cleaning up the old one.
2. There is no way for the caller to unregister a previously-registered callback.
   This makes testing and future refactoring fragile.

**Fix:** Return a cleanup function from each export:

```js
export function onAnnotationUpdate(callback) {
    if (!_anno) return () => {};
    const handler = (newAnnot, prevAnnot) => callback(newAnnot, prevAnnot);
    _anno.on("updateAnnotation", handler);
    return () => { if (_anno) _anno.off("updateAnnotation", handler); };
}

export function onAnnotationClick(callback) {
    if (!_anno) return () => {};
    const handler = (annot) => callback(annot.id);
    _anno.on("clickAnnotation", handler);
    return () => { if (_anno) _anno.off("clickAnnotation", handler); };
}
```

---

## Info

### IN-01: `clearStack` is the only symbol from `undo.js` used in `main.js` after undo/redo removal; import is effectively a dead-code import

**File:** `frontend/src/main.js:18` and `frontend/src/main.js:431`

**Issue:** `clearStack as undoClearStack` is imported and used once at line 431 to clear the
undo history on series switch. All other undo module interactions (`execute`, `undo`,
`redo`, command classes) have been removed. The call to `undoClearStack()` is still
meaningful as a defensive guard, but the intent is ambiguous — it is not clear to a
future reader whether undo is temporarily removed or permanently abandoned.

**Fix:** Add a comment near the import noting the intentional removal:

```js
// undoClearStack is retained to flush stale history on series switch;
// undo/redo keyboard shortcuts removed in plan 02-16 (pending UX decision).
import { clearStack as undoClearStack } from "./annotations/undo.js";
```

---

### IN-02: `onAnnotationUpdate` callback comment says "receives (newAnnot, prevAnnot)" but callers ignore `prevAnnot`

**File:** `frontend/src/annotations/overlay.js:118`

**Issue:** The comment on line 118 documents the callback signature as
`(newAnnot, prevAnnot)`. The export correctly forwards both arguments. All current
callers only use `newAnnot`. This is not a bug, but a reader implementing a new
`onAnnotationUpdate` subscriber expecting `prevAnnot` to be populated would find it
works as documented. A positive note worth preserving explicitly.

**Fix:** No code change required. Consider adding a note that `prevAnnot` is forwarded
correctly but intentionally unused by current callers.

---

_Reviewed: 2026-05-07_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_

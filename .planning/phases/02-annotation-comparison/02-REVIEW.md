---
phase: 02-annotation-comparison
reviewed: 2026-05-06T00:00:00Z
depth: standard
files_reviewed: 7
files_reviewed_list:
  - frontend/index.html
  - frontend/src/main.js
  - frontend/src/annotations/form.js
  - server/routes/annotations.py
  - frontend/src/annotations/sidebar.js
  - frontend/src/styles/sidebar.css
  - frontend/src/viewer/sync.js
findings:
  critical: 2
  warning: 4
  info: 2
  total: 8
status: issues_found
---

# Phase 02: Code Review Report

**Reviewed:** 2026-05-06
**Depth:** standard
**Files Reviewed:** 7
**Status:** issues_found

## Summary

Reviewed the Phase 2 gap-closure implementation covering: series-id fix in form.js delete/breaklink handlers, auto-number counter logic in annotations.py, rAF throttle in sync.js, linked-metadata fire-and-forget sync in form.js, and partner title display in sidebar.js and form.js.

The rAF throttle and flag-guard implementation in sync.js are structurally correct. The auto-number counter, partner title display, XSS escaping, and linked metadata sync are correctly implemented. However two blocker-level bugs exist: (1) the right-pane Annotorious overlay is not cleared after a linked-annotation delete or break-link, leaving stale shapes visible; (2) a null `survivingBefore` in the breaklink confirm path passes `null` as the first constructor argument to `BreakLink`, crashing the undo reverse operation with an unhandled TypeError. Four warnings cover: a theoretical ping-pong sync oscillation if OSD fires `update-viewport` on no-op viewport mutations; null `partnerBefore` causing silent undo failure for breaklink; `onSave` not refreshing the right pane after linked-metadata sync; and the auto-number title becoming non-unique after deletions.

---

## Critical Issues

### CR-01: Stale right-pane Annotorious shapes after delete or break-link

**File:** `frontend/src/main.js:449-455` and `frontend/src/annotations/form.js:400,427`

**Issue:** When the user deletes a linked annotation pair or breaks a link, `removeAnnotoriousShape(linkedId)` in `form.js` only operates on the left-viewer's `_anno` instance (via `overlay.js`). The right-pane uses a separate `annoRight` instance that is never touched. The `onDelete` and `onBreakLink` callbacks in `main.js` only call `_refreshAnnotations(currentLeftStateId)` — they do not call `_refreshRightAnnotations(currentRightStateId)`. The deleted or unlinked partner shape therefore remains rendered in the right viewer until the user navigates to a different state.

`overlay.js:62-65` confirms `removeAnnotoriousShape` is scoped to `_anno` only:
```js
export function removeAnnotoriousShape(id) {
    if (!_anno) return;          // _anno is left-viewer only
    _anno.removeAnnotation(id);
    _linkedIds.delete(id);
}
```

**Fix:** In `main.js`, add a right-pane refresh inside both `onDelete` and `onBreakLink`:
```js
onDelete: (deletedRecord, partnerRecord) => {
    undoExecute(new DeleteAnnotation(currentSeriesId, deletedRecord, partnerRecord || null));
    _refreshAnnotations(currentLeftStateId);
    if (isComparisonMode && currentRightStateId) {
        _refreshRightAnnotations(currentRightStateId);
    }
},
onBreakLink: (survivingRecord, partnerRecord) => {
    undoExecute(new BreakLink(currentSeriesId, survivingRecord, partnerRecord));
    _refreshAnnotations(currentLeftStateId);
    if (isComparisonMode && currentRightStateId) {
        _refreshRightAnnotations(currentRightStateId);
    }
},
```

---

### CR-02: Null `survivingBefore` passed to `BreakLink` constructor crashes undo

**File:** `frontend/src/annotations/form.js:417-431`

**Issue:** `survivingBefore = getAnnotationById(recordId)` can return `null` if the annotation is no longer in the in-memory store (e.g., after a `loadAnnotations` reload between the time the user opens the break-link confirm and the time they click "Yes, break link"). When `survivingBefore` is `null`, line 431 still executes unconditionally:

```js
if (_onBreakLink) _onBreakLink(survivingBefore, partnerBefore);
// survivingBefore may be null here
```

In `main.js`, this becomes `new BreakLink(currentSeriesId, null, partnerBefore)`. When the user attempts to undo, `BreakLink.reverse()` in `undo.js:233` executes:

```js
const restored = await putAnnotation(this.seriesId, this.survivingRecord.id, {...});
// TypeError: Cannot read properties of null (reading 'id')
```

The error is caught by the undo stack's catch handler and logged silently, but the annotation state is left inconsistent: the partner was deleted from the server and the surviving annotation still has a dangling `linked_annotation_id` on disk with no undo path.

**Fix:** Guard against null `survivingBefore` before proceeding with the breaklink mutation. Do not proceed if the surviving record cannot be confirmed:

```js
const survivingBefore = getAnnotationById(recordId);
const partnerBefore = getAnnotationById(linkedId);

if (!survivingBefore) {
    console.error("[form] break-link aborted: surviving annotation not found in store");
    closeForm();
    return;
}
// ... rest of breaklink logic unchanged
```

---

## Warnings

### WR-01: rAF flag-guard does not prevent cross-frame sync oscillation

**File:** `frontend/src/viewer/sync.js:29-68`

**Issue:** The `isSyncing` flag is set to `true` before `panTo`/`zoomTo` and reset to `false` in the `finally` block within the same rAF callback. Because `panTo(center, true)` with `immediately=true` fires `update-viewport` on the target viewer **synchronously** (OSD calls `update()` inside `panTo`), the opposite sync handler queues a new rAF while `isSyncing` is still `true` — correctly suppressed at queue time. However, `isSyncing` is set back to `false` in `finally` before that queued rAF fires. On the next frame, the opposite handler sees `isSyncing = false` and proceeds to sync back, which again queues a rAF on the first direction, and so on.

If OSD fires `update-viewport` even when the resulting viewport state is identical to the current state (OSD's `update()` fires the event unconditionally), this creates an unbounded one-rAF-per-frame ping-pong loop that never terminates. Whether OSD suppresses no-op updates depends on OSD internals and is not guaranteed across versions.

**Fix:** Add a delta-check to skip the sync when the viewports are already in agreement:

```js
function syncLeftToRight() {
    if (rafLeft !== null) { cancelAnimationFrame(rafLeft); rafLeft = null; }
    rafLeft = requestAnimationFrame(() => {
        rafLeft = null;
        if (isSyncing) return;
        isSyncing = true;
        try {
            const center = viewerLeft.viewport.getCenter(true);
            const zoom   = viewerLeft.viewport.getZoom(true);
            const rCenter = viewerRight.viewport.getCenter(true);
            const rZoom   = viewerRight.viewport.getZoom(true);
            const EPS = 1e-9;
            if (Math.abs(center.x - rCenter.x) < EPS &&
                Math.abs(center.y - rCenter.y) < EPS &&
                Math.abs(zoom - rZoom) < EPS) return;
            viewerRight.viewport.panTo(center, true);
            viewerRight.viewport.zoomTo(zoom, null, true);
        } finally {
            isSyncing = false;
        }
    });
}
```

Apply the same delta-check to `syncRightToLeft`.

---

### WR-02: Null `partnerBefore` causes silent undo failure in break-link

**File:** `frontend/src/annotations/form.js:418,426,431`

**Issue:** `partnerBefore = getAnnotationById(linkedId)` returns `null` if the partner annotation is not in the in-memory store (e.g., the right-pane state was never loaded). Line 426 handles the DELETE call gracefully via `partnerBefore?.series_id || _currentSeriesId`. However, line 431 passes `null` as the second argument to `_onBreakLink` without any guard:

```js
if (_onBreakLink) _onBreakLink(survivingBefore, partnerBefore);
// partnerBefore may be null
```

In `undo.js`, `BreakLink.reverse()` at line 224 then executes:
```js
const restoredPartner = await postAnnotation(this.seriesId, {
    ...this.partnerRecord,  // spread of null -> {}
    id: undefined, created: undefined, modified: undefined,
});
```
Spreading `null` produces `{}`, so the POST body lacks `type`, `state_id`, `series_id`, and `coords`. The server returns HTTP 422. The undo operation fails silently (caught by the undo stack error handler), leaving the surviving annotation permanently unlinked with no undo path.

**Fix:** Skip the `_onBreakLink` call (and therefore the undo registration) when `partnerBefore` is null, since undo is impossible without the partner's data:

```js
if (_onBreakLink && partnerBefore) {
    _onBreakLink(survivingBefore, partnerBefore);
} else if (!partnerBefore) {
    console.warn("[form] break-link: partner not in store; undo will not be available");
}
```

---

### WR-03: `onSave` does not refresh the right-pane overlay after linked-metadata sync

**File:** `frontend/src/main.js:440-448` and `frontend/src/annotations/form.js:288-296`

**Issue:** When the user edits a linked annotation's fields and saves, `form.js` fire-and-forgets a PUT to the partner annotation to propagate the same fields (lines 288-295). The partner's in-memory record is updated via `updateAnnotation(updatedPartner)`. However, the `onSave` callback in `main.js` (line 447) only calls `_refreshAnnotations(currentLeftStateId)`, which calls `setOverlayAnnotations` on the left viewer. The right-pane Annotorious overlay and sidebar are not refreshed. If the right pane is active, its sidebar list continues to show the partner's old title, and the `sidebar-item-linked-ref` in the left sidebar also shows stale partner data until a manual state navigation.

**Fix:** After a successful save of a linked annotation, also refresh the right pane:

```js
onSave: (savedRecord, previousRecord) => {
    if (previousRecord) {
        undoExecute(new EditAnnotation(currentSeriesId, previousRecord, savedRecord));
    } else {
        undoExecute(new PlaceAnnotation(currentSeriesId, savedRecord));
    }
    _refreshAnnotations(currentLeftStateId);
    if (isComparisonMode && currentRightStateId && savedRecord.linked_annotation_id) {
        _refreshRightAnnotations(currentRightStateId);
    }
},
```

---

### WR-04: Auto-number title is non-unique after annotation deletions

**File:** `server/routes/annotations.py:77-87`

**Issue:** `_next_auto_number` derives the next label from `len(annotations) + 1`, where `annotations` is the current live list (deleted annotations are not included). If annotations are deleted, the count decreases and the next auto-number can collide with a previously-assigned label. For example: create A001 and A002, then delete A001. The list has length 1. The next annotation created gets `len=1 + 1 = 2` → "A002" — a duplicate of the existing A002. The researcher now sees two annotations both titled "A002" in the sidebar, which is misleading.

```python
def _next_auto_number(annotations: list) -> str:
    count = len(annotations) + 1   # non-monotonic after deletions
    if count <= 999:
        return f"A{count:03d}"
    return f"A{count}"
```

**Fix:** Scan existing auto-number titles to find the highest used number, then increment:

```python
import re

def _next_auto_number(annotations: list) -> str:
    max_n = 0
    for a in annotations:
        title = a.get("fields", {}).get("title", "")
        m = re.fullmatch(r"A(\d+)", title)
        if m:
            max_n = max(max_n, int(m.group(1)))
    count = max_n + 1
    return f"A{count:03d}" if count <= 999 else f"A{count}"
```

---

## Info

### IN-01: `config.toml` contains a hardcoded absolute path to a developer machine

**File:** `config.toml:1`

**Issue:** The file committed to the repository contains `image_root = "/Users/paulvanlaar/Documents/Academics/Fitzwilliam/Projects/Constable_Lucas/Prints"` — an absolute path specific to one developer's local filesystem. Anyone else running the project must edit this file before the server starts, and the committed path leaks the developer's filesystem layout.

**Fix:** Add `config.toml` to `.gitignore` and provide a `config.toml.example` with a placeholder path:
```toml
# config.toml.example — copy to config.toml and set image_root to your local tile directory
image_root = "/path/to/image_root"
port = 8000
```

---

### IN-02: `_escapeHtml` is duplicated across three modules

**File:** `frontend/src/main.js:48-50`, `frontend/src/annotations/form.js:520-522`, `frontend/src/annotations/sidebar.js:83-85`

**Issue:** The same four-line `_escapeHtml` function is copy-pasted verbatim into three different modules. Any future change (e.g., adding `"` escaping for attribute contexts) must be applied in three places and could be missed in one.

**Fix:** Extract to a shared utility module and import from it:

```js
// frontend/src/utils/escape.js
export function escapeHtml(str) {
    return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
}
```

---

_Reviewed: 2026-05-06_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_

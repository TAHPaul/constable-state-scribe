---
phase: 02-annotation-comparison
reviewed: 2026-05-06T00:00:00Z
depth: standard
files_reviewed: 16
files_reviewed_list:
  - frontend/index.html
  - frontend/src/annotations/form.js
  - frontend/src/annotations/overlay.js
  - frontend/src/annotations/sidebar.js
  - frontend/src/annotations/store.js
  - frontend/src/annotations/undo.js
  - frontend/src/api/client.js
  - frontend/src/main.js
  - frontend/src/styles/annotation.css
  - frontend/src/styles/comparison.css
  - frontend/src/styles/layout.css
  - frontend/src/styles/sidebar.css
  - frontend/src/styles/tokens.css
  - frontend/src/viewer/sync.js
  - server/main.py
  - server/routes/annotations.py
findings:
  critical: 5
  warning: 4
  info: 3
  total: 12
status: issues_found
---

# Phase 02: Code Review Report

**Reviewed:** 2026-05-06
**Depth:** standard
**Files Reviewed:** 16
**Status:** issues_found

## Summary

Phase 2 implements the annotation system (placement, edit, delete, undo, comparison mode, linked pairs, sidebar, pop-out). The architecture is mostly sound: the atomic-write constraint is correctly honoured, the viewport-sync flag-guard pattern is correctly implemented, and coordinate space is correctly handled throughout.

Five blockers were identified: two data-corruption bugs in the undo system (deleted annotation cannot be restored correctly; undoing a linked-pair placement leaves a dangling server record), two logic bugs in comparison mode (right-viewer annotations never respond to click; linked-annotation style accumulates stale IDs when switching right-pane states), and one XSS vulnerability via unescaped state IDs in innerHTML. Four warnings cover a leaking document-level event listener, a sidebar render that ignores active pane context, a missing server-side input schema, and a dead CSS declaration. Three info items round out minor observations.

---

## Critical Issues

### CR-01: DeleteAnnotation undo restores an empty/incomplete record

**File:** `frontend/src/main.js:424-426` / `frontend/src/annotations/form.js:385-386`

**Issue:** The `onDelete` callback signature passes only the deleted annotation's **ID** (a string) to `main.js`, not the full record object. By the time the callback fires, `form.js` has already called `removeAnnotation(_currentRecord.id)` (line 385), which erases the record from the in-memory store. `main.js` then calls `getAnnotationById(deletedId)` (line 425) and gets `null`, so it falls back to `{ id: deletedId }`. This sparse object — with no `type`, `coords`, `fields`, `state_id`, or `series_id` — is passed to `new DeleteAnnotation(...)` and stored on the undo stack. When the user presses Ctrl+Z, `DeleteAnnotation.reverse()` calls `postAnnotation` with `{ ...this.record, id: undefined }`, which posts `{}` to the server. The server stores the blank annotation. The restored annotation is invisible and uneditable.

**Fix:** Pass the full record object from `form.js` instead of just the ID. `_currentRecord` is still in scope at the point `_onDelete` is called:

```js
// form.js line 386 — change this:
if (_onDelete) _onDelete(_currentRecord.id, partnerRecord);

// to this:
if (_onDelete) _onDelete(_currentRecord, partnerRecord);
```

Then update `main.js` to match:

```js
// main.js — change:
onDelete: (deletedId, partnerRecord) => {
    const deleted = getAnnotationById(deletedId) || { id: deletedId };
    undoExecute(new DeleteAnnotation(currentSeriesId, deleted, partnerRecord || null));

// to:
onDelete: (deletedRecord, partnerRecord) => {
    undoExecute(new DeleteAnnotation(currentSeriesId, deletedRecord, partnerRecord || null));
```

Also update the comment in `form.js` line 12: `// called with (deletedRecord, partnerRecord)`.

---

### CR-02: Undoing a linked-pair placement leaves an orphan annotation on the server

**File:** `frontend/src/main.js:266-318`

**Issue:** `_createLinkedAnnotationPair` creates two server-side records (left and right) then calls `undoExecute(new PlaceAnnotation(currentSeriesId, updatedLeft))` — tracking only the **left** record. `PlaceAnnotation.reverse()` deletes only `savedRecord.id` (the left record). The right record (`savedRight`) remains on the server with `linked_annotation_id` pointing to the now-deleted left UUID. This dangling annotation is invisible (it belongs to the right state which may not be currently shown) but will be returned in subsequent `GET /annotations` calls, polluting the store and breaking any future attempt to navigate to that state in single-view mode.

**Fix:** Create a compound undo command (or extend `PlaceAnnotation`) to track both records. The simplest approach is a new `PlaceLinkedPair` command class in `undo.js`:

```js
export class PlaceLinkedPair {
    constructor(seriesId, leftRecord, rightRecord) {
        this.seriesId = seriesId;
        this.leftRecord = leftRecord;
        this.rightRecord = rightRecord;
        this._applied = true;
    }

    async apply() {
        if (this._applied) { this._applied = false; return; }
        // Re-POST both, re-link
        const left = await postAnnotation(this.seriesId, { ...this.leftRecord, id: undefined, linked_annotation_id: null });
        const right = await postAnnotation(this.seriesId, { ...this.rightRecord, id: undefined, linked_annotation_id: left.id });
        const updated = await putAnnotation(this.seriesId, left.id, { ...left, linked_annotation_id: right.id });
        this.leftRecord = updated;
        this.rightRecord = right;
        addAnnotation(updated); addAnnotoriousShape(updated);
        addAnnotation(right);
    }

    async reverse() {
        await deleteAnnotation(this.seriesId, this.leftRecord.id).catch(() => {});
        removeAnnotation(this.leftRecord.id); removeAnnotoriousShape(this.leftRecord.id);
        await deleteAnnotation(this.seriesId, this.rightRecord.id).catch(() => {});
        removeAnnotation(this.rightRecord.id);
    }
}
```

Replace the `undoExecute(new PlaceAnnotation(...))` call in `_createLinkedAnnotationPair` with `undoExecute(new PlaceLinkedPair(currentSeriesId, updatedLeft, savedRight))`.

---

### CR-03: Right-viewer annotation shapes are never clickable

**File:** `frontend/src/main.js:188-196`

**Issue:** When entering comparison mode, `annoRight` is created and its `setAnnotations` / `setStyle` methods are wired. However, no `clickAnnotation` event listener is ever attached to `annoRight`. Clicking an annotation shape on the right-viewer pane fires no handler — the form never opens for right-pane annotations. Users can place new annotations from the left pane but cannot edit or view existing right-pane annotations by clicking their shapes. The sidebar click path still works (if the right pane is active), but this is the primary expected interaction.

**Fix:** Wire the `clickAnnotation` event on `annoRight` inside the `open` handler where `annoRight` is created:

```js
// inside viewerRight.addHandler("open", function initAnnoRight() { ... })
annoRight.on("clickAnnotation", (annotatoriousAnnot) => {
    const record = getAnnotationById(annotatoriousAnnot.id);
    if (record) {
        _setActivePaneSide("right");
        updateFormContext(currentSeriesId, currentRightStateId);
        highlightSidebarItem(annotatoriousAnnot.id);
        openForm(record);
    }
});
```

---

### CR-04: _linkedAnnotationIds accumulates stale IDs across right-pane state changes

**File:** `frontend/src/main.js:82-92`

**Issue:** `_refreshRightAnnotations` updates `_linkedAnnotationIds` by calling `.add()` for each linked annotation in the new state (line 87). It never calls `.clear()` first. When the user Ctrl+clicks a different state into the right pane (switching from state B to state C), IDs from state B remain in `_linkedAnnotationIds`. Any annotation in state C whose UUID happens to match a linked ID from state B will be styled blue (linked) when it should be styled amber (independent). Because UUIDs are not reused, exact collisions won't occur — but the Set will grow unboundedly across multiple state switches within one comparison session, leaking memory and causing incorrect style calculations if the same annotation ID ever appears in two different states (which can happen after `PlaceAnnotation` redo reassigns a UUID).

**Fix:** Clear the set at the start of `_refreshRightAnnotations` before re-populating it:

```js
async function _refreshRightAnnotations(stateId) {
    if (!currentSeriesId || !annoRight) return;
    await loadAnnotations(currentSeriesId);
    const stateAnnots = getAnnotationsForState(stateId);
    // Clear before re-populating — prevents stale IDs from previous right-pane states
    _linkedAnnotationIds.clear();
    stateAnnots.filter(a => a.linked_annotation_id !== null).forEach(a => _linkedAnnotationIds.add(a.id));
    ...
}
```

---

### CR-05: State IDs interpolated into innerHTML without escaping

**File:** `frontend/src/main.js:145-147`

**Issue:** `_updateStateLabel` sets `label.innerHTML` using template literals that embed `currentLeftStateId` and `currentRightStateId` directly (lines 145, 147). These IDs originate from directory names on the filesystem, which the server returns via `list_series()` / `list_states()` with no sanitisation. A filesystem directory named `<img src=x onerror=alert(1)>` (or any valid directory name on macOS/Linux) would execute arbitrary JavaScript in the browser. This is an internal tool, but the attack surface exists for any user with filesystem write access to `IMAGE_ROOT`.

**Fix:** Add an `_escapeHtml` helper to `main.js` (it already exists in `form.js` and `sidebar.js`) and apply it to all state/series IDs before interpolation:

```js
function _escapeHtml(str) {
    return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// in _updateStateLabel:
label.innerHTML = `<span class="state-label-left">${_escapeHtml(currentLeftStateId)}</span>...`;
```

---

## Warnings

### WR-01: Document-level click listener leaks on every form open

**File:** `frontend/src/annotations/form.js:185-187`

**Issue:** `_buildTagInput` registers a `document` capture-phase click listener to close the autocomplete dropdown. This listener is added every time `_renderFields` is called, which happens on every `openForm` / `openFormForNew` call. The listener is never removed. After the user opens the form 10 times, there are 10 identical listeners running on every document click. Each one queries `area.contains(e.target)` — and because `area` is a stale DOM node (removed via `body.innerHTML = ""`), `area.contains` will return `false` on every click, causing the (already-gone) dropdown to be "hidden" repeatedly. The accumulation is harmless in small sessions but will degrade performance over extended use.

**Fix:** Use an `AbortController` to remove the listener when the form body is cleared:

```js
// In _renderFields, before body.innerHTML = "":
if (window._formDropdownAbort) window._formDropdownAbort.abort();
window._formDropdownAbort = new AbortController();

// In _buildTagInput, pass the signal:
document.addEventListener("click", (e) => {
    if (!area.contains(e.target)) dropdown.style.display = "none";
}, { capture: true, signal: window._formDropdownAbort.signal });
```

---

### WR-02: _refreshAnnotations always overwrites the sidebar ignoring active pane

**File:** `frontend/src/main.js:65-80`

**Issue:** `_refreshAnnotations(stateId)` unconditionally calls `renderSidebarList` with left-pane annotations (lines 70-77). In comparison mode, if the user has selected the right pane as active (`_activePaneSide === "right"`), any operation that triggers `_refreshAnnotations` (save, delete, undo, state load) will replace the right-pane sidebar contents with left-pane annotations. The active pane indicator (CSS `viewer-pane--active`) still shows the right pane selected, but the sidebar shows the wrong state's annotations. Clicking a sidebar item then fires `_jumpToAnnotation(viewer, ...)` targeting the left viewer — navigating the wrong viewer.

**Fix:** Check `_activePaneSide` before rendering, or always call `_setActivePaneSide` after refresh to re-sync:

```js
async function _refreshAnnotations(stateId) {
    if (!currentSeriesId) return;
    await loadAnnotations(currentSeriesId);
    const stateAnnots = getAnnotationsForState(stateId);
    setOverlayAnnotations(stateAnnots);
    // Only update sidebar if left pane is active (or not in comparison mode)
    if (!isComparisonMode || _activePaneSide === "left") {
        renderSidebarList(stateAnnots, {
            onItemClick: (record) => {
                _jumpToAnnotation(viewer, record);
                openForm(record);
                highlightSidebarItem(record.id);
            },
        });
    }
    _updateStateLabel();
    _broadcastAnnotations();
}
```

---

### WR-03: No server-side schema validation on annotation POST/PUT

**File:** `server/routes/annotations.py:61-70` and `73-86`

**Issue:** Both `create_annotation` and `update_annotation` accept `payload: dict` with no Pydantic model. The server assigns `id`/`created`/`modified` but stores any other keys the client sends, including missing required fields (`type`, `coords`, `state_id`, `fields`). A client bug or a crafted request can persist a structurally invalid annotation that later crashes the frontend when it tries to access `record.coords.x` or `record.type`. The `/api/series/{series_id}/annotations/{annotation_id}` PUT also does not validate that the payload's content is appropriate for the annotation type.

**Fix:** Define a minimal Pydantic model:

```python
from pydantic import BaseModel
from typing import Any, Optional

class AnnotationPayload(BaseModel):
    type: str
    state_id: str
    series_id: str
    coords: dict[str, Any]
    fields: dict[str, Any] = {}
    linked_annotation_id: Optional[str] = None

@router.post("/series/{series_id}/annotations", status_code=201)
async def create_annotation(series_id: str, payload: AnnotationPayload):
    ...
```

---

### WR-04: Linked-pair right annotation not shown in right sidebar after creation

**File:** `frontend/src/main.js:266-318`

**Issue:** `_createLinkedAnnotationPair` adds the right-pane annotation shape to `annoRight` directly (line 302-305) but never calls `_refreshRightAnnotations`. If `_activePaneSide === "right"` at the time of placement, the sidebar (which `_refreshAnnotations` just filled with left-pane data — see WR-02) will not show the newly created right-pane annotation. The user must switch panes or navigate away and back to see the new entry in the right sidebar.

**Fix:** After the `_refreshAnnotations(currentLeftStateId)` call at line 317, add:

```js
if (isComparisonMode && currentRightStateId) {
    await _refreshRightAnnotations(currentRightStateId);
}
```

---

## Info

### IN-01: CSS .viewer-pane-label has a dead display:none declaration

**File:** `frontend/src/styles/comparison.css:5`

**Issue:** The `.viewer-pane-label` rule block contains `display: none` on line 5 immediately followed by `display: flex` on line 15 within the **same rule block**. The `none` declaration is dead — it is immediately overridden by `flex` in the cascade. The comment "hidden in single-view mode" belongs to the `:not(.comparison-mode)` selector on line 24, not to the base rule. The dead declaration causes confusion about what the actual default is.

**Fix:** Remove the dead `display: none` from the base rule and update the comment:

```css
/* Viewer pane state label — hidden in single-view mode via :not(.comparison-mode) below */
.viewer-pane-label {
  position: absolute;
  /* ... other properties ... */
  display: flex;
  /* ... */
}
```

---

### IN-02: getProjectJson() is called on every form open (unnecessary network round-trip)

**File:** `frontend/src/annotations/form.js:104`

**Issue:** `_renderFields` calls `getProjectJson()` every time the form is opened to retrieve `annotation_fields` and `vocabulary`. These rarely change between annotation operations within a session. The round-trip adds latency on each open and means the form can silently fail to load fields if the server is momentarily unavailable (the `try/catch` on line 103-104 swallows the error and falls back to defaults, which is at least safe).

**Fix:** Cache the project JSON in a module-level variable with a simple cache-bust on explicit vocabulary edits:

```js
let _cachedProjectJson = null;

async function _getProjectJsonCached(bust = false) {
    if (!_cachedProjectJson || bust) {
        _cachedProjectJson = await getProjectJson();
    }
    return _cachedProjectJson;
}
```

Call `_getProjectJsonCached(true)` after `putProjectJson` in vocab editor / `_addTagChip`.

---

### IN-03: _escapeHtml is duplicated across three modules

**File:** `frontend/src/annotations/form.js:500`, `frontend/src/annotations/sidebar.js:71`

**Issue:** `_escapeHtml` is defined identically in `form.js` and `sidebar.js`, and a third copy would be needed in `main.js` to fix CR-05. This duplication is minor but increases maintenance risk if the implementation ever needs to change (e.g., to also escape `"` for attribute contexts).

**Fix:** Extract to a shared `frontend/src/utils/html.js` module and import from it:

```js
// frontend/src/utils/html.js
export function escapeHtml(str) {
    return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}
```

Note the addition of `"` escaping, which is needed when the value appears inside an HTML attribute (as in `title="${...}"`).

---

_Reviewed: 2026-05-06_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_

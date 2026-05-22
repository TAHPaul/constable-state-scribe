---
phase: 06-state-and-series-notes
reviewed: 2026-05-22T00:00:00Z
depth: standard
files_reviewed: 6
files_reviewed_list:
  - frontend/index.html
  - frontend/src/main.js
  - frontend/src/notes.js
  - frontend/src/styles/notes.css
  - server/routes/annotations.py
  - server/routes/project.py
findings:
  critical: 2
  warning: 3
  info: 2
  total: 7
status: issues_found
---

# Phase 06: Code Review Report

**Reviewed:** 2026-05-22T00:00:00Z
**Depth:** standard
**Files Reviewed:** 6
**Status:** issues_found

## Summary

Phase 06 adds state and series notes (a notes panel with two tabs, server-side storage
inside `annotations.json`, and a `GET`/`PUT /api/series/{id}/notes` endpoint). The
Python backend is generally well-structured. The main bugs are in the JavaScript layer:
a class-name collision on `#notes-btn` causes visible viewer-UI corruption, and unsaved
series notes are silently discarded when the researcher switches series without any prompt.
There is also a minor data-corruption window in `_saveStateNotes` when called before a
state is loaded, and a cosmetic rendering bug caused by applying HTML escaping to a
`textContent` assignment.

---

## Critical Issues

### CR-01: `#notes-btn` carries `class="annot-tool-btn"` — viewer enters spurious "tool active" state on every click

**File:** `frontend/index.html:45`
**Issue:** `#notes-btn` is given `class="annot-tool-btn"`. In `main.js` (line 729)
`querySelectorAll(".annot-tool-btn")` attaches a click handler to *all* elements with
that class, including `#notes-btn` and `#vis-settings-btn`. When the researcher clicks
the notes button:

1. The `main.js` tool-button handler fires *first* (registered at line 729, before
   `initNotesPanel` registers the notes handler at line 406).
2. It resets `aria-pressed="false"` on every `.annot-tool-btn` (cancelling any active
   drawing tool silently).
3. It then sets `aria-pressed="true"` on `#notes-btn` and adds
   `viewer-pane--tool-active` to `#viewer-pane`.
4. Because `btn.dataset.tool` is `undefined` (not `"rectangle"`), the rectangle-drawing
   path is skipped, but the viewer pane remains in tool-active state with the crosshair
   cursor until another tool button is clicked.

Clicking the notes button therefore (a) silently cancels any in-progress rectangle
selection and (b) leaves the viewer in a broken visual state showing the tool-active
cursor with no active tool. The same defect applies to `#vis-settings-btn`.

**Fix:** Remove `class="annot-tool-btn"` from `#notes-btn` and `#vis-settings-btn` in
`index.html`. These are dropdown-toggle buttons, not annotation tool selectors. Add a
separate CSS class for their shared styling (e.g. `toolbar-btn`) if needed.

```html
<!-- Before -->
<button id="vis-settings-btn" class="annot-tool-btn" ...>&#x2699;</button>
<button id="notes-btn" class="annot-tool-btn" ...>&#x1F5D2;</button>

<!-- After -->
<button id="vis-settings-btn" class="toolbar-btn" ...>&#x2699;</button>
<button id="notes-btn" class="toolbar-btn" ...>&#x1F5D2;</button>
```

---

### CR-02: Unsaved series notes silently discarded on series switch — no guard prompt

**File:** `frontend/src/main.js:928-929` / `frontend/src/notes.js:461-463`
**Issue:** When the researcher switches series via the dropdown, `loadSeries()` calls
`notesOnSeriesChange()` (line 584), which unconditionally resets `_isDirtySeries = false`
(line 463 of `notes.js`) without prompting the user. The series-notes textarea content is
lost because the panel is rebuilt for the new series context.

The filmstrip path correctly guards *state* switches with `confirmStateSwitch()` (line 593
of `main.js`), but there is no equivalent guard for:

- Unsaved **series notes** when switching series (always silently discarded).
- Unsaved **state notes** when switching series (also silently discarded — the series
  switch does not call `confirmStateSwitch()`).

**Fix:** Export a `confirmSeriesSwitch()` function from `notes.js` parallel to
`confirmStateSwitch()`, and call it before `loadSeries()` in the `onSeriesSelectChange`
handler:

```js
// notes.js — new export
export function confirmSeriesSwitch() {
    if (!_isDirtyState && !_isDirtySeries) return true;
    return window.confirm("You have unsaved notes. Discard changes and switch series?");
}
```

```js
// main.js — onSeriesSelectChange handler
onSeriesSelectChange(async (seriesId) => {
    if (!confirmSeriesSwitch()) return;
    await loadSeries(seriesId);
});
```

---

## Warnings

### WR-01: `_saveStateNotes` / `_saveSeriesNotes` missing null-guard for `_stateId` / `_seriesId`

**File:** `frontend/src/notes.js:247-291` and `frontend/src/notes.js:297-330`
**Issue:** Neither `_saveStateNotes` nor `_saveSeriesNotes` guards against `_stateId` or
`_seriesId` being `null` at the start of the function. If the save button fires before
`notesOnStateChange` has been called (a timing edge case between `initNotesPanel` and the
first `loadSeries` completing), `_saveStateNotes` writes the notes object with the key
`"null"` (the string) into `state_notes` on the server:

```js
// line 259 — _stateId is null → key becomes the string "null"
const updatedStateNotes = {
    ...(_serverNotes?.state_notes || {}),
    [_stateId]: { fields: fieldsObj, notes: textareaValue }
};
```

Data saved under key `"null"` will never be loaded into any real state, so the researcher's
notes are effectively lost while also polluting the JSON file. If `_seriesId` is also null,
the fetch 404s and the catch block swallows the error silently.

**Fix:** Add an early-return guard at the top of both save functions:

```js
async function _saveStateNotes() {
    if (!_stateId || !_seriesId) return;  // not yet initialised
    // ... rest of function
}

async function _saveSeriesNotes() {
    if (!_seriesId) return;  // not yet initialised
    // ... rest of function
}
```

---

### WR-02: Escape key closes notes panel without checking dirty flags — inconsistent with click-outside handler

**File:** `frontend/src/notes.js:422-428`
**Issue:** The `keydown` handler for `Escape` closes the notes panel unconditionally
(line 424: `panel.classList.remove("is-open")`), bypassing the dirty-flag check that
the click-outside handler enforces at line 415. Pressing `Escape` while the researcher
has unsaved state or series notes closes the panel without warning. The dirty flags
remain set (no data is lost — the textarea DOM nodes persist), but the visual affordance
(save button visible) is gone and the researcher may not realise they have unsaved work.

**Fix:** Apply the same dirty-flag guard in the Escape handler:

```js
document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && panel.classList.contains("is-open")) {
        if (_isDirtyState || _isDirtySeries) return; // mirror click-outside behaviour
        panel.classList.remove("is-open");
        btn.setAttribute("aria-expanded", "false");
        btn.focus();
    }
});
```

---

### WR-03: `_save_annotations` performs a second `_read_annotations_file` call inside the write — notes changes between the two reads are silently overwritten

**File:** `server/routes/annotations.py:100-115`
**Issue:** `_save_annotations` calls `_read_annotations_file` internally (line 108) to
read the current notes before replacing the `annotations` key and writing back. The
caller (`create_annotation`, `update_annotation`, `delete_annotation`) has *already*
called `_load_annotations` (which calls `_read_annotations_file`), making this a
double-read pattern.

If a `PUT /notes` request completes between the caller's first read and `_save_annotations`'s
second read, the second read will see the updated notes and preserve them correctly.
However, if the `PUT /notes` request completes between `_save_annotations`'s second read
and its `os.replace()` write, the just-saved notes are overwritten by the annotation write.
There is no file locking in any of these paths.

For a single-researcher desktop tool the window is extremely narrow, but the pattern is
structurally unsound: a single stale read can silently erase user-entered notes.

**Fix:** Pass the already-read `full_dict` into `_save_annotations` rather than reading
it again, eliminating the redundant read and narrowing the race window:

```python
def _save_annotations(series_id: str, annotations: list, full_dict: dict | None = None):
    path = _annotations_path(series_id)
    if full_dict is None:
        full_dict = _read_annotations_file(series_id)
    full_dict["annotations"] = annotations
    tmp = path.with_suffix(".tmp")
    try:
        tmp.write_text(json.dumps(full_dict, indent=2), encoding="utf-8")
        os.replace(tmp, path)
    except OSError as e:
        raise HTTPException(status_code=500, detail=f"Failed to write annotations.json: {e}")
```

Callers that already have `full_dict` (i.e., the annotation CRUD routes which call
`_load_annotations` → `_read_annotations_file`) can pass it through, eliminating the
second disk read entirely.

---

## Info

### IN-01: `_escapeHtml` output assigned to `textContent` — HTML entities display as literal text

**File:** `frontend/src/notes.js:60` and `frontend/src/notes.js:190`
**Issue:** `_escapeHtml` transforms characters like `<` into `&lt;`. This output is then
assigned to `.textContent`, not `.innerHTML`. `textContent` treats its value as a plain
string, not HTML — so `&lt;` is displayed literally as the four characters `&lt;` in the
UI. If a state ID contains `<`, `>`, `&`, or `"`, the header would show garbled text.
State IDs are directory names and rarely contain these characters in practice, but the
escaping is semantically incorrect for a `textContent` context.

**Fix:** Remove the `_escapeHtml` call on lines 60 and 190. `textContent` is
already XSS-safe — no escaping is needed:

```js
// Line 60 — _buildStateTab
_stateHeaderEl.textContent = "State: " + (_stateId || "—");

// Line 190 — _populateStateTab
_stateHeaderEl.textContent = "State: " + (stateId || "—");
```

The `_escapeHtml` function itself (lines 37-43) can then be removed as it is otherwise
unused within `notes.js`.

---

### IN-02: `PUT /api/project-json` accepts any arbitrary JSON object with no schema validation

**File:** `server/routes/project.py:39-50`
**Issue:** `update_project_json` accepts `payload: dict` (any JSON object) and writes it
verbatim to `project.json`. A malformed PUT body (e.g. wrong types, missing required
keys, or a payload of `null` members) can corrupt the file and break `GET /api/project-json`,
`GET /api/series/{id}/states` (which reads `series_order`), and the notes system (which
reads `state_metadata_fields`). There is no size limit, no structure check, and no
validation of expected top-level keys.

**Fix:** Define a Pydantic model for the project.json schema and use it as the payload
type, or at minimum validate that the known required keys are present and of the correct
types before writing:

```python
from pydantic import BaseModel
from typing import Any

class ProjectJsonPayload(BaseModel):
    vocabulary: list[str] = []
    annotation_fields: list[dict[str, Any]] = []
    state_metadata_fields: list[dict[str, Any]] = []
    series_order: dict[str, list[str]] = {}

@router.put("/project-json")
async def update_project_json(payload: ProjectJsonPayload):
    ...
```

---

_Reviewed: 2026-05-22T00:00:00Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_

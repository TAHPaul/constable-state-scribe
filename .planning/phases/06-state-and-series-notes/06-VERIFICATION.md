---
phase: 06-state-and-series-notes
verified: 2026-05-22T12:00:00Z
status: human_needed
score: 14/14 must-haves verified
overrides_applied: 0
human_verification:
  - test: "Open Notes panel in browser and verify end-to-end save/reload cycle"
    expected: "State tab shows 6 structured fields; typing enables Save; clicking Save flashes 'Saved ✓' for ~1.5s; reload preserves values"
    why_human: "DOM construction and save-flash timing require a live browser session"
  - test: "Filmstrip dirty-state guard"
    expected: "When State tab has unsaved edits and user clicks a different state in the filmstrip, a confirm dialog appears; Cancel prevents the switch; OK discards and switches"
    why_human: "window.confirm interaction and filmstrip callback abort require a live browser session"
  - test: "Series tab persists across series reload"
    expected: "Type text in Series tab, Save, reload page, reopen Notes panel — series note is still present"
    why_human: "Requires browser session with actual server running"
---

# Phase 6: State and Series Notes — Verification Report

**Phase Goal:** Researchers can record per-state structured metadata (6 configurable fields) and free-text notes, plus a series-level free-text note, stored in the existing annotations.json (v2 keyed-object format). A Notes panel in the UI reads and writes this data via two new API routes, with a dirty-state guard preventing accidental loss when switching states or series.
**Verified:** 2026-05-22T12:00:00Z
**Status:** human_needed
**Re-verification:** No — initial verification

---

## Goal Achievement

### Observable Truths

All truths are sourced from the merged must-haves of plans 06-01, 06-02, and 06-03.

#### Plan 06-01 — Server data layer

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | GET /api/series/{series_id}/notes returns `{ state_notes: {}, series_notes: '' }` for a v1 flat-list file | VERIFIED | `_read_annotations_file()` lines 76–78 in annotations.py: `isinstance(decoded, list)` branch returns `{"annotations": decoded, "state_notes": {}, "series_notes": ""}`. GET handler at line 133 returns the notes keys. |
| 2 | GET /api/series/{series_id}/notes returns stored state and series notes for a v2 keyed-object file | VERIFIED | `_read_annotations_file()` lines 79–83: dict branch uses `setdefault` to fill missing keys and returns the full dict. GET handler correctly returns `state_notes` and `series_notes` from it. |
| 3 | PUT /api/series/{series_id}/notes updates only state_notes and series_notes; annotations array is unchanged | VERIFIED | PUT handler (lines 136–154): reads full dict via `_read_annotations_file()`, then assigns only `full_dict["state_notes"]` and `full_dict["series_notes"]` from payload, writes atomically. The `annotations` key is never touched. |
| 4 | All existing annotation CRUD routes continue to work on a v2 file without 500 errors | VERIFIED | `_load_annotations()` now delegates to `_read_annotations_file()` and extracts `data["annotations"]` (line 93). `_save_annotations()` reads full dict, replaces `annotations` key, writes back. The four CRUD route signatures are unchanged. |
| 5 | GET /api/project-json injects 6 default state_metadata_fields when the key is absent — no disk write occurs | VERIFIED | `project.py` lines 12–19: `_DEFAULT_STATE_METADATA_FIELDS` is a module-level constant (6 entries confirmed by Python import test). Lines 33–34: `if "state_metadata_fields" not in result: result["state_metadata_fields"] = _DEFAULT_STATE_METADATA_FIELDS`. No `os.replace()` call in GET handler. |

#### Plan 06-02 — Frontend module

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 6 | Notes panel opens/closes via topbar button using the same pattern as vis-settings | VERIFIED | `notes.js` lines 396–419: btn click toggles `is-open` and `aria-expanded`, removes `hidden`; outside-click closes; Escape closes and calls `btn.focus()`. Pattern matches vis-settings spec exactly. |
| 7 | State tab renders configurable structured fields from state_metadata_fields array plus a free-text textarea | VERIFIED | `_buildStateTab()` lines 42–127: iterates `_stateMetadataFields`, creates `input[type=text]` or `select` per field type, appends a `notes-state-textarea`. Fields populated from `_populateStateTab()` using server cache. |
| 8 | Series tab renders a single free-text textarea | VERIFIED | `_buildSeriesTab()` lines 134–165: creates one `notes-series-textarea` and a save button. No other inputs. |
| 9 | Save button is disabled until a field changes; flashes 'Saved ✓' for 1.5s on success | VERIFIED (human confirm needed for timing) | Input listeners set `_isDirtyState = true` and call `btn.disabled = false`. `_saveStateNotes()` lines 268–276: sets `btn.textContent = "Saved ✓"`, then `setTimeout(1500ms)` restores label and re-disables. Same pattern in `_saveSeriesNotes()`. |
| 10 | confirmStateSwitch() returns true when no dirty state; shows window.confirm when dirty | VERIFIED | Lines 433–436: `if (!_isDirtyState) return true; return window.confirm(...)`. Straightforward conditional. |
| 11 | onSeriesChange() reloads notes from server; onStateChange() reloads state tab data from cached server payload | VERIFIED | `onSeriesChange()` lines 455–469: calls `_loadNotes(seriesId)` (fetch GET). `onStateChange()` lines 476–484: calls `_populateStateTab(stateId)` from `_serverNotes` cache (no network). Both reset `_isDirtyState`. |

#### Plan 06-03 — Integration

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 12 | Notes CSS loads with the page — no flash-of-unstyled-panel | VERIFIED | `index.html` line 19: `<link rel="stylesheet" href="/src/styles/notes.css">` present immediately after vis-settings.css link. |
| 13 | Notes button appears in topbar after the vis-settings gear button | VERIFIED | `index.html` line 45: `<button id="notes-btn" ...>` appears immediately after `#vis-settings-btn` (line 44) in document order. |
| 14 | notes-panel div present in HTML sibling to vis-settings-panel | VERIFIED | `index.html` line 54: `<div id="notes-panel" class="notes-panel" role="dialog" ... hidden></div>` appears immediately after the closing `</div>` of `#vis-settings-panel`. |

**Score: 14/14 truths verified**

Three additional truths from plan 06-03 require human testing (see Human Verification Required below):
- Filmstrip dirty-state guard triggers confirm dialog and blocks switch when cancelled
- onSeriesChange called after projectJson is available (code-verified at line 584)
- onStateChange called on both filmstrip click and initial load (code-verified at lines 599 and 609)

These last two are code-verified (VERIFIED), but the overall dirty-state guard behaviour and end-to-end save/reload cycle require a live browser session.

---

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `server/routes/annotations.py` | `_read_annotations_file`, updated load/save, `NotesPayload`, GET+PUT notes routes | VERIFIED | All present. Routes registered at `/api/series/{series_id}/notes` (both GET and PUT confirmed by Python import test). |
| `server/routes/project.py` | GET /api/project-json injects 6-field state_metadata_fields defaults | VERIFIED | `_DEFAULT_STATE_METADATA_FIELDS` constant defined at module level (6 entries, correct keys). Injection logic at lines 33–34, no disk write. |
| `frontend/src/notes.js` | initNotesPanel, confirmStateSwitch, onSeriesChange, onStateChange exports | VERIFIED | All four exported functions confirmed via `node --input-type=module` test: all resolve to `function`. An extra `confirmSeriesSwitch` export is also present (undocumented in 06-02 PLAN but wired in main.js for series-switch guard — additive, not a regression). |
| `frontend/src/styles/notes.css` | Panel styles per vis-settings pattern, CSS custom properties only | VERIFIED | File exists; grep confirms 3 `.notes-panel` rule blocks; no hardcoded hex colours observed in full CSS content. |
| `frontend/index.html` | notes.css link, `#notes-btn`, `#notes-panel` | VERIFIED | grep returns count of 3 (one per pattern). Document order confirmed correct. |
| `frontend/src/main.js` | notes.js import and all four call sites wired | VERIFIED | Import at line 21; `initNotesPanel` at line 900; `notesOnSeriesChange` at line 584; `confirmStateSwitch` at line 593 (first line of filmstrip callback); `notesOnStateChange` at lines 599 and 609. `confirmSeriesSwitch` at line 929 (series-switch guard — additive). |

---

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| `_load_annotations()` | `_read_annotations_file()` | calls and extracts `["annotations"]` | VERIFIED | annotations.py line 92: `data = _read_annotations_file(series_id)` then `data["annotations"]`. |
| `_save_annotations()` | `_read_annotations_file()` | reads full dict to preserve notes keys | VERIFIED | annotations.py line 109: `full_dict = _existing_data if _existing_data is not None else _read_annotations_file(series_id)`. |
| `PUT /api/series/{series_id}/notes` | `_read_annotations_file()` | reads full keyed-object, merges notes, writes atomically | VERIFIED | annotations.py lines 145–153: reads, assigns, writes via `.tmp` → `os.replace()`. |
| `notes.js _loadNotes()` | `GET /api/series/{seriesId}/notes` | fetch call; populates state and series tabs | VERIFIED | notes.js line 221: `fetch(\`/api/series/${encodeURIComponent(seriesId)}/notes\`)`. Response assigned to `_serverNotes` then both tabs populated. |
| `notes.js _saveStateNotes()` | `PUT /api/series/{_seriesId}/notes` | fetch PUT merging current state entry | VERIFIED | notes.js lines 252–259: PUT with `{ state_notes: updatedStateNotes, series_notes: _serverNotes?.series_notes }`. |
| `notes.js _saveSeriesNotes()` | `PUT /api/series/{_seriesId}/notes` | fetch PUT with updated series_notes | VERIFIED | notes.js lines 292–298: PUT with `{ state_notes: _serverNotes?.state_notes, series_notes: textareaValue }`. |
| `#notes-btn` (index.html) | `initNotesPanel` (notes.js) | main.js calls initNotesPanel; btn/panel resolved by ID | VERIFIED | main.js line 900 calls `initNotesPanel({...})`; notes.js line 335–336 resolves `#notes-btn` and `#notes-panel` by ID. |
| `main.js filmstrip callback` | `confirmStateSwitch()` | absolute first line of callback | VERIFIED | main.js line 593: `if (!confirmStateSwitch()) return;` is the first statement in the `renderFilmstrip` callback. |
| `main.js loadSeries() after applyStyle` | `onSeriesChange(seriesId, fields)` | `notesOnSeriesChange(seriesId, projectJson.state_metadata_fields \|\| [])` | VERIFIED | main.js line 584: call placed after `applyStyle()` at line 583; `projectJson` in scope from `Promise.allSettled` block. |
| `main.js after currentLeftStateId = state.id` | `onStateChange(stateId)` | `notesOnStateChange(state.id)` | VERIFIED | main.js line 599 (filmstrip click) and line 609 (initial load). Both placed immediately after the `currentLeftStateId` assignment. |

---

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|--------------|--------|--------------------|--------|
| `notes.js` State tab fields | `_serverNotes.state_notes[stateId].fields` | `GET /api/series/{seriesId}/notes` → `_read_annotations_file()` → annotations.json on disk | Yes — reads actual JSON file; v2 keyed-object includes `state_notes` dict persisted by prior PUT | FLOWING |
| `notes.js` Series textarea | `_serverNotes.series_notes` | Same GET route | Yes — same file read; `series_notes` string | FLOWING |
| `project.py` `state_metadata_fields` | `_DEFAULT_STATE_METADATA_FIELDS` constant | Injected at response time from module constant; reads `project.json` if present | Yes — 6 real default fields with correct keys | FLOWING |

---

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| notes.js exports all four functions | `node --input-type=module` import test | `function function function function` | PASS |
| Server routes registered | Python import: `'/api/series/{series_id}/notes' in routes` (both GET and PUT) | Both present | PASS |
| 6 default metadata fields with correct keys | Python import: `len(_DEFAULT_STATE_METADATA_FIELDS) == 6` | `['shirley_ref', 'paper_type', 'condition', 'inking', 'watermark', 'edition_proof']` | PASS |
| NotesPayload defaults | Python import: `NotesPayload()` | `state_notes={}`, `series_notes=''` | PASS |
| HTML wiring count | `grep -c "notes-btn\|notes-panel\|notes\.css"` on index.html | 3 | PASS |
| notes.css exists | `ls frontend/src/styles/notes.css` | File present | PASS |
| No blocker debt markers (TBD/FIXME/XXX) | grep across all 4 modified files | No matches | PASS |

---

### Probe Execution

Step 7c: SKIPPED — no `scripts/*/tests/probe-*.sh` files declared or found for this phase. Phase produces no CLI/pipeline entry points; end-to-end verification is browser-based.

---

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|------------|-------------|--------|----------|
| META-01 | 06-01, 06-02, 06-03 | User can record structured metadata per state (Shirley catalogue ref, paper type, condition, inking, watermark, edition/proof designation) | SATISFIED | 6 default fields seeded by `_DEFAULT_STATE_METADATA_FIELDS` in project.py; `_buildStateTab()` renders a field row per entry in `_stateMetadataFields`; stored in `state_notes[stateId].fields` via PUT route |
| META-02 | 06-01, 06-02, 06-03 | User can add a free-text notes area per state | SATISFIED | `notes-state-textarea` rendered in `_buildStateTab()`; stored in `state_notes[stateId].notes` via PUT route |
| META-03 | 06-01, 06-02, 06-03 | User can add a free-text notes area per series | SATISFIED | `notes-series-textarea` rendered in `_buildSeriesTab()`; stored in `series_notes` (top-level string) via PUT route |

All three requirements declared in plan frontmatter are accounted for. No orphaned requirements found for Phase 6 in REQUIREMENTS.md — the traceability table maps META-01/02/03 exclusively to Phase 6 and marks them Complete.

---

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| `frontend/src/notes.js` | 43 | `anchor.innerHTML = ""` | Info | Intentional — plan explicitly permits `innerHTML = ""` to clear anchor containers; no user content present at that point |
| None | — | No TBD/FIXME/XXX markers found | — | — |
| None | — | No hardcoded empty returns (`return []`, `return {}`) in route handlers | — | — |

No blocker anti-patterns found. The `innerHTML = ""` usage is sanctioned by the plan's implementation constraints (clear-only, not interpolation).

---

### Notable Addition Beyond Plan Spec

`notes.js` exports a fifth function `confirmSeriesSwitch()` (not in the 06-02 PLAN must-haves) which guards the series-select dropdown change in main.js (line 929). This is an additive improvement — it extends the dirty-state guard to series switching, consistent with the phase goal of "preventing accidental loss." It does not break any must-have and introduces no regression. No override needed; it is not a deviation from a must-have.

---

### Human Verification Required

#### 1. End-to-end save and reload (State tab)

**Test:** Start server (`uvicorn server.main:app --reload`), open http://localhost:8000, select a series, open the Notes panel (notepad icon in topbar), switch to State tab.
**Expected:** 6 labelled text fields visible (Shirley catalogue ref, Paper type, Condition, Inking, Watermark, Edition / proof designation) plus a Notes textarea. Save button is disabled. Type a value in any field — Save button enables. Click Save — button shows "Saved ✓" for ~1.5s, then returns to "Save state notes" and disables. Reload page, reopen Notes panel — the saved value is still present.
**Why human:** DOM construction from `initNotesPanel`, save-flash timing (`setTimeout 1500ms`), and network persistence all require a live browser + server session.

#### 2. Filmstrip dirty-state guard

**Test:** With Notes panel open and State tab, type a value without saving. Click a different state in the filmstrip.
**Expected:** A browser `window.confirm` dialog appears: "You have unsaved state notes. Discard changes and switch state?" Clicking Cancel — state does NOT switch, panel stays open with typed value. Clicking OK — state switches, State tab reloads with new state's data (typed value gone).
**Why human:** `window.confirm` interaction and filmstrip callback abort cannot be verified without a browser session.

#### 3. Series tab persists across reload

**Test:** Switch to Series tab in Notes panel, type text, click Save. Reload the page.
**Expected:** After reload, open Notes panel and switch to Series tab — the saved series note is present.
**Why human:** Requires live browser + server session to confirm persistence round-trip.

---

### Gaps Summary

No gaps found. All 14 automated must-haves are verified with code evidence. The three human verification items above are required before status can be elevated to `passed` — they cover the interactive browser behaviours that grep/import checks cannot confirm.

---

_Verified: 2026-05-22T12:00:00Z_
_Verifier: Claude (gsd-verifier)_

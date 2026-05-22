---
phase: 06-state-and-series-notes
plan: 03
subsystem: ui
tags: [vanilla-js, es-modules, html, wiring, notes-panel, dirty-state, filmstrip]

dependency_graph:
  requires:
    - phase: 06-01
      provides: [GET /api/series/{series_id}/notes, PUT /api/series/{series_id}/notes, state_metadata_fields]
    - phase: 06-02
      provides: [notes.js module (initNotesPanel, confirmStateSwitch, onSeriesChange, onStateChange exports), notes.css]
  provides:
    - Notes panel fully wired end-to-end in running application
    - index.html with notes.css link, #notes-btn, and #notes-panel
    - main.js with notes.js import and all four call sites (initNotesPanel, notesOnSeriesChange, confirmStateSwitch, notesOnStateChange x2)
  affects: [phase-07-onwards, export]

tech-stack:
  added: []
  patterns:
    - confirmStateSwitch() guard as absolute first statement in filmstrip callback — pattern for future dirty-state guards in any callback that triggers state navigation

key-files:
  created: []
  modified:
    - frontend/index.html
    - frontend/src/main.js

key-decisions:
  - "confirmStateSwitch() placed as first statement in filmstrip callback — any other ordering would allow state navigation to begin before the dirty-check fires"
  - "notesOnStateChange called immediately after currentLeftStateId assignment (both filmstrip and initial load paths) — ensures notes module always has the current stateId before any async work"
  - "initNotesPanel placed after initExportPanel in init() — both follow the same pattern of being called once on page load after DOM is ready; notes panel does not depend on export panel"
  - "notesOnSeriesChange placed after applyStyle (not before) so all series settings are committed before the notes module issues its GET /api/series/{series_id}/notes fetch"

requirements-completed: [META-01, META-02, META-03]

duration: 5min
completed: 2026-05-22
---

# Phase 6 Plan 03: Main.js and index.html Integration Summary

**Notes panel end-to-end wiring: CSS link, topbar button, and panel div in index.html; import and four call sites (initNotesPanel, notesOnSeriesChange, confirmStateSwitch, notesOnStateChange) in main.js.**

## Performance

- **Duration:** ~5 min
- **Started:** 2026-05-22T11:38:50Z
- **Completed:** 2026-05-22T11:43:00Z
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments

- Added `notes.css` link, `#notes-btn` topbar button, and `#notes-panel` div to `index.html` — all in correct document order relative to vis-settings counterparts.
- Imported all four `notes.js` exports into `main.js` and placed all six wiring points (import + 5 call sites) at the precise locations specified by the plan.
- Dirty-state guard (`confirmStateSwitch()`) inserted as the absolute first statement in the filmstrip callback, satisfying threat T-06P3-01.
- `notesOnStateChange` called on both state-navigation paths: filmstrip click and initial series load.

## Task Commits

1. **Task 1: Update index.html** - `b31bbd7` (feat)
2. **Task 2: Update main.js** - `852edac` (feat)

## Files Created/Modified

- `frontend/index.html` — Added `<link>` for notes.css (line 19), `#notes-btn` button (line 45), `#notes-panel` div (line 54)
- `frontend/src/main.js` — Added import from `./notes.js` (line 21); `notesOnSeriesChange` call (line 584); `confirmStateSwitch` guard (line 593); `notesOnStateChange` in filmstrip callback (line 599); `notesOnStateChange` in initial load (line 609); `initNotesPanel` call in `init()` (line 900)

## Decisions Made

- `confirmStateSwitch()` is the first statement in the filmstrip callback so that if the user cancels the dirty-state dialog, no state navigation begins (T-06P3-01 mitigation).
- `notesOnSeriesChange` placed after `applyStyle()` — all series settings are flushed before the notes module fetches notes for the new series, preventing a race where settings and notes load out of order.
- `initNotesPanel` placed after `initExportPanel` in `init()` — consistent with the established pattern; both are panel initialisers that run once on DOMContentLoaded.

## Deviations from Plan

None — plan executed exactly as written.

## Known Stubs

None — the notes panel renders live data from the server from the first series load. No placeholder values are rendered.

## Threat Flags

No new threat surface beyond the plan's threat model:
- T-06P3-01 (filmstrip callback fires before dirty-check): mitigated — `confirmStateSwitch()` is the absolute first statement in the callback.
- T-06P3-02 (initNotesPanel called before DOM ready): accepted — called inside `init()` which runs on `DOMContentLoaded`.

## Self-Check: PASSED

- `frontend/index.html`: FOUND (3 notes references confirmed by grep)
- `frontend/src/main.js`: FOUND (6 notes references confirmed by grep, syntax clean)
- Commit `b31bbd7`: FOUND (feat(06-03): add notes CSS link, topbar button, and panel div to index.html)
- Commit `852edac`: FOUND (feat(06-03): wire notes.js into main.js — import and all four call sites)

## Next Phase Readiness

Phase 6 is complete. All three plans (server API, frontend module, wiring) have been executed and committed. The Notes panel is end-to-end functional:
- Server persists state notes and series notes in annotations.json (v2 keyed-object format)
- notes.js manages panel lifecycle, tab switching, dirty-state guard, and save-flash feedback
- index.html and main.js are wired — panel is live on every page load

Requirements META-01, META-02, and META-03 are all satisfied.

---
*Phase: 06-state-and-series-notes*
*Completed: 2026-05-22*

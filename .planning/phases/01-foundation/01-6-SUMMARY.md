---
phase: 01-foundation
plan: "06"
subsystem: ui
tags: [openseadragon, filmstrip, drag-and-drop, viewport, javascript]

# Dependency graph
requires:
  - phase: 01-foundation plan 05
    provides: filmstrip rendering, reorder modal with drag-and-drop, loadState, openReorderModal
provides:
  - onReorderSave callback on openReorderModal (filmstrip refreshes in-place after reorder)
  - viewport save/restore in loadState (zoom/pan retained on state switch)
  - resetViewport export (reset-btn returns viewer to fit-to-viewer)
affects: [01-foundation, annotation-overlay, comparison-mode]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "OSD named-function addHandler/removeHandler pattern for once-firing events (avoids { once } flag absence)"
    - "Callback threading: reorder.js passes onReorderSave through buildReorderList to the drop handler"

key-files:
  created: []
  modified:
    - frontend/src/series/reorder.js
    - frontend/src/main.js
    - frontend/src/viewer/single.js
    - frontend/index.html

key-decisions:
  - "Named function reference used for restoreViewport handler so removeHandler can clean it up (avoids accumulation on repeated state switches)"
  - "Viewport save guarded by getItemCount() > 0 to skip restore on first load and show fit-to-viewer normally"
  - "reset-btn uses inline style (position:absolute) — no new CSS file introduced; viewer-pane already has position:relative in layout.css"
  - "onReorderSave callback is optional (typeof check) so existing callers without callback continue to work"

patterns-established:
  - "Once-firing OSD handler pattern: viewer.addHandler('open', function named() { viewer.removeHandler('open', named); ... })"
  - "Gap closure via callback threading: modal -> main.js re-fetch -> filmstrip re-render without page reload"

requirements-completed:
  - VIEWER-01
  - VIEWER-04

# Metrics
duration: 8min
completed: 2026-05-06
---

# Phase 1 Plan 06: Gap Closure — Reorder Filmstrip Refresh + Viewport Save/Restore Summary

**Filmstrip updates in-place after drag-and-drop reorder via onReorderSave callback, and OSD viewport zoom/pan is saved and restored across state switches with a reset button to return to fit-to-viewer**

## Performance

- **Duration:** 8 min
- **Started:** 2026-05-06T13:30:00Z
- **Completed:** 2026-05-06T13:38:00Z
- **Tasks:** 4
- **Files modified:** 4

## Accomplishments

- openReorderModal now accepts an optional onReorderSave callback; wired in main.js to re-fetch states and re-render the filmstrip without a page reload (closes UAT Test 5)
- loadState() saves viewport center and zoom before calling viewer.open() and restores them in a named once-firing open handler (closes UAT Test 6)
- resetViewport() exported from single.js; reset-btn button added to viewer-pane in index.html; wired in main.js init()
- Duplicate single.js import lines merged into one consolidated import

## Task Commits

Each task was committed atomically:

1. **Task 1: Add onReorderSave callback to openReorderModal** - `cfa1afa` (feat)
2. **Task 2: Wire onReorderSave callback in main.js** - `26db1d5` (feat)
3. **Task 3: Add viewport save/restore to loadState and resetViewport export** - `380bd71` (feat)
4. **Task 4: Add reset button to index.html and wire it in main.js** - `af2a89c` (feat)

## Files Created/Modified

- `frontend/src/series/reorder.js` - Added onReorderSave parameter to openReorderModal and buildReorderList; callback invoked after saveOrder() resolves
- `frontend/src/main.js` - Wired onReorderSave callback in reorder-btn handler; merged duplicate imports; added resetViewport import and reset-btn wiring
- `frontend/src/viewer/single.js` - loadState now saves/restores viewport; added resetViewport export
- `frontend/index.html` - Added reset-btn button inside viewer-pane above osd-viewer div

## Decisions Made

- Named function reference used for restoreViewport handler to allow removeHandler cleanup — avoids handler accumulation on repeated state switches
- viewport save guarded by `viewer.world.getItemCount() > 0` to skip restore on first load and show fit-to-viewer normally
- reset-btn uses inline style with `position:absolute` — no new CSS file; layout.css already sets `position:relative` on .viewer-pane
- onReorderSave is optional (typeof check) so no change needed to any other caller of openReorderModal

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- Both UAT gaps (Test 5 filmstrip refresh, Test 6 viewport retention) are closed
- All four plan success criteria are met: in-place reorder, viewport retained on switch, reset button returns to fit-to-viewer, first-load still shows fit-to-viewer
- Phase 1 foundation is complete; ready for Phase 2 annotation and comparison work

---
*Phase: 01-foundation*
*Completed: 2026-05-06*

---
phase: 02-annotation-comparison
plan: 16
subsystem: ui
tags: [comparison-mode, form-context, series-switch]

requires:
  - phase: 02-15
    provides: dual-sidebar comparison view

provides:
  - loadSeries exits comparison mode before switching series (Gap 12)
  - updateFormContext called on filmstrip click and initial series load (Gap 14)

affects: [annotations, comparison-mode]

tech-stack:
  added: []
  patterns: [guard at function entry before side effects]

key-files:
  created: []
  modified: [frontend/src/main.js]

key-decisions:
  - "Exit comparison mode as FIRST action in loadSeries so right viewer is torn down before new series loads"
  - "updateFormContext called in filmstrip callback (state.id) and firstState branch (currentLeftStateId) — two call sites cover all series-switch entry points"

patterns-established: []

requirements-completed: [COMP-01, COMP-03, ANNOT-02, LINK-02]

duration: 3min
completed: 2026-05-07
---

# Plan 02-16: Series Switch Fix Summary

**loadSeries() now exits comparison mode and syncs form context on every series/state switch — annotations POST to correct series**

## Performance

- **Duration:** 3 min
- **Started:** 2026-05-07T00:00:00Z
- **Completed:** 2026-05-07T00:03:00Z
- **Tasks:** 2
- **Files modified:** 1

## Accomplishments
- Gap 12 fixed: switching series while comparison is active now tears down right viewer via `_exitComparisonMode()` called at the top of `loadSeries()`
- Gap 14 fixed: `updateFormContext()` now called in two places in `loadSeries()` — filmstrip click callback and initial firstState load — so `form.js` `_currentSeriesId` is always current after any series/state switch
- Annotations created immediately after a series switch now POST to the correct series and survive reload

## Task Commits

1. **Task 1 + Task 2: Exit comparison + sync form context in loadSeries** - `124a8a3` (feat)

## Files Created/Modified
- `frontend/src/main.js` — 3 insertions in `loadSeries()`: comparison guard at entry, `updateFormContext` in filmstrip callback, `updateFormContext` in firstState branch

## Decisions Made
- Added `if (isComparisonMode) _exitComparisonMode();` as the very first line of `loadSeries()` (before setting `currentSeriesId`) so the right viewer is gone before any series state changes
- `updateFormContext` not needed in the `else if (!firstState)` branch since there's no state to sync to

## Deviations from Plan
None — plan executed exactly as written.

## Issues Encountered
None.

## Self-Check: PASSED
- `grep -n "if (isComparisonMode) _exitComparisonMode" frontend/src/main.js` → line 427 ✓
- `updateFormContext` appears at lines 448 (filmstrip callback) and 457 (firstState branch) ✓

## Next Phase Readiness
- Wave 13 (plan 02-17) can proceed: annotation resize/move persistence

---
*Phase: 02-annotation-comparison*
*Completed: 2026-05-07*

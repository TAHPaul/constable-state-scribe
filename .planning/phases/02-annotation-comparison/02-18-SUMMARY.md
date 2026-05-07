---
phase: 02-annotation-comparison
plan: 18
subsystem: ui
tags: [undo, keyboard-shortcuts, pointer-events, draw-tool]

requires:
  - phase: 02-17
    provides: annotation move/resize persistence

provides:
  - undo/redo keyboard handlers removed from main.js (Test 3 — researcher request)
  - OSD canvas pointer-events suppressed during rectangle draw (Test 4)

affects: [annotations, draw-tool, comparison-mode]

tech-stack:
  added: []
  patterns: [pointer-events:none on OSD canvas to route drag events to Annotorious SVG overlay]

key-files:
  created: []
  modified: [frontend/src/main.js]

key-decisions:
  - "pointer-events captured once before _restoreNav closure so restore doesn't require second querySelector"
  - "Right viewer canvas queried separately inside _restoreNav (not captured) since viewerRight may not be open when tool activates"
  - "undoClearStack retained — still called in loadSeries on series switch"
  - "All undo.js imports removed except clearStack (imported as undoClearStack)"

patterns-established: []

requirements-completed: [ANNOT-02, ANNOT-08]

duration: 5min
completed: 2026-05-07
---

# Plan 02-18: Undo Removal + Draw Pointer-Events Fix Summary

**Removed Cmd+Z/Cmd+Shift+Z undo/redo per researcher request; draw tool now routes drag to Annotorious via pointer-events:none on OSD canvas**

## Performance

- **Duration:** 5 min
- **Started:** 2026-05-07T00:12:00Z
- **Completed:** 2026-05-07T00:17:00Z
- **Tasks:** 2
- **Files modified:** 1

## Accomplishments
- Test 3: All undo/redo keyboard bindings removed. `undoExecute()` calls removed from `onSave`, `onDelete`, `onBreakLink`, `_createLinkedAnnotationPair`. `setUndoMutationCallback` block removed. All now-unused imports from undo.js removed (kept only `undoClearStack`)
- Test 4: OSD canvas element gets `pointer-events: none` when rectangle draw tool activates — drag events now route to Annotorious SVG layer above instead of OSD's innerTracker. Restored to `""` in `_restoreNav` for both left and right viewer canvases
- Net change: 9 insertions, 48 deletions — significant simplification of main.js

## Task Commits

1. **Task 1 + Task 2: undo removal + pointer-events fix** - `04eca6f` (feat)

## Files Created/Modified
- `frontend/src/main.js` — undo/redo handler removed; `undoExecute` calls removed; pointer-events added to draw tool enable/disable path

## Decisions Made
- `osdCanvas` captured once before `_restoreNav` is defined so it's in closure scope — no second DOM query needed in restore
- Right viewer canvas re-queried in `_restoreNav` (viewerRight may not be available when tool button activates, but it will be by restore time)

## Deviations from Plan
None — plan executed exactly as written.

## Issues Encountered
None.

## Self-Check: PASSED
- `grep -n "undoExecute\|undoUndo\|undoRedo\|setUndoMutationCallback" main.js` → 0 matches ✓
- `grep -n "pointerEvents" main.js` → lines 572, 579 (none), 586, 592 (restore) ✓

## Next Phase Readiness
- Wave 14 plan 02-19 (zoom lag fix in sync.js) can proceed — different file, no dependencies

---
*Phase: 02-annotation-comparison*
*Completed: 2026-05-07*

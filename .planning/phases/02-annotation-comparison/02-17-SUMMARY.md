---
phase: 02-annotation-comparison
plan: 17
subsystem: ui
tags: [annotorious, annotation-update, resize, drag, persistence]

requires:
  - phase: 02-16
    provides: form context always current after series/state switch

provides:
  - onAnnotationUpdate export from overlay.js
  - left-viewer drag/resize persisted to server via initAnnotorious handler
  - right-viewer drag/resize persisted via annoRight.on("updateAnnotation") in initAnnoRight

affects: [annotations, comparison-mode, overlay]

tech-stack:
  added: []
  patterns: [mirror onAnnotationClick pattern for onAnnotationUpdate; right viewer uses annoRight.on directly]

key-files:
  created: []
  modified: [frontend/src/annotations/overlay.js, frontend/src/main.js]

key-decisions:
  - "onAnnotationUpdate follows exact same pattern as onAnnotationClick — one line event delegation"
  - "Right viewer wired via annoRight.on() directly (not onAnnotationUpdate) since overlay.js _anno only references left viewer"
  - "updateAnnotation imported from store.js — was missing from main.js imports before this plan"
  - "Linked partner coords NOT updated on move/resize — each annotation persists independently per spec"

patterns-established:
  - "onAnnotationUpdate(callback) export in overlay.js: same delegation pattern as onAnnotationClick"

requirements-completed: [ANNOT-06]

duration: 4min
completed: 2026-05-07
---

# Plan 02-17: Annotation Resize/Move Persistence Summary

**Drag and resize annotation shapes now PUT updated coords to server — both left and right viewers wired via updateAnnotation event**

## Performance

- **Duration:** 4 min
- **Started:** 2026-05-07T00:06:00Z
- **Completed:** 2026-05-07T00:10:00Z
- **Tasks:** 3
- **Files modified:** 2

## Accomplishments
- `onAnnotationUpdate(callback)` exported from overlay.js — follows the same delegation pattern as `onAnnotationClick`
- Left viewer: handler wired in `initAnnotorious` — calls `putAnnotation` then `updateAnnotation(store)` after drag/resize
- Right viewer: `annoRight.on("updateAnnotation", ...)` wired directly in `initAnnoRight` (right viewer uses its own Annotorious instance, not the `_anno` module-level reference in overlay.js)
- `updateAnnotation` added to store.js import in main.js (was missing)
- Linked partner annotation is NOT updated on move/resize — each annotation is independent per plan spec

## Task Commits

1. **Task 1 + 2 + 3: overlay.js export + left/right viewer wiring** - `bea061c` (feat)

## Files Created/Modified
- `frontend/src/annotations/overlay.js` — `onAnnotationUpdate` exported after `onAnnotationClick`
- `frontend/src/main.js` — `onAnnotationUpdate` imported; handler wired in initAnnotorious and initAnnoRight; `updateAnnotation` added to store import

## Decisions Made
- Right viewer handler uses `annoRight.on("updateAnnotation", ...)` directly rather than a new overlay.js export, since `overlay.js`'s `_anno` refers only to the left viewer

## Deviations from Plan
None — plan executed exactly as written.

## Issues Encountered
- `updateAnnotation` was not in the store.js import list — added as part of Task 2. Not a blocker.

## Self-Check: PASSED
- `grep -n "onAnnotationUpdate" overlay.js` → line 119 (export) ✓
- `grep -n "onAnnotationUpdate" main.js` → line 15 (import), line 566 (wire) ✓
- `grep -c "updateAnnotation" main.js` → 4 ✓

## Next Phase Readiness
- Wave 14 (plans 02-18 and 02-19) can proceed in parallel: undo removal + pointer-events fix; zoom lag fix

---
*Phase: 02-annotation-comparison*
*Completed: 2026-05-07*

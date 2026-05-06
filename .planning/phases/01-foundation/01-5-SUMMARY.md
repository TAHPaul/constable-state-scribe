---
phase: 01-foundation
plan: 5
subsystem: ui
tags: [vanilla-js, drag-and-drop, html5, modal, json-persistence]

# Dependency graph
requires:
  - phase: 01-foundation plan 2
    provides: PUT /api/project-json atomic write endpoint
  - phase: 01-foundation plan 3
    provides: reorder.css modal styles (.reorder-scrim, .reorder-panel, .reorder-list, .dragging)
  - phase: 01-foundation plan 4
    provides: client.js getProjectJson/putProjectJson, main.js module-level currentSeriesId/currentStates
provides:
  - Reorder modal component (openReorderModal) with native HTML5 drag-and-drop
  - Auto-save on drop to /api/project-json (read-before-write, silent)
  - Escape key + Done button close the modal with DOM cleanup
  - #reorder-btn wired in main.js init()
affects: [phase-2-annotation, phase-3-export, gsd-verify-phase-1]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - Native HTML5 drag-and-drop with getDragAfterElement reduce algorithm
    - Read-before-write pattern for shared JSON (getProjectJson then putProjectJson)
    - Keydown listener cleanup on modal close (removeEventListener escHandler)
    - setAttribute for ARIA roles on dynamically created DOM elements

key-files:
  created:
    - frontend/src/series/reorder.js
  modified:
    - frontend/src/main.js

key-decisions:
  - "Auto-save on drop event (D-11): silent save, no toast, no spinner — console.error only on failure"
  - "Read-before-write: saveOrder() fetches current project.json before PUT to preserve all other fields"
  - "DOM cleanup on close: scrim.remove() + panel.remove(), not just hidden — avoids stale DOM accumulation"
  - "Escape handler cleaned up via removeEventListener on close — prevents listener leak across multiple modal opens"

patterns-established:
  - "Pattern: modal open/close with keydown listener cleanup — register on open, removeEventListener on close"
  - "Pattern: getDragAfterElement reduce algorithm for drop target calculation — O(n), n<=25"

requirements-completed: [VIEWER-04]

# Metrics
duration: 8min
completed: 2026-05-06
---

# Phase 1 Plan 5: Reorder Mode Modal Summary

**Drag-and-drop state reorder modal with silent auto-save to project.json on every drop, wired to #reorder-btn in main.js**

## Performance

- **Duration:** ~8 min
- **Started:** 2026-05-06T00:00:00Z
- **Completed:** 2026-05-06
- **Tasks:** 2
- **Files modified:** 2

## Accomplishments

- Created `frontend/src/series/reorder.js` — full drag-and-drop reorder modal component with `openReorderModal`, `buildReorderList`, `getDragAfterElement`, and `saveOrder`
- `saveOrder()` implements read-before-write: fetches current project.json via `getProjectJson()`, updates only `series_order[seriesId]`, then PUTs the full object — preserving all other fields
- Modal has complete ARIA semantics (`role="dialog"`, `aria-modal="true"`, `aria-labelledby="reorder-heading"`) and keyboard accessibility (Escape closes, focus to Done button on open)
- Wired `#reorder-btn` click handler in `main.js init()` — passes live `currentSeriesId` and `currentStates` module-level vars to `openReorderModal`

## Task Commits

1. **Task 1: Reorder modal component** - `9da778e` (feat)
2. **Task 2: Wire reorder button in main.js** - `bd4b70c` (feat)

**Plan metadata:** (docs commit below)

## Files Created/Modified

- `frontend/src/series/reorder.js` — Modal component: openReorderModal, buildReorderList, getDragAfterElement, saveOrder with getProjectJson/putProjectJson
- `frontend/src/main.js` — Added import for openReorderModal; added reorder-btn click handler inside init()

## Decisions Made

- Read-before-write in saveOrder: required to preserve `image_root`, `metadata`, and any other fields in project.json that the reorder modal should not clobber
- Escape handler uses named function `escHandler` so it can be removed with `removeEventListener` on close (anonymous arrow function cannot be removed)
- scrim click also closes the modal — standard user expectation for modal scrims; no separate "click outside to close" configuration needed
- Guard in dragover: `if (!draggedItem) return` prevents errors if dragover fires before dragstart (e.g., element dragged from outside the list)

## Deviations from Plan

None — plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None — no external service configuration required.

## Next Phase Readiness

- All 5 Phase 1 plans are complete
- Phase 1 is ready for `/gsd-verify-phase 1`
- The reorder feature persists order to project.json; `GET /api/series/{id}/states` respects `series_order` — filmstrip order after page reload matches reordered project.json
- Phase 2 (Annotation and Comparison) can begin after phase verification passes

---

## Known Stubs

None — no hardcoded empty values or placeholder text that prevent the plan's goal from being achieved.

## Threat Flags

None — no new network endpoints or auth paths introduced. The PUT /api/project-json endpoint (Plan 2) is already in the threat model; reorder.js is a client-side caller of that existing endpoint.

## Self-Check: PASSED

- `frontend/src/series/reorder.js` — EXISTS
- `frontend/src/main.js` — EXISTS and contains import + handler
- Commit `9da778e` — FOUND (feat(01-05): reorder modal component)
- Commit `bd4b70c` — FOUND (feat(01-05): wire reorder-btn to openReorderModal)

---
*Phase: 01-foundation*
*Completed: 2026-05-06*

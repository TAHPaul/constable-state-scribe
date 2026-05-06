---
phase: 02-annotation-comparison
plan: "04"
subsystem: frontend
tags: [undo-redo, point-tool, canvas-click, coordinate-chain, command-pattern, openseadragon]

# Dependency graph
requires:
  - phase: 02-annotation-comparison
    provides: annotation store/overlay/form/sidebar/main.js wiring (02-03)
provides:
  - frontend/src/annotations/undo.js — in-memory command stack with execute/undo/redo and four command types (PlaceAnnotation, EditAnnotation, DeleteAnnotation, BreakLink)
  - frontend/src/annotations/form.js — updated initForm accepting onBreakLink; _handleSave passes previousRecord; _handleDeleteConfirm passes partnerRecord; break-link branch calls _onBreakLink
  - frontend/src/main.js — point tool canvas-click wiring with two-step coordinate chain; undo/redo keyboard handler; setUndoMutationCallback sidebar refresh; undoClearStack on series switch
affects:
  - 02-annotation-comparison plan 05 (comparison mode; undo stack already covers all four command types including BreakLink for linked annotations)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Point annotation placed via OSD canvas-click intercept with two-step coordinate chain: pointFromPixel (screen→viewport) then viewportToImageCoordinates (viewport→image pixel) — CLAUDE.md critical constraint enforced"
    - "Named handler pattern for canvas-click: module-level _canvasClickHandler removed before re-adding — prevents accumulation on repeated tool activations (RESEARCH.md Pitfall 7)"
    - "Undo command _applied=true flag: all four command types skip apply() on first call since action was already applied before execute() is called by caller"
    - "BreakLink.reverse() two-step: POST partner (new UUID) THEN PUT surviving to update linked_annotation_id — prevents dangling reference (RESEARCH.md Pitfall 5)"
    - "setUndoMutationCallback: main.js injects sidebar+overlay refresh hook; undo.js calls it after every successful undo/redo async chain"
    - "execute() is synchronous — does not call command.apply(); caller must apply action before calling execute()"

key-files:
  created:
    - frontend/src/annotations/undo.js
  modified:
    - frontend/src/annotations/form.js
    - frontend/src/main.js

key-decisions:
  - "execute() is synchronous and does NOT call command.apply() — caller (form.js onSave/onDelete/onBreakLink) applies the action first (POST/PUT/DELETE already done), then calls execute() to register for undo; avoids double-application and keeps undo.js agnostic of form timing"
  - "BreakLink.reverse() two-step is sequential async: POST partner first, then PUT surviving with restoredPartner.id — order matters because the new UUID is only known after the POST resolves"
  - "Undo mutation callback set in initAnnotorious open-handler (not top-level) to ensure viewer and currentLeftStateId are available at callback-registration time"
  - "undoClearStack() called at start of loadSeries() — series switch invalidates all prior undo history since IDs no longer exist on the server"

# Metrics
duration: 7min
completed: 2026-05-06
---

# Phase 2 Plan 04: Point Tool, Undo/Redo, and Sidebar Jump Summary

**In-memory command stack (undo.js) with four command types; point annotation placement via OSD canvas-click two-step coordinate chain; undo/redo keyboard handler (Cmd+Z/Cmd+Shift+Z); form.js undo callback signatures; sidebar jump-to-annotation already wired in Plan 03**

## Performance

- **Duration:** ~7 min
- **Started:** 2026-05-06T15:58:00Z
- **Completed:** 2026-05-06T16:05:01Z
- **Tasks:** 2
- **Files modified:** 3 (1 created, 2 modified)

## Accomplishments

- Created `frontend/src/annotations/undo.js` — session-only command stack; exports `execute`, `undo`, `redo`, `clearStack`, `canUndo`, `canRedo`, `setUndoMutationCallback`; four command classes: `PlaceAnnotation`, `EditAnnotation`, `DeleteAnnotation`, `BreakLink`; each has `.apply()` and `.reverse()` async methods; `_applied=true` flag prevents double-apply on initial execute cycle
- Updated `frontend/src/annotations/form.js` — added `_onBreakLink` module variable; `initForm` accepts `onBreakLink` option; `_handleSave` edit branch passes `previousRecord` as second arg; `_handleSave` placement branch passes `null`; `_handleDeleteConfirm` delete branch captures partner before deletion and passes to `_onDelete`; break-link branch captures both records before mutations and calls `_onBreakLink`
- Extended `frontend/src/main.js` — added undo.js imports (all four classes + execute/undo/redo/clearStack/setUndoMutationCallback); added `getAnno` to overlay import; added `_canvasClickHandler` module variable; keydown handler extended with Cmd+Z/Ctrl+Z undo and Cmd+Shift+Z/Ctrl+Shift+Z redo; `initForm` call updated with undo-aware `onSave`/`onDelete`/`onBreakLink` callbacks; `setUndoMutationCallback` wired to refresh overlay and sidebar; point tool button wired with canvas-click intercept and two-step coordinate chain; `loadSeries` clears undo stack on series switch

## Task Commits

1. **Task 1: Create undo.js — in-memory command stack with four command types** - `4c4158f` (feat)
2. **Task 2: Wire point tool, undo/redo keyboard handler, and undo callbacks** - `611c4de` (feat)

## Files Created/Modified

- `frontend/src/annotations/undo.js` — command stack; PlaceAnnotation, EditAnnotation, DeleteAnnotation, BreakLink; execute/undo/redo/clearStack/canUndo/canRedo; setUndoMutationCallback
- `frontend/src/annotations/form.js` — _onBreakLink; updated initForm; updated _handleSave (previousRecord); updated _handleDeleteConfirm (partnerRecord capture + _onBreakLink call)
- `frontend/src/main.js` — undo imports; getAnno; _canvasClickHandler; keydown undo/redo; undo-aware initForm callbacks; setUndoMutationCallback; point tool canvas-click; undoClearStack in loadSeries

## Decisions Made

- `execute()` is synchronous and does NOT call `command.apply()` — the caller (form.js save/delete/break-link handlers) applies the action first before calling `execute()` to register it for undo; this avoids double-application and keeps undo.js agnostic of form timing
- `BreakLink.reverse()` two-step sequence is sequential async: POST partner first, then PUT surviving with `restoredPartner.id` — the new UUID from the POST must be resolved before the PUT can reference it
- `setUndoMutationCallback` registered inside the `initAnnotorious` open-handler (not top-level) so the viewer and `currentLeftStateId` closure values are available when the callback fires
- `undoClearStack()` placed at start of `loadSeries()` — switching series invalidates all prior undo history since annotation IDs no longer exist on the server

## Deviations from Plan

None — plan executed exactly as written.

## Issues Encountered

None.

## User Setup Required

None.

## Threat Model Coverage

All mitigate-disposition threats applied:

- T-02P4-01: Two-step coordinate chain enforced in point tool handler: `pointFromPixel` then `viewportToImageCoordinates` — CLAUDE.md critical constraint applied
- T-02P4-02: Named handler pattern applied: `_canvasClickHandler` removed before re-adding; module-level reference prevents orphan handlers
- T-02P4-03: Undo stack unbounded growth — accepted; single-user session; typical session places <100 annotations
- T-02P4-04: Undo of DELETE re-POSTs with new server UUID — accepted; BreakLink.reverse() two-step correctly updates linked_annotation_id to new UUID
- T-02P4-05: Undo stack cleared on page reload — intended behaviour (D-11); durable record is annotations.json

## Known Stubs

None — all command types have both `.apply()` and `.reverse()` implementations; point tool fires the form which POSTs to server; undo/redo re-issue actual API calls.

## Threat Flags

None — no new network endpoints, auth paths, or trust boundaries introduced beyond those in the plan's threat model.

## Next Phase Readiness

- Point tool, undo/redo, and form undo callbacks are fully wired — researcher can place point annotations, undo/redo any action, and see the sidebar update correctly
- Plan 05 adds comparison mode (second OSD viewer), viewport sync (flag-guard), and linked annotation placement
- BreakLink command is already implemented for Plan 05's linked annotation workflow — no additional undo work needed in Plan 05

## Self-Check: PASSED

- frontend/src/annotations/undo.js: FOUND
- frontend/src/annotations/form.js (modified): FOUND
- frontend/src/main.js (modified): FOUND
- Commit 4c4158f: FOUND
- Commit 611c4de: FOUND

---
*Phase: 02-annotation-comparison*
*Completed: 2026-05-06*

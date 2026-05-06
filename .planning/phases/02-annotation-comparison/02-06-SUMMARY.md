---
phase: 02-annotation-comparison
plan: "06"
subsystem: frontend
tags: [linked-annotations, comparison-mode, broadcastchannel, openseadragon, annotorious, pop-out]

# Dependency graph
requires:
  - phase: 02-annotation-comparison
    provides: comparison mode infrastructure (02-05); annotation CRUD + form (02-01 through 02-04)
provides:
  - frontend/src/main.js — _createLinkedAnnotationPair: three-API-call linked placement; _broadcastAnnotations: real-time pop-out sync; rectangle/point tool comparison-mode branching
affects:
  - Phase 3 export (reads linked_annotation_id to produce linked badge in PDF/CSV)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "_createLinkedAnnotationPair: three sequential API calls (POST left → POST right with left.id → PUT left updating linked_annotation_id to right.id) atomically cross-reference both records before the form opens — no _prePosted hack in form.js"
    - "openForm(updatedLeft) in edit mode (not openFormForNew): left record already exists on server; form calls PUT on save; right record intentionally starts with empty fields (D-21)"
    - "annoRight.addAnnotation(rightShape): right-viewer shape rendered via module-level annoRight Annotorious instance directly — not addAnnotoriousShape() which targets the left overlay"
    - "_broadcastChannel initialised once in init() for main-window path (else branch of ?sidebar=1 detection); _broadcastAnnotations() pushes getAnnotationsForState(currentLeftStateId) on every _refreshAnnotations call"
    - "addAnnotation import from store.js added (Rule 3 fix): _createLinkedAnnotationPair uses addAnnotation to push both records to in-memory cache without a full server reload"

key-files:
  created: []
  modified:
    - frontend/src/main.js

key-decisions:
  - "addAnnotation imported from store.js (Rule 3 auto-fix): _createLinkedAnnotationPair calls addAnnotation(updatedLeft) and addAnnotation(savedRight) to update in-memory cache; without this import the function would throw ReferenceError at runtime"
  - "_broadcastChannel wired in init() else-branch (not at module level): guarantees the channel is only opened once per page load in main-window context; pop-out detection happens first"
  - "jump-to-annotation handler wired on _broadcastChannel in main window: pop-out sends {type:'jump-to-annotation', annotationId} → main window calls _jumpToAnnotation(viewer, record) + openForm(record)"
  - "Three API calls are sequential (await each): correctness requires savedLeft.id for rightRecord.linked_annotation_id and savedRight.id for PUT left; parallel calls would not work"

# Metrics
duration: ~4min
completed: 2026-05-06
---

# Phase 2 Plan 06: Linked Annotation Placement + Pop-out BroadcastChannel Sync Summary

**Linked annotation placement in comparison mode (two records cross-referencing via linked_annotation_id via three sequential API calls) and real-time pop-out sidebar sync via BroadcastChannel — LINK-01 delivered**

## Performance

- **Duration:** ~4 min
- **Completed:** 2026-05-06
- **Tasks:** 1
- **Files modified:** 1

## Accomplishments

- Extended `frontend/src/main.js` with the following additions:
  - `postAnnotation`, `putAnnotation` added to api/client.js import (were already exported by client.js but not imported in main.js)
  - `addAnnotation` added to store.js import (Rule 3 fix — was missing, would have caused ReferenceError)
  - `let _broadcastChannel = null` module-level variable for BroadcastChannel to pop-out window
  - `_broadcastAnnotations()` helper: pushes `{ type: "annotations-update", annotations }` for the current left state to `_broadcastChannel`; no-op if channel not initialised or no left state
  - `_broadcastAnnotations()` called as the last statement in `_refreshAnnotations()` — every store mutation (annotation added, deleted, edited, undo/redo) pushes to the pop-out immediately
  - `_createLinkedAnnotationPair(coords, type)` async function: three sequential API calls (POST left → POST right → PUT left), adds both records to store, renders shapes on both overlays (left via `addAnnotoriousShape`, right via `annoRight.addAnnotation`), pushes undo command for left record only, opens form for left record in edit mode via `openForm(updatedLeft)` (not `openFormForNew`)
  - Rectangle tool handler updated: `isComparisonMode && currentRightStateId` → `_createLinkedAnnotationPair(coords, "rectangle")`; else → `openFormForNew(...)` (independent, unchanged)
  - Point tool canvas-click handler updated: same branching logic → `_createLinkedAnnotationPair({x,y}, "point")`; else → `openFormForNew(...)` (independent, unchanged)
  - In `init()`: `_broadcastChannel = new BroadcastChannel("annotations-update")` initialised in the `else` branch of `?sidebar=1` detection (main-window path only); `_broadcastChannel.onmessage` handles `jump-to-annotation` from pop-out → `_jumpToAnnotation(viewer, record)` + `openForm(record)`

## Task Commits

1. **Task 1: Wire linked annotation placement and pop-out sidebar in main.js** - `5264d6c` (feat)

## Files Created/Modified

- `frontend/src/main.js` — `_createLinkedAnnotationPair`; `_broadcastAnnotations`; `_broadcastChannel` init; rectangle/point tool comparison-mode branching; `addAnnotation`, `postAnnotation`, `putAnnotation` imports added

## Three-API-Call Linked Placement Flow Confirmation

The `_createLinkedAnnotationPair` function performs three API calls in strict sequence:

1. **POST left** (`postAnnotation(currentSeriesId, leftRecord)`) — server assigns UUID and timestamps; `linked_annotation_id: null` at this point
2. **POST right** (`postAnnotation(currentSeriesId, rightRecord)`) — same image-space coords; `linked_annotation_id: savedLeft.id` set immediately
3. **PUT left** (`putAnnotation(currentSeriesId, savedLeft.id, {...savedLeft, linked_annotation_id: savedRight.id})`) — updates left record's `linked_annotation_id` to right's UUID

After all three calls: `updatedLeft.linked_annotation_id === savedRight.id` AND `savedRight.linked_annotation_id === savedLeft.id` — the cross-reference is complete and correct.

Both records are then added to the in-memory store and both Annotorious overlays render their shapes before `openForm(updatedLeft)` opens. This satisfies D-21: "simultaneous" means visual shapes on both canvases appear before the metadata form opens.

## Pop-out BroadcastChannel Test

- **Main window → pop-out:** `_broadcastAnnotations()` called at end of every `_refreshAnnotations()` call → `_broadcastChannel.postMessage({ type: "annotations-update", annotations })` → pop-out's `bc.onmessage` receives and calls `renderSidebarList(event.data.annotations, ...)`
- **Pop-out → main window:** User clicks annotation in pop-out → `bc.postMessage({ type: "jump-to-annotation", annotationId: record.id })` → main window's `_broadcastChannel.onmessage` receives → `_jumpToAnnotation(viewer, record)` + `highlightSidebarItem(record.id)` + `openForm(record)`

## Decisions Made

- `addAnnotation` import missing from store.js: auto-fixed (Rule 3) — `_createLinkedAnnotationPair` calls `addAnnotation(updatedLeft)` and `addAnnotation(savedRight)` to populate the in-memory cache; without the import the function would throw `ReferenceError: addAnnotation is not defined` at runtime
- Three API calls are sequential (not parallel): `savedLeft.id` is needed to construct `rightRecord.linked_annotation_id` and `savedRight.id` is needed for the PUT; parallel execution is not possible
- `openForm(updatedLeft)` (edit mode): left record already exists on server after the three API calls; the form must call PUT (not POST) on save; this is why `openForm` (edit mode) is used instead of `openFormForNew` (which would POST again creating a duplicate)
- `_broadcastChannel` initialised in `init()` else-branch: ensures only one BroadcastChannel instance per main-window page load; prevents duplicate channel creation if `init()` were called multiple times

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Missing `addAnnotation` import from store.js**
- **Found during:** Task 1 — when writing `_createLinkedAnnotationPair` which calls `addAnnotation(updatedLeft)` and `addAnnotation(savedRight)`
- **Issue:** `addAnnotation` is exported from `store.js` and used in `_createLinkedAnnotationPair`, but was not in the store.js import line in main.js. Would throw `ReferenceError: addAnnotation is not defined` at runtime when the function was called.
- **Fix:** Added `addAnnotation` to the `from "./annotations/store.js"` import destructuring.
- **Files modified:** `frontend/src/main.js`
- **Commit:** `5264d6c`

## Issues Encountered

None beyond the missing import fixed above.

## User Setup Required

None — all changes are client-side JavaScript additions to main.js. The server is unchanged. BroadcastChannel is browser-native (same-origin, no setup needed).

## Known Stubs

None — `_createLinkedAnnotationPair` makes real API calls; `_broadcastAnnotations` uses a real BroadcastChannel. Both flows are fully wired.

## Threat Flags

None — no new network endpoints, auth paths, or trust boundaries introduced beyond those in the plan's threat model.

## Threat Model Coverage

- T-02P6-01: Partial failure (left POSTed, right POST or final PUT fails) — accepted: `try/catch` in rectangle handler and `.catch()` on point handler log errors to console; left annotation with null `linked_annotation_id` is benign (treated as independent by UI); full transactional atomicity is out of v1 scope
- T-02P6-02: BroadcastChannel same-origin — accepted: browser-enforced same-origin; pop-out opened by `window.open` from same application; no cross-origin risk
- T-02P6-03: Jump-to-annotation message handling — accepted: `annotationId` looked up in store via `getAnnotationById`; if not found nothing happens; no DOM injection or eval

## Self-Check: PASSED

- frontend/src/main.js (modified): FOUND
- Commit 5264d6c: FOUND
- `_createLinkedAnnotationPair` in main.js: FOUND (3 occurrences: definition + 2 call sites)
- `_broadcastAnnotations` in main.js: FOUND (definition + call in _refreshAnnotations)
- `_broadcastChannel` module variable: FOUND (line 46)
- `isComparisonMode && currentRightStateId` branching in rectangle handler: FOUND
- `isComparisonMode && currentRightStateId` branching in point handler: FOUND
- `openForm(updatedLeft)` (not openFormForNew): FOUND (line 313)
- `annoRight.addAnnotation(rightShape)`: FOUND (line 304)
- `addAnnotation(updatedLeft)` and `addAnnotation(savedRight)`: FOUND (lines 296-297)
- `postAnnotation`, `putAnnotation` in imports: FOUND
- `addAnnotation` in store.js import: FOUND

---
*Phase: 02-annotation-comparison*
*Completed: 2026-05-06*

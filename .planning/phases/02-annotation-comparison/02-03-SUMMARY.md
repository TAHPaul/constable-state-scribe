---
phase: 02-annotation-comparison
plan: "03"
subsystem: frontend
tags: [annotorious, openseadragon, annotation, sidebar, form, broadcast-channel, in-memory-store]

# Dependency graph
requires:
  - phase: 02-annotation-comparison
    provides: FastAPI annotation CRUD routes (02-01), DOM skeleton and CSS design system (02-02)
provides:
  - frontend/src/annotations/store.js — in-memory annotation cache with BroadcastChannel broadcast
  - frontend/src/annotations/overlay.js — Annotorious OSD init, rectangle drawing tool, shape management, setStyle for linked/independent
  - frontend/src/annotations/form.js — annotation placement/edit form with dynamic fields, tag autocomplete, vocabulary editor
  - frontend/src/annotations/sidebar.js — sidebar list rendering with type badge, tags, timestamp; click-to-open-form
  - frontend/src/main.js — full annotation workflow wired: initAnnotorious, tool buttons, sidebar popout (D-18), _refreshAnnotations, _jumpToAnnotation
affects:
  - 02-annotation-comparison plan 04 (point tool via canvas-click, undo/redo)
  - 02-annotation-comparison plan 05 (comparison mode, viewport sync, linked annotations)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Annotorious rectangle geometry is ALREADY in image pixel space for createOSDAnnotator — no conversion needed (RESEARCH.md Pitfall 1)"
    - "activateRectangleTool() returns a Promise; removes Annotorious-internal annotation before resolving to caller with our rounded coords"
    - "setStyle driven by a module-level Set of linked IDs — updated via setLinkedIds() whenever annotations change"
    - "initAnnotorious wired via named open-handler: viewer.addHandler('open', function initAnnotorious(){ viewer.removeHandler('open', initAnnotorious); ... }) — fires exactly once"
    - "_escapeHtml applied to all user-controlled strings before innerHTML insertion in both sidebar.js and form.js (T-02P3-01, T-02P3-02)"
    - "openFormForNew stores partial record in form.dataset.pending as JSON; _handleSave reads it to build POST payload"
    - "_ensureProjectJsonDefaults: reads project.json before first POST, writes vocabulary + annotation_fields defaults if missing (D-10)"
    - "break-link: PUT surviving (null link) then DELETE partner — two-step atomic operation (D-20, Pitfall 5)"
    - "_initSidebarPopout detects ?sidebar=1 in URLSearchParams; BroadcastChannel 'annotations-update' receives updates from main window (D-18)"

key-files:
  created:
    - frontend/src/annotations/store.js
    - frontend/src/annotations/overlay.js
    - frontend/src/annotations/form.js
    - frontend/src/annotations/sidebar.js
  modified:
    - frontend/src/main.js

key-decisions:
  - "Rectangle geometry consumed directly from Annotorious createAnnotation event without coordinate conversion — already in image pixel space (RESEARCH.md Pitfall 1, CLAUDE.md coordinate constraint)"
  - "onAnnotationClick callback uses synchronous top-level import of getAnnotationById to avoid dynamic import inside async callback — prevents circular dependency risk"
  - "Sidebar pop-out window.open() call and _initSidebarPopout() implemented in Plan 03 per D-18 — Plan 06 only pushes updates via _broadcastAnnotations()"
  - "_escapeHtml applied defensively as String(str) coercion before replace chain — handles non-string inputs (null, undefined) without throwing"

patterns-established:
  - "Pattern: activateRectangleTool() promise pattern — resolves with image-space coords after draw, rejects on cancel; caller resets tool button state in both branches"
  - "Pattern: form.dataset.pending holds JSON-serialised partial record for new annotation; cleared on closeForm"
  - "Pattern: _refreshAnnotations(stateId) reloads from server, filters by state, sets overlay, re-renders sidebar — single call point for all annotation state changes"

requirements-completed:
  - ANNOT-02
  - ANNOT-04
  - ANNOT-05
  - ANNOT-06
  - ANNOT-07
  - ANNOT-09
  - LINK-02

# Metrics
duration: 4min
completed: 2026-05-06
---

# Phase 2 Plan 03: Annotation Store, Overlay, Form, and Sidebar Summary

**Rectangle-drawing annotation workflow: in-memory store with BroadcastChannel, Annotorious OSD overlay with image-pixel-space geometry, dynamic form with tag autocomplete and vocabulary editor, sidebar list with linked/independent badge, and full main.js wiring for CRUD across the HIROX viewer**

## Performance

- **Duration:** ~4 min
- **Started:** 2026-05-06T15:54:10Z
- **Completed:** 2026-05-06T15:58:00Z
- **Tasks:** 2
- **Files modified:** 5 (4 created, 1 modified)

## Accomplishments

- Created `frontend/src/annotations/store.js` — in-memory annotation cache; exports loadAnnotations, getAnnotationsForState, getAllAnnotations, getAnnotationById, addAnnotation, updateAnnotation, removeAnnotation, clearAnnotations, initBroadcast; BroadcastChannel broadcast on every mutation
- Created `frontend/src/annotations/overlay.js` — Annotorious OSD init via `window.AnnotoriousOSD`; `activateRectangleTool()` promise that removes the Annotorious-internal annotation and resolves with rounded image-pixel coords; `setOverlayAnnotations()` for bulk load; amber/blue setStyle driven by linked ID set
- Created `frontend/src/annotations/form.js` — dynamic field rendering from project.json annotation_fields; tag autocomplete with vocabulary; vocabulary editor modal; `_ensureProjectJsonDefaults` on first POST; break-link two-step sequence; XSS-safe `_escapeHtml` on all innerHTML
- Created `frontend/src/annotations/sidebar.js` — renders items with shape symbol, title, Independent/Linked badge, tags, modified timestamp; `highlightSidebarItem` with CSS.escape and smooth scroll
- Extended `frontend/src/main.js` — added four annotation module imports, `_refreshAnnotations`, `_jumpToAnnotation`, `_initSidebarPopout`; named `initAnnotorious` open-handler; rectangle tool button wiring; sidebar popout button (D-18); filmstrip click and first-state load now call `_refreshAnnotations`

## Task Commits

1. **Task 1: Create annotation store and Annotorious overlay module** - `4592dce` (feat)
2. **Task 2: Create form.js, sidebar.js, and extend main.js** - `816760f` (feat)

**Plan metadata:** (added in final docs commit)

## Files Created/Modified

- `frontend/src/annotations/store.js` — in-memory cache; BroadcastChannel; load/add/update/remove/clear
- `frontend/src/annotations/overlay.js` — Annotorious OSD init; activateRectangleTool; setOverlayAnnotations; addAnnotoriousShape; removeAnnotoriousShape; onAnnotationClick; buildAnnotoriousShape
- `frontend/src/annotations/form.js` — annotation placement/edit panel; tag autocomplete; vocabulary editor; PUT/POST/DELETE; _ensureProjectJsonDefaults; break-link
- `frontend/src/annotations/sidebar.js` — renderSidebarList with badges and timestamps; highlightSidebarItem
- `frontend/src/main.js` — annotation workflow wired; Annotorious init on first open; tool buttons; popout; _refreshAnnotations; _jumpToAnnotation

## Decisions Made

- Rectangle geometry is already in image pixel space from `createOSDAnnotator` — no `viewerElementToImageCoordinates()` conversion needed for rectangles; this is the RESEARCH.md Pitfall 1 finding applied correctly
- `getAnnotationById` imported at module level (not via dynamic import inside callback) to avoid the async-in-non-async callback pattern the plan draft had originally — cleaner and avoids any circular dependency risk
- `_escapeHtml` implemented with `String(str)` coercion so it handles `null`/`undefined` inputs without throwing — defensive improvement over the plan's raw `.replace()` chain

## Deviations from Plan

None — plan executed exactly as written, with one small improvement:

**1. [Rule 2 - Defensive] `_escapeHtml` uses `String(str)` coercion**
- **Found during:** Task 2 (form.js and sidebar.js)
- **Issue:** Plan's provided `_escapeHtml` calls `.replace()` directly on `str`; if `str` is `null` or `undefined`, this throws a TypeError. Annotation titles can be empty/missing from stored records.
- **Fix:** Wrapped with `String(str)` before the replace chain — handles null/undefined gracefully without silently hiding other bugs.
- **Files modified:** frontend/src/annotations/form.js, frontend/src/annotations/sidebar.js
- **Committed in:** 816760f (Task 2 commit)

---

**Total deviations:** 1 auto-fixed (Rule 2 — missing null guard on string escaping)
**Impact on plan:** Minor defensive fix; no scope change.

## Issues Encountered

None.

## User Setup Required

None — no external service configuration required.

## Threat Model Coverage

All mitigate-disposition threats from the plan applied:
- T-02P3-01: `_escapeHtml()` in sidebar.js escapes all annotation title/tag content before innerHTML — applied
- T-02P3-02: `_escapeHtml()` in form.js escapes all vocabulary terms in vocab editor and tag chips — applied
- T-02P3-03: Break-link is a two-step atomic operation: PUT surviving (null link) THEN DELETE partner — applied
- T-02P3-04: BroadcastChannel is same-origin only (browser-enforced); pop-out opened by this app — accepted by design
- T-02P3-05: project.json read-modify-write race condition — single-user tool; accepted per plan
- T-02P3-06: annotation_fields from server-controlled project.json — accepted per plan

## Known Stubs

None — all data paths are wired. The form renders live from project.json annotation_fields; the sidebar renders from the in-memory store populated by the API; the overlay renders from the same store. No hardcoded empty values or placeholder text flows to the UI.

## Threat Flags

None — no new network endpoints, auth paths, or trust boundaries introduced beyond those in the plan's threat model.

## Next Phase Readiness

- Rectangle drawing, form, sidebar, store, and overlay are fully wired — researcher can draw rectangle, save annotation, see it in sidebar, click to edit, and delete with confirmation
- Plan 04 extends this by: (1) adding point tool via OSD `canvas-click` intercept, (2) wiring undo/redo command stack (D-11)
- Plan 05 adds comparison mode, viewport sync (flag-guard), and linked annotation placement
- Concern carried forward: Annotorious `setAnnotations([])` clears all shapes — needs verification in browser that state switch does not leave previous state's shapes on screen (RESEARCH.md Open Question 2)

## Self-Check: PASSED

- frontend/src/annotations/store.js: FOUND
- frontend/src/annotations/overlay.js: FOUND
- frontend/src/annotations/form.js: FOUND
- frontend/src/annotations/sidebar.js: FOUND
- frontend/src/main.js: FOUND (modified)
- Commit 4592dce: FOUND
- Commit 816760f: FOUND

---
*Phase: 02-annotation-comparison*
*Completed: 2026-05-06*

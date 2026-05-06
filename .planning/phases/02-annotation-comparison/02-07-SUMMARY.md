---
phase: 02-annotation-comparison
plan: "07"
subsystem: frontend
tags: [bug-fix, ux, annotation, delete, series-id, point-tool]
dependency_graph:
  requires: [02-06]
  provides: [correct-delete-routing, toolbar-rectangle-only]
  affects: [frontend/index.html, frontend/src/main.js, frontend/src/annotations/form.js]
tech_stack:
  added: []
  patterns: [record.series_id authoritative over module-level context variable]
key_files:
  created: []
  modified:
    - frontend/index.html
    - frontend/src/main.js
    - frontend/src/annotations/form.js
decisions:
  - "_currentRecord.series_id is the authoritative series identifier for all delete and break-link operations in form.js; _currentSeriesId reflects the currently visible series, which may have changed since the annotation was opened"
  - "getAnno removed from overlay.js import in main.js — only consumer was the point tool block; removing unused import prevents stale symbol from misleading future readers"
  - "removeAnnotoriousShape for linked partner wrapped in try/catch in _handleDeleteConfirm — partner annotation lives on right-viewer Annotorious overlay, not left; Annotorious logs a warning when asked to remove an ID it does not own"
metrics:
  duration: "4 min"
  completed: "2026-05-06"
  tasks_completed: 2
  tasks_total: 2
---

# Phase 2 Plan 07: UAT Bug Fixes (Point Tool Removal + Delete Series-Id) Summary

**One-liner:** Removed point annotation tool from toolbar and fixed stale series-id bug in delete/break-link handlers so every DELETE request routes to the correct series.

## Tasks Completed

| # | Name | Commit | Files |
|---|------|--------|-------|
| 1 | Remove point annotation tool from HTML and main.js | 6329206 | frontend/index.html, frontend/src/main.js |
| 2 | Fix delete series-id bug in form.js | 5572653 | frontend/src/annotations/form.js |

## What Was Built

**Task 1 — Point tool removal:**
- Removed the point tool `<button>` from the `.annot-tools` toolbar in `index.html`; toolbar now contains only the rectangle tool button
- Removed `_canvasClickHandler` module-level variable declaration from `main.js`
- Removed the entire `if (btn.dataset.tool === "point")` handler block from the `.annot-tool-btn` click loop
- Removed `getAnno` from the `overlay.js` named import (sole consumer was the deleted block)
- `addAnnotoriousShape` import retained — still used by `_createLinkedAnnotationPair`

**Task 2 — Delete series-id fix:**
- In `_handleDeleteConfirm` delete branch: both `deleteAnnotation` calls now use `_currentRecord.series_id` (the record's own authoritative series) instead of `_currentSeriesId` (module-level context variable that may be stale after a series switch)
- `removeAnnotoriousShape` for the linked partner is now wrapped in `try { } catch (_) {}` to suppress the Annotorious "Attempt to delete missing annotation" console warning (the partner lives on the right-viewer overlay, not the left)
- In the `breaklink` branch: `deleteAnnotation` for the partner now uses `partnerBefore?.series_id || _currentSeriesId` — `partnerBefore` is the pre-mutation snapshot captured earlier in the same branch

## Deviations from Plan

None — plan executed exactly as written.

## Known Stubs

None.

## Threat Flags

No new security-relevant surface introduced. T-02P7-01 (Tampering: wrong series_id in delete call) mitigated by Task 2 fix.

## Self-Check: PASSED

- frontend/index.html: `grep -c 'data-tool="point"'` → 0 (verified)
- frontend/src/main.js: `grep -c '_canvasClickHandler'` → 0 (verified)
- frontend/src/main.js: `grep -c 'addAnnotoriousShape'` → 3 (import + 2 call sites, verified)
- frontend/src/annotations/form.js: `grep -c '_currentRecord.series_id'` → 2 (verified)
- frontend/src/annotations/form.js: `grep -c 'deleteAnnotation(_currentSeriesId'` → 0 (verified)
- Commits 6329206 and 5572653 exist in git log (verified)

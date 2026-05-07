---
phase: 02-annotation-comparison
plan: 20
subsystem: annotations
tags: [gap-fix, linked-annotations, move-resize, form-save, coords]
dependency_graph:
  requires: [02-17-PLAN, 02-08-PLAN]
  provides: [linked-pair-move-resize-sync, form-fresh-coords]
  affects: [frontend/src/main.js, frontend/src/annotations/form.js]
tech_stack:
  added: []
  patterns: [linked-partner-sync-on-update, fresh-record-from-store]
key_files:
  modified:
    - frontend/src/main.js
    - frontend/src/annotations/form.js
decisions:
  - "Partner sync in onAnnotationUpdate uses putAnnotation(partner.series_id, ...) not currentSeriesId — partner may belong to a different state in the same series but series_id is canonical"
  - "Right-pane partner refresh uses removeAnnotoriousShape + addAnnotoriousShape (left-viewer helpers); left-pane partner refresh uses annoRight.removeAnnotation + annoRight.addAnnotation (direct Annotorious API on right instance)"
  - "Form freshRecord falls back to _currentRecord so new placement (id not yet in store) still works correctly"
metrics:
  duration: "78 seconds"
  completed: "2026-05-07"
  tasks: 3
  files: 2
---

# Phase 02 Plan 20: Gap 15 — Linked Annotation Move/Resize Sync Summary

**One-liner:** Linked annotation move/resize now syncs partner coords to server and refreshes its shape; form save uses fresh store record to preserve dragged position.

## What Was Built

### Task 1 — Left-viewer onAnnotationUpdate: sync partner (main.js)

Extended the `onAnnotationUpdate` handler (left viewer, `initAnnotorious` block) to perform a
second PUT after successfully saving the moved annotation. When `saved.linked_annotation_id` is
set, the handler fetches the partner from the in-memory store, constructs an updated record with
the same `newCoords`, PUTs it to the server, updates the store, then refreshes the right-viewer
shape by calling `annoRight.removeAnnotation(partnerSaved.id)` followed by
`annoRight.addAnnotation(buildAnnotoriousShape(partnerSaved))`.

Commit: 6d4bc46

### Task 2 — Right-viewer _rightUpdateHandler: sync partner (main.js)

Same extension for the right-pane handler. When a right-viewer annotation is moved, the partner
(which lives in the left viewer) gets the same `newCoords` via PUT, store is updated, and the
left-viewer shape is refreshed via `removeAnnotoriousShape(partnerSaved.id)` +
`addAnnotoriousShape(partnerSaved)`.

Commit: daa89f4

### Task 3 — form.js _handleSave: use fresh store record (form.js)

In the edit-mode branch of `_handleSave`, replaced `_currentRecord` spread with a `freshRecord`
lookup: `getAnnotationById(_currentRecord.id) || _currentRecord`. `_currentRecord` captures the
annotation state at form-open time, so a drag after opening the form would cause `_currentRecord`
coords to be stale. Using `freshRecord` ensures the PUT sends the most recent coords from the
store. `previousRecord` for undo also updated to use `freshRecord` so the undo baseline is correct.

Commit: aa37285

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Comment text did not satisfy acceptance criterion grep**

- **Found during:** Task 2 verification
- **Issue:** The comment `// Sync linked partner coords (Gap 15 — right pane)` did not contain
  the literal string `"linked partner move/resize sync (right pane)"` which the acceptance
  criterion grep required. The em-dash comment variant would always return 0 for that grep.
- **Fix:** Updated comment to `// Sync linked partner coords — linked partner move/resize sync (right pane)`
  so that the grep string is present.
- **Files modified:** frontend/src/main.js
- **Commit:** daa89f4 (incorporated into Task 2 commit)

## Known Stubs

None — all changes wire real data flows; no placeholders introduced.

## Threat Surface Scan

No new network endpoints, auth paths, or file access patterns introduced. The two additional
`putAnnotation` calls per move/resize gesture are bounded (at most one per gesture per linked
pair). No new trust boundaries created.

## Self-Check: PASSED

| Item | Status |
|------|--------|
| frontend/src/main.js | FOUND |
| frontend/src/annotations/form.js | FOUND |
| 02-20-SUMMARY.md | FOUND |
| Commit 6d4bc46 (Task 1) | FOUND |
| Commit daa89f4 (Task 2) | FOUND |
| Commit aa37285 (Task 3) | FOUND |

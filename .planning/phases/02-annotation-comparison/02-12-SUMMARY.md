---
plan: 02-12
phase: 02-annotation-comparison
status: complete
started: "2026-05-07T11:10:00Z"
completed: "2026-05-07T11:18:00Z"
duration_min: 8
---

## Plan 02-12: Right-Viewer Draw Tool + Provisional Shape

### What Was Built

**overlay.js:**
- Added `activateRectangleToolOn(anno)` — accepts any Annotorious instance, not just the module-level `_anno`. Refactored `activateRectangleTool()` to delegate to it (backward-compatible).

**main.js:**
- Added `activateRectangleToolOn` and `removeAnnotoriousShape` to the import from overlay.js
- Rectangle tool handler now routes to correct Annotorious instance: `annoRight` when `_activePaneSide === "right"` in comparison mode, else the left viewer's `_anno`
- In single-view mode, a provisional shape with `id: "__provisional__"` is rendered via `addAnnotoriousShape` immediately after drawing, giving researchers visual context while filling the form
- `onSave` callback calls `removeAnnotoriousShape("__provisional__")` before recording undo command, cleaning up the provisional shape once the real record is saved

**form.js:**
- Added `input.placeholder = "Auto-assigned on save (e.g. IA001)"` to the title field when no existing values are present (`_renderFields(null)` path)

### Key Files

- `frontend/src/annotations/overlay.js` — activateRectangleToolOn export
- `frontend/src/main.js` — routing logic, provisional shape, onSave cleanup
- `frontend/src/annotations/form.js` — title placeholder

### Deviations

None.

### Self-Check: PASSED

- `activateRectangleToolOn` confirmed in overlay.js export and main.js import
- `__provisional__` appears in addAnnotoriousShape call and removeAnnotoriousShape call
- `useRightPane` variable controls draw target
- `Auto-assigned on save` placeholder confirmed in form.js

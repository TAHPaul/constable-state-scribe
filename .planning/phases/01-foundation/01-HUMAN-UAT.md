---
status: complete
phase: 01-foundation
source: [01-VERIFICATION.md]
started: 2026-05-06
updated: 2026-05-06
---

## Current Test

[testing complete]

## Setup

1. Edit `config.toml` — set `image_root` to the absolute path of your HIROX image directory
2. Activate venv: `source .venv/bin/activate`
3. Start server: `uvicorn server.main:app --host 127.0.0.1 --port 8000`
4. Open `http://localhost:8000/` in Chrome

## Tests

### 1. Full page load and series navigation
expected: Dark-themed page (#1a1a1a background) loads. Series dropdown populated with directory names from IMAGE_ROOT. OSD viewer loads first state's tiles. Filmstrip renders one item per state with thumbnail images and labels.
result: pass

### 2. Coordinate validation console output
expected: DevTools Console shows `[COORD-VALIDATE] Round-trip: dx=0.000 dy=0.000 → PASS` after OSD opens. After resizing the browser window: `[COORD-VALIDATE] Post-resize: … → PASS`.
result: pass

### 3. Debug overlay (two activation paths)
expected: Visiting `http://localhost:8000/?debug=coords` shows the coordinate overlay in the viewer pane. Pressing Ctrl+Shift+D toggles it visible/hidden.
result: pass
note: dx/dy values do not change significantly on resize — this is correct. Those values are the round-trip *error*, not coordinates. Small error after resize means the transform is still accurate.

### 4. Reorder drag-drop and auto-save
expected: Clicking "Reorder States" opens modal with scrim + centred panel. States are listed by directory name with ⠿ drag handles. Dragging an item reorders it in real time. After drop, `GET /api/project-json` returns updated `series_order`. Modal closes on "Done" or Escape.
result: pass

### 5. Order persistence across reload
expected: After reordering states and closing the modal, reloading the page shows the filmstrip in the new order (filmstrip order matches project.json `series_order`).
result: issue
reported: "It should automatically update, not refresh, as this creates a confusing situation where the user reorders, closes the modal but nothing changes. If the user then reopens it again without refreshing, it shows the old state order."
severity: major

### 6. Retain zoom+location when switching states
expected: When clicking a filmstrip item to switch states, the OSD viewer should retain the current zoom level and pan position so the researcher stays oriented in the same region of the print.
result: issue
reported: "When switching between two states, the zoom level + position should be retained, instead of resetting to the lowest zoom and centred. Additionally, a centre + zoom reset button could be added to the viewer."
severity: minor

## Summary

total: 6
passed: 4
issues: 2
pending: 0
skipped: 0
blocked: 0

## Gaps

- truth: "After reordering and closing the modal, the filmstrip updates in-place to reflect the new order without requiring a page reload."
  status: failed
  reason: "User reported: modal closes but filmstrip still shows old order. openReorderModal() has no onReorderSave callback; main.js currentStates is never updated after a reorder save."
  severity: major
  test: 5
  root_cause: "saveOrder() writes to project.json but returns no signal to main.js. The openReorderModal() function signature dropped the onReorderSave callback parameter during Plan 05 execution. Fix: add onReorderSave(newOrder) callback parameter, call it after saveOrder() resolves, and in main.js re-fetch states and re-render filmstrip."
  artifacts: [frontend/src/series/reorder.js, frontend/src/main.js]
  missing: [onReorderSave callback wire-up]

- truth: "Switching states via filmstrip retains the current zoom level and pan position."
  status: failed
  reason: "User reported: viewer resets to fit-to-viewer on every state switch. viewer.open(dziUrl) resets the OSD viewport. Also requested a reset button to return to fit-to-viewer."
  severity: minor
  test: 6
  root_cause: "loadState() calls viewer.open(dziUrl) with no viewport save/restore. Fix: in loadState() or its caller, capture viewer.viewport.getCenter() + viewer.viewport.getZoom() before open(), then in the 'open' event restore them. Add a home/reset button that calls viewer.viewport.fitBounds() or viewer.viewport.goHome()."
  artifacts: [frontend/src/viewer/single.js, frontend/src/main.js, frontend/index.html]
  missing: [viewport save/restore around viewer.open(), reset button in UI]

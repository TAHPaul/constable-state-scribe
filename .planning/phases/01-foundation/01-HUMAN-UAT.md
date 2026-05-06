---
status: partial
phase: 01-foundation
source: [01-VERIFICATION.md]
started: 2026-05-06
updated: 2026-05-06
---

## Current Test

[Plan 06 gap closure — awaiting human testing of H6]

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

### 7. Plan 06 gap closure behaviors (H6)
expected: (a) After reorder modal closes (Done or Escape), filmstrip updates in-place to show new state order without page reload. (b) Clicking a filmstrip item to switch states keeps the current zoom level and pan position. (c) Clicking the ⌂ Reset button returns the viewer to fit-to-viewer.
result: pending

## Summary

total: 7
passed: 4
issues: 2
pending: 1
skipped: 0
blocked: 0

## Gaps

- truth: "After reordering and closing the modal, the filmstrip updates in-place to reflect the new order without requiring a page reload."
  status: resolved
  resolution: "Plan 06 — onReorderSave callback wired through openReorderModal → main.js re-fetch + renderFilmstrip"
  severity: major
  test: 5

- truth: "Switching states via filmstrip retains the current zoom level and pan position."
  status: resolved
  resolution: "Plan 06 — viewport save/restore in loadState() using named restoreViewport handler; resetViewport() export and ⌂ Reset button added"
  severity: minor
  test: 6

- truth: "Plan 06 behaviors work correctly in the browser (filmstrip in-place refresh, viewport retention, reset button)."
  status: pending
  reason: "Plan 06 code verified statically (29/29 automated checks pass) but live browser testing required for drop event timing, OSD open handler, and button click."
  severity: major
  test: 7

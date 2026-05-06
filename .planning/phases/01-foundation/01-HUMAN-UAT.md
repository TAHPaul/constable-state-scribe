---
status: partial
phase: 01-foundation
source: [01-VERIFICATION.md]
started: 2026-05-06
updated: 2026-05-06
---

## Current Test

Awaiting human testing with a real IMAGE_ROOT configured in config.toml.

## Setup

1. Edit `config.toml` — set `image_root` to the absolute path of your HIROX image directory
2. Activate venv: `source .venv/bin/activate`
3. Start server: `uvicorn server.main:app --host 127.0.0.1 --port 8000`
4. Open `http://localhost:8000/` in Chrome

## Tests

### 1. Full page load and series navigation
expected: Dark-themed page (#1a1a1a background) loads. Series dropdown populated with directory names from IMAGE_ROOT. OSD viewer loads first state's tiles. Filmstrip renders one item per state with thumbnail images and labels.
result: [pending]

### 2. Coordinate validation console output
expected: DevTools Console shows `[COORD-VALIDATE] Round-trip: dx=0.000 dy=0.000 → PASS` after OSD opens. After resizing the browser window: `[COORD-VALIDATE] Post-resize: … → PASS`.
result: [pending]

### 3. Debug overlay (two activation paths)
expected: Visiting `http://localhost:8000/?debug=coords` shows the coordinate overlay in the viewer pane. Pressing Ctrl+Shift+D toggles it visible/hidden.
result: [pending]

### 4. Reorder drag-drop and auto-save
expected: Clicking "Reorder States" opens modal with scrim + centred panel. States are listed by directory name with ⠿ drag handles. Dragging an item reorders it in real time. After drop, `GET /api/project-json` returns updated `series_order`. Modal closes on "Done" or Escape.
result: [pending]

### 5. Order persistence across reload
expected: After reordering states and closing the modal, reloading the page shows the filmstrip in the new order (filmstrip order matches project.json `series_order`).
result: [pending]

## Summary

total: 5
passed: 0
issues: 0
pending: 5
skipped: 0
blocked: 0

## Gaps

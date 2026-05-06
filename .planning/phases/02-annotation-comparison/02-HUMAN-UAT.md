---
status: partial
phase: 02-annotation-comparison
source: [02-VERIFICATION.md]
started: 2026-05-06T00:00:00Z
updated: 2026-05-06T00:00:00Z
---

## Current Test

[awaiting human testing]

## Tests

### 1. Coordinate round-trip
expected: Place a point annotation at a recognisable feature in a state image. Reload the page. The annotation overlay must appear at the same image location (same pixel position). Coordinates are stored in image pixel space — not screen space — so they must survive any zoom/pan state changes between saves.
result: [pending]

### 2. Undo/redo stack sequencing
expected: Place two annotations sequentially. Press Cmd+Z (Mac) / Ctrl+Z twice — both annotations disappear from the viewer and sidebar. Press Cmd+Shift+Z / Ctrl+Shift+Z twice — both annotations return in the correct order. The undo stack is cleared on page reload.
result: [pending]

### 3. Viewport sync — no jitter or infinite loop
expected: Enter comparison mode. Pan in the left viewer for several seconds. The right viewer mirrors instantly and smoothly with no repeated update-viewport cascade visible in DevTools. The isSyncing flag-guard prevents any feedback loop.
result: [pending]

### 4. Linked annotation three-API-call flow
expected: Enter comparison mode with a state loaded in both panes. Draw a rectangle in the viewer. DevTools Network shows POST (left record) → POST (right record with left.id) → PUT (left updated with right.id) in that exact sequence. The form opens in Edit mode (not New). Both viewer panes show the annotation shape.
result: [pending]

### 5. Pop-out BroadcastChannel sync
expected: Open the pop-out sidebar (sidebar icon button). Add a new annotation in the main window. Without any interaction in the pop-out, its list updates to show the new annotation. Clicking an annotation in the pop-out sends a jump-to-annotation message to the main window.
result: [pending]

## Summary

total: 5
passed: 0
issues: 0
pending: 5
skipped: 0
blocked: 0

## Gaps

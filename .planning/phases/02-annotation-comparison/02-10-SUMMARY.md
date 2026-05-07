---
plan: 02-10
phase: 02-annotation-comparison
status: complete
started: "2026-05-07T11:00:00Z"
completed: "2026-05-07T11:05:00Z"
duration_min: 5
---

## Plan 02-10: Redo Key Handler + Draw-Tool Nav Disable

### What Was Built

Fixed two independent bugs in `frontend/src/main.js`:

1. **Redo key handler (Gap 1):** `Cmd+Shift+Z` (macOS) / `Ctrl+Shift+Z` (Windows) now reliably triggers redo. The previous condition `e.key === "Z"` was unreliable across browser/OS combinations. Fixed by using `e.key.toLowerCase() === "z"` with explicit `e.shiftKey` check for both undo and redo branches.

2. **Draw-tool navigation disable (Gap 8):** Rectangle draw tool now disables mouse navigation on both left and right OSD viewers. Previously, only the left viewer was disabled. Added `gestureSettingsMouse.clickToZoom = false` and `scrollToZoom = false` on both viewers (required in OSD 6.x where click-to-zoom doesn't always respect `setMouseNavEnabled`). Introduced `_restoreNav()` helper to restore both viewers cleanly on tool completion or cancellation.

### Key Files

- `frontend/src/main.js` — keydown handler (lines ~420-430) + rectangle tool handler (lines ~497-545)

### Deviations

None.

### Self-Check: PASSED

- `grep -n "e.shiftKey && e.key.toLowerCase" frontend/src/main.js` confirms redo condition
- `grep -n "gestureSettingsMouse.clickToZoom" frontend/src/main.js` confirms 4 occurrences (disable + restore for both viewers)

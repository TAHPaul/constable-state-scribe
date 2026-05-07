---
plan: 02-25
phase: 02-annotation-comparison
status: complete
completed: 2026-05-07
files_modified: [frontend/src/main.js]
key_files:
  created: []
  modified: [frontend/src/main.js]
---

# Plan 02-25: Pop-out Sidebar Request-Annotations Trigger Paths

## What Was Built

Four surgical edits to `frontend/src/main.js` to fix the pop-out sidebar being stale on open and unresponsive to comparison-mode state transitions.

## Changes Made

**Edit 1** — `_broadcastChannel.onmessage` (main window): added `else if (event.data.type === "request-annotations")` branch that calls `_broadcastAnnotations()` so the main window responds when the pop-out asks for its current state.

**Edit 2** — `_initSidebarPopout()`: after `bc.onmessage` is registered, immediately sends `bc.postMessage({ type: "request-annotations" })` so the pop-out requests its initial annotations payload on open — no interaction in the main window required.

**Edit 3** — `_refreshRightAnnotations()`: added `_broadcastAnnotations()` call at function end so the pop-out updates whenever the right-pane state changes in comparison mode.

**Edit 4** — `_exitComparisonMode()`: added `_broadcastAnnotations()` call at function end so the pop-out reverts to single-state layout when comparison mode is exited.

## Verification

- `grep -c "request-annotations" frontend/src/main.js` → 2 ✓
- `grep -c "_broadcastAnnotations" frontend/src/main.js` → 6 ✓
- `_broadcastChannel.onmessage` contains `else if (event.data.type === "request-annotations")` ✓
- `_initSidebarPopout` sends `bc.postMessage({ type: "request-annotations" })` after bc.onmessage ✓
- `_refreshRightAnnotations` ends with `_broadcastAnnotations()` ✓
- `_exitComparisonMode` ends with `_broadcastAnnotations()` ✓

## Self-Check: PASSED

All four must-have truths satisfied:
- Pop-out shows annotations immediately on open (Edit 2 + Edit 1 handler)
- Pop-out updates on right-pane state switch (Edit 3)
- Pop-out reverts to single-state layout on comparison exit (Edit 4)
- Pop-out updates when comparison mode is entered (existing _enterComparisonMode calls _refreshRightAnnotations → Edit 3 fires)

---
plan: 02-22
phase: 02-annotation-comparison
status: complete
gap_closure: true
gap_ids: [17]
completed: 2026-05-07
self_check: PASSED
---

# Plan 02-22: Fix Gap 17 — Dual-viewer Promise.race draw tool in comparison mode

## What Was Built

Replaced the activation-time viewer lock in the draw-button click handler (`main.js` lines 640-644) with a `Promise.race` over both Annotorious instances (`activateRectangleTool()` for left, `activateRectangleToolOn(annoRight)` for right). The researcher can now draw on either viewer pane in comparison mode regardless of which was last clicked.

## Key Changes

- Added `getAnno` to the overlay.js import (line 15) — needed to access the left Annotorious instance for the loser-disable step
- Removed `useRightPane` conditional (which locked drawing to one viewer at button-click time)
- In comparison mode: `Promise.race([leftPromise, rightPromise])` with loser disabled via `setDrawingEnabled(false)` on both instances defensively after race resolves
- Single-view path unchanged: `activateRectangleTool()` only

## Verification

- `grep -n "useRightPane"` → 0 matches (removed)
- `grep -n "race both viewers"` → 1 match (comment in new block)
- `grep -n "Promise.race"` → 1 match
- Downstream `drawPromise.then(async (coords) => ...)` block untouched

## Self-Check: PASSED

key-files.created:
  - frontend/src/main.js (modified)
requirements: [ANNOT-03, COMP-01]

---
plan: 02-24
phase: 02-annotation-comparison
status: complete
gap_closure: true
gap_ids: [19]
completed: 2026-05-07
self_check: PASSED
---

# Plan 02-24: Fix Gap 19 — Comparison-mode pop-out sidebar three-section layout

## What Was Built

Two targeted edits in `frontend/src/main.js`:

1. **`_broadcastAnnotations`** (line 52): When `isComparisonMode && currentRightStateId`, now sends a richer payload including `isComparisonMode: true`, `rightAnnotations`, `leftStateId`, and `rightStateId` so the pop-out has everything needed for the three-section layout.

2. **`_initSidebarPopout` onmessage handler** (line 434): Now branches on `event.data.isComparisonMode`. When true, calls `renderComparisonSidebarList` with left/right annotations and jump callbacks for each side. When false, falls through to the existing `renderSidebarList` path.

## Root Cause Fixed

The pop-out received only the flat left-state annotation list because `_broadcastAnnotations` never included comparison-mode data, and the pop-out's `onmessage` handler always called `renderSidebarList` regardless of mode.

## Key Changes

- `_broadcastAnnotations`: added comparison-mode branch with 5-field postMessage payload
- `_initSidebarPopout` `bc.onmessage`: added `if (event.data.isComparisonMode)` branch calling `renderComparisonSidebarList`
- `renderComparisonSidebarList` was already imported at line 17 — no new imports needed

## Verification

- `grep "isComparisonMode: true"` → 1 match (in `_broadcastAnnotations`)
- `grep "event.data.isComparisonMode"` → 1 match (in `_initSidebarPopout`)
- `grep "renderComparisonSidebarList"` → multiple matches (import + pop-out handler + existing call sites)
- `grep "onRightItemClick"` → matches in pop-out handler

## Self-Check: PASSED

key-files.created:
  - frontend/src/main.js (modified)
requirements: [EXPORT-01, COMP-03]

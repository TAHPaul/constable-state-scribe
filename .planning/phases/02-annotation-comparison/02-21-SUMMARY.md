---
plan: 02-21
phase: 02-annotation-comparison
status: complete
gap_closure: true
gap_ids: [16]
completed: 2026-05-07
self_check: PASSED
---

# Plan 02-21: Fix Gap 16 — Remove canvas-scroll zoom jitter from wireViewportSync

## What Was Built

Removed 4 `canvas-scroll` zoom handler registrations from `wireViewportSync` in `frontend/src/viewer/sync.js`. Zoom sync now relies exclusively on `animation-finish`, which fires once per completed OSD spring animation — giving the accurate final zoom value rather than one intermediate value per scroll tick.

## Key Changes

- Removed `viewerLeft.addHandler("canvas-scroll", syncZoomLeftToRight)` and its cleanup counterpart
- Removed `viewerRight.addHandler("canvas-scroll", syncZoomRightToLeft)` and its cleanup counterpart
- Updated EVENT STRATEGY comment to reflect the removal and explain why
- Updated `syncZoomLeftToRight/Right` comment (was "canvas-scroll fires on mouse wheel zoom" — now accurately describes animation-finish usage)

`syncZoomLeftToRight`, `syncZoomRightToLeft`, and `isSyncing` remain intact — still called by `onLeftAnimFinish` and `onRightAnimFinish`.

## Verification

- `grep -c "canvas-scroll" frontend/src/viewer/sync.js` → 0
- `grep -c "animation-finish" frontend/src/viewer/sync.js` → 7 (addHandler×2, removeHandler×2, function defs×2, comment×1)
- `wireViewportSync` registers exactly 6 handlers: canvas-drag×2, canvas-release×2, animation-finish×2

## Self-Check: PASSED

key-files.created:
  - frontend/src/viewer/sync.js (modified)
requirements: [COMP-02]

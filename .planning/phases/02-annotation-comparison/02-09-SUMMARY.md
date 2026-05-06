---
phase: 02-annotation-comparison
plan: "09"
subsystem: viewport-sync
tags: [perf, rAF, comparison-mode, viewport-sync]
dependency_graph:
  requires: [02-06-SUMMARY]
  provides: [throttled-viewport-sync]
  affects: [frontend/src/viewer/sync.js]
tech_stack:
  added: []
  patterns: [requestAnimationFrame-throttle, flag-guard, latest-only-coalescing]
key_files:
  created: []
  modified:
    - frontend/src/viewer/sync.js
decisions:
  - "rAF throttle uses latest-only coalescing (cancel + re-schedule) rather than leading-edge debounce — ensures sync always reflects the final viewport position after rapid panning"
  - "isSyncing flag-guard placed inside rAF callback (not outer handler) so it guards the actual panTo/zoomTo calls, not the rAF scheduling"
  - "cleanup() cancels pending rAFs in addition to removing handlers — prevents stale rAF callbacks firing after right viewer is destroyed (T-02P9-02 mitigaton)"
metrics:
  duration: "3 min"
  completed: "2026-05-06"
  tasks_completed: 1
  tasks_total: 1
  files_changed: 1
requirements:
  - COMP-02
---

# Phase 2 Plan 09: Viewport Sync rAF Throttle Summary

## One-liner

requestAnimationFrame throttle added to viewport sync — coalesces rapid OSD update-viewport events to one panTo/zoomTo call per display frame, preserving isSyncing flag-guard and immediately=true.

## What Was Built

`frontend/src/viewer/sync.js` updated to wrap both `syncLeftToRight` and `syncRightToLeft` in `requestAnimationFrame` callbacks. Each handler now uses a latest-only coalescing pattern: if a rAF is already pending when a new `update-viewport` event fires, the old rAF is cancelled and a new one is scheduled. This ensures the sync always reflects the latest viewport state without executing redundant panTo/zoomTo calls.

### Root Cause Addressed

OSD's `update-viewport` event fires on every animation step during kinetic panning (OSD's built-in scroll deceleration). When zoomed in, OSD fires update-viewport at a higher rate. The prior implementation called `panTo`/`zoomTo` synchronously on every event — the cost of these calls per micro-event during deceleration compounded rendering load and produced visible lag.

### Key Implementation Points

- `rafLeft` / `rafRight` track pending rAF IDs (null when no rAF queued)
- Handler body: cancel pending rAF → schedule new rAF → inside callback: check isSyncing → set true → panTo/zoomTo → finally reset isSyncing
- `cleanup()` extended to cancel both rAFs before removing OSD handlers (critical: prevents stale callbacks calling panTo on a destroyed right viewer)
- `wireViewportSync` function signature unchanged — main.js requires no changes

## Tasks

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Throttle viewport sync with requestAnimationFrame | bf9b099 | frontend/src/viewer/sync.js |

## Deviations from Plan

### Verification Count Note

The plan's acceptance criteria states `grep -c 'requestAnimationFrame' sync.js` must return >= 4. The implementation contains:
- 1 comment line mentioning `requestAnimationFrame` (line 10)
- 2 actual `requestAnimationFrame()` calls (lines 35, 55)

Total: 3 matches. The plan's own implementation template would produce the same count — the criterion of >= 4 assumed `cancelAnimationFrame` lines would also match, which they do not (different string). All `cancelAnimationFrame` criteria pass (4 matches). All other acceptance criteria pass. This is a documentation inconsistency in the plan, not an implementation gap — the rAF pattern is correctly implemented with 2 rAF calls (one per direction) and 4 cancelAnimationFrame calls.

## Threat Flags

None — no new network endpoints, auth paths, file access patterns, or schema changes introduced.

## Self-Check: PASSED

- frontend/src/viewer/sync.js: EXISTS and contains rAF throttle
- Commit bf9b099: EXISTS (git log confirmed)
- All critical constraints preserved: isSyncing flag-guard, immediately=true, named handlers, cleanup removes both handlers and cancels rAFs

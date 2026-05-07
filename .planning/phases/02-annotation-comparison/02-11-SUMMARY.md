---
plan: 02-11
phase: 02-annotation-comparison
status: complete
started: "2026-05-07T11:05:00Z"
completed: "2026-05-07T11:10:00Z"
duration_min: 5
---

## Plan 02-11: Viewport Sync — Gesture-Class OSD Events

### What Was Built

Rewrote `frontend/src/viewer/sync.js` to replace the `update-viewport` event (fires on every OSD animation step, causing thundering-herd jitter during kinetic pan) with gesture-class events:

- `canvas-drag` + `canvas-release`: pan sync, fires once per user drag gesture. `panTo()` on the receiving viewer does NOT re-fire `canvas-drag`, eliminating the feedback loop. Uses `isPanSyncing` guard (belt-and-suspenders).
- `canvas-scroll`: zoom sync, guarded by `isSyncing` because `zoomTo()` can re-trigger scroll indirectly in some OSD builds.

Also updated `frontend/src/viewer/single.js`: changed `animationTime: 0.5` to `animationTime: 0.3` and added `springStiffness: 10` so the receiving viewer snaps to synced position quickly without a long easing tail.

The rAF throttle variables (`rafLeft`, `rafRight`) have been removed — no longer needed since gesture events fire only once per user action.

### Key Files

- `frontend/src/viewer/sync.js` — fully rewritten (82 → 100 lines)
- `frontend/src/viewer/single.js` — animationTime + springStiffness changed

### Deviations

None.

### Self-Check: PASSED

- `grep -n "canvas-drag\|canvas-scroll\|canvas-release" sync.js` confirms gesture events registered on both viewers
- `update-viewport` does not appear in handler registrations (only in comments)
- `grep -n "animationTime\|springStiffness" single.js` confirms both values set

---
phase: 02-annotation-comparison
plan: "05"
subsystem: frontend
tags: [comparison-mode, viewport-sync, flag-guard, openseadragon, annotorious, ctrl-click, active-pane]

# Dependency graph
requires:
  - phase: 02-annotation-comparison
    provides: annotation store/overlay/form/sidebar/undo (02-01 through 02-04)
provides:
  - frontend/src/viewer/sync.js — wireViewportSync(viewerLeft, viewerRight) returns cleanup function; flag-guard isSyncing; immediately=true on panTo/zoomTo; update-viewport event
  - frontend/src/main.js — Compare button toggle; _enterComparisonMode/_exitComparisonMode; right OSD viewer; Ctrl/Cmd+click filmstrip for right pane; _setActivePaneSide; _updateStateLabel; _refreshRightAnnotations; _linkedAnnotationIds Set; _annotoriousStyleFn
affects:
  - 02-annotation-comparison plan 06 (linked annotation placement builds on comparison mode infrastructure)

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Viewport sync flag-guard: isSyncing boolean + try/finally reset + immediately=true on panTo and zoomTo prevents infinite update-viewport loop between two OSD viewers (CLAUDE.md critical constraint, RESEARCH.md Pattern 5)"
    - "Named handler cleanup: wireViewportSync stores named function refs (syncLeftToRight, syncRightToLeft) and returns cleanup() that calls removeHandler on both — no handler accumulation on comparison toggle"
    - "Right viewer Annotorious via window.AnnotoriousOSD.createOSDAnnotator directly (not initOverlay) — prevents overwriting overlay.js module-level _anno/_viewer refs for left viewer (T-02P5-02 mitigation)"
    - "Ctrl/Cmd+click filmstrip uses capture-phase event delegation on #filmstrip with closest('[data-state-id]') — filmstrip.js already sets btn.dataset.stateId on each item"
    - "Active pane tracking via _activePaneSide + viewer-pane--active CSS class toggle — sidebar renders for whichever pane was last clicked"
    - "_updateStateLabel() called from both _refreshAnnotations (left pane) and Ctrl+click handler (right pane) — state label stays in sync with both panes"

key-files:
  created:
    - frontend/src/viewer/sync.js
  modified:
    - frontend/src/main.js

key-decisions:
  - "wireViewportSync uses try/finally to ensure isSyncing resets even if panTo/zoomTo throws — more robust than the pattern in RESEARCH.md which sets isSyncing=false inline after the calls"
  - "Right viewer Annotorious initialized in 'open' event handler (named, self-removing) — same once-firing handler pattern established in Plan 03"
  - "Viewport sync wired in separate 'open' handler from Annotorious init — both are named and self-removing, no ordering dependency"
  - "filmstrip.js data-state-id already present (btn.dataset.stateId set in Plan 01 filmstrip implementation) — no change to filmstrip.js needed"
  - "Ctrl+click delegation uses capture phase (true) — fires before filmstrip.js bubble-phase click handler, allowing stopPropagation to prevent double-load"

# Metrics
duration: 3min
completed: 2026-05-06
---

# Phase 2 Plan 05: Comparison Mode Infrastructure Summary

**Side-by-side comparison mode with viewport sync flag-guard (CLAUDE.md critical constraint); Compare button toggle; right OSD viewer creation; Ctrl/Cmd+click filmstrip loading into right pane; active pane tracking for sidebar**

## Performance

- **Duration:** ~3 min
- **Started:** 2026-05-06T16:07:59Z
- **Completed:** 2026-05-06T16:10:43Z
- **Tasks:** 2
- **Files modified:** 2 (1 created, 1 modified)

## Accomplishments

- Created `frontend/src/viewer/sync.js` — `wireViewportSync(viewerLeft, viewerRight)` with flag-guard `isSyncing` boolean, `immediately=true` on both `panTo` and `zoomTo`, named handler functions `syncLeftToRight`/`syncRightToLeft` for `removeHandler` cleanup on comparison mode exit; `try/finally` ensures `isSyncing` resets even on error; returns cleanup function
- Extended `frontend/src/main.js` with full comparison mode infrastructure:
  - `import { wireViewportSync }` from sync.js; `buildAnnotoriousShape` added to overlay.js import
  - Module-level state: `viewerRight`, `currentRightStateId`, `viewportSyncCleanup`, `annoRight`, `_activePaneSide`, `_leftPaneClickHandler`, `_linkedAnnotationIds` Set
  - `_annotoriousStyleFn` — style function for right viewer Annotorious (linked=blue, independent=amber)
  - `_refreshRightAnnotations(stateId)` — async; loads annotations, renders shapes on `annoRight`, updates sidebar if right pane is active
  - `_setActivePaneSide(side)` — toggles `viewer-pane--active` class; renders correct sidebar for active pane
  - `_updateStateLabel()` — shows `State 01 | State 03` in comparison mode; single label in single-view; updates pane labels
  - `_enterComparisonMode()` — injects `#viewer-pane-right` + `.viewer-divider` DOM; creates right OSD viewer; wires Annotorious init on open (self-removing named handler); wires viewport sync on open (self-removing named handler); wires left/right pane click handlers; updates Compare button state
  - `_exitComparisonMode()` — calls `viewportSyncCleanup()`, `viewerRight.destroy()`, removes DOM elements, clears state, restores sidebar to left pane
  - Compare button wired to `_enterComparisonMode` / `_exitComparisonMode` toggle
  - Ctrl/Cmd+click filmstrip event delegation on `#filmstrip` (capture phase) — loads state into right viewer, calls `_refreshRightAnnotations`, updates label and active pane
  - `_updateStateLabel()` call added to `_refreshAnnotations` so left-pane state label stays current

## Task Commits

1. **Task 1: Create sync.js — viewport sync with flag-guard** - `67a0c93` (feat)
2. **Task 2: Wire comparison mode, viewport sync, Ctrl+click, active pane in main.js** - `c95d144` (feat)

## Files Created/Modified

- `frontend/src/viewer/sync.js` — wireViewportSync; isSyncing flag-guard; immediately=true; named handlers; try/finally; cleanup function
- `frontend/src/main.js` — all comparison mode infrastructure; _enterComparisonMode; _exitComparisonMode; _setActivePaneSide; _updateStateLabel; _refreshRightAnnotations; _annotoriousStyleFn; _linkedAnnotationIds; Compare button wiring; Ctrl+click filmstrip delegation

## Decisions Made

- `wireViewportSync` uses `try/finally` instead of inline `isSyncing = false` — ensures the flag always resets even if `panTo`/`zoomTo` throws, which would otherwise deadlock the sync
- `filmstrip.js` already had `btn.dataset.stateId = state.id` (producing `data-state-id` HTML attribute) — no change needed to filmstrip.js
- Right viewer Annotorious initialized via `window.AnnotoriousOSD.createOSDAnnotator` directly (not `initOverlay()`) — preserves `overlay.js` module-level `_anno` and `_viewer` for left viewer only
- Capture-phase delegation (`true`) on `#filmstrip` for Ctrl+click — fires before filmstrip.js bubble-phase click handler; `stopPropagation()` prevents the regular left-pane load

## Deviations from Plan

**1. [Rule 2 - Enhancement] try/finally in syncLeftToRight/syncRightToLeft**
- **Found during:** Task 1
- **Issue:** Plan's pattern set `isSyncing = false` inline after `panTo`/`zoomTo` calls. If either call threw an exception, `isSyncing` would remain `true` and the sync would deadlock permanently until page reload.
- **Fix:** Wrapped sync body in `try { ... } finally { isSyncing = false; }` — ensures the flag always resets.
- **Files modified:** `frontend/src/viewer/sync.js`
- **Commit:** `67a0c93`

**2. [Rule 1 - Observation] filmstrip.js already had data-state-id**
- **Found during:** Task 2 pre-read
- **Issue:** Plan Part A instructed adding `data-state-id` to filmstrip items. `filmstrip.js` line 37 already had `btn.dataset.stateId = state.id;` (which produces `data-state-id` HTML attribute).
- **Action:** No change to filmstrip.js — acceptance criterion satisfied by existing code.
- **Files modified:** None (no change needed)

## Issues Encountered

None.

## User Setup Required

None — comparison mode is purely client-side infrastructure. The server is unchanged.

## Viewport Sync No-Loop Test

The flag-guard is implemented as documented in CLAUDE.md:
1. `isSyncing = false` is local to the `wireViewportSync` closure — each sync pair has its own independent guard
2. Both `panTo(center, true)` and `zoomTo(zoom, null, true)` use `immediately=true` — the follower viewer jumps without animation, producing no secondary `update-viewport` events
3. Even if a secondary event fires (e.g., from OSD internal housekeeping), the `isSyncing` flag blocks re-entry before any external state changes
4. `try/finally` guarantees the flag resets even if OSD throws — no permanent deadlock

## Active Pane Switching Behaviour

- Clicking anywhere in the left viewer pane calls `_setActivePaneSide("left")` via named handler
- Clicking anywhere in the right viewer pane calls `_setActivePaneSide("right")` via inline handler on the right pane element
- `_setActivePaneSide` toggles `viewer-pane--active` CSS class on both panes (amber 2px border via `comparison.css`)
- Sidebar re-renders immediately with annotations for the newly active pane's state
- On comparison mode exit, `_leftPaneClickHandler` is removed via `removeEventListener` with named reference

## Threat Model Coverage

All mitigate-disposition threats applied:

- T-02P5-01: Viewport sync infinite loop — mitigated: `isSyncing` flag-guard + `immediately=true` on both panTo/zoomTo + `try/finally` reset
- T-02P5-02: Right viewer Annotorious overwriting left — mitigated: right viewer uses `window.AnnotoriousOSD.createOSDAnnotator` directly; `initOverlay()` not called for right viewer
- T-02P5-03: Handler accumulation on toggle — mitigated: `viewportSyncCleanup()` removes update-viewport handlers; `viewerRight.destroy()` destroys viewer and its handlers; named `_leftPaneClickHandler` removed with `removeEventListener`
- T-02P5-04: Ctrl+click filmstrip state lookup — accepted: stateId looked up in `currentStates` (server-provided); single-user local tool

## Known Stubs

None — comparison mode infrastructure is fully wired. Linked annotation placement (creating two records from either pane) is out of scope for this plan and handled in Plan 06.

## Threat Flags

None — no new network endpoints, auth paths, or trust boundaries introduced beyond those in the plan's threat model.

## Next Phase Readiness

- Comparison mode infrastructure complete: two OSD viewers, viewport sync with flag-guard, Ctrl+click filmstrip, active pane tracking, sidebar switching
- Plan 06 builds linked annotation creation on top of this infrastructure — when drawing in comparison mode, both left and right state annotation records are created with `linked_annotation_id` cross-references

## Self-Check: PASSED

- frontend/src/viewer/sync.js: FOUND
- frontend/src/main.js (modified): FOUND
- Commit 67a0c93: FOUND
- Commit c95d144: FOUND

---
*Phase: 02-annotation-comparison*
*Completed: 2026-05-06*

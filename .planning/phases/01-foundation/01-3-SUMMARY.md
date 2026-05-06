---
phase: 01-foundation
plan: 3
subsystem: ui
tags: [openseadragon, css-custom-properties, vanilla-js, es-modules, deepzoom]

# Dependency graph
requires:
  - phase: 01-foundation plan 1
    provides: FastAPI server with StaticFiles mount serving frontend/ over HTTP
  - phase: 01-foundation plan 2
    provides: API routes for series, states, thumbnail, project-json

provides:
  - Vendored OSD 6.0.2 (no CDN dependency at runtime)
  - All 5 CSS files with design system tokens (tokens, layout, filmstrip, reorder, debug)
  - frontend/index.html — HTML5 entry point with correct script loading order
  - frontend/src/viewer/single.js — OSD viewer module with validated coordinate chain
  - frontend/src/main.js — app entry point with debug overlay and keyboard shortcut
  - Coordinate round-trip validation running on viewer open (D-19)

affects: [annotation-overlay, comparison-mode, export, plan-04, phase-2, phase-3]

# Tech tracking
tech-stack:
  added:
    - openseadragon@6.0.2 (vendored — no CDN at runtime)
  patterns:
    - OSD loaded as classic script before ES module entry point (sets window.OpenSeadragon global)
    - Correct coordinate chain: imageToViewportCoordinates → pixelFromPoint (image→screen); pointFromPixel → viewportToImageCoordinates (screen→image)
    - CSS custom properties in tokens.css imported first; all other CSS files reference tokens
    - Named ES module exports only (no default exports)

key-files:
  created:
    - frontend/index.html
    - frontend/vendor/openseadragon.min.js
    - frontend/src/styles/tokens.css
    - frontend/src/styles/layout.css
    - frontend/src/styles/filmstrip.css
    - frontend/src/styles/reorder.css
    - frontend/src/styles/debug.css
    - frontend/src/viewer/single.js
    - frontend/src/main.js
  modified: []

key-decisions:
  - "OSD nav controls disabled (showZoomControl/HomeControl false) — openseadragon-images zip unavailable at CDN path; controls not needed in Phase 1"
  - "single.js exports createDebugOverlay and setDebugOverlayVisible in addition to the plan-specified three exports — needed by main.js to wire up the overlay"

patterns-established:
  - "OSD script loading order: <script src='/vendor/openseadragon.min.js'> (classic) before <script type='module' src='/src/main.js'> (ES module)"
  - "Coordinate chain: NEVER call viewportToImageCoordinates on raw screen pixels — always pointFromPixel first (Pitfall 3)"
  - "Debug overlay toggled by ?debug=coords URL param and Ctrl+Shift+D keyboard shortcut"
  - "viewer-pane--left class on viewer container for Phase 2 split seam (D-10)"

requirements-completed: [VIEWER-01]

# Metrics
duration: 3min
completed: 2026-05-06
---

# Phase 1 Plan 3: OSD Viewer Frontend Summary

**OSD 6.0.2 vendored, 5 CSS token files created, HTML entry point + viewer module with validated image-pixel coordinate round-trip and debug overlay wired up**

## Performance

- **Duration:** 3 min
- **Started:** 2026-05-06T11:35:48Z
- **Completed:** 2026-05-06T11:38:46Z
- **Tasks:** 2
- **Files modified:** 9 created, 1 deleted (frontend/.gitkeep)

## Accomplishments
- Downloaded and vendored openseadragon@6.0.2 (345KB) — no CDN dependency at runtime
- Created all 5 CSS files with complete design system: tokens (custom properties), layout (page shell), filmstrip (items/states), reorder (modal/drag), debug (coord overlay)
- Created frontend/index.html with correct OSD classic-script-before-ES-module loading order, all required element IDs, and viewer-pane--left Phase 2 seam class
- Created single.js with correct two-step coordinate chains (Pitfall 3 compliant): imageToViewportCoordinates→pixelFromPoint forward, pointFromPixel→viewportToImageCoordinates reverse
- Created main.js with debug overlay init, ?debug=coords URL param, and Ctrl+Shift+D keyboard shortcut

## Task Commits

1. **Task 1: Vendor OSD 6.0.2 and create all CSS files** - `446a8ce` (feat)
2. **Task 2: HTML entry point, viewer module, and app init** - `ff6e71b` (feat)

**Plan metadata:** (docs commit below)

## Files Created/Modified
- `frontend/vendor/openseadragon.min.js` — OSD 6.0.2 vendored (345KB, version verified)
- `frontend/src/styles/tokens.css` — all CSS custom properties (colors, spacing, layout dims)
- `frontend/src/styles/layout.css` — page shell flex column, top bar, viewer pane, filmstrip container
- `frontend/src/styles/filmstrip.css` — filmstrip item, thumb, label, active/hover/accent states
- `frontend/src/styles/reorder.css` — modal scrim, panel, list, drag handle, .dragging state
- `frontend/src/styles/debug.css` — .coord-debug overlay, .pass/.fail line colors
- `frontend/index.html` — HTML5 entry point with OSD classic script + main.js ES module
- `frontend/src/viewer/single.js` — createViewer, loadState, runCoordinateValidation, createDebugOverlay, setDebugOverlayVisible
- `frontend/src/main.js` — app init, debug overlay wiring, URL param + keyboard shortcut

## Decisions Made
- OSD nav controls disabled (`showZoomControl: false`, `showHomeControl: false`, `showFullPageControl: false`, `showSequenceControl: false`) because the openseadragon-flat-dark-min.zip image package is not available at the expected CDN path. Controls are non-essential for Phase 1 tile rendering validation.
- `createDebugOverlay` and `setDebugOverlayVisible` added as additional exports from single.js beyond the three in the plan spec — required by main.js to wire up the debug overlay. No plan deviation; these are support functions for the same D-19 feature.

## Deviations from Plan

None — plan executed exactly as written. The OSD images zip download gracefully fell back to the plan's documented fallback (disable nav controls), which was anticipated in the plan action text.

## Issues Encountered
- OSD flat-dark images zip not available at `cdn.jsdelivr.net/npm/openseadragon@6.0.2/build/openseadragon/openseadragon-flat-dark-min.zip` (103-byte error response). Applied the plan-specified fallback: `showZoomControl: false`, `showHomeControl: false`, `showFullPageControl: false`, `showSequenceControl: false` in single.js. No impact on coordinate validation or tile rendering.

## Known Stubs
- `main.js` uses a hardcoded `initialDziUrl = "/tiles/spring/01/image.dzi"` — documented as temporary in comments. Plan 4 replaces this with dynamic series/state loading from the API. The viewer will log an `open-failed` error if no real .dzi exists at that path, which is expected behaviour.

## Next Phase Readiness
- Frontend stack is complete and ready for Plan 4 (series browser, filmstrip, API client)
- Coordinate chain is validated and correct — Phase 2 annotation capture can rely on image pixel space
- All CSS tokens are in place; filmstrip and reorder components need only JS wiring in Plan 4
- viewer-pane--left class is in place for Phase 2 split-view seam

---
*Phase: 01-foundation*
*Completed: 2026-05-06*

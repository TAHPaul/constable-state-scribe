---
phase: 01-foundation
plan: 4
subsystem: ui
tags: [vanilla-js, es-modules, openseadragon, fetch, filmstrip]

# Dependency graph
requires:
  - phase: 01-foundation plan 1
    provides: FastAPI server with StaticFiles tile serving and CORS
  - phase: 01-foundation plan 2
    provides: /api/series, /api/series/{id}/states, /api/thumbnail/{series}/{state} endpoints
  - phase: 01-foundation plan 3
    provides: OSD viewer createViewer/loadState exports, HTML entry point, CSS tokens
provides:
  - fetch wrappers for all /api/* endpoints (getSeries, getStates, getProjectJson, putProjectJson, thumbnailUrl)
  - series dropdown population from API (populateSeriesDropdown, onSeriesSelectChange)
  - state label update (setActiveState) with "State: {id}" copywriting
  - filmstrip rendering with lazy thumbnails, aria-current active state, click-to-navigate
  - main.js fully wired: API-driven series/state loading replaces hardcoded .dzi URL
affects: [Phase 2 annotation overlay, Phase 2 comparison mode, Phase 3 export]

# Tech tracking
tech-stack:
  added: []
  patterns:
    - fetch wrapper pattern with throw-on-non-2xx (api/client.js)
    - encodeURIComponent on all URL path params constructed client-side
    - filmstrip renders <button> elements (not <div>) for keyboard accessibility
    - aria-current="true" on active filmstrip item
    - loading="lazy" on all thumbnail <img> elements

key-files:
  created:
    - frontend/src/api/client.js
    - frontend/src/series/browser.js
    - frontend/src/series/filmstrip.js
  modified:
    - frontend/src/main.js

key-decisions:
  - "createViewer('osd-viewer', null) — OSD initialised without tile source; loadState() called after API returns first state"
  - "Filmstrip items use <button> not <div> for semantic HTML and keyboard accessibility"
  - "Module-level viewer/currentStates/currentSeriesId state in main.js — no global window properties"

patterns-established:
  - "API fetch pattern: const r = await fetch(url); if (!r.ok) throw new Error(...); return r.json()"
  - "thumbnailUrl() returns URL string directly — no fetch wrapper, used as img src attribute"
  - "renderFilmstrip() accepts onStateClick callback — keeps filmstrip decoupled from viewer"
  - "updateActiveItem() for non-re-rendering active state changes — avoids full filmstrip rebuild on click"

requirements-completed: [VIEWER-02, VIEWER-03]

# Metrics
duration: 2min
completed: 2026-05-06
---

# Phase 1 Plan 4: Series Browser, Filmstrip, and API Client Summary

**API client fetch wrappers, series dropdown, and filmstrip with lazy thumbnails wired to OSD viewer via full API-driven navigation**

## Performance

- **Duration:** 2 min
- **Started:** 2026-05-06T11:51:22Z
- **Completed:** 2026-05-06T11:52:51Z
- **Tasks:** 2
- **Files modified:** 4

## Accomplishments
- Created `frontend/src/api/client.js` with 5 named exports covering all /api/* endpoints; all throw on non-2xx; encodeURIComponent applied to URL path params
- Created `frontend/src/series/browser.js` with series dropdown population, change handler, and state label update matching UI-SPEC.md copywriting contract
- Created `frontend/src/series/filmstrip.js` with full filmstrip rendering (lazy thumbnails, aria-current, click-to-navigate, empty state copy) and updateActiveItem for efficient active highlight changes
- Updated `frontend/src/main.js` to replace hardcoded .dzi URL with full API-driven series/state loading; removed `window.__osdViewer` and `initialDziUrl` Plan 3 placeholders

## Task Commits

Each task was committed atomically:

1. **Task 1: API client fetch wrappers** - `98cad5a` (feat)
2. **Task 2: Series browser, filmstrip, main.js wiring** - `772de5b` (feat)

**Plan metadata:** (docs commit below)

## Files Created/Modified
- `frontend/src/api/client.js` — fetch wrappers for getSeries, getStates, getProjectJson, putProjectJson, thumbnailUrl
- `frontend/src/series/browser.js` — populateSeriesDropdown, onSeriesSelectChange, setActiveState
- `frontend/src/series/filmstrip.js` — renderFilmstrip (lazy thumbnails, aria-current, click handler), updateActiveItem
- `frontend/src/main.js` — full API-driven init replacing hardcoded .dzi URL; module-level state management

## Decisions Made
- `createViewer("osd-viewer", null)` initialises OSD without a tile source — OSD handles `open(null)` gracefully; tiles load only after API returns first state
- Filmstrip uses `<button>` elements (not `<div>`) for semantic HTML and native keyboard tab navigation
- Module-level `viewer`, `currentStates`, `currentSeriesId` in main.js — no global window properties (removes Plan 3 `window.__osdViewer` coupling)
- `renderFilmstrip` accepts `onStateClick` callback rather than importing viewer directly — keeps filmstrip component decoupled

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered
None

## User Setup Required
None - no external service configuration required.

## Known Stubs
None - all data flows are wired to live API endpoints. Filmstrip thumbnails and series list are populated from real server responses.

## Next Phase Readiness
- Phase 1 Plan 5 (Reorder Mode Modal) can proceed — all series/state navigation is complete
- The full Plan 3+4 user flow is wired: page load → API series fetch → dropdown populated → OSD loads first state → filmstrip renders with lazy thumbnails → clicking filmstrip item navigates viewer
- Phase 2 annotation overlay can import `loadState`, `createViewer` from `viewer/single.js` without modification

---
*Phase: 01-foundation*
*Completed: 2026-05-06*

---
gsd_state_version: 1.0
milestone: v1.0
milestone_name: milestone
status: executing
stopped_at: Phase 2 Plan 02 complete (2026-05-06)
last_updated: "2026-05-06T15:51:00Z"
last_activity: 2026-05-06 -- Phase 02 Plan 02 executed; HTML/CSS skeleton — viewer-area, sidebar, annotation toolbar, 3 new CSS files
progress:
  total_phases: 3
  completed_phases: 1
  total_plans: 12
  completed_plans: 8
  percent: 42
---

# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-05-05)

**Core value:** Researchers can annotate differences between states at full HIROX resolution and export a permanent, software-independent record of their findings — without any tool handling the image scale.
**Current focus:** Phase 2 — Annotation and Comparison (executing)

## Current Position

Phase: Phase 2 executing
Plan: 02-02 complete (2/6 Phase 2 plans executed)
Status: Phase 2 Plan 02 complete — HTML/CSS frontend skeleton shipped (viewer-area, sidebar, annotation toolbar, 3 CSS files)
Last activity: 2026-05-06 -- 02-02 executed (index.html restructure, tokens.css Phase 2 tokens, layout.css extensions, annotation.css, sidebar.css, comparison.css)

Progress: [████░░░░░░] 42% (Phase 1 complete; Phase 2: 2/6 plans done)

## Performance Metrics

**Velocity:**

- Total plans completed: 7
- Average duration: ~6.1 min
- Total execution time: ~43 min

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| 01-foundation | 6 | ~41 min | ~6.8 min |
| 02-annotation-comparison | 2 | ~17 min | ~8.5 min |

**Recent Trend:**

- Last 8 plans: 01-01 (10 min), 01-02 (10 min), 01-03 (3 min), 01-04 (2 min), 01-05 (8 min), 01-06 (8 min), 02-01 (2 min), 02-02 (15 min)
- Trend: Consistent; 02-02 normal duration (HTML restructure + 5 CSS files)

*Updated after each plan completion*

## Accumulated Context

### Decisions

Decisions are logged in PROJECT.md Key Decisions table.
Recent decisions affecting current work:

- Roadmap: 3 coarse phases — Foundation / Annotation and Comparison / Export
- Architecture: "Dumb tile server, smart browser" — FastAPI StaticFiles + OSD + Annotorious + pdfmake
- Coordinates: Image pixel space at capture time; reproject to screen at display time (must be validated in Phase 1 before any annotation work)
- JSON persistence: One annotations.json per series directory; atomic writes via os.replace() from first write
- Registration seam: Image registration integration (applied mathematics department, parallel project) must not be built in any phase; architecture must leave a clean hook for future integration
- Config: tomllib (stdlib) + plain BaseModel + @lru_cache for config.toml loading — no pydantic-settings
- StaticFiles: /tiles mount deferred to lifespan (after IMAGE_ROOT validation) so module import succeeds with placeholder path
- Route order: include_router calls must precede all app.mount() calls — enforced in main.py (lines 31-32 before lines 35-36)
- safe_path(): raises HTTP 400 for traversal attempts; applied to all handlers using series_id/state_id path params
- Thumbnail level: max_level - ceil(log2(max_dim/tile_size)); fallback is level+1, never level 0 (1x1 pixel)
- Atomic writes: os.replace() for project.json; pattern in server/routes/project.py
- OSD script loading: classic script before ES module (sets window.OpenSeadragon global); OSD 6.0.2 vendored to frontend/vendor/
- Coordinate chain validated: imageToViewportCoordinates→pixelFromPoint (image→screen); pointFromPixel→viewportToImageCoordinates (screen→image) — Pitfall 3 compliant
- OSD nav controls disabled in Phase 1 (no images zip); viewer still renders tiles and runs coordinate validation
- Debug overlay: ?debug=coords URL param and Ctrl+Shift+D keyboard shortcut; D-19 requirement implemented
- Reorder modal: auto-save on drop (D-11) — silent, console.error only on failure; read-before-write via getProjectJson() to preserve all project.json fields
- Escape handler: named function required for removeEventListener on modal close; anonymous arrow cannot be cleaned up
- OSD named-function handler pattern for once-firing events: viewer.addHandler('open', function named() { viewer.removeHandler('open', named); ... }) — prevents accumulation on repeated state switches (Plan 06)
- Viewport save guarded by getItemCount() > 0 to skip restore on first load and show fit-to-viewer normally (Plan 06)
- onReorderSave callback optional (typeof check) — threads through openReorderModal → buildReorderList → drop handler for in-place filmstrip refresh (Plan 06)
- Annotation CRUD: server is authoritative store; client is pure cache — no local id generation (Plan 02-01)
- _annotations_path() helper centralises safe_path call so all four CRUD route handlers get HTTP 400 traversal protection without repeating the call (Plan 02-01)
- annotation_routes.router registered at line 33 in main.py — between series/project routers (lines 31-32) and app.mount calls (lines 41-42) (Plan 02-01)
- Phase 2 DOM skeleton: #viewer-area flex row wraps #viewer-split + #sidebar; .annot-tools toolbar between #state-label and #compare-btn; Annotorious loaded as classic script after OSD, before ES module (Plan 02-02)
- annotation.css holds .annotation-form with transform:translateX(100%) base + translateX(0) on .is-open — enables CSS slide-in transition without JS display toggle (Plan 02-02)
- comparison.css uses .comparison-mode class on #app to show/hide .viewer-pane-label and switch state label to flex layout (Plan 02-02)

### Pending Todos

None yet.

### Blockers/Concerns

- Phase 1 must verify image-space coordinate round-trip before Phase 2 begins (critical pitfall: wrong coordinate space) — RESOLVED: Plan 03 — correct coordinate chain implemented and validated in single.js runCoordinateValidation()
- Phase 2 must validate Annotorious freehand plugin simplification tolerance against a real HIROX image before committing (fallback: custom SVG overlay)
- Phase 3 must validate pdfmake thumbnail embedding with a minimal test before building full report (medium-confidence component)
- IMAGE_ROOT must be configurable via config.toml or environment variable; validate it exists and fail fast — never hardcode (RESOLVED: Plan 01 — config.toml + lifespan validation implemented)

## Deferred Items

Items acknowledged and carried forward:

| Category | Item | Status | Deferred At |
|----------|------|--------|-------------|
| Scope | Image registration integration | Future milestone — seam reserved | Roadmap |
| Scope | Opacity blend / butterfly overlay comparison | Requires registration; deferred post-v1 | Requirements |
| v2 | Multiple PDF grouping options | v1 ships one grouping | Requirements |
| v2 | State metadata fields (date, title, provenance) | After core validation | Requirements |
| v2 | Annotator attribution / keyboard shortcut panel | Not needed for solo use | Requirements |

## Session Continuity

Last session: 2026-05-06T15:51:00Z
Stopped at: Phase 2 Plan 02 complete (2026-05-06)
Resume file: None

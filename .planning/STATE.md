---
gsd_state_version: 1.0
milestone: v1.0
milestone_name: milestone
status: in_progress
last_updated: "2026-05-08T08:00:00Z"
last_activity: "2026-05-08 -- Phase 3 Plan 02 complete (human verify approved): browser export panel fully verified by researcher"
progress:
  total_phases: 3
  completed_phases: 3
  total_plans: 31
  completed_plans: 29
  percent: 100
---

# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-05-05)

**Core value:** Researchers can annotate differences between states at full HIROX resolution and export a permanent, software-independent record of their findings — without any tool handling the image scale.
**Current focus:** Phase 3 — Export (2 of 2 plans complete; human verify checkpoint approved — v1.0 COMPLETE)

## Current Position

Phase: Phase 3 — Export (COMPLETE)
Plan: Phase 3 Plan 02 complete — human verify checkpoint approved by researcher
Status: ALL PHASES COMPLETE — v1.0 milestone achieved
Last activity: 2026-05-08 -- Phase 3 Plan 02 complete (human verify approved): browser export panel fully verified

Progress: [███████████████] 100% (Phase 1 complete; Phase 2: 26/26 plans done; Phase 3: 2/2 plans done)

## Performance Metrics

**Velocity:**

- Total plans completed: 11
- Average duration: ~5.3 min
- Total execution time: ~54 min

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| 01-foundation | 6 | ~41 min | ~6.8 min |
| 02-annotation-comparison | 6 | ~35 min | ~5.8 min |
| 03-export | 2/2 | ~5 min | ~2.5 min |

**Recent Trend:**

- Last 10 plans: 01-03 (3 min), 01-04 (2 min), 01-05 (8 min), 01-06 (8 min), 02-01 (2 min), 02-02 (15 min), 02-03 (4 min), 02-04 (7 min), 02-05 (3 min), 02-06 (4 min)
- 03-01 (3 min) — three files, well-specified; DZI tile stitching from RESEARCH.md Pattern 3; no deviations
- Trend: 03-01 fast (3 min) — comprehensive plan spec with exact code blocks reduced implementation decision overhead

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
- Annotorious rectangle geometry is already in image pixel space for createOSDAnnotator — no viewerElementToImageCoordinates() conversion needed for rectangles (Plan 02-03, RESEARCH.md Pitfall 1)
- activateRectangleTool() promise removes Annotorious-internal annotation before resolving to caller with rounded image-pixel coords (Plan 02-03)
- initAnnotorious wired via named viewer.addHandler('open', ...) that removes itself after first fire — fires exactly once per page load (Plan 02-03)
- _refreshAnnotations(stateId) is the single call point for all annotation state changes: loadAnnotations → setOverlayAnnotations → renderSidebarList (Plan 02-03)
- Sidebar popout: window.open('/?sidebar=1') + _initSidebarPopout() + BroadcastChannel 'annotations-update' implemented in Plan 03 per D-18 (Plan 02-03)
- execute() is synchronous and does NOT call command.apply() — caller applies action before calling execute(); avoids double-application (Plan 02-04)
- BreakLink.reverse() two-step: POST partner first (server assigns new UUID), then PUT surviving to update linked_annotation_id — order matters; prevents dangling reference (Plan 02-04)
- undoClearStack() called at start of loadSeries() — series switch invalidates all prior undo history since annotation IDs no longer exist on server (Plan 02-04)
- wireViewportSync uses try/finally on isSyncing to guarantee reset even if panTo/zoomTo throws — prevents permanent sync deadlock (Plan 02-05)
- Right viewer Annotorious initialized via window.AnnotoriousOSD.createOSDAnnotator directly (not initOverlay) — preserves overlay.js left-viewer refs; T-02P5-02 mitigation (Plan 02-05)
- Ctrl+click filmstrip uses capture-phase delegation (true) + stopPropagation — intercepts before filmstrip.js bubble-phase handler to prevent double state load (Plan 02-05)
- filmstrip.js already had btn.dataset.stateId (data-state-id HTML attribute) from Phase 1 filmstrip implementation — no change needed in Plan 05 (Plan 02-05)
- _createLinkedAnnotationPair: three sequential API calls (POST left → POST right → PUT left) before form opens; openForm(updatedLeft) in edit mode so form calls PUT on save — left record already exists on server (Plan 02-06)
- annoRight.addAnnotation(rightShape): right-viewer shape rendered via module-level annoRight directly; addAnnotoriousShape() only targets left overlay (Plan 02-06)
- _broadcastChannel initialised in init() else-branch of ?sidebar=1 detection; _broadcastAnnotations() pushes getAnnotationsForState(currentLeftStateId) on every _refreshAnnotations call (Plan 02-06)
- addAnnotation imported from store.js (was missing) — _createLinkedAnnotationPair uses it to add both records to in-memory cache without a server reload (Plan 02-06)
- _currentRecord.series_id is the authoritative series id for delete and break-link in form.js; _currentSeriesId is module-level context that may be stale after a series switch (Plan 02-07)
- removeAnnotoriousShape for linked partner in delete handler wrapped in try/catch — partner lives on right-viewer overlay, not left; Annotorious warns when asked to remove an id it does not own (Plan 02-07)
- Point annotation tool removed from toolbar per UAT — researcher confirmed confusing UX; point data model preserved in annotations.json for existing records (Plan 02-07)
- rAF throttle in wireViewportSync uses latest-only coalescing (cancel + re-schedule) — sync reflects final viewport position after rapid kinetic pan; isSyncing inside rAF callback guards actual panTo/zoomTo calls (Plan 02-09)
- cleanup() in wireViewportSync cancels pending rAFs before removing OSD handlers — prevents stale callbacks calling panTo on destroyed right viewer (T-02P9-02 mitigation) (Plan 02-09)
- Auto-number counter uses len(annotations)+1 across the whole series (not per-state) for globally unique A001+ labels within a series; assigned server-side in create_annotation (Plan 02-08)
- Partner sync in form.js _handleSave is fire-and-forget (no await) so form closes immediately; sync failure is console.error only (Plan 02-08)
- onAnnotationUpdate uses putAnnotation(partner.series_id, ...) not currentSeriesId for partner sync — partner may belong to different state but same series (Plan 02-20)
- Form _handleSave uses freshRecord = getAnnotationById(_currentRecord.id) || _currentRecord — preserves dragged coords from store when user moves shape after opening form (Plan 02-20)
- _renderLinkedNotice falls back to raw linked_annotation_id if partner not found in store; sidebar linkedRef IIFE returns empty string in same case (Plan 02-08)
- export_routes.router registered at line 34 in main.py — after annotation_routes (line 33) and before app.mount calls (lines 42-43) (Plan 03-01)
- _merge_linked_pairs carries _primary_state_id through to ZIP thumbnail loop — state comes from server annotation data, not user input; satisfies T-03P1-02 (Plan 03-01)
- Two-format thumbnail filenames: linked pairs use {title}.jpg (globally unique per series); independent annotations use {state_id}_{title}.jpg — prevents Pitfall 8 ZIP collision (Plan 03-01)
- _build_thumbnail wraps all OSError in return None so ZIP builder skips failed thumbnails without aborting the archive (Plan 03-01)
- Phase 3 blocker RESOLVED: "Phase 3 must validate pdfmake thumbnail" — PDF deferred to v2 (CONTEXT.md D-12); thumbnail validation is via DZI tile stitching in _build_thumbnail (Plan 03-01)
- initExportPanel placed outside viewer.addHandler('open', ...) — export panel does not depend on OSD viewer; DOM elements are always present in static HTML (Plan 03-02)
- triggerDownload uses synchronous synthetic anchor click — no timeout needed; browser handles Content-Disposition: attachment header from server (Plan 03-02)
- Scope state (_scope) is module-private to initExportPanel closure — consistent with Phase 2 module encapsulation pattern (Plan 03-02)

### Quick Tasks Completed

| Date | Slug | Summary |
|------|------|---------|
| 2026-05-11 | export-bugfixes | Fixed CR-01 (point annotation crash in export.py), CR-02 (ZIP-slip in _thumbnail_filename), and post-reorder filmstrip callback missing currentLeftStateId/updateFormContext/_refreshAnnotations |

## Pending Todos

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

Last session: 2026-05-08T08:00:00Z
Stopped at: v1.0 milestone complete — all 3 phases done
Resume file: None — all plans complete

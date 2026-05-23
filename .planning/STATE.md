---
gsd_state_version: 1.0
milestone: v2.0
milestone_name: — Scholarly Refinement
status: in_progress
stopped_at: Phase 7 complete — 10/10 must-haves verified; 4 human UAT items pending
last_updated: "2026-05-23T12:00:00.000Z"
last_activity: 2026-05-23 — Phase 7 execution + verification complete. All 7 EXPORT requirements delivered. Code review found 2 blockers (CR-01 scope corruption, CR-02 CSV key collision) — both fixed. CSS gap patched. 10/10 must-haves verified; 4 manual checks in 07-HUMAN-UAT.md. Phase 8 ready.
progress:
  total_phases: 5
  completed_phases: 4
  total_plans: 11
  completed_plans: 11
  percent: 75
---

# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-05-21)

**Core value:** Researchers can annotate differences between states at full HIROX resolution and export a permanent, software-independent record of their findings — without any tool handling the image scale.
**Current focus:** v2.0 Scholarly Refinement — annotation workflow improvements and export as durable scholarly record.

## Current Position

Phase: Phase 8 — Verification, Documentation, and Polish
Plan: Not yet planned — run /gsd-discuss-phase 8 or /gsd-plan-phase 8 to begin
Status: Phase 7 complete with human UAT pending — Phase 8 ready to plan
Last activity: 2026-05-23 — Phase 7 verified (10/10 must-haves). Blocker fixes: CR-01 (scope corruption), CR-02 (CSV key collision), CSS gap. Human UAT items in 07-HUMAN-UAT.md.

## Performance Metrics

**Velocity:**

- Total plans completed: 14
- Average duration: ~5.1 min
- Total execution time: ~57 min

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| 01-foundation | 6 | ~41 min | ~6.8 min |
| 02-annotation-comparison | 6 | ~35 min | ~5.8 min |
| 03-export | 2/2 | ~5 min | ~2.5 min |
| 04-data-foundation-and-bug-fixes | 3/3 | ~3 min | ~1 min |
| 06-state-and-series-notes | 3 plans | ~18 min | ~6.0 min |
| 07-export-restructure | 2/2 | ~13 min | ~6.5 min |

**Recent Trend:**

- Last 10 plans: 02-04 (7 min), 02-05 (3 min), 02-06 (4 min), 03-01 (3 min), 03-02 (2 min), 04-01 (~1 min), 04-02 (~1 min), 04-03 (<1 min)
- Phase 4 very fast — all 3 plans parallel (Wave 1), tightly-scoped bug fixes with exact insertion points specified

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
- v2.0 metadata storage: per-state and series metadata stored in annotations.json as a keyed object (wrapping the existing flat array); backward compatible — v1 flat-list files auto-migrated on first save (STACK.md Capability Area 4)
- v2.0 annotation style settings stored in project.json under annotation_style key; absent key falls back to v1 defaults (ARCHITECTURE.md Feature Area 2)
- v2.0 pitfall guard: setStyle must be called on both _anno (overlay.js) and annoRight (main.js) when settings change; never replace the style function closure — mutate the shared params object (P14)
- v2.0 pitfall guard: ID migration must only renumber fields.title strings; never touch id (UUID) or linked_annotation_id fields (P10)
- v2.0 pitfall guard: resize sync must apply optimistic UI update before both PUTs return; guard partner refresh with currentRightStateId === partner.state_id check (P11)
- v2.0 export: tile overlap must be subtracted from paste_x/paste_y for interior tiles — WR-01 fix included in Phase 7 (P12)
- vis-settings.js _styleFunction: fill multiplied by 0.25 (slider 0–1 → 0–0.25 effective fill opacity) matching prior visual range; strokeOpacity always 1; outlineOnly and opacity are independent controls (Plan 05-01)
- vis-settings.js _styleParams mutation pattern: callers obtain live ref via getStyleParams(), mutate in place, then call setStyleParams() or applyStyle() — never replace _styleFunction closure (P14 guard, Plan 05-01)
- setLinkedIdSet called from overlay.js setLinkedIds, addAnnotoriousShape, AND removeAnnotoriousShape — three sync points keep shared set from drifting from local _linkedIds (Plan 05-01)
- vis-settings panel placed as sibling of #topbar inside #app (not inside #topbar) — avoids flex constraint inheritance so absolute positioning works cleanly (Plan 05-02)
- hidden attribute retained on #vis-settings-panel until first button click; .is-open CSS overrides UA hidden default via [hidden].is-open display:flex rule (Plan 05-02)
- _buildVisibilitySection reads #app.comparison-mode directly at build time — no internal mode flag; rebuild always runs fresh from DOM truth (Plan 05-02)
- innerHTML = "" used only to clear section anchor containers before rebuild — no user-supplied content; all content built via createElement (XSS hygiene T-05P2-01) (Plan 05-02)
- rebuildPanelForVocabulary() exported for Plan 03 post-series-load tag swatch refresh; no-op in type color mode (Plan 05-02)
- v2 keyed-object wraps v1 flat-list transparently via _read_annotations_file(); first _save_annotations() call upgrades file in place — no migration script needed (Plan 06-01)
- _read_annotations_file() is the single read entry point; both _load_annotations() and PUT notes delegate to it; _repair_linked_titles() remains in _load_annotations() only (Plan 06-01)
- PUT /api/series/{series_id}/notes writes atomically inline (not via _save_annotations) — handler carries NotesPayload dict, not an annotations list; atomic pattern identical to _save_annotations (Plan 06-01)
- GET /api/project-json injects _DEFAULT_STATE_METADATA_FIELDS at response time only — no disk write on GET; PUT /api/project-json persists if user saves (Plan 06-01)
- notes.js _escapeHtml duplicated (not imported) from main.js — module stays self-contained; used only for _stateId in the state header (Plan 06-02)
- Tab content visibility in notes panel uses hidden attribute (removeAttribute/setAttribute), consistent with [hidden].is-open CSS override pattern (Plan 06-02)
- _serverNotes cache updated only after confirmed 200 PUT response — never optimistic, never mutated during user edits (Plan 06-02)
- initNotesPanel calls _loadNotes if _seriesId already set at init time — handles edge case where panel wired after series loaded (Plan 06-02)
- confirmStateSwitch() is the absolute first statement in the filmstrip callback — any other order allows state navigation before dirty-check fires (Plan 06-03)
- _merge_linked_pairs now returns 2 rows per complete linked pair (D-04): each row carries its own state_id, coords, and crop_filename; _build_csv re-merges back to 1 CSV row with filenames joined by "; " (D-03) (Plan 07-01)
- WR-01 tile overlap paste fix: paste_x = n_col * tile_size - max(0, n_col-1) * overlap; paste_y identical — accounts for overlap-cropped interior tile width (Plan 07-01)
- manifest_entries declared as local variable inside export_zip (not module-level) — thread-safe per request; T-07P1-06 mitigation (Plan 07-01)
- scope=state export emits only the scoped state row in states.csv (Open Question 2 resolution) — per-state export is a per-state record (Plan 07-01)
- export_zip reads full data via _read_annotations_file() (not _load_annotations) to access state_notes and series_notes for metadata export (Plan 07-01)
- notesOnStateChange called immediately after currentLeftStateId assignment (both filmstrip and initial load paths) — notes module always has current stateId before async work (Plan 06-03)
- notesOnSeriesChange placed after applyStyle in loadSeries() — all series settings flushed before notes module issues GET /api/series/{series_id}/notes fetch (Plan 06-03)

### Quick Tasks Completed

| Date | Slug | Summary |
|------|------|---------|
| 2026-05-11 | export-bugfixes | Fixed CR-01 (point annotation crash in export.py), CR-02 (ZIP-slip in _thumbnail_filename), and post-reorder filmstrip callback missing currentLeftStateId/updateFormContext/_refreshAnnotations |

## Pending Todos

None yet.

### Blockers/Concerns

None at roadmap stage. Per-phase concerns noted in research docs:

- Phase 5 (Settings panel): P14 (setStyle must reach both Annotorious instances) and P15 (settings must persist to project.json) are HIGH likelihood — address in Phase 5 plan
- Phase 7 (Export): P12 (tile overlap in paste stride) is HIGH — WR-01 fix is a hard requirement for Phase 7; P13 (level selection off-by-one) is MEDIUM — validate against real HIROX files

## Deferred Items

Items acknowledged and carried forward:

| Category | Item | Status | Deferred At |
|----------|------|--------|-------------|
| Scope | Image registration integration | Future milestone — seam reserved | Roadmap |
| Scope | Opacity blend / butterfly overlay comparison | Requires registration; deferred post-v1 | Requirements |
| v3+ | Multiple PDF grouping options | v1 ships one grouping | Requirements |
| v3+ | Annotator attribution / keyboard shortcut panel | Not needed for solo use | Requirements |

## Session Continuity

Last session: 2026-05-23T10:00:00.000Z
Stopped at: Phase 7 Plan 02 complete — Phase 7 fully done
Resume file: .planning/phases/08-verification-documentation/

# Roadmap: Constable State Scribe

## Overview

Three phases deliver a working HIROX annotation tool for Fitzwilliam Museum curators. Phase 1 establishes the local tile server and single-viewer foundation — nothing else can be tested without HTTP tile serving. Phase 2 builds the tool's two core differentiators: a full annotation system and synced side-by-side comparison with linked cross-state annotations. Phase 3 completes the archival mission with CSV and ZIP exports. The architecture leaves a clean seam for future image registration integration (a parallel mathematics department project) without building it now.

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

- [x] **Phase 1: Foundation** - Local server, tile serving, single OSD viewer, series/state browser, and drag-and-drop state ordering
- [x] **Phase 2: Annotation and Comparison** - Full annotation CRUD, sidebar, side-by-side synced comparison, linked and independent annotation types — complete
- [x] **Phase 3: Export** - CSV annotation export and ZIP archive with thumbnail images

## Phase Details

### Phase 1: Foundation
**Goal**: Researchers can open any HIROX DeepZoom image in a browser, navigate their print series, and the coordinate system is validated for all annotation work that follows
**Depends on**: Nothing (first phase)
**Requirements**: VIEWER-01, VIEWER-02, VIEWER-03, VIEWER-04
**Success Criteria** (what must be TRUE):
  1. User can load a real HIROX .dzi file over HTTP and pan/zoom smoothly at full tile resolution in the browser
  2. User can browse print series and their ordered state sequences via a series/state browser and open any state in the viewer
  3. User can see a filmstrip of state thumbnails for a series and use it for quick visual navigation
  4. User can reorder unsequenced states within a series via drag-and-drop, and the new order persists and the filmstrip updates without page reload
  5. Image-space coordinate round-trip is verified — an annotation placed and redisplayed after a browser window resize appears at the same image location
  6. Switching states via the filmstrip retains the current zoom level and pan position; a reset button returns to fit-to-viewer
**Plans**: 6 plans

Plans:

**Wave 1**
- [x] 01-PLAN-01.md — FastAPI server bootstrap (config.toml, config.py, main.py, StaticFiles mounts)

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 01-PLAN-02.md — API routes (series listing, state listing, thumbnail serving, project-json CRUD)
- [x] 01-PLAN-03.md — OSD viewer frontend (vendor OSD 6.0.2, HTML entry point, 5 CSS files, viewer + coordinate validation)

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 01-PLAN-04.md — Series browser + filmstrip + API client (dynamic series/state navigation)

**Wave 4** *(blocked on Wave 3 completion)*
- [x] 01-PLAN-05.md — Reorder mode modal (drag-and-drop state ordering, auto-save to project.json)

**Wave 5** *(gap closure — blocked on Wave 4 completion)*
- [x] 01-PLAN-06.md — Gap closure: filmstrip in-place refresh after reorder + viewport save/restore on state switch + reset button

**Cross-cutting constraints:**
- `get_settings().image_root` used in every server route — never hardcode IMAGE_ROOT
- Atomic JSON write pattern (`write .tmp → os.replace()`) applied to all project.json mutations
- OSD coordinate chain: `pointFromPixel()` then `viewportToImageCoordinates()` — never pass raw screen pixels to viewport methods

**Note — future integration seam:** The architecture must expose a clean hook for image registration output (pixel-aligned state pairs). The applied mathematics department is developing a registration algorithm in parallel; when ready, it will integrate here (possibly as a developer tab) without requiring changes to the annotation or comparison layers. Do not build registration in any phase.

### Phase 2: Annotation and Comparison
**Goal**: Researchers can annotate individual states with rectangles, manage annotations via a sidebar, undo mistakes, and compare any two states side-by-side with viewport sync and linked cross-state annotations
**Depends on**: Phase 1
**Requirements**: ANNOT-01, ANNOT-02, ANNOT-04, ANNOT-05, ANNOT-06, ANNOT-07, ANNOT-08, ANNOT-09, ANNOT-10, LINK-01, LINK-02, COMP-01, COMP-02, COMP-03
**Note**: ANNOT-01 (point) removed from toolbar per UAT — researcher confirmed confusing UX; point data model preserved for any existing records
**Note**: ANNOT-03 (freehand) dropped — researcher confirmed not needed (D-01 in 02-CONTEXT.md)
**Success Criteria** (what must be TRUE):
  1. User can draw a rectangular area annotation on the image; annotations receive auto-numbers (A001, A002…) if no title given; annotations persist across sessions as JSON files alongside the image pyramids
  2. User can attach a text note and one or more change-type tags (predefined vocabulary + custom) to any annotation, and later edit or delete it; deleting always targets the correct series regardless of series switch
  3. User can undo and redo annotation actions within a session (Cmd+Z / Cmd+Shift+Z), and annotations display with automatic created/modified timestamps
  4. User can view all annotations for a state in a scrollable sidebar; clicking an annotation jumps the viewer to that annotation's location; linked annotations show the partner title and state name
  5. User can open a side-by-side comparison view for any two states, pan/zoom smoothly in one panel and have it mirror to the other, place a linked annotation that records the same image-space region on both states simultaneously and syncs metadata changes; place independent (single-state) annotations for marks that exist on only one state
**Plans**: 26 plans (all complete)

Plans:

**Wave 1** *(can run in parallel — no shared files)*
- [x] 02-PLAN-01.md — Annotation CRUD routes (FastAPI annotations.py, main.py router registration, client.js API wrappers)
- [x] 02-PLAN-02.md — HTML/CSS restructure (index.html viewer-area + sidebar skeleton, tokens.css Phase 2 tokens, layout.css, annotation.css, sidebar.css, comparison.css)

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 02-PLAN-03.md — Core annotation workflow (store.js, overlay.js Annotorious init, rectangle drawing + form, sidebar list, main.js wiring)

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 02-PLAN-04.md — Point annotation + sidebar jump-to + undo/redo command stack (includes form.js undo callback signatures)

**Wave 4** *(blocked on Wave 3 completion)*
- [x] 02-PLAN-05.md — Comparison mode infrastructure (50/50 split, viewport sync flag-guard, Ctrl+click right pane, active pane tracking)

**Wave 5** *(blocked on Wave 4 completion)*
- [x] 02-PLAN-06.md — Linked annotations + pop-out sidebar (three-call linked pair creation, BroadcastChannel sync)

**Wave 6** *(gap closure — blocked on Wave 5 completion; 07 and 09 can run in parallel)*
- [x] 02-07-PLAN.md — Gap closure: remove point tool, fix stale-series delete bug, confirm addAnnotoriousShape import
- [x] 02-09-PLAN.md — Gap closure: viewport sync rAF throttle (sync.js only — no shared files with 02-07)

**Wave 7** *(gap closure — blocked on Wave 6 completion)*
- [x] 02-08-PLAN.md — Gap closure: auto-numbering, linked metadata sync, human-readable linked-to reference

**Wave 8** *(gap closure — blocked on Wave 7 completion; 10 and 11 can run in parallel)*
- [x] 02-10-PLAN.md — Gap closure: redo (Cmd+Shift+Z) fix + navigation disabled during annotation draw (main.js)
- [x] 02-11-PLAN.md — Gap closure: viewport sync performance — gesture-class OSD events + reduced animationTime (sync.js, single.js)

**Wave 9** *(gap closure — blocked on Wave 8 completion; 12 and 13 can run in parallel)*
- [x] 02-12-PLAN.md — Gap closure: draw tool works on right viewer + provisional shape before save (main.js, overlay.js)
- [x] 02-13-PLAN.md — Gap closure: LA/IA prefix scheme server-side (annotations.py only)

**Wave 10** *(gap closure — blocked on Wave 9 completion)*
- [x] 02-14-PLAN.md — Gap closure: sidebar click fix + right-pane shape refresh + linked sync instant + LA prefix in client (main.js)

**Wave 11** *(gap closure — blocked on Wave 10 completion)*
- [x] 02-15-PLAN.md — Gap closure: comparison sidebar shows both states simultaneously (sidebar.js, sidebar.css, main.js)

**Wave 12** *(gap closure — blocked on Wave 11 completion)*
- [x] 02-16-PLAN.md — Gap closure: series switch exits comparison mode (Gap 12) + updateFormContext on series/state switch (Gap 14)

**Wave 13** *(gap closure — blocked on Wave 12 completion)*
- [x] 02-17-PLAN.md — Gap closure: annotation resize/move persistence — wire updateAnnotation event (Gap 13)

**Wave 14** *(gap closure — blocked on Wave 13 completion; 02-18 and 02-19 can run in parallel)*
- [x] 02-18-PLAN.md — Gap closure: remove undo/redo (Test 3, user request) + disable drag-pan during draw (Test 4)
- [x] 02-19-PLAN.md — Gap closure: viewport sync zoom lag fix via animation-finish event (Test 2)

**Wave 15** *(gap closure — blocked on Wave 14 completion)*
- [x] 02-20-PLAN.md — Gap closure: linked annotation coord sync on move/resize + form save coord preservation (Gap 15)

**Wave 15.5** *(gap closure — blocked on Wave 15 completion; 21 and 23 can run in parallel)*
- [x] 02-21-PLAN.md — Gap closure: remove canvas-scroll zoom handlers; zoom sync via animation-finish only (Gap 16)
- [x] 02-22-PLAN.md — Gap closure: Promise.race dual-viewer draw tool + cancelRectangleToolOn (Gap 17)
- [x] 02-23-PLAN.md — Gap closure: _next_auto_number unique-title regex count; auto_number_prefix PUT fix (Gap 18)
- [x] 02-24-PLAN.md — Gap closure: _broadcastAnnotations comparison payload; pop-out three-section layout (Gap 19 partial)

**Wave 16** *(gap closure — blocked on Wave 15.5 completion)*
- [x] 02-25-PLAN.md — Gap closure: pop-out sidebar request-annotations trigger paths (Gap 19 complete)

**Wave 17** *(gap closure — blocked on Wave 16 completion)*
- [x] 02-26-PLAN.md — Gap closure: unpaired linked annotations show partner title + state in comparison sidebar (Gap 20)

**Cross-cutting constraints:**
- Coordinates MUST be stored in image pixel space — `viewerElementToImageCoordinates()` at capture, `imageToViewerElementCoordinates()` at display
- Atomic JSON writes for annotations.json: `write .tmp → os.replace()` — identical pattern to project.json
- Viewport sync: `isSyncing` flag-guard + `immediately=true` on `panTo`/`zoomTo` — prevents infinite loop
- Registration seam: do not build image registration; comparison mode is pure side-by-side viewing

### Phase 3: Export
**Goal**: Researchers can produce a permanent, software-independent archival record of all annotation work as both a CSV data file and a ZIP archive with embedded thumbnail images
**Depends on**: Phase 2
**Requirements**: EXPORT-01, EXPORT-02
**Success Criteria** (what must be TRUE):
  1. User can export all annotations for a series as a CSV/Excel file containing: annotation ID, type (linked/independent), state(s), change type tags, text note, image coordinates, created date, modified date — the file opens correctly in Excel and Numbers without this software
  2. User can export a ZIP archive containing annotation thumbnail images (cropped from the tile pyramid), the CSV, and a plain-text README — the ZIP is self-contained and readable without this software (v1 pivot: ZIP replaces PDF per D-08/D-12)
**Plans**: 2 plans

Plans:

**Wave 1**
- [x] 03-PLAN-01.md — Pillow install + server/routes/export.py (CSV route, ZIP route, _build_thumbnail DZI stitching, _merge_linked_pairs) + main.py router registration

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 03-PLAN-02.md — Browser export panel (export.js, export.css, index.html injection, main.js wiring) + human-verify checkpoint APPROVED

**Cross-cutting constraints:**
- `get_settings().image_root` used for all tile and DZI path construction — never hardcode
- `safe_path()` applied to `series_id` in both export route handlers — HTTP 400 on traversal
- `Image.Resampling.LANCZOS` (not ANTIALIAS — removed in Pillow 10) for thumbnail resize
- PDF (pdfmake) deferred to v2 — do NOT add any PDF code in this phase

## Progress

**Execution Order:**
Phases execute in numeric order: 1 → 2 → 3

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Foundation | 6/6 | Complete | 2026-05-06 |
| 2. Annotation and Comparison | 26/26 | Complete | 2026-05-07 |
| 3. Export | 2/2 | Complete | 2026-05-08 |

---
milestone: v1
archived: 2026-05-11
status: complete
phases: 3
plans: 34
requirements_satisfied: 19
requirements_descoped: 2
requirements_waived: 1
---

# Roadmap Archive: v1 — Constable State Scribe

**Milestone:** v1 — Complete annotation and comparison tool with archival export
**Timeline:** 2026-05-05 → 2026-05-11 (6 days)
**Archived:** 2026-05-11

---

## Accomplishments

1. **HIROX tile server + OSD viewer** — FastAPI serves DeepZoom pyramids over HTTP; OSD 6.0.2 renders any .dzi at full tile resolution; coordinate round-trip validated (image pixel space, no viewport drift)
2. **Series/state management** — Series browser, per-series state filmstrip with lazy thumbnails, drag-and-drop state reordering with auto-save to `project.json` and in-place filmstrip refresh
3. **Full annotation CRUD** — Rectangle placement via Annotorious 3.x (image pixel coords); IA-prefix independent / LA-prefix linked pair auto-numbering; text notes, predefined change-type tags + custom vocabulary; atomic JSON persistence (`os.replace()`)
4. **Side-by-side comparison with linked annotations** — 50/50 split viewer; rAF-throttled viewport sync with flag-guard; linked annotation pairs captured from comparison view in three sequential API calls; comparison sidebar (three sections); pop-out sidebar via BroadcastChannel
5. **Archival export** — CSV (D-06 column order, linked pair merge to one row); ZIP archive with DZI tile-stitched JPEG thumbnails (Pillow, 20% padding); browser export panel with series/state scope toggle; ZIP-slip sanitisation; safe for institutional deposit

---

## Phase 1: Foundation

**Goal:** Researchers can open any HIROX DeepZoom image in a browser, navigate their print series, and the coordinate system is validated for all annotation work that follows
**Requirements:** VIEWER-01, VIEWER-02, VIEWER-03, VIEWER-04
**Plans:** 6
**Completed:** 2026-05-06

| Plan | Description | Status |
|------|-------------|--------|
| 01-PLAN-01 | FastAPI server bootstrap (config.toml, config.py, main.py, StaticFiles mounts) | Complete |
| 01-PLAN-02 | API routes (series listing, state listing, thumbnail serving, project-json CRUD) | Complete |
| 01-PLAN-03 | OSD viewer frontend (vendor OSD 6.0.2, HTML entry point, 5 CSS files, viewer + coordinate validation) | Complete |
| 01-PLAN-04 | Series browser + filmstrip + API client (dynamic series/state navigation) | Complete |
| 01-PLAN-05 | Reorder mode modal (drag-and-drop state ordering, auto-save to project.json) | Complete |
| 01-PLAN-06 | Gap closure: filmstrip in-place refresh after reorder + viewport save/restore + reset button | Complete |

**Success Criteria — all satisfied:**
1. User can load a real HIROX .dzi file over HTTP and pan/zoom smoothly at full tile resolution
2. User can browse print series and their ordered state sequences via a series/state browser
3. User can see a filmstrip of state thumbnails for a series and use it for quick visual navigation
4. User can reorder unsequenced states via drag-and-drop; order persists and filmstrip updates without page reload
5. Image-space coordinate round-trip is verified — annotation placed and redisplayed after browser resize appears at same image location
6. Switching states via filmstrip retains current zoom/pan; reset button returns to fit-to-viewer

---

## Phase 2: Annotation and Comparison

**Goal:** Researchers can annotate individual states with rectangles, manage annotations via a sidebar, and compare any two states side-by-side with viewport sync and linked cross-state annotations
**Requirements:** ANNOT-02, ANNOT-04, ANNOT-05, ANNOT-06, ANNOT-07, ANNOT-09, ANNOT-10, LINK-01, LINK-02, COMP-01, COMP-02, COMP-03
**Plans:** 26 (26 gap-closure plans including 02-07 through 02-26)
**Completed:** 2026-05-07

| Wave | Plans | Focus |
|------|-------|-------|
| 1 | 02-01, 02-02 | Annotation CRUD routes + HTML/CSS restructure |
| 2 | 02-03 | Core annotation workflow (store, overlay, form, sidebar) |
| 3 | 02-04 | Point annotation + sidebar jump-to + undo/redo stack |
| 4 | 02-05 | Comparison mode infrastructure (50/50 split, viewport sync, Ctrl+click) |
| 5 | 02-06 | Linked annotations + pop-out sidebar (three-call pair creation, BroadcastChannel) |
| 6 | 02-07, 02-09 | Remove point tool (UAT request) + rAF viewport sync throttle |
| 7 | 02-08 | Auto-numbering, linked metadata sync, human-readable linked-to reference |
| 8 | 02-10, 02-11 | Undo/redo removal (UAT request) + draw tool drag-pan disable + sync performance |
| 9 | 02-12, 02-13 | Draw tool on right viewer + provisional shape + LA/IA server-side prefix |
| 10 | 02-14 | Sidebar click fix + right-pane shape refresh + linked sync + LA client prefix |
| 11 | 02-15 | Comparison sidebar three-section layout |
| 12 | 02-16 | Series switch exits comparison mode + updateFormContext wiring |
| 13 | 02-17 | Annotation resize/move persistence (onAnnotationUpdate) |
| 14 | 02-18, 02-19 | Undo/redo removal + draw drag-pan disable + animation-finish zoom lag fix |
| 15 | 02-20 | Linked annotation coord sync on move/resize + form save coord preservation |
| 15.5 | 02-21 through 02-24 | canvas-scroll removal, Promise.race dual-viewer draw, unique-title regex auto-number, comparison pop-out payload |
| 16 | 02-25 | Pop-out sidebar request-annotations trigger paths |
| 17 | 02-26 | Unpaired linked annotations show partner title + state in comparison sidebar |

**Success Criteria — all satisfied:**
1. User can draw rectangle annotations; auto-numbered IA/LA; persist across sessions
2. User can attach text note and change-type tags; edit or delete; delete targets correct series
3. Annotations display with automatic timestamps (undo/redo researcher-waived — deletion satisfies "undo mistakes")
4. Scrollable sidebar with jump-to; linked annotations show partner title and state
5. Side-by-side comparison; viewport sync; linked annotation on both states; independent annotations

**Human UAT:** 02-HUMAN-UAT.md `status: resolved` — 11 tests confirmed by researcher

---

## Phase 3: Export

**Goal:** Researchers can produce a permanent, software-independent archival record of all annotation work as both a CSV data file and a ZIP archive with embedded thumbnail images
**Requirements:** EXPORT-01, EXPORT-02
**Plans:** 2 + 1 quick task (export-bugfixes)
**Completed:** 2026-05-11 (gap closure 2026-05-11)

| Plan | Description | Status |
|------|-------------|--------|
| 03-PLAN-01 | Pillow + server/routes/export.py (CSV route, ZIP route, _build_thumbnail DZI stitching) + router registration | Complete |
| 03-PLAN-02 | Browser export panel (export.js, export.css, index.html, main.js wiring) + human-verify checkpoint | Complete |
| quick/export-bugfixes | CR-01: remove point annotation code paths; CR-02: ZIP-slip sanitisation; INT-01: post-reorder filmstrip callback | Complete |

**Success Criteria — all satisfied:**
1. User can export all annotations as CSV/Excel with D-06 column order; linked pairs merged to one row; opens in Excel and Numbers
2. User can export ZIP archive with annotation thumbnails (DZI tile-stitched), CSV, and README; self-contained and archivally safe

**Human verify:** 9-step checkpoint approved by researcher on 2026-05-08

---

## Architecture Decisions (carried to v2)

| Decision | Rationale |
|----------|-----------|
| Vanilla JS ES Modules, no build step | Research tool; minimal dependency surface; fast iteration |
| OSD 6.0.2 vendored | Browser-native DeepZoom; handles tile streaming at HIROX resolution |
| Annotorious 3.x (OSD plugin) | Rectangle geometry already in image pixel space; no coordinate conversion needed |
| Image pixel space storage | Coordinates survive viewport/window resize and OSD version changes |
| Atomic JSON writes (os.replace) | No truncate-and-write; safe against process interruption |
| Registration seam (not built) | Applied mathematics department developing parallel registration algorithm; architecture leaves clean hook |

---

## Tech Debt Carried to v2

| ID | File | Description | Severity |
|----|------|-------------|----------|
| CR-03 | export.py:141 | state_id from annotation data not validated via safe_path in _build_thumbnail | Warning |
| WR-01 | export.py:228 | Tile paste stride ignores DZI Overlap → pixel shift for Overlap > 0 | Warning |
| WR-02 | export.py:307 | series_id in Content-Disposition header not quote-sanitised | Info |
| WR-03 | export.py:161 | ValueError/TypeError from malformed DZI dimensions propagates unhandled | Warning |
| WR-04 | export.py:291 | Invalid scope param silently treated as series | Info |
| IN-01 | sidebar.js:37,256 | isLinked && record.linked_annotation_id redundant double-check | Info |
| INT-WARN-01 | main.js:14 | initBroadcast imported but never called (dead import) | Warning |

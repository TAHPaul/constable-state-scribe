# Roadmap: Constable State Scribe

## Milestones

- [x] **v1 (2026-05-11)** — Complete annotation and comparison tool with archival export: HIROX tile server + OSD viewer, full annotation CRUD, side-by-side comparison with linked annotations, CSV + ZIP export — [archive](.planning/milestones/v1-ROADMAP.md)
- [ ] **v2.0 — Scholarly Refinement** — Annotation data integrity, visual settings, state/series metadata, durable export, verification

---

## v2.0 — Scholarly Refinement

**Goal:** Tighten the annotation workflow and make the export a durable scholarly record, based on beta-tester feedback.

### Phases

- [x] **Phase 4: Data Foundation and Bug Fixes** — Fix annotation ID numbering, resize sync reliability, and OSD performance configuration
- [x] **Phase 5: Annotation Visual Settings** — Full Annotation Settings panel: opacity, colour groups, visibility toggles, outline-only mode, session persistence
- [x] **Phase 6: State and Series Notes** — Structured metadata fields and free-text notes per state and per series
- [x] **Phase 7: Export Restructure** — Per-annotation crops, quality setting, new folder hierarchy, metadata in export, SHA-256 manifest
- [x] **Phase 8: Verification, Documentation, and Polish** — Verify reordering and series-add behaviour; update user-facing documentation (completed 2026-05-26)

---

## Phase Details

### Phase 4: Data Foundation and Bug Fixes
**Goal**: Annotation data is reliable — IDs never duplicate, resize syncs cleanly across linked pairs, and tile loading is tuned for slow network drives
**Depends on**: Nothing (first v2 phase; all v1 phases complete)
**Requirements**: BUG-01, BUG-02, BUG-03, PERF-01
**Success Criteria** (what must be TRUE):
  1. Creating consecutive linked annotation pairs on a series produces non-duplicate IDs (LA001/LA001, LA002/LA002 — not LA001/LA002)
  2. Existing annotations.json files with duplicate linked IDs have their titles repaired on first use without any UUIDs or linked_annotation_id back-references being altered
  3. Resizing a linked annotation box causes the partner box to update reliably, with no state-mismatch error in the console and no stale shape left on screen
  4. OSD tile loading on a slow network drive is noticeably smoother — configurable cache size, request limit, and tile-per-frame settings applied in the viewer constructor
**Plans**: 3 plans
Plans:
- [ ] 04-01-PLAN.md — BUG-01 + BUG-02: server-side annotation ID guard and lazy linked-pair title repair (annotations.py)
- [ ] 04-02-PLAN.md — BUG-03: optimistic resize sync for linked annotation pairs in both comparison pane handlers (main.js)
- [ ] 04-03-PLAN.md — PERF-01: OSD tile-load tuning parameters for SMB/network-mounted HIROX tile sources (single.js)

### Phase 5: Annotation Visual Settings
**Goal**: Researchers can control how annotations appear on-screen — opacity, colour by type or tag, visibility by category, and outline-only mode — and those preferences survive page reload
**Depends on**: Phase 4
**Requirements**: VIS-01, VIS-02, VIS-03, VIS-04, VIS-05, VIS-06
**Success Criteria** (what must be TRUE):
  1. User can open an Annotation Settings panel and drag an opacity slider; all annotation overlays update in real time on both viewers
  2. User can toggle annotations to outline-only mode; filled rectangles disappear and only stroke borders remain, in both single and comparison views
  3. User can assign a distinct colour to each change-type tag group; annotations coloured by their tag are immediately distinguishable on screen
  4. User can independently hide linked annotations or independent annotations; the hidden type disappears from the overlay without being deleted
  5. User can filter the overlay to show only annotations belonging to the currently open state(s); annotations from other states are hidden
  6. After page reload, all annotation visual settings are restored exactly as the researcher left them
**Plans**: 3 plans
Plans:
- [x] 05-01-PLAN.md — Shared vis-settings module + overlay.js refactor (infrastructure: _styleParams, localStorage, named style function, filter)
- [x] 05-02-PLAN.md — Topbar settings panel UI: button, dropdown, slider, toggles, colour pickers, comparison-aware visibility section
- [x] 05-03-PLAN.md — main.js integration: initVisSettings wiring, comparison-mode hooks, loadSeries settings load, unified right-viewer setStyle, visibility filter through refresh pipeline
**UI hint**: yes

### Phase 6: State and Series Notes
**Goal**: Researchers can record structured cataloguing metadata and free-text observations for each state and for each series, persisted in the data store
**Depends on**: Phase 5
**Requirements**: META-01, META-02, META-03
**Success Criteria** (what must be TRUE):
  1. User can open a Notes panel for the currently loaded state and fill in structured fields (Shirley catalogue ref, paper type, condition, inking, watermark, edition/proof designation); values persist across sessions
  2. User can add a free-text notes area to the current state for observations not tied to any annotation; text persists across sessions
  3. User can add a free-text notes area at the series level; text persists and is accessible whenever that series is loaded
**Plans**: 3 plans
Plans:
- [x] 06-01-PLAN.md — Server data model migration (v1 flat-list → v2 keyed object) and new GET/PUT notes routes; project.py state_metadata_fields defaults
- [x] 06-02-PLAN.md — Frontend notes.js module and notes.css: panel, tabs, fields, save button, dirty-state guard, all public exports
- [x] 06-03-PLAN.md — main.js + index.html integration: CSS link, topbar button, panel div, import wiring, all four loadSeries call sites
**UI hint**: yes

### Phase 7: Export Restructure
**Goal**: The ZIP export is a durable, self-documenting scholarly archive — per-annotation image crops, a clean folder hierarchy, metadata and notes included, and a SHA-256 manifest for integrity verification
**Depends on**: Phase 6
**Requirements**: EXPORT-03, EXPORT-04, EXPORT-05, EXPORT-06, EXPORT-07, EXPORT-08, EXPORT-09
**Success Criteria** (what must be TRUE):
  1. The exported ZIP contains a clean folder hierarchy: /csv/annotations.csv, /crops/, /metadata/, README.txt, manifest.txt — no files loose at the root except README and manifest
  2. Every annotation in the export has a corresponding crop JPEG in /crops/, sourced from the correct DZI zoom level for that annotation's pixel dimensions; linked pairs produce two crops (one per state)
  3. User can select export image quality (low / medium / high) before downloading; the resulting crops reflect the chosen JPEG quality
  4. manifest.txt lists every file in the archive with its SHA-256 checksum; a researcher can verify archive integrity without this software
  5. State metadata and series notes (Phase 6) appear in /metadata/states.csv and are included in the README; the CSV annotation rows cross-reference crop filenames by annotation ID
**Plans**: 2 plans
Plans:

**Wave 1** *(both plans parallel — disjoint files)*
- [x] 07-01-PLAN.md — Server: export.py full restructure — _merge_linked_pairs D-04 refactor, WR-01 tile overlap fix, quality param, new helpers, ZIP hierarchy, metadata files, SHA-256 manifest
- [x] 07-02-PLAN.md — Frontend: export panel quality toggle (Low/Medium/High) in index.html + export.js URL wiring

### Phase 8: Verification, Documentation, and Polish
**Goal**: State reordering and series-add workflows are confirmed correct (or fixed), and all v2 features are documented in the user guide
**Depends on**: Phase 7
**Requirements**: VER-01, VER-02, VER-03
**Success Criteria** (what must be TRUE):
  1. Drag-and-drop state reordering leaves all annotations linked to their original image pair regardless of the new sequence position; behaviour is verified against a real series and documented
  2. Adding new prints to an existing series leaves all existing annotations undisturbed and assigns stable IDs to the new states; behaviour is verified and documented
  3. The user guide covers all v2 features: linked annotation IDs, resize behaviour, annotation visual settings, state and series notes, export folder structure, and annotation crops
**Plans**: 2 plans
Plans:

**Wave 1** *(both plans parallel — disjoint files)*
- [x] 08-01-PLAN.md — Code audit: trace series.py + reorder.js to prove VER-01 and VER-02 hold; produce written audit note
- [x] 08-02-PLAN.md — User guide restructure: ToC, all 11 sections, all v2 feature coverage per D-04–D-07 (VER-03)

---

## Progress Table

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 4. Data Foundation and Bug Fixes | 3/3 | Complete | 2026-05-21 |
| 5. Annotation Visual Settings | 3/3 | Complete | 2026-05-22 |
| 6. State and Series Notes | 3/3 | Complete | 2026-05-22 |
| 7. Export Restructure | 2/2 | Complete | 2026-05-23 |
| 8. Verification, Documentation, and Polish | 2/2 | Complete    | 2026-05-26 |

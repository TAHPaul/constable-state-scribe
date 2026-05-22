# Requirements: Constable State Scribe

**Defined:** 2026-05-21
**Core Value:** Researchers can annotate differences between states at full HIROX resolution and export a permanent, software-independent record of their findings — without any tool handling the image scale.

---

## v1 Requirements (Shipped — reference only)

All v1 requirements are satisfied. See [v1 archive](.planning/milestones/v1-ROADMAP.md) for details.

| REQ-ID | Description | Phase |
|--------|-------------|-------|
| VIEWER-01 | DeepZoom viewer handles full HIROX resolution via OSD | Phase 1 |
| VIEWER-02 | Browse and manage multiple print series | Phase 1 |
| VIEWER-03 | State sequence management with drag-and-drop reorder | Phase 1 |
| VIEWER-04 | Image-space coordinate round-trip validated | Phase 1 |
| ANNOT-02 | Annotate image regions with rectangle tool (IA/LA auto-numbering) | Phase 2 |
| ANNOT-04 | Attach text notes and change-type tags | Phase 2 |
| ANNOT-05 | Edit and delete annotations | Phase 2 |
| ANNOT-06 | Annotations persist across sessions (atomic JSON writes) | Phase 2 |
| ANNOT-07 | Scrollable sidebar with annotation list and jump-to | Phase 2 |
| ANNOT-09 | Linked annotations show partner title and state | Phase 2 |
| ANNOT-10 | Auto-numbered IA/LA prefixes assigned server-side | Phase 2 |
| LINK-01 | Linked annotation pairs placed on two states simultaneously | Phase 2 |
| LINK-02 | Independent (single-state) annotations | Phase 2 |
| COMP-01 | Side-by-side comparison with synced zoom/pan | Phase 2 |
| COMP-02 | Comparison sidebar with three sections; pop-out via BroadcastChannel | Phase 2 |
| COMP-03 | Viewport sync uses rAF throttle and flag-guard pattern | Phase 2 |
| EXPORT-01 | Export annotations as CSV (D-06 column order, linked pair merge) | Phase 3 |
| EXPORT-02 | Export ZIP archive with tile-stitched thumbnails, CSV, README | Phase 3 |

---

## v2.0 Requirements (Milestone: Scholarly Refinement)

### Bug Fixes (BUG)

- [ ] **BUG-01**: Linked annotation IDs auto-increment without duplicates across a series
- [ ] **BUG-02**: Existing `annotations.json` files with duplicate linked IDs are repaired on first use without data loss (titles repaired only — UUIDs and `linked_annotation_id` back-references untouched)
- [ ] **BUG-03**: Resizing a linked annotation box updates the partner box reliably with no state-mismatch errors

### Annotation Visual Settings (VIS)

- [ ] **VIS-01**: User can adjust annotation opacity via a slider in an Annotation Settings panel
- [ ] **VIS-02**: User can switch annotations to outline-only mode (no fill colour)
- [ ] **VIS-03**: User can assign a distinct colour per change-type tag group
- [ ] **VIS-04**: User can independently toggle visibility of linked vs independent annotations
- [ ] **VIS-05**: User can filter the annotation overlay to show only annotations from the currently open state(s)
- [ ] **VIS-06**: Annotation visual settings persist across browser sessions (localStorage)

### State and Series Notes (META)

- [ ] **META-01**: User can record structured metadata per state (Shirley catalogue ref, paper type, condition, inking, watermark, edition/proof designation)
- [ ] **META-02**: User can add a free-text notes area per state for general observations not tied to a local annotation
- [ ] **META-03**: User can add a free-text notes area per series

### Export Improvements (EXPORT, continued)

- [ ] **EXPORT-03**: ZIP export organises files into a clear folder hierarchy (`/csv`, `/metadata`, `/crops`, `README.txt`, `manifest.txt`)
- [ ] **EXPORT-04**: Each annotation export includes a cropped image at the correct DZI zoom level for that annotation's pixel size
- [ ] **EXPORT-05**: Each linked annotation pair exports two crops — one per state
- [ ] **EXPORT-06**: User can select export image quality (default 85, range 75–95) in the export panel
- [ ] **EXPORT-07**: Export manifest lists all included files with SHA-256 checksums
- [ ] **EXPORT-08**: State metadata and notes (META-01, META-02, META-03) are included in `/metadata/` and `/csv/` sections of the export
- [ ] **EXPORT-09**: Exported CSV and image crop filenames cross-reference by annotation ID

### Performance (PERF)

- [ ] **PERF-01**: OSD tile loading tuned for slow network drives — cache size, concurrent request limit, and animation tile-load settings configured in the viewer constructor

### Verification and Documentation (VER)

- [ ] **VER-01**: State reordering behaviour verified — annotations remain linked to original image pair regardless of sequence position; fixed if broken; documented in user guide
- [ ] **VER-02**: Adding prints to an existing series verified — new prints receive stable IDs, existing annotations undisturbed; fixed if broken; documented in user guide
- [ ] **VER-03**: User-facing documentation updated to cover all v2 features (linked annotation IDs, resize behaviour, annotation settings, state/series notes, export folder structure, annotation crops)

---

## Future Requirements (v3+)

- Image registration integration (applied mathematics department parallel project — architecture seam reserved in v1)
- Butterfly/opacity-blend overlay comparison mode (requires registration)
- Multiple PDF grouping options for annotation reports
- Annotator attribution fields
- Keyboard shortcut panel

## Out of Scope

| Feature | Reason |
|---------|--------|
| Per-annotation individual colour override | Anti-feature — group-level colour by change type is the correct scholarly pattern; individual colour adds UI complexity without research value |
| BagIt / OAIS compliance | Over-engineered for a 1–3 user local tool; the manifest.txt (EXPORT-07) is the hard part and is compatible with BagIt if needed later |
| IIIF manifest export | No operational benefit for a local-first tool; adds structural overhead |
| Automated change detection (AI/ML) | Scholarly value is human interpretation |
| User authentication / accounts | 1–3 researchers, no auth needed |
| Real-time collaboration | Single-user session model |

---

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| BUG-01 | Phase 4 | Pending |
| BUG-02 | Phase 4 | Pending |
| BUG-03 | Phase 4 | Pending |
| VIS-01 | Phase 5 | Pending |
| VIS-02 | Phase 5 | Pending |
| VIS-03 | Phase 5 | Pending |
| VIS-04 | Phase 5 | Pending |
| VIS-05 | Phase 5 | Pending |
| VIS-06 | Phase 5 | Pending |
| META-01 | Phase 6 | In progress (06-01 + 06-02 complete; 06-03 pending) |
| META-02 | Phase 6 | In progress (06-01 + 06-02 complete; 06-03 pending) |
| META-03 | Phase 6 | In progress (06-01 + 06-02 complete; 06-03 pending) |
| EXPORT-03 | Phase 7 | Pending |
| EXPORT-04 | Phase 7 | Pending |
| EXPORT-05 | Phase 7 | Pending |
| EXPORT-06 | Phase 7 | Pending |
| EXPORT-07 | Phase 7 | Pending |
| EXPORT-08 | Phase 7 | Pending |
| EXPORT-09 | Phase 7 | Pending |
| PERF-01 | Phase 4 | Pending |
| VER-01 | Phase 8 | Pending |
| VER-02 | Phase 8 | Pending |
| VER-03 | Phase 8 | Pending |

**Coverage:**
- v2.0 requirements: 23 total
- Mapped to phases: 23
- Unmapped: 0 ✓

---
*Requirements defined: 2026-05-21*
*Last updated: 2026-05-22 — META-01/02/03 status updated to In progress after Phase 6 Plans 01+02 complete*

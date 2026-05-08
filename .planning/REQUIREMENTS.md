# Requirements — Constable State Scribe

**Project:** Constable State Scribe
**Version scope:** v1
**Status:** Defined — 2026-05-05

---

## v1 Requirements

### Viewer (VIEWER)

- [x] **VIEWER-01**: User can load and view a DeepZoom (.dzi) image pyramid at full HIROX resolution with smooth tile-based pan and zoom *(Validated in Phase 1: Foundation — 2026-05-06)*
- [x] **VIEWER-02**: User can navigate between print series and their ordered state sequences via a series/state browser *(Validated in Phase 1: Foundation — 2026-05-06)*
- [x] **VIEWER-03**: User can see a filmstrip of state thumbnails for quick visual navigation across all states in a series *(Validated in Phase 1: Foundation — 2026-05-06)*
- [x] **VIEWER-04**: User can reorder states within a series via drag-and-drop (for states whose sequence is not yet established) *(Validated in Phase 1: Foundation — 2026-05-06)*

### Annotation (ANNOT)

- [~] **ANNOT-01**: User can place a point annotation on a specific location in the image *(Descoped: removed from toolbar per researcher UAT — confusing UX; point data model preserved for existing records — 2026-05-07)*
- [x] **ANNOT-02**: User can draw a rectangular area annotation on the image *(Delivered in Phase 2: Annotation and Comparison — 2026-05-07)*
- [~] **ANNOT-03**: User can draw a freehand region annotation on the image *(Descoped: researcher confirmed not needed; rectangle-only per D-01 in 02-CONTEXT.md — 2026-05-07)*
- [x] **ANNOT-04**: User can attach a text note to any annotation *(Delivered in Phase 2: Annotation and Comparison — 2026-05-06)*
- [x] **ANNOT-05**: User can tag an annotation with one or more change types from a predefined vocabulary (e.g. burnishing, reworking, degradation) and add custom tags *(Delivered in Phase 2: Annotation and Comparison — 2026-05-06)*
- [x] **ANNOT-06**: User can edit the text, tags, and shape of any existing annotation *(Delivered in Phase 2: Annotation and Comparison — 2026-05-07)*
- [x] **ANNOT-07**: User can delete any annotation *(Delivered in Phase 2: Annotation and Comparison — 2026-05-07)*
- [~] **ANNOT-08**: User can undo and redo annotation actions within a session (Cmd+Z / Cmd+Shift+Z) *(Descoped: removed per researcher request — Test 3, plan 02-18 — 2026-05-07)*
- [x] **ANNOT-09**: Annotations store created and modified timestamps automatically *(Delivered in Phase 2: Annotation and Comparison — 2026-05-06)*
- [x] **ANNOT-10**: User can view all annotations for a state in a scrollable sidebar list; clicking an annotation in the list jumps the viewer to that annotation's location *(Delivered in Phase 2: Annotation and Comparison — 2026-05-06)*

### Annotation Types (LINK)

- [x] **LINK-01**: User can place a linked annotation in comparison mode that records the same image-space region on two states simultaneously (annotation placed in synced comparison view; one annotation, two state references) *(Delivered in Phase 2: Annotation and Comparison — 2026-05-06)*
- [x] **LINK-02**: User can place an independent (state-specific) annotation on a single state for marks that exist on only one state (e.g. degradation, paper defects) *(Delivered in Phase 2: Annotation and Comparison — 2026-05-06)*

### Comparison (COMP)

- [x] **COMP-01**: User can open a side-by-side comparison view with any two states from the same series *(Delivered in Phase 2: Annotation and Comparison — 2026-05-07)*
- [x] **COMP-02**: Panning or zooming in one comparison panel mirrors instantly to the other panel (synced viewport) *(Delivered in Phase 2: Annotation and Comparison — 2026-05-07)*
- [x] **COMP-03**: User can switch between single-image view and comparison view at any time *(Delivered in Phase 2: Annotation and Comparison — 2026-05-07)*

### Export (EXPORT)

- [~] **EXPORT-01**: User can export all annotations for a series as a CSV/Excel file with columns: annotation ID, type (linked/independent), state(s), change type tags, text note, image coordinates, created date, modified date *(Server route complete in Phase 3 Plan 01 — browser export panel pending Phase 3 Plan 02)*
- [~] **EXPORT-02**: User can export a PDF annotation report containing annotation thumbnails (cropped from the tile pyramid) and text notes, grouped by state or by change type *(v1 pivot: ZIP archive replaces PDF per D-08/D-12 in 03-CONTEXT.md; server ZIP route complete in Phase 3 Plan 01 — browser trigger pending Phase 3 Plan 02; PDF deferred to v2)*

---

## v2 Requirements (Deferred)

Features confirmed valuable but deferred after v1 validation:

- Annotator name/attribution field (plain text per session; deferred — not needed for solo use)
- Keyboard shortcuts panel / shortcut reference overlay
- Multiple PDF grouping options (v1 ships one grouping; add toggle after format is validated with curators)
- State metadata fields (date, title, provenance notes per state)
- Annotation count / progress indicator per state
- Annotation export as W3C Web Annotation JSON (for potential future IIIF publishing)

---

## Out of Scope

- **User authentication / accounts** — 1–3 known researchers on a local machine; OS security is sufficient
- **Real-time multi-user collaboration** — single-user session model; researchers work in turns
- **Opacity blend / butterfly overlay comparison** — requires image registration (pixel-aligned states); out of scope until registration is available
- **Image registration integration** — the applied mathematics department at [institution] is developing a registration algorithm in parallel; integration into the tool (possibly as a developer tab) is a future milestone, not v1; the architecture must leave a clean seam for this without building it now
- **Cloud hosting / remote access** — local machine only; cloud hosting is a separate infrastructure project
- **Automated change detection (AI/ML)** — scholarly value is human interpretation; no training data exists for this domain
- **Full IIIF manifest compliance** — local-first tool with no institutional IIIF consumer; adds server complexity with zero current benefit

---

## Traceability

*Populated by roadmapper — maps each REQ-ID to the phase that delivers it.*

| REQ-ID | Phase | Notes |
|--------|-------|-------|
| VIEWER-01 | Phase 1 | Single OSD viewer loading real .dzi over HTTP |
| VIEWER-02 | Phase 1 | Series/state browser UI |
| VIEWER-03 | Phase 1 | Thumbnail filmstrip |
| VIEWER-04 | Phase 1 | Drag-and-drop state reordering |
| ANNOT-01 | Phase 2 | Point annotation placement |
| ANNOT-02 | Phase 2 | Rectangular area annotation |
| ANNOT-03 | Phase 2 | Freehand region annotation |
| ANNOT-04 | Phase 2 | Text note attachment |
| ANNOT-05 | Phase 2 | Change-type tags (predefined + custom) |
| ANNOT-06 | Phase 2 | Edit annotation text, tags, shape |
| ANNOT-07 | Phase 2 | Delete annotation |
| ANNOT-08 | Phase 2 | Undo/redo within session |
| ANNOT-09 | Phase 2 | Auto-created/modified timestamps |
| ANNOT-10 | Phase 2 | Sidebar list with jump-to-annotation |
| LINK-01 | Phase 2 | Linked annotation (two-state, placed in comparison view) |
| LINK-02 | Phase 2 | Independent (single-state) annotation |
| COMP-01 | Phase 2 | Side-by-side comparison view |
| COMP-02 | Phase 2 | Synced viewport (flag-guard pattern) |
| COMP-03 | Phase 2 | Switch between single and comparison view |
| EXPORT-01 | Phase 3 | CSV/Excel export |
| EXPORT-02 | Phase 3 | PDF annotation report with embedded thumbnails |

---

*Requirements defined: 2026-05-05*
*Scope: v1 — 21 requirements across 5 categories*

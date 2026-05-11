---
milestone: v1
archived: 2026-05-11
status: complete
total: 21
satisfied: 19
descoped: 2
waived: 1
---

# Requirements Archive: v1 — Constable State Scribe

**Milestone:** v1
**Archived:** 2026-05-11

---

## Viewer (VIEWER)

| REQ-ID | Description | Outcome | Evidence |
|--------|-------------|---------|----------|
| VIEWER-01 | User can load and view a DeepZoom (.dzi) image pyramid at full HIROX resolution with smooth tile-based pan and zoom | **SATISFIED** | Validated in Phase 1: Foundation (2026-05-06); human UAT confirmed |
| VIEWER-02 | User can navigate between print series and their ordered state sequences via a series/state browser | **SATISFIED** | Validated in Phase 1: Foundation (2026-05-06); human UAT confirmed |
| VIEWER-03 | User can see a filmstrip of state thumbnails for quick visual navigation across all states in a series | **SATISFIED** | Validated in Phase 1: Foundation (2026-05-06); human UAT confirmed |
| VIEWER-04 | User can reorder states within a series via drag-and-drop (for states whose sequence is not yet established) | **SATISFIED** | Validated in Phase 1: Foundation (2026-05-06); post-reorder filmstrip callback fixed (INT-01, b7bbf9d) |

## Annotation (ANNOT)

| REQ-ID | Description | Outcome | Evidence |
|--------|-------------|---------|----------|
| ANNOT-01 | User can place a point annotation on a specific location in the image | **DESCOPED** | Removed from toolbar per researcher UAT — confusing UX; data model preserved for any existing records. Plan 02-07, 2026-05-07 |
| ANNOT-02 | User can draw a rectangular area annotation on the image | **SATISFIED** | Delivered in Phase 2 (2026-05-07); HUMAN-UAT Test 1 pass |
| ANNOT-03 | User can draw a freehand region annotation on the image | **DESCOPED** | Researcher confirmed not needed before execution (D-01 in 02-CONTEXT.md); rectangle tool sufficient |
| ANNOT-04 | User can attach a text note to any annotation | **SATISFIED** | Delivered in Phase 2 (2026-05-06); HUMAN-UAT Tests 7-9 pass |
| ANNOT-05 | User can tag an annotation with one or more change types from a predefined vocabulary and add custom tags | **SATISFIED** | Delivered in Phase 2 (2026-05-06); HUMAN-UAT Test 6 pass |
| ANNOT-06 | User can edit the text, tags, and shape of any existing annotation | **SATISFIED** | Delivered in Phase 2 (2026-05-07); HUMAN-UAT Tests 7, 9 pass |
| ANNOT-07 | User can delete any annotation | **SATISFIED** | Delivered in Phase 2 (2026-05-07); HUMAN-UAT Test 8 pass |
| ANNOT-08 | User can undo and redo annotation actions within a session (Cmd+Z / Cmd+Shift+Z) | **RESEARCHER WAIVER** | Removed at researcher's explicit request (plan 02-18). Individual deletion satisfies "undo mistakes". HUMAN-UAT Test 3: Cmd+Z does nothing — confirmed correct |
| ANNOT-09 | Annotations store created and modified timestamps automatically | **SATISFIED** | Delivered in Phase 2 (2026-05-06); timestamps stored server-side on POST/PUT; displayed in sidebar |
| ANNOT-10 | User can view all annotations in a scrollable sidebar; clicking an annotation jumps the viewer to that location | **SATISFIED** | Delivered in Phase 2 (2026-05-06); HUMAN-UAT Tests 10-11 pass |

## Annotation Types (LINK)

| REQ-ID | Description | Outcome | Evidence |
|--------|-------------|---------|----------|
| LINK-01 | User can place a linked annotation in comparison mode that records the same image-space region on two states simultaneously | **SATISFIED** | Delivered in Phase 2 (2026-05-06); three-API-call sequence; LA-prefix; HUMAN-UAT Tests 6, 8, 9 pass |
| LINK-02 | User can place an independent (state-specific) annotation on a single state | **SATISFIED** | Delivered in Phase 2 (2026-05-06); IA-prefix; HUMAN-UAT Test 1 pass |

## Comparison (COMP)

| REQ-ID | Description | Outcome | Evidence |
|--------|-------------|---------|----------|
| COMP-01 | User can open a side-by-side comparison view with any two states from the same series | **SATISFIED** | Delivered in Phase 2 (2026-05-07); HUMAN-UAT Tests 4, 5 pass |
| COMP-02 | Panning or zooming in one comparison panel mirrors instantly to the other panel (synced viewport) | **SATISFIED** | Delivered in Phase 2 (2026-05-07); rAF-throttled sync with flag-guard; HUMAN-UAT Tests 2, 3 pass |
| COMP-03 | User can switch between single-image view and comparison view at any time | **SATISFIED** | Delivered in Phase 2 (2026-05-07); HUMAN-UAT Test 11 pass |

## Export (EXPORT)

| REQ-ID | Description | Outcome | Evidence |
|--------|-------------|---------|----------|
| EXPORT-01 | User can export all annotations for a series as a CSV/Excel file with columns: annotation ID, type, state(s), change type tags, text note, image coordinates, created date, modified date | **SATISFIED** | CSV route complete; D-06 column order; linked pair merge; scope toggle; CR-01 fixed (b7bbf9d) |
| EXPORT-02 | User can export a PDF annotation report containing annotation thumbnails and text notes | **SATISFIED (v1 pivot)** | PDF deferred to v2 per D-08/D-12; ZIP archive delivered instead (thumbnails from DZI tile stitching + CSV + README); researcher-approved via human verify checkpoint; CR-02 ZIP-slip fixed (b7bbf9d) |

---

## v2 Deferred Requirements

| Description | Reason |
|-------------|--------|
| PDF annotation report (pdfmake) | v1 pivot: ZIP archive satisfies archival record mission without PDF rendering complexity; deferred per D-08/D-12 |
| Annotator name/attribution field | Not needed for solo use |
| Keyboard shortcuts panel | Nice-to-have; not blocking scholarship |
| Multiple PDF grouping options | Requires PDF to be delivered first (v2) |
| State metadata fields (date, title, provenance) | After core validation |
| Annotation count / progress indicator per state | After core validation |
| Annotation export as W3C Web Annotation JSON | Possible IIIF future; not a v1 need |

---

## Out of Scope (unchanged from v1 definition)

- User authentication / accounts — 1–3 known researchers on a local machine; OS security is sufficient
- Real-time multi-user collaboration — single-user session model
- Opacity blend / butterfly overlay comparison — requires image registration
- Image registration integration — applied mathematics department parallel project; architecture leaves seam
- Cloud hosting / remote access — local machine only
- Automated change detection (AI/ML) — scholarly value is human interpretation
- Full IIIF manifest compliance — local-first tool

---

_Requirements defined: 2026-05-05_
_Archived: 2026-05-11_
_Milestone: v1_

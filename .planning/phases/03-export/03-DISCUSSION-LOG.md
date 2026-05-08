# Phase 3: Export - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-05-08
**Phase:** 3-Export
**Areas discussed:** Thumbnail generation, Export UI placement, CSV coordinate format, Folder export format

---

## Thumbnail generation

### Where thumbnails are generated

| Option | Description | Selected |
|--------|-------------|----------|
| Server-side tile crop | FastAPI reads DZI tiles, stitches + crops a JPEG using Pillow. Headless, no viewer session required. | ✓ |
| Client-side OSD canvas | JS drives viewer to each annotation, captures canvas. Requires live viewer session, slow for large series. | |
| You decide | Claude picks. | |

**User's choice:** Server-side tile crop
**Notes:** User chose without qualification.

### Thumbnail style

| Option | Description | Selected |
|--------|-------------|----------|
| Tight crop + padding (~20% each side, ~400×300 px) | Crop to annotation bounding box with context padding. | ✓ |
| Fixed 512px square | Square crop centred on annotation. Consistent size, any aspect. | |
| Full tile region | Use whatever low-zoom tile contains the annotation. Simplest, variable size. | |

**User's choice:** Tight crop + ~20% padding, ~400×300 px output

---

## Export UI placement

### Where export controls live

| Option | Description | Selected |
|--------|-------------|----------|
| Bottom of sidebar | Export buttons below annotation list in right sidebar. No layout changes needed. | ✓ |
| Top bar | Export buttons join top bar next to Compare. Always visible, top bar crowded. | |
| Separate export panel / drawer | Dedicated collapsible section or drawer. Cleaner separation, more interaction steps. | |

**User's choice:** Bottom of sidebar

### Export scope

| Option | Description | Selected |
|--------|-------------|----------|
| Always full series | Export all annotations across all states. Series is the natural archival unit. | |
| Current state only | Export only annotations for the open state. Would need repeating per state for full archive. | |
| User chooses | Toggle: "This state" vs "Whole series" above the export buttons. | ✓ |

**User's choice:** User chooses — "This state / Whole series" toggle

---

## CSV coordinate format

### Coordinate representation

| Option | Description | Selected |
|--------|-------------|----------|
| Separate columns: x, y, width, height | Four numeric columns. Spreadsheet-friendly, no parsing. | ✓ |
| JSON blob in one column | Single `coords` column. Compact, extensible, needs parsing. | |

**User's choice:** Separate x, y, width, height columns

### Linked annotation rows

| Option | Description | Selected |
|--------|-------------|----------|
| Two rows, cross-referenced | Both linked records appear as separate rows; each has `linked_to` column. | |
| One merged row | Linked pair merged to one row; state_ids lists both states; coords from primary record. | ✓ |

**User's choice:** One merged row per linked pair

---

## Folder export format

### What the export contains

| Option | Description | Selected |
|--------|-------------|----------|
| ZIP: thumbnails + CSV (Recommended) | thumbnails/ folder + annotations.csv + README.txt. Self-contained archive. | ✓ |
| ZIP: thumbnails + CSV + HTML index | Same plus standalone index.html. Opens in browser. More work to generate. | |
| Just folder export — skip PDF entirely | Replace EXPORT-02 with ZIP. Simpler stack. | |

**User's choice:** ZIP with thumbnails/ + annotations.csv + README.txt

### PDF in v1?

| Option | Description | Selected |
|--------|-------------|----------|
| Yes — PDF still needed | PDF for sharing with colleagues, attaching to papers, institutional archiving. | |
| Defer PDF to v2 | ZIP + CSV fully satisfies v1 archival goal. Add PDF after validating ZIP workflow. | ✓ |
| PDF instead of ZIP | PDF already IS the archival format. Skip ZIP. | |

**User's choice:** Defer PDF to v2 — ship ZIP + CSV in v1 only

### ZIP filename and README

| Option | Description | Selected |
|--------|-------------|----------|
| {series-id}_{date}.zip, README: series name + date + count | Minimal, archival README. | ✓ |
| README: full annotation list in plain text | README doubles as human-readable report. | |
| You decide | Claude picks. | |

**User's choice:** `{series-id}_{YYYY-MM-DD}.zip`; README contains series name, export date, annotation count

---

## Claude's Discretion

- **Pillow for server-side stitching** — user approved server-side approach; Pillow is the obvious Python image library choice for tile stitching and crop. Claude chose without asking.
- **zipfile stdlib for ZIP generation** — Python stdlib approach; no third-party dependency needed. Claude chose without asking.
- **DZI tile path pattern** — Claude inferred `{state_id}_files/{level}/{col}_{row}.jpg` from the OSD/DZI spec. Planner should validate against actual image_root structure.

## Deferred Ideas

- **PDF export (pdfmake)** — EXPORT-02 as originally specified in ROADMAP. Deferred to v2. Thumbnail endpoint built in Phase 3 is directly reusable when PDF is added.
- **PDF grouping options** — "By state" vs "By change type" toggle for the PDF report. Deferred to v2 with the PDF itself.
- **HTML index in ZIP** — standalone `index.html` rendering annotations with thumbnails. Would be a nice addition in v2 or a minor gap-closure plan.

# Phase 3: Export - Context

**Gathered:** 2026-05-08
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 3 delivers the archival output layer: researchers can produce a permanent, software-independent record of all annotation work for a series as (1) a CSV data file with one row per annotation and (2) a downloadable ZIP archive containing annotation thumbnail images and the CSV.

Requirements: EXPORT-01, EXPORT-02 (v1 pivot — see D-09 below)

**Scope note:** PDF export (pdfmake, EXPORT-02 as originally specified in ROADMAP) is deferred to v2. v1 ships CSV + ZIP instead. The ZIP archive satisfies the "software-independent archival record" goal without requiring a PDF rendering library.

</domain>

<decisions>
## Implementation Decisions

### Thumbnail Generation

- **D-01:** Thumbnails are generated **server-side** — FastAPI reads DZI pyramid tiles for each annotation's bounding box, stitches them using Pillow, and returns JPEG bytes. No viewer session required; works headlessly for batch generation.
- **D-02:** Thumbnail style: tight crop with **~20% padding** on each side of the annotation bounding box, targeting **~400×300 px** output. Pillow handles resize + crop after tile stitching.

### Export UI Placement

- **D-03:** Export buttons live at the **bottom of the right sidebar**, below the annotation list. Three buttons: `Export CSV`, `Export ZIP`. No layout changes to top bar or filmstrip required.
- **D-04:** A **"This state / Whole series" toggle** sits above the export buttons. Scope applies to all export actions — user sets it once before clicking CSV or ZIP.

### CSV Format (EXPORT-01)

- **D-05:** Image coordinates appear as **four separate numeric columns**: `x`, `y`, `width`, `height` (all in image pixel space). Spreadsheet-friendly — no parsing step needed in Excel, Numbers, R, or Python.
- **D-06:** CSV columns (in order): `annotation_id`, `type` (LA/IA), `state_ids`, `linked_to_id`, `x`, `y`, `width`, `height`, `tags`, `note`, `created`, `modified`
- **D-07:** **Linked annotation pairs** (two records sharing a `linked_annotation_id`) appear as **one merged row** in the CSV. `state_ids` lists both states (e.g. `state03, state01`); coordinates are taken from the primary (first-created / left-viewer) record.

### ZIP / Folder Export Format (EXPORT-02 v1 replacement)

- **D-08:** v1 ships a **ZIP archive** in place of a PDF report. The ZIP is the "software-independent archival record" for EXPORT-02.
- **D-09:** ZIP contents:
  - `thumbnails/` — one JPEG per annotation, filename = `{annotation_id}.jpg` (e.g. `LA001.jpg`)
  - `annotations.csv` — the same CSV as EXPORT-01
  - `README.txt` — plain text: series name, export date (ISO), annotation count
- **D-10:** ZIP filename pattern: `{series-id}_{YYYY-MM-DD}.zip` (e.g. `constable-mezzotint_2026-05-08.zip`)
- **D-11:** ZIP is generated **server-side** — FastAPI builds the archive in memory (`zipfile` stdlib), streams it as `application/zip`. No temp files on disk.

### PDF Status

- **D-12:** PDF (pdfmake) is **deferred to v2**. Do not vendor pdfmake. Do not build any PDF rendering in Phase 3. When PDF is added in v2, it will use the same server-side thumbnail endpoint already built for the ZIP.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Project Planning
- `.planning/PROJECT.md` — project context, constraints, stack decisions
- `.planning/REQUIREMENTS.md` — EXPORT-01 and EXPORT-02 definitions; note v1 PDF deferral from this discussion
- `.planning/ROADMAP.md` — Phase 3 goal and success criteria; note PDF → ZIP pivot from this discussion

### Critical Constraints (CLAUDE.md — MUST be followed)
- **Coordinate space:** Annotation coords are stored in image pixel space — `x, y, width, height` in the `coords` object on each annotation record
- **Atomic JSON writes:** Not applicable to export (read-only over annotations.json), but tile serving pattern via `get_settings().image_root` applies to the thumbnail endpoint
- **IMAGE_ROOT:** Never hardcode — all file paths via `get_settings().image_root`
- **Registration seam:** Not relevant to export

### Phase 2 Foundation (annotation data Phase 3 reads)
- `.planning/phases/02-annotation-comparison/02-CONTEXT.md` — annotation data model (D-03 through D-06), field definitions, auto-numbering scheme
- `server/routes/annotations.py` — `_load_annotations(series_id)` is the read path; `_annotations_path(series_id)` for disk location; annotation record schema
- `server/routes/series.py` — `safe_path()` for path traversal protection; applies to all new export routes
- `server/main.py` — route registration order (include_router before app.mount); new export router follows same pattern
- `frontend/src/annotations/store.js` — in-memory annotation store; export reads directly from server, not the store

### Tile Serving (for thumbnail generation)
- `server/config.py` — `get_settings().image_root` is the root for all tile and DZI path construction
- `frontend/vendor/openseadragon.min.js` — DZI format reference (tile naming: `{level}/{col}_{row}.jpg`, descriptor in `.dzi` XML)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `server/routes/annotations.py` → `_load_annotations(series_id)` — direct reuse for reading annotation data in export routes
- `server/routes/series.py` → `safe_path(image_root, series_id)` — reuse for path traversal protection in export routes
- `server/config.py` → `get_settings()` — reuse for `image_root` in all new tile/DZI file access
- `frontend/src/api/client.js` — fetch patterns for triggering export downloads from the browser

### Established Patterns
- **safe_path() on all route params** — every route using `series_id` must call `safe_path()` to get HTTP 400 on traversal attempts
- **include_router before app.mount** — enforced in `server/main.py`; new export router registered the same way
- **get_settings().image_root** — never hardcode paths; all tile/DZI access derives from image_root

### Integration Points
- New FastAPI route: `GET /api/series/{series_id}/export/csv` — returns `text/csv`
- New FastAPI route: `GET /api/series/{series_id}/export/zip` — returns `application/zip` (streaming response)
- New FastAPI route: `GET /api/series/{series_id}/annotations/{annotation_id}/thumbnail` — returns `image/jpeg` (used internally by ZIP builder)
- Query param `?scope=series|state&state_id={state_id}` on export routes to support the "This state / Whole series" toggle
- Sidebar DOM: export section appended below `#annotation-list` in sidebar.js; new `export.js` module
- New `export.css` for export section styling (following existing CSS module pattern)

### DZI Tile Path Pattern
DZI tile files follow: `{image_root}/{series_id}/{state_id}/{state_id}_files/{level}/{col}_{row}.jpg`
Descriptor: `{image_root}/{series_id}/{state_id}/{state_id}.dzi`
Tile size and overlap are in the `.dzi` XML descriptor — parse with Python's `xml.etree.ElementTree`.

</code_context>

<specifics>
## Specific Ideas

- **Multimodal export rationale**: The researcher wants both a data format (CSV for analysis/querying) and an archival format (ZIP for sending to colleagues, attaching to papers, or depositing in an institutional repository). The ZIP is the "hand it to someone" format; the CSV is the "work with it in a spreadsheet" format.
- **ZIP as PDF replacement**: Chosen because it delivers the same archival completeness (thumbnails + metadata) without requiring a PDF rendering library (pdfmake). Simpler stack for v1; PDF can be added in v2 if curators need it for formal reports.
- **Server-side thumbnail**: Chosen so exports work headlessly from the command line or a scheduled job, not just from an active browser session.
- **Tight crop + padding**: Gives enough visual context to identify the mark without losing the annotation in surrounding empty space.

</specifics>

<deferred>
## Deferred Ideas

- **PDF export** — EXPORT-02 as originally specified (pdfmake, embedded thumbnails, grouped by state or change type). Deferred from v1. When added in v2, thumbnail generation endpoint built in Phase 3 is directly reusable.
- **PDF grouping options** — "grouped by state or by change type" toggle (ROADMAP). Both options deferred with the PDF to v2. v1 ships one fixed ordering: annotations grouped by state in the ZIP README.
- **Multiple PDF grouping options** — already deferred from Phase 2 context; carry forward.

</deferred>

---

*Phase: 3-Export*
*Context gathered: 2026-05-08*

# Phase 7: Export Restructure - Context

**Gathered:** 2026-05-22
**Status:** Ready for planning

<domain>
## Phase Boundary

Restructure the ZIP export from a flat archive (`thumbnails/`, `annotations.csv`, `README.txt`) into a durable, self-documenting scholarly archive with a clean folder hierarchy (`/csv`, `/crops`, `/metadata`, `README.txt`, `manifest.txt`). Deliver: per-annotation JPEG crops (two per linked pair, one per independent), configurable image quality, Phase 6 state/series notes and metadata included in the archive, and a SHA-256 manifest for integrity verification.

This phase does NOT cover image registration, annotation display changes, or any new annotation features. The `_build_thumbnail` tile-stitching logic is being extended — not replaced.

</domain>

<decisions>
## Implementation Decisions

### Crop Filenames and CSV Cross-Reference (EXPORT-04, EXPORT-05, EXPORT-09)

- **D-01:** Linked pair crops are named `{annotation_id}_{state_id}.jpg` — one file per state. For example: `LA001_state-01.jpg` and `LA001_state-02.jpg`. Each crop uses the annotation's own bbox coords from its state's DZI pyramid (not the primary state's coords for both).
- **D-02:** Independent annotation crops retain the existing convention: `{state_id}_{title}.jpg` (Pitfall 8 mitigation from Phase 3 is preserved).
- **D-03:** The CSV gains a `crop_filename` column (appended after the existing D-06 column order). For linked pairs: two filenames separated by `; ` (e.g., `LA001_state-01.jpg; LA001_state-02.jpg`). For independent annotations: single filename. For linked pairs where one state's DZI is missing and the crop could not be generated: filename still listed (the crop simply won't be in the ZIP), so the CSV remains complete.
- **D-04:** The `_merge_linked_pairs` function needs refactoring to produce two rows per linked pair (one per state annotation) to support two-crop generation. The ZIP loop iterates these rows to produce one crop each.

### Metadata Export Structure (EXPORT-08)

- **D-05:** `/metadata/states.csv` — one row per state, columns driven by `project.json.state_metadata_fields` key array at export time. Column order: `state_id`, then one column per field key in `state_metadata_fields` order, then `notes` (the free-text per-state note from `state_notes[state_id].notes`). Absent states (no notes ever saved) still appear as rows with blank field values. README explains that the column schema reflects `project.json.state_metadata_fields`.
- **D-06:** Series notes → `metadata/series_notes.txt` (flat UTF-8 text file). If `series_notes` is empty or absent in `annotations.json`, the file is still included but empty (consistent, predictable archive structure). README mentions it exists.
- **D-07:** No separate state-notes text file — the free-text `notes` field is a column in `states.csv` (see D-05).

### Quality Selector UI (EXPORT-06)

- **D-08:** Three preset buttons in the export panel: **Low** (JPEG quality=75), **Medium** (quality=85, default/active on load), **High** (quality=95). Matches the existing scope toggle-button pattern in `export.js` — same `.export-scope-btn` / `.is-active` pattern, same dark-surface styling.
- **D-09:** Quality is passed as a `?quality=75` query param on the existing `/api/series/{series_id}/export/zip` endpoint. Server reads it as an int with a default of 85 (backward-compatible). No new endpoint.

### Required Bug Fix (WR-01 / P12 from STATE.md)

- **D-10:** Tile overlap subtraction fix is a hard requirement in this phase. Interior tiles include overlap pixels on their leading edges; `paste_x` and `paste_y` must subtract overlap for `col > 0` / `row > 0` tiles respectively. The current code at `export.py:229-231` is correct for paste position but the canvas sizing may produce off-by-overlap errors — the planner must verify and fix.

### ZIP Folder Hierarchy (EXPORT-03)

- **D-11:** New ZIP structure:
  ```
  /csv/annotations.csv
  /crops/{annotation_id}_{state_id}.jpg      ← linked pair crops
  /crops/{state_id}_{title}.jpg              ← independent crops
  /metadata/states.csv
  /metadata/series_notes.txt
  README.txt
  manifest.txt
  ```
  No files loose at the root except `README.txt` and `manifest.txt` (per success criteria).

### SHA-256 Manifest (EXPORT-07)

- **D-12:** `manifest.txt` lists every file in the archive with its SHA-256 checksum in `{sha256}  {filename}` format (two spaces, GNU `sha256sum`-compatible). Generated after all other files are added to the ZIP. Downstream: a researcher can run `sha256sum -c manifest.txt` to verify integrity without this software.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Requirements and goal
- `.planning/ROADMAP.md` §Phase 7 — goal, success criteria, requirements list (EXPORT-03–09)
- `.planning/REQUIREMENTS.md` §Export Improvements — EXPORT-03, EXPORT-04, EXPORT-05, EXPORT-06, EXPORT-07, EXPORT-08, EXPORT-09 full definitions

### Existing export implementation (being restructured)
- `server/routes/export.py` — full file: `_build_thumbnail`, `_merge_linked_pairs`, `_build_csv`, `_build_readme`, `_thumbnail_filename`, `export_zip`, `export_csv` — all need changes
- `frontend/src/export.js` — `initExportPanel`: scope toggle pattern to replicate for quality buttons; `triggerDownload` reused unchanged

### Phase 6 data model (notes/metadata source)
- `.planning/phases/06-state-and-series-notes/06-CONTEXT.md` — D-04 (state_metadata_fields schema in project.json), D-07 (annotations.json keyed object: `state_notes[state_id].fields`, `state_notes[state_id].notes`, `series_notes`)
- `server/routes/annotations.py` — `_load_annotations()`: reads the keyed-object format; Phase 7 reads metadata via the same file

### Known pitfalls to guard
- `.planning/STATE.md` §Accumulated Context / Decisions — P12 (tile overlap paste_x/paste_y — WR-01), P13 (level selection off-by-one — validate against real HIROX files)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `server/routes/export.py:_build_thumbnail` — tile-stitching logic is sound; needs quality parameter threaded through and WR-01 overlap fix verified (line 229–231)
- `server/routes/export.py:_sanitize_zip_component` — reuse for all filename sanitisation in new crop naming
- `frontend/src/export.js:triggerDownload` — unchanged; quality param just appended to URL
- `frontend/src/export.js` `.export-scope-btn` / `.is-active` pattern — replicate for quality preset buttons

### Established Patterns
- Atomic writes via `os.replace()` — not directly relevant to export (in-memory ZIP), but the in-memory pattern already used
- `_load_annotations()` is the single read entry point for `annotations.json`; Phase 7 reads metadata from the same file via this helper
- Server reads `project.json` via `GET /api/project-json` or direct file read; Phase 7 reads `state_metadata_fields` from project.json at export time

### Integration Points
- `/api/series/{series_id}/export/zip` endpoint — add `quality: int = 85` query param; restructure ZIP builder
- `frontend/src/export.js` — add quality preset buttons to the export panel HTML and JS wiring
- `index.html` export panel section — add quality toggle group (Low/Medium/High) after scope toggle

</code_context>

<specifics>
## Specific Ideas

- The `crop_filename` column in CSV must handle the case where a crop could not be generated (missing DZI tiles) gracefully — list the expected filename anyway so the CSV is complete; the README can note that missing crops indicate missing DZI files.
- `manifest.txt` format: `{sha256hash}  {filepath_within_zip}` (two-space separator, GNU sha256sum-compatible). Build after all other ZIP entries are finalised.
- `metadata/states.csv` column order is deterministic (state_id first, then fields in project.json order, then notes) — predictable schema even when field set is customised.

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 7-Export-Restructure*
*Context gathered: 2026-05-22*

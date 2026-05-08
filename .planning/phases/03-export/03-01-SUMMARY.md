---
phase: "03-export"
plan: "01"
subsystem: "server/export"
tags: [fastapi, pillow, dzi, csv, zip, export, thumbnail]
dependency_graph:
  requires:
    - "server/routes/annotations.py (_load_annotations)"
    - "server/routes/series.py (safe_path)"
    - "server/config.py (get_settings)"
  provides:
    - "GET /api/series/{id}/export/csv"
    - "GET /api/series/{id}/export/zip"
    - "_build_thumbnail (DZI tile stitching, usable from future PDF route)"
    - "_merge_linked_pairs (linked-pair collapse algorithm)"
  affects:
    - "server/main.py (export router registered)"
tech_stack:
  added:
    - "pillow==12.1.0 (DZI tile stitching, JPEG output)"
  patterns:
    - "StreamingResponse for ZIP binary streaming"
    - "Response for CSV text download"
    - "zipfile.ZipFile(io.BytesIO(), 'w') in-memory archive"
    - "csv.writer on io.StringIO for RFC 4180 CSV"
    - "Pillow Image.paste + crop + thumbnail for DZI tile stitching"
    - "ET.parse DZI XML with namespace + namespace-less fallback"
key_files:
  created:
    - "server/routes/export.py"
  modified:
    - "requirements.txt"
    - "server/main.py"
decisions:
  - "Two-format thumbnail filename convention: linked pairs use {title}.jpg; independent annotations use {state_id}_{title}.jpg (deviation from D-09 literal to prevent Pitfall 8 ZIP collisions)"
  - "_primary_state_id internal field carried through _merge_linked_pairs to ZIP thumbnail loop for correct DZI pyramid selection"
  - "Pillow imported locally inside _build_thumbnail body to keep top-level optional until first call"
  - "OSError caught at _build_thumbnail outer scope returns None; HTTPException re-raised to surface DZI parse errors as 500"
metrics:
  duration: "3m 8s"
  completed_date: "2026-05-08"
  tasks_completed: 3
  tasks_total: 3
  files_created: 1
  files_modified: 2
---

# Phase 3 Plan 01: Server Export Logic Summary

## One-liner

FastAPI export router with DZI tile-stitching thumbnails (Pillow), linked-pair CSV merge algorithm, and in-memory ZIP streaming — all server-side, no viewer session required.

## What Was Built

Three tasks completed atomically:

**Task 1 — Pillow dependency:** Installed `pillow==12.1.0` into `.venv` and added it as the fifth entry in `requirements.txt`.

**Task 2 — `server/routes/export.py`:** New file containing five functions and two route handlers:

- `_merge_linked_pairs(annotations)` — iterates annotations once; detects linked pairs (mutual `linked_annotation_id`); collapses pairs to a single row using the primary (first-created) record's coords; marks orphaned linked records as individual LA rows; marks independent annotations as IA rows; carries `_primary_state_id` for ZIP thumbnail routing.
- `_build_csv(annotations)` — calls `_merge_linked_pairs`; writes D-06 twelve-column header; uses `csv.writer` for RFC 4180 compliance (commas/newlines in note/tags are safe).
- `_build_thumbnail(image_root, series_id, state_id, coords)` — finds DZI file via `glob("*.dzi")`; parses XML with namespace + fallback; applies 20% padding clamped to image bounds (Pitfall 2); selects the lowest level where padded crop >= 400 px wide (Pitfall 1: starts at level 1, never 0); builds a tile grid canvas; crops overlap pixels from leading edges of interior tiles before paste (Pitfall 4); final crop + `thumbnail((400,300), LANCZOS)`; converts RGBA to RGB before JPEG save (Pitfall 3); wraps all OSError in `return None`.
- `_thumbnail_filename(row)` — returns `{title}.jpg` for merged linked pairs, `{state_id}_{title}.jpg` for independent/orphaned (Pitfall 8 mitigation; deliberate deviation from D-09 literal).
- `_build_readme(series_id, annotations)` — plain text with series, ISO export timestamp, record/row counts, filename format documentation.
- `export_csv` route — `GET /api/series/{id}/export/csv`; calls `safe_path` first (T-03P1-01); scope=series|state filter; `Response(text/csv)` with `Content-Disposition: attachment`.
- `export_zip` route — `GET /api/series/{id}/export/zip`; calls `safe_path` first (T-03P1-01); iterates `merged` (not raw annotations) for thumbnails; builds in-memory `zipfile.ZipFile`; `StreamingResponse(application/zip)`.

**Task 3 — `server/main.py` router registration:** Added `export as export_routes` to the import on line 6; added `app.include_router(export_routes.router)` at line 34 — after the three existing routers and before both `app.mount` calls (lines 42-43).

## Deviations from Plan

### Auto-fixed Issues

None.

### Deliberate Deviations

**1. [Intentional] Two-format thumbnail filename convention (D-09 deviation)**
- **Context:** D-09 specifies `{annotation_id}.jpg` for all thumbnails. The plan explicitly documents this as a deliberate deviation (PLAN-01 Task 2, `_thumbnail_filename` note).
- **Reason:** Using `{annotation_id}.jpg` (i.e. `{title}.jpg`) for all records would cause silent overwrite collisions in the ZIP archive for independent annotations that share the same auto-number title across states (Pitfall 8 in RESEARCH.md).
- **Implementation:** Linked pairs use `{title}.jpg` (globally unique per series); independent and orphaned annotations use `{state_id}_{title}.jpg`.
- **Files modified:** `server/routes/export.py` (`_thumbnail_filename` helper)
- **Documented in:** README.txt embedded in ZIP output; PLAN-01 frontmatter note.

**2. [Implementation detail] Pillow imported inside `_build_thumbnail` body**
- **Context:** Not in plan spec; added as a minor implementation choice.
- **Reason:** Keeps Pillow import lazy — if no thumbnails are requested (CSV-only workflow), Pillow is never loaded. Also consistent with how `json` is imported at top of annotations.py but used only where needed.
- **Impact:** None — Pillow is installed and available; the local import executes on first thumbnail call.

## Known Stubs

None. Both export routes are fully wired: CSV returns a complete D-06 CSV, ZIP builds thumbnails from DZI tiles and streams a complete archive with all three files (annotations.csv, thumbnails/, README.txt).

## Threat Flags

No new threat surfaces beyond the plan's threat model. Both route handlers call `safe_path(settings.image_root, series_id)` as their first action, satisfying T-03P1-01 (path traversal via series_id). The `state_id` used inside `_build_thumbnail` is derived from server-controlled annotation records, not from a user-supplied path parameter, satisfying T-03P1-02.

## Self-Check

### Files exist
- `/Users/paulvanlaar/Documents/GitHub/constable-state-scribe/server/routes/export.py` — FOUND
- `/Users/paulvanlaar/Documents/GitHub/constable-state-scribe/requirements.txt` — FOUND (contains pillow==12.1.0)
- `/Users/paulvanlaar/Documents/GitHub/constable-state-scribe/server/main.py` — FOUND (contains export_routes)

### Commits exist
- Task 1: `67ed46a` — chore(03-01): add pillow==12.1.0 to requirements.txt
- Task 2: `be093fc` — feat(03-01): add server/routes/export.py with CSV and ZIP export routes
- Task 3: `d115e3d` — feat(03-01): register export router in server/main.py

### Functional verification
- `from server.main import app` succeeds without import errors
- Both export routes appear in `app.routes`: `/api/series/{series_id}/export/csv`, `/api/series/{series_id}/export/zip`
- `from PIL import Image; print(Image.__version__)` prints `12.1.0`
- All five functions present: `_merge_linked_pairs`, `_build_csv`, `_build_thumbnail`, `_thumbnail_filename`, `_build_readme`
- RGBA guard (`convert("RGB")`) and `Resampling.LANCZOS` both present (count=2)
- ZIP thumbnail loop uses `for row in merged:` (count=1)
- `safe_path` called 3 times in export.py (import + 2 route handlers)

## Self-Check: PASSED

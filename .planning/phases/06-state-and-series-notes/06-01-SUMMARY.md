---
phase: 06-state-and-series-notes
plan: 01
subsystem: server
tags: [api, data-model, backward-compat, notes, metadata]
dependency_graph:
  requires: []
  provides: [_read_annotations_file, NotesPayload, GET /api/series/{series_id}/notes, PUT /api/series/{series_id}/notes, _DEFAULT_STATE_METADATA_FIELDS]
  affects: [server/routes/annotations.py, server/routes/project.py]
tech_stack:
  added: []
  patterns: [v2-keyed-object annotations.json, atomic write via os.replace, pydantic BaseModel, FastAPI APIRouter]
key_files:
  created: []
  modified:
    - server/routes/annotations.py
    - server/routes/project.py
decisions:
  - "v2 keyed-object format wraps v1 flat-list transparently — no migration needed; first _save_annotations() call upgrades file in place"
  - "_read_annotations_file() is the single read entry point; _load_annotations() and PUT notes both delegate to it"
  - "PUT /api/series/{series_id}/notes writes atomically inline (not via _save_annotations) because it carries a dict payload, not a list"
  - "GET /api/project-json injects _DEFAULT_STATE_METADATA_FIELDS at response time only — no disk write on GET"
metrics:
  duration_minutes: 1
  completed_date: "2026-05-22"
  tasks_completed: 2
  tasks_total: 2
  files_modified: 2
---

# Phase 6 Plan 01: Server Notes API and v2 Data Model Summary

**One-liner:** v2 keyed-object annotations.json with backward-compatible v1 migration, GET/PUT notes routes, and project.json state_metadata_fields defaults injection.

## Tasks Completed

| # | Name | Commit | Files |
|---|------|--------|-------|
| 1 | Add _read_annotations_file() and update load/save helpers | 71ccb80 | server/routes/annotations.py |
| 2 | Add NotesPayload, GET/PUT notes routes, project.py defaults | 29dac51 | server/routes/annotations.py, server/routes/project.py |

## What Was Built

### server/routes/annotations.py

**_read_annotations_file(series_id) -> dict** — new private helper inserted between `_annotations_path()` and `_load_annotations()`. Handles:
- File absent: returns `{ "annotations": [], "state_notes": {}, "series_notes": "" }`
- v1 flat JSON array: wraps into v2 keyed-object with empty notes defaults
- v2 keyed-object: `setdefault` fills any missing keys

**_load_annotations()** updated to call `_read_annotations_file()` and extract `["annotations"]`; `_repair_linked_titles()` and conditional re-save unchanged.

**_save_annotations()** updated to read the full dict first (via `_read_annotations_file()`), replace the `annotations` key, then write atomically — preserves any `state_notes` / `series_notes` already on disk.

**NotesPayload** Pydantic model: `state_notes: dict[str, Any] = {}`, `series_notes: str = ""`.

**GET /api/series/{series_id}/notes** — calls `_read_annotations_file()`, returns `{ state_notes, series_notes }`.

**PUT /api/series/{series_id}/notes** — reads full dict, merges payload notes fields, writes atomically inline via `.tmp -> os.replace()`; annotations array untouched.

### server/routes/project.py

**_DEFAULT_STATE_METADATA_FIELDS** module-level constant: 6 entries (shirley_ref, paper_type, condition, inking, watermark, edition_proof).

**get_project_json()** updated to inject defaults when `state_metadata_fields` key absent from project.json response; no disk write occurs on GET.

## Verification

All must-have truths confirmed by import-time assertions:
- `_read_annotations_file`, `_load_annotations`, `_save_annotations` importable
- `NotesPayload` defaults correct (`state_notes={}`, `series_notes=""`)
- Both `/api/series/{series_id}/notes` routes registered on router
- `_DEFAULT_STATE_METADATA_FIELDS` has exactly 6 entries with correct keys

## Deviations from Plan

None — plan executed exactly as written.

## Known Stubs

None — this plan adds server routes and data-model helpers only; no UI rendering.

## Threat Flags

No new threat surface beyond what the plan's threat model covers. Path traversal mitigation (T-06P1-02) inherited via `_annotations_path() -> safe_path()` for both new notes routes. Atomic write pattern (T-06P1-03) applied in `_save_annotations()` and PUT notes handler.

## Self-Check: PASSED

- server/routes/annotations.py: FOUND
- server/routes/project.py: FOUND
- Commit 71ccb80: FOUND (feat(06-01): add _read_annotations_file()...)
- Commit 29dac51: FOUND (feat(06-01): add NotesPayload, GET/PUT notes routes...)

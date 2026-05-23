---
phase: 07-export-restructure
plan: "01"
subsystem: export
tags: [export, zip, tdd, wr-01, manifest, metadata, crops]
dependency_graph:
  requires:
    - server/routes/annotations.py (_read_annotations_file — Phase 6)
    - server/routes/project.py (_DEFAULT_STATE_METADATA_FIELDS — Phase 6)
    - server/routes/series.py (safe_path, list_states pattern)
  provides:
    - server/routes/export.py (restructured ZIP export with D-11 hierarchy)
    - tests/test_export_helpers.py (5 test cases covering Phase 7 helpers)
  affects:
    - GET /api/series/{series_id}/export/zip (new params: quality, new ZIP structure)
    - GET /api/series/{series_id}/export/csv (crop_filename column added)
tech_stack:
  added: []
  patterns:
    - TDD RED/GREEN with pytest
    - SHA-256 manifest accumulator (local dict, thread-safe)
    - WR-01 tile overlap fix (n_col/n_row formula for paste_x/paste_y)
    - Two-row expanded crop generation per linked annotation pair
    - D-11 ZIP folder hierarchy (csv/, crops/, metadata/, README.txt, manifest.txt)
key_files:
  created:
    - tests/__init__.py
    - tests/test_export_helpers.py
  modified:
    - server/routes/export.py
decisions:
  - "D-04: _merge_linked_pairs produces 2 rows per linked pair (not 1) — ZIP loop generates two crops; _build_csv re-merges back to 1 CSV row with joined filenames"
  - "WR-01 fix: paste_x/paste_y use n_col*tile_size - max(0,n_col-1)*overlap to account for overlap-cropped interior tiles"
  - "manifest_entries declared as local variable inside export_zip (not module-level) — T-07P1-06 thread-safety"
  - "scope=state export emits only the scoped state row in states.csv (Open Question 2 resolution)"
metrics:
  duration: ~12 min
  completed: "2026-05-23"
  tasks_completed: 2
  files_changed: 3
---

# Phase 7 Plan 01: Export Restructure (Server) Summary

**One-liner:** Restructured ZIP export into a durable scholarly archive with D-11 folder hierarchy, two crops per linked annotation pair (D-01 naming), SHA-256 manifest (D-12), Phase 6 metadata in /metadata/, and WR-01 tile overlap paste fix.

## What Was Built

### Task 1: Refactor helpers + WR-01 fix (TDD)

**_merge_linked_pairs refactored (D-04):**
- Now returns 2 rows per complete linked pair, each carrying its own `state_id`, `coords`, and `crop_filename`
- Row 1: primary annotation → `{annotation_id}_{state_id}.jpg` (D-01)
- Row 2: secondary annotation → `{annotation_id}_{state_id}.jpg` (D-01)
- Orphan/independent path unchanged: 1 row, `{state_id}_{title}.jpg` (D-02)
- All rows carry `_is_linked: bool` and `crop_filename` fields

**WR-01 tile overlap paste fix:**
- Old: `paste_x = (col - col_start) * tile_size` — gaps at interior tile boundaries
- New: `n_col = col - col_start; paste_x = n_col * tile_size - max(0, n_col - 1) * overlap`
- Interior tiles are overlap-cropped before pasting; formula accounts for narrower width
- canvas_crop formulas (lines 234-237) unchanged — they remain correct with fixed paste positions

**_build_thumbnail quality param:**
- Added `quality: int = 85` to signature
- `cropped.save(out, format="JPEG", quality=quality)` — no longer hardcoded

**_build_csv updated:**
- New `crop_filename` column as last header column (D-03)
- Re-merges linked-pair expanded rows into 1 CSV row with filenames joined by `"; "`

**_thumbnail_filename removed:**
- Superseded by `crop_filename` field on rows from `_merge_linked_pairs`

### Task 2: New helpers + export_zip restructure

**New helpers:**
- `_get_state_metadata_fields(settings)`: reads `project.json.state_metadata_fields`; falls back to `_DEFAULT_STATE_METADATA_FIELDS`
- `_get_series_states(settings, series_id)`: mirrors `series.py list_states` logic; returns ordered state list respecting `project.json.series_order`
- `_build_states_csv(states, state_notes, state_metadata_fields)`: builds `/metadata/states.csv`; column order: `state_id`, then fields from project config, then `notes`
- `_build_readme` updated: describes D-11 folder structure, mentions `sha256sum -c manifest.txt`

**export_zip endpoint restructured:**
- New signature: `async def export_zip(series_id, scope="series", state_id="", quality=85)`
- Reads full data via `_read_annotations_file(series_id)` (not `_load_annotations`) to access `state_notes` and `series_notes`
- `scope=state`: filters annotations AND sets `states_for_csv = [state_id]` (Open Question 2)
- `_zf_add` closure: adds content to ZIP and records SHA-256 in local `manifest_entries` dict
- ZIP structure: `csv/annotations.csv`, `crops/`, `metadata/states.csv`, `metadata/series_notes.txt`, `README.txt`
- `manifest.txt` written last (not via `_zf_add`) — not included in its own entries (D-12)

**Imports added:**
- `import hashlib` (stdlib)
- `from server.routes.annotations import _load_annotations, _read_annotations_file`
- `from server.routes.project import _DEFAULT_STATE_METADATA_FIELDS`

## Commits

| Task | Phase | Commit | Description |
|------|-------|--------|-------------|
| RED gate | Task 1 TDD | `0c08fae` | Failing tests for Phase 7 export helpers |
| GREEN gate | Task 1 + 2 | `ad41ebb` | Full implementation — all tests pass |

## Deviations from Plan

None — plan executed exactly as written.

Tasks 1 and 2 were implemented together in a single GREEN commit because Task 2 is the non-TDD continuation of Task 1 (both modify the same file). The TDD RED gate was committed first, then the full implementation. This matches the plan's task dependency (Task 2 reads `server/routes/export.py — current state after Task 1`).

## Test Results

```
14 passed in 0.18s
```

Tests cover all 5 acceptance cases:
1. Complete linked pair → 2 rows, D-01 crop_filename values
2. Orphan linked annotation → 1 row, D-02 crop_filename
3. Independent annotation → 1 row, D-02 crop_filename
4. `_build_csv` header ends with `crop_filename`
5. `_build_csv` linked pair collapses to 1 row with both filenames joined by `"; "`

## TDD Gate Compliance

- RED gate commit: `0c08fae` — `test(07-01): add failing tests for Phase 7 export helpers (RED gate)`
- GREEN gate commit: `ad41ebb` — `feat(07-01): refactor _merge_linked_pairs, fix WR-01, add crop_filename to CSV (GREEN)`
- All tests failed before implementation, all pass after.

## Known Stubs

None. The implementation is complete for the server-side restructure. Smoke testing against real DZI data is documented in the plan's manual verification section.

## Threat Flags

None beyond what was addressed in the threat model.

All STRIDE mitigations implemented:
- T-07P1-02 (ZIP path traversal via crop_filename): `_sanitize_zip_component` on all annotation_id and state_id values in `_merge_linked_pairs`
- T-07P1-03 (series_id/state_id path traversal): `safe_path()` at entry of `export_zip` and `_get_series_states`
- T-07P1-06 (manifest_entries thread collision): `manifest_entries` is local to `export_zip` request handler

## Self-Check: PASSED

All created files exist on disk. All commits verified in git log.

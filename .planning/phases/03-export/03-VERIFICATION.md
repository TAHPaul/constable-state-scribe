---
phase: 03-export
verified: 2026-05-08T00:00:00Z
status: gaps_found
score: 7/9 must-haves verified
overrides_applied: 0
re_verification: false
gaps:
  - truth: "GET /api/series/{id}/export/csv and GET /api/series/{id}/export/zip work for ALL annotation types (rectangle and point)"
    status: failed
    reason: "_merge_linked_pairs directly indexes coords['w'] and coords['h'] without .get() fallback. Point annotations store coords = {x, y} with no w or h key. Any series containing a point annotation raises KeyError during CSV or ZIP export, aborting the entire export. Confirmed by programmatic test: _merge_linked_pairs([point_ann]) raises KeyError('w'). Flagged as CR-01 in 03-REVIEW.md."
    artifacts:
      - path: "server/routes/export.py"
        issue: "Lines 58-59 and 78-79: coords['w'] and coords['h'] accessed unconditionally. Must use .get('w') / .get('h') with None fallback. _build_csv must emit empty string for None width/height."
    missing:
      - "Add .get('w') / .get('h') guards in _merge_linked_pairs for both the linked-pair branch (lines 58-59) and the independent branch (lines 78-79)"
      - "Add None-to-empty-string handling in _build_csv writerow for width and height columns"
      - "Add coords.get('w') is None guard at top of _build_thumbnail to return None for point annotations"
  - truth: "ZIP archive thumbnails/ filenames are safe against path traversal (ZIP-slip)"
    status: failed
    reason: "Annotation titles flow unsanitized into ZIP entry paths. _thumbnail_filename returns row['annotation_id'] (the annotation title string) directly without stripping path separators. A title containing '../' produces a ZIP entry name like 'thumbnails/../evil.jpg', enabling ZIP-slip extraction on vulnerable clients. Flagged as CR-02 in 03-REVIEW.md."
    artifacts:
      - path: "server/routes/export.py"
        issue: "Lines 265-270: _thumbnail_filename returns row['annotation_id'] or f\"{state_id}_{annotation_id}\" with no sanitization. Must strip path separators before use in zf.writestr."
    missing:
      - "Sanitize annotation title string in _thumbnail_filename: strip path separators (os.path.basename after replacing '\\\\' with '/') before embedding in ZIP entry name"
known_issues:
  - id: CR-03
    severity: warning
    description: "_build_thumbnail constructs state_dir from annotation-controlled state_id data without calling safe_path. A maliciously crafted annotations.json could trigger directory traversal inside the ZIP thumbnail loop. The OSError catch prevents crashes but does not prevent arbitrary .dzi XML parsing on the filesystem. Fix: add safe_path(image_root, series_id, state_id) at top of _build_thumbnail."
  - id: WR-01
    severity: warning
    description: "Tile paste positions are misaligned when DZI Overlap > 0. Interior tiles contribute (tile_size - overlap) pixels of content but are pasted at tile_size stride, causing progressive shift. For overlap=1 spanning N tiles, the Nth tile is pasted (N-1) pixels too far. Small visual impact but contradicts pixel-accuracy constraint (CLAUDE.md)."
  - id: WR-02
    severity: info
    description: "Content-Disposition filename header injection: series_id containing a double-quote character breaks the quoted-string token. Low risk (localhost tool) but violates RFC 6266."
  - id: WR-03
    severity: warning
    description: "Missing ValueError/TypeError catch around int(size_el.get('Width')) / int(size_el.get('Height')) in _build_thumbnail. Malformed DZI dimensions propagate uncaught out of export_zip, returning 500 with Python traceback."
  - id: WR-04
    severity: info
    description: "Invalid scope query parameter (e.g. scope=all) silently treated as scope=series. No HTTP 400 returned for unrecognised values."
---

# Phase 3: Export Verification Report

**Phase Goal:** Researchers can produce a permanent, software-independent archival record of all annotation work as both a CSV data file and a ZIP archive with embedded thumbnail images
**Verified:** 2026-05-08T00:00:00Z
**Status:** gaps_found
**Re-verification:** No — initial verification

**Note on scope:** A code review (03-REVIEW.md) was completed before this verification and identified 3 critical issues and 4 warnings. Per the verification brief, the human verification checkpoint was approved by the researcher (all 9 steps passed), confirming the core export workflow functions correctly for rectangle annotations. The two blockers below (CR-01 and CR-02) represent real gaps against the phase goal that require gap closure before the implementation is considered complete.

---

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | GET /api/series/{id}/export/csv returns a downloadable CSV file with all annotations in D-06 column order | VERIFIED (rectangle annotations only) | Route exists at correct path; D-06 header confirmed; _build_csv produces correct 12-column output; scope filtering works |
| 2 | GET /api/series/{id}/export/zip returns a downloadable ZIP archive containing annotations.csv, README.txt, and a thumbnails/ folder | VERIFIED (rectangle annotations only) | Route exists; in-memory ZipFile with all three entries; StreamingResponse(application/zip) with Content-Disposition |
| 3 | Linked annotation pairs appear as one merged row in the CSV; coords from the primary (first-created) record | VERIFIED | _merge_linked_pairs tested: two linked records collapse to 1 row with correct state_ids, type=LA, primary coords |
| 4 | ?scope=state&state_id={id} filters output to annotations for that state only; scope=series (default) returns all | VERIFIED | Route handlers filter by state_id when scope=state; tested programmatically |
| 5 | HTTP 400 returned for path-traversal attempts via series_id or state_id query param | VERIFIED | safe_path called as first action in both route handlers; confirmed raises HTTPException(400) for '../etc' |
| 6 | Thumbnail JPEG bytes generated from DZI pyramid tiles for each annotation bounding box with 20% padding | VERIFIED (for rectangle annotations) | _build_thumbnail implements full DZI tile stitch pipeline: XML parse, level selection, canvas build, LANCZOS resize, RGBA guard, JPEG output |
| 7 | Export works for ALL annotation types including point annotations (no coords.w/h) | FAILED | _merge_linked_pairs crashes with KeyError('w') when processing a point annotation. Confirmed by programmatic test. Series with any point annotation cannot be exported at all. (CR-01) |
| 8 | ZIP thumbnail filenames are safe against ZIP-slip path traversal | FAILED | annotation titles flow unsanitized into zf.writestr(f"thumbnails/{fname}.jpg"). A title containing '../' creates a traversal entry in the archive central directory. (CR-02) |
| 9 | User sees Export CSV and Export ZIP buttons in sidebar; scope toggle controls export scope | VERIFIED | index.html: export-panel with export-scope-btn, export-csv-btn, export-zip-btn all present; initExportPanel wired in main.js; triggerDownload builds correct URLs with encodeURIComponent |

**Score:** 7/9 truths verified (2 failed)

---

## Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `requirements.txt` | Contains pillow==12.1.0 | VERIFIED | Line 5: `pillow==12.1.0` |
| `server/routes/export.py` | CSV route, ZIP route, _build_thumbnail, _merge_linked_pairs, _build_csv | VERIFIED (with known bugs) | All five functions present; both routes declared; imports clean |
| `server/main.py` | export router registered before app.mount | VERIFIED | Line 34: `app.include_router(export_routes.router)` before app.mount lines 42-43 |
| `frontend/src/export.js` | initExportPanel() named export, triggerDownload() helper | VERIFIED | Both functions present; named export only (no default export) |
| `frontend/src/styles/export.css` | Export panel styles using design tokens only | VERIFIED | .export-panel, .export-scope-btn.is-active present; zero hardcoded hex colors |
| `frontend/index.html` | Export panel HTML inside #sidebar after #annotation-form | VERIFIED | Lines 83-95: export-panel at correct position (line 83 after annotation-form line 64, before /aside line 96) |
| `frontend/src/main.js` | initExportPanel imported and called in init() | VERIFIED | Line 19: import; line 803: initExportPanel({ getSeriesId: () => currentSeriesId, getStateId: () => currentLeftStateId }) |

---

## Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| server/main.py | server/routes/export.py | app.include_router(export_routes.router) | WIRED | Line 34; before app.mount calls at lines 42-43 |
| server/routes/export.py | server/routes/annotations.py | _load_annotations(series_id) | WIRED | Line 14: from server.routes.annotations import _load_annotations; used in both route handlers |
| server/routes/export.py | server/routes/series.py | safe_path(settings.image_root, series_id) | WIRED | Line 13: from server.routes.series import safe_path; called at lines 299 and 327 |
| frontend/src/main.js | frontend/src/export.js | import { initExportPanel } from "./export.js" | WIRED | Line 19 import; line 803 call |
| frontend/src/export.js | /api/series/{id}/export/csv | triggerDownload(url) synthetic anchor click | WIRED | Line 44: URL constructed with encodeURIComponent; triggerDownload called |
| frontend/src/export.js | /api/series/{id}/export/zip | triggerDownload(url) synthetic anchor click | WIRED | Line 54: URL constructed with encodeURIComponent; triggerDownload called |

---

## Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|--------------------|--------|
| export_csv route | annotations list | _load_annotations(series_id) reads annotations.json from disk | Yes — reads actual persisted annotation JSON | FLOWING |
| export_zip route | annotations + merged rows | _load_annotations + _merge_linked_pairs; _build_thumbnail reads real DZI tile files | Yes — reads real annotation data and DZI pyramid tiles | FLOWING |
| initExportPanel | seriesId, stateId | getSeriesId() / getStateId() closures over currentSeriesId / currentLeftStateId in main.js | Yes — live module-level state set when user loads a series/state | FLOWING |

---

## Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Export routes visible in app.routes | python -c "from server.main import app; print([r.path for r in app.routes if 'export' in r.path])" | ['/api/series/{series_id}/export/csv', '/api/series/{series_id}/export/zip'] | PASS |
| Pillow 12.1.0 importable | python -c "from PIL import Image; print(Image.__version__)" | 12.1.0 | PASS |
| Rectangle annotation CSV output | _build_csv([rect_ann]) | Correct 12-column D-06 CSV with data row | PASS |
| Linked pair merges to 1 row | _merge_linked_pairs([ann1, ann2]) where both reference each other | 1 row, type=LA, state_ids='state01, state02' | PASS |
| Point annotation crash (CR-01) | _merge_linked_pairs([point_ann]) | KeyError: 'w' | FAIL |
| safe_path rejects traversal | safe_path(tmp, '../etc') | HTTPException 400 | PASS |
| All five functions importable | from server.routes.export import router, _build_csv, _merge_linked_pairs, _build_thumbnail, _thumbnail_filename, _build_readme | OK | PASS |

---

## Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|------------|-------------|--------|----------|
| EXPORT-01 | 03-PLAN-01, 03-PLAN-02 | User can export annotations as CSV with all D-06 columns | PARTIAL | CSV route implemented, correct column order, linked pair merge works. Blocked: point annotations crash export (CR-01). |
| EXPORT-02 | 03-PLAN-01, 03-PLAN-02 | User can export ZIP archive (v1 pivot from PDF) with thumbnails, CSV, README | PARTIAL | ZIP route implemented, in-memory build, streaming response, thumbnail DZI stitching. Blocked: point annotation crash (CR-01) aborts ZIP too; ZIP-slip via unsanitized title (CR-02). |

---

## Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| server/routes/export.py | 58-59 | Direct dict key access `coords["w"]`, `coords["h"]` with no .get() fallback for point annotations | BLOCKER | Any series with a point annotation crashes CSV and ZIP export with KeyError |
| server/routes/export.py | 78-79 | Same issue in the independent annotation branch | BLOCKER | Same crash surface as above |
| server/routes/export.py | 265-270 | Unsanitized annotation title used as ZIP entry filename component | BLOCKER | ZIP-slip path traversal: title containing '../' produces traversal entry in ZIP central directory |
| server/routes/export.py | 141 | state_dir constructed from annotation-controlled state_id without safe_path validation | WARNING | Maliciously crafted annotations.json could cause traversal; OSError catch prevents crash but not arbitrary XML parsing |
| server/routes/export.py | 228-230 | Paste stride uses tile_size instead of (tile_size - overlap) for interior tiles | WARNING | Thumbnail content is pixel-shifted relative to annotation bounding box when DZI Overlap > 0 |
| server/routes/export.py | 161-162 | int(size_el.get("Width")) / int(size_el.get("Height")) not wrapped in ValueError/TypeError catch | WARNING | Malformed DZI dimensions produce uncaught exception; export_zip returns 500 with Python traceback |
| server/routes/export.py | 307-311, 364-368 | series_id interpolated directly into Content-Disposition header without quote sanitization | INFO | Header injection possible if series_id contains '"'; low risk for localhost tool |
| server/routes/export.py | 291, 316 | scope query parameter accepts any string; non-'state' values silently treated as 'series' | INFO | Caller mistakes produce no HTTP error; unexpectedly large exports possible |

---

## Known Issues from Code Review (not blocking verification gate per brief)

The following issues were identified in 03-REVIEW.md and are accepted as known bugs for gap closure. They do not change the verification status (the two BLOCKER gaps above already set status to gaps_found).

- **CR-03 (WARNING):** _build_thumbnail constructs state_dir from annotation-controlled state_id without safe_path validation
- **WR-01 (WARNING):** Tile paste positions misaligned for DZI Overlap > 0 (off-by-overlap-pixels per interior tile)
- **WR-02 (INFO):** Content-Disposition header injection via series_id containing double-quote
- **WR-03 (WARNING):** ValueError/TypeError from malformed DZI dimensions propagate unhandled from _build_thumbnail
- **WR-04 (INFO):** Invalid scope query parameter silently treated as scope=series

---

## Human Verification

The human verification checkpoint (Task 3, 03-PLAN-02.md) was completed and approved by the researcher on 2026-05-08. All 9 verification steps passed: server startup, sidebar export panel visibility, scope toggle, CSV download and column check, ZIP download and content check (annotations.csv, README.txt, thumbnails/), state-scoped export, and Phase 2 regression check.

No additional human verification required — the automated checks above cover all programmatically verifiable behaviors.

---

## Gaps Summary

Two blockers are present that prevent the phase goal from being fully achieved:

**Gap 1 (CR-01) — Point annotation KeyError crash:** The phase goal requires a "permanent archival record of ALL annotation work." The current implementation crashes with `KeyError('w')` when any point annotation exists in the series. Since point annotations are a valid data model type (ANNOT-01, descoped from UI but data preserved per REQUIREMENTS.md), a series may contain historical point annotations. The export routes must handle them gracefully — at minimum, outputting a row with empty width/height and skipping thumbnail generation. Root cause: three direct dict accesses at lines 58-59, 78-79, and 172-173 in export.py.

**Gap 2 (CR-02) — ZIP-slip via unsanitized annotation title:** The phase goal requires a "software-independent archival record" that researchers share with colleagues and deposit in institutional repositories. A ZIP archive with traversal entry names is not archivally safe. Root cause: `_thumbnail_filename` returns `row["annotation_id"]` (the annotation title string) directly into `zf.writestr(f"thumbnails/{fname}.jpg", ...)` with no sanitization. A researcher who manually names an annotation `../evil` would produce a malformed archive.

Both gaps share the root cause that annotation record fields are trusted without validation before use in file system and archive operations. A focused gap-closure plan addressing input sanitization in `_merge_linked_pairs`, `_build_thumbnail`, and `_thumbnail_filename` would resolve both blockers and CR-03.

---

_Verified: 2026-05-08T00:00:00Z_
_Verifier: Claude (gsd-verifier)_

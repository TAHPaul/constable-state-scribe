---
phase: 07-export-restructure
verified: 2026-05-23T10:00:00Z
status: human_needed
score: 10/10 must-haves verified
overrides_applied: 0
re_verification:
  previous_status: gaps_found
  previous_score: 9/10
  gaps_closed:
    - "Export panel quality buttons have visible active-state styling — .export-quality-btn.is-active rule added to export.css (lines 43-48)"
  gaps_remaining: []
  regressions: []
human_verification:
  - test: "Quality button visual active state"
    expected: "After page load, Medium button appears visually highlighted (accent colour, border matching scope toggle). Clicking Low or High transfers the highlight."
    why_human: "CSS rendering cannot be verified by grep. The .export-quality-btn.is-active rule is present and the is-active class is toggled, but rendering requires a browser."
  - test: "ZIP integrity — sha256sum -c manifest.txt"
    expected: "All N files OK with zero failures on the manifest integrity check."
    why_human: "Requires a running server with real DZI tile data and sha256sum command."
  - test: "Quality param affects crop file sizes"
    expected: "ZIP downloaded with quality=75 has smaller crops than quality=95."
    why_human: "Requires real DZI pyramid data to generate non-trivial JPEG outputs."
  - test: "D-11 hierarchy — no loose root files"
    expected: "Only README.txt and manifest.txt at ZIP root; all other files under csv/, crops/, or metadata/."
    why_human: "Code paths are verified but actual ZIP entry list needs confirmation with real data."
---

# Phase 7: Export Restructure Verification Report

**Phase Goal:** The ZIP export is a durable, self-documenting scholarly archive — per-annotation image crops, a clean folder hierarchy, metadata and notes included, and a SHA-256 manifest for integrity verification
**Verified:** 2026-05-23
**Status:** human_needed
**Re-verification:** Yes — after gap closure (previous status: gaps_found, previous score: 9/10)

---

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | ZIP contains clean D-11 folder hierarchy: csv/, crops/, metadata/, README.txt, manifest.txt — no loose files at root except README.txt and manifest.txt | VERIFIED | export.py lines 526-539: all writes use "csv/annotations.csv", "crops/{...}", "metadata/states.csv", "metadata/series_notes.txt", "README.txt", "manifest.txt" — no bare root entries |
| 2 | Every annotation has a JPEG crop in crops/ sourced from correct DZI zoom level | VERIFIED | _build_thumbnail (lines 187-328) implements full DZI parsing, level selection, and tile-stitching; export_zip loop (lines 527-533) calls it for every row in expanded_rows; None returns skipped gracefully |
| 3 | Each linked annotation pair produces two crops — one per state — named {annotation_id}_{state_id}.jpg | VERIFIED | _merge_linked_pairs returns 2 rows per linked pair (lines 59-95), each with crop_filename = "{safe_ann}_{safe_state_id}.jpg" (D-01); confirmed by 14 passing tests in test_export_helpers.py |
| 4 | Independent annotations produce one crop named {state_id}_{title}.jpg | VERIFIED | _merge_linked_pairs orphan/independent path (lines 96-118) produces single row with crop_filename = "{safe_state}_{safe_title}.jpg" (D-02); confirmed by TestMergeLinkedPairsOrphan and TestMergeLinkedPairsIndependent |
| 5 | annotations.csv has a crop_filename column; linked pairs list both filenames separated by '; '; independent annotations list one filename | VERIFIED | _build_csv header (lines 133-137) ends with "crop_filename"; linked pairs keyed by _pair_id UUID (CR-02, line 141) with filenames joined by "; " (line 182); confirmed by TestBuildCsvHeader and TestBuildCsvLinkedPairCollapse |
| 6 | manifest.txt lists every ZIP entry (except itself) as '{sha256}  {path}' — two-space separator, GNU sha256sum-compatible | VERIFIED | _zf_add closure (lines 518-522) records sha256 in manifest_entries for every added file; manifest written last via zf.writestr (lines 538-539), not via _zf_add (D-12 compliant); format "{h}  {p}" two-space separator (line 538) |
| 7 | metadata/states.csv has one row per state with columns: state_id, then fields from project.json state_metadata_fields order, then notes | VERIFIED | _build_states_csv (lines 425-444): header "state_id" + field_keys + "notes"; one row per state_id; values from state_notes.get(state_id, {}); _get_state_metadata_fields reads project.json with fallback to _DEFAULT_STATE_METADATA_FIELDS |
| 8 | metadata/series_notes.txt contains the series_notes text from annotations.json (may be empty but always present) | VERIFIED | export_zip line 535: _zf_add(zf, "metadata/series_notes.txt", series_notes or "") — always written, falls back to empty string |
| 9 | Interior tile paste positions are pixel-accurate — WR-01 tile overlap is subtracted for n>=2 interior tiles | VERIFIED | Lines 299-302: n_col = col - col_start; n_row = row - row_start; paste_x = n_col * tile_size - max(0, n_col - 1) * overlap; paste_y = n_row * tile_size - max(0, n_row - 1) * overlap — exact required formula; leading-edge overlap cropped at lines 290-297 |
| 10 | Export panel shows Low/Medium/High quality buttons with visible active styling; Medium active by default; ZIP URL carries &quality=N; CSV URL unchanged | VERIFIED | HTML: 3 export-quality-btn buttons (index.html lines 106-108), Medium has is-active (line 107). JS: _quality=85 default (export.js line 28), parseInt toggle (line 43), &quality=${_quality} in ZIP URL (line 66), CSV URL has no quality param. CSS: .export-quality-btn.is-active rule added at export.css lines 43-48, combined with .export-scope-btn.is-active in shared selector — same accent styling applies |

**Score:** 10/10 truths verified

---

### Re-verification: Gap Closure Evidence

**Previous gap:** `frontend/src/styles/export.css` was missing `.export-quality-btn.is-active` rule. Quality buttons had no visual active-state styling despite the `is-active` class being correctly toggled in JS.

**Fix applied:** `.export-quality-btn.is-active` added to export.css as a combined selector with `.export-scope-btn.is-active` (lines 43-48). Both selectors share the same declaration block (`background: var(--color-accent-tint); border-color: var(--color-accent); color: var(--color-accent-text)`).

**Verification:** `grep -n "export-quality-btn" frontend/src/styles/export.css` returns three lines: line 27 (base rule), line 39 (hover rule), line 44 (is-active rule). All three levels of quality button styling are now present.

No regressions detected — the `.export-scope-btn.is-active` rule is unchanged and the CSS selector is now a comma-separated list applying to both button types.

---

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `server/routes/export.py` | Restructured ZIP export with all Phase 7 changes | VERIFIED | 549 lines; all named exports present: _merge_linked_pairs, _build_thumbnail, _build_csv, _build_states_csv, _get_series_states, _get_state_metadata_fields, _build_readme, export_zip |
| `tests/test_export_helpers.py` | 5 TDD test cases for Phase 7 helpers | VERIFIED | 202 lines; all 5 acceptance cases covered; 14 passed in 0.17s |
| `frontend/index.html` | Quality toggle group HTML inside #export-panel | VERIFIED | Lines 103-110: export-scope-row with 3 export-quality-btn buttons, Medium is-active by default |
| `frontend/src/export.js` | Quality toggle wiring and URL append | VERIFIED | 69 lines; _quality=85 default, parseInt toggle, &quality=${_quality} in ZIP URL, CSV URL unmodified |
| `frontend/src/styles/export.css` | Active styling for quality buttons | VERIFIED | Lines 43-48: .export-quality-btn.is-active added as comma-selector alongside .export-scope-btn.is-active; same accent styling applies to both button types |

---

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| export_zip endpoint | _read_annotations_file | from server.routes.annotations import _load_annotations, _read_annotations_file | WIRED | Line 17 import; line 496 usage: full_data = _read_annotations_file(series_id) |
| export_zip | _get_state_metadata_fields | reads project.json state_metadata_fields key | WIRED | Lines 389-398 definition; line 508 call |
| export_zip | manifest_entries dict | _zf_add closure | WIRED | Lines 516-522: manifest_entries declared local to request handler (thread-safe); _zf_add closure captures it |
| quality buttons | _quality variable | click handler sets _quality = parseInt(btn.dataset.quality, 10) | WIRED | export.js lines 41-47 |
| _quality | export-zip-btn click handler | appended to download URL as &quality=${_quality} | WIRED | export.js line 66 |
| _quality | CSS active state | is-active toggled, .export-quality-btn.is-active rule | WIRED | is-active class toggled in JS (line 44); CSS rule present at export.css lines 43-48 |

---

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|-------------------|--------|
| export_zip → crops/ | jpeg_bytes | _build_thumbnail → DZI tile reads from filesystem | Yes | FLOWING |
| export_zip → metadata/states.csv | states_csv_text | _build_states_csv ← full_data["state_notes"] ← _read_annotations_file | Yes | FLOWING |
| export_zip → metadata/series_notes.txt | series_notes | full_data["series_notes"] ← _read_annotations_file | Yes; falls back to "" | FLOWING |
| export_zip → csv/annotations.csv | csv_text | _build_csv ← annotations list ← full_data["annotations"] | Yes | FLOWING |
| export_zip → manifest.txt | manifest_entries | _zf_add closure accumulates sha256 per file added | Yes — computed from real file content | FLOWING |
| quality buttons → ZIP URL | _quality | parseInt(btn.dataset.quality, 10) on click | Yes — data attributes 75/85/95 | FLOWING |
| quality buttons → visual feedback | is-active class | toggled in JS; .export-quality-btn.is-active CSS rule present | Yes — rule present; rendering unverifiable without browser | FLOWING (rendering needs human) |

---

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| All 14 test cases pass | python -m pytest tests/test_export_helpers.py -x -q | 14 passed in 0.17s | PASS |
| Full test suite — no regression | python -m pytest -x -q | 14 passed in 0.17s | PASS |
| _thumbnail_filename removed | grep -c "_thumbnail_filename" server/routes/export.py | 0 | PASS |
| hashlib imported | grep "^import hashlib" server/routes/export.py | line 2: import hashlib | PASS |
| _DEFAULT_STATE_METADATA_FIELDS imported | grep "from server.routes.project import" server/routes/export.py | line 18 | PASS |
| WR-01 formula present | grep "max(0, n_col - 1) \* overlap" export.py | Lines 301-302 | PASS |
| quality param in ZIP URL only | grep -n "quality" frontend/src/export.js | Line 66 ZIP URL; CSV handler (lines 51-58) has no quality | PASS |
| .export-quality-btn.is-active CSS present | grep -n "export-quality-btn" frontend/src/styles/export.css | Line 44: .export-quality-btn.is-active rule | PASS |
| No debt markers | grep -rn "TBD\|FIXME\|XXX" modified files | No matches | PASS |

---

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| EXPORT-03 | 07-01-PLAN | ZIP export organises files into clear folder hierarchy (csv/, metadata/, crops/, README.txt, manifest.txt) | SATISFIED | export_zip lines 526-539: all entries use D-11 paths |
| EXPORT-04 | 07-01-PLAN | Each annotation export includes a cropped image at correct DZI zoom level | SATISFIED | _build_thumbnail implements level-selection and tile-stitching; loop at lines 527-533 generates crop per expanded row |
| EXPORT-05 | 07-01-PLAN | Each linked annotation pair exports two crops — one per state | SATISFIED | _merge_linked_pairs D-04 two-row implementation; both rows pass through ZIP crop loop |
| EXPORT-06 | 07-02-PLAN | User can select export image quality (default 85, range 75–95) in export panel | SATISFIED | Quality param flows from button → _quality → URL → server; active-state CSS rule now present for visual feedback |
| EXPORT-07 | 07-01-PLAN | Export manifest lists all included files with SHA-256 checksums | SATISFIED | _zf_add accumulates sha256; manifest.txt written last with two-space GNU format |
| EXPORT-08 | 07-01-PLAN | State metadata and notes (META-01/02/03) included in /metadata/ and /csv/ sections | SATISFIED | _build_states_csv produces metadata/states.csv; series_notes.txt always present |
| EXPORT-09 | 07-01-PLAN | Exported CSV and image crop filenames cross-reference by annotation ID | SATISFIED | crop_filename column in annotations.csv lists D-01/D-02 filenames matching crops/ directory entries |

---

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| — | — | None | — | — |

No TBD, FIXME, or XXX debt markers found in any modified file.

---

### Human Verification Required

All automated checks pass. The following items cannot be verified without a running server and browser.

#### 1. Quality Button Visual Active State

**Test:** Open the export panel in a running browser. Confirm Medium button appears visually highlighted (accent colour/border) on page load. Click Low — it should become active; Medium should deactivate.
**Expected:** Visible active-state styling matching the scope toggle buttons (same accent background and border from the shared .export-scope-btn.is-active / .export-quality-btn.is-active rule).
**Why human:** CSS rendering cannot be verified by grep. The rule is present and the class is toggled, but visual output requires a browser.

#### 2. ZIP Integrity — sha256sum -c manifest.txt

**Test:** Download a ZIP from /api/series/{id}/export/zip. Extract it. Run `sha256sum -c manifest.txt` inside the extracted directory.
**Expected:** All N files OK with zero failures.
**Why human:** Requires a running server with real DZI tile data.

#### 3. Quality Param Affects Crop File Sizes

**Test:** Download two ZIPs with quality=75 and quality=95. Compare file sizes of crops/ files between the two archives.
**Expected:** High-quality crops are larger; low-quality crops are smaller.
**Why human:** Requires real DZI pyramid data to produce non-trivial JPEG outputs.

#### 4. D-11 Hierarchy — No Loose Root Files

**Test:** Inspect the ZIP entry list with `unzip -l export.zip` on a real download.
**Expected:** Only README.txt and manifest.txt at root; all other files under csv/, crops/, or metadata/.
**Why human:** Code paths verified; actual ZIP entry list needs confirmation with real data.

---

_Verified: 2026-05-23_
_Verifier: Claude (gsd-verifier)_

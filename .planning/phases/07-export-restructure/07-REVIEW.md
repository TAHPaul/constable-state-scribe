---
phase: 07-export-restructure
reviewed: 2026-05-23T00:00:00Z
depth: standard
files_reviewed: 4
files_reviewed_list:
  - server/routes/export.py
  - tests/test_export_helpers.py
  - frontend/index.html
  - frontend/src/export.js
findings:
  critical: 2
  warning: 3
  info: 1
  total: 6
status: issues_found
---

# Phase 7: Code Review Report

**Reviewed:** 2026-05-23T00:00:00Z
**Depth:** standard
**Files Reviewed:** 4
**Status:** issues_found

## Summary

Four files were reviewed: the new FastAPI export router (`server/routes/export.py`), its companion test suite (`tests/test_export_helpers.py`), the frontend HTML shell (`frontend/index.html`), and the export panel JS module (`frontend/src/export.js`).

The server-side helper logic (`_merge_linked_pairs`, `_build_csv`, `_build_states_csv`, `_build_readme`, `_build_thumbnail`) is structurally sound for the common case. The tile-stitching overlap math, the atomic manifest pattern, and the traversal-safe path handling are all correct.

Two blockers were found. The more severe is a UI bug in the HTML/JS layer: the three quality-preset buttons (`Low`, `Medium`, `High`) carry the `export-scope-btn` class in `index.html`, causing every quality-button click to also fire the scope listener in `export.js` and silently corrupt `_scope` to `undefined`. After any quality selection, the export endpoints receive `scope=undefined`, which neither matches `"state"` nor triggers the state filter, so a researcher who chose "This state" will silently receive the entire series instead. The second blocker is a data-loss bug in `_build_csv`: its de-duplication key is the annotation title, so two linked pairs that share a title are collapsed into a single CSV row, discarding one pair's annotation data and crop filenames.

---

## Critical Issues

### CR-01: Quality-button click silently corrupts `_scope`, causing wrong data to be exported

**File:** `frontend/index.html:106-108` / `frontend/src/export.js:31-36`

**Issue:** In `index.html` the three quality-preset buttons carry *both* `export-quality-btn` and `export-scope-btn` classes:

```html
<button class="export-quality-btn export-scope-btn" data-quality="75">Low</button>
<button class="export-quality-btn export-scope-btn" data-quality="85">Medium</button>
<button class="export-quality-btn export-scope-btn" data-quality="95">High</button>
```

In `export.js`, the scope-toggle listener binds to every `.export-scope-btn`:

```js
document.querySelectorAll(".export-scope-btn").forEach(btn => {
    btn.addEventListener("click", () => {
        _scope = btn.dataset.scope;   // quality buttons have no data-scope attribute
        ...
    });
});
```

Quality buttons have no `data-scope` attribute, so `btn.dataset.scope` is `undefined`. After clicking Low/Medium/High, `_scope` is set to `undefined`. In the URL template literal, `undefined` becomes the string `"undefined"`:

```
/api/series/foo/export/csv?scope=undefined&state_id=...
```

On the server, `scope: str = "series"` receives `"undefined"`, which does not equal `"state"`, so the state filter is never applied. A researcher who sets scope to "This state" then adjusts image quality receives the entire series export — with no error message. The corruption persists for every subsequent export until the scope button is clicked again.

**Fix:** Remove `export-scope-btn` from the quality buttons in `index.html`. The quality buttons are a separate toggle group and must not participate in the scope toggle:

```html
<!-- index.html lines 106-108 -->
<button class="export-quality-btn" data-quality="75">Low</button>
<button class="export-quality-btn is-active" data-quality="85">Medium</button>
<button class="export-quality-btn" data-quality="95">High</button>
```

No change to `export.js` is needed once the class is removed.

---

### CR-02: `_build_csv` key collision discards annotation data for linked pairs sharing a title

**File:** `server/routes/export.py:136-178`

**Issue:** `_build_csv` de-duplicates linked-pair rows using `seen_csv` keyed by `row["annotation_id"]`, which is derived from the annotation's title field:

```python
seen_csv: dict = {}   # annotation_id → first row (linked pairs accumulate filenames)
for row in _merge_linked_pairs(annotations):
    ann_id = row["annotation_id"]
    if row["_is_linked"]:
        if ann_id not in seen_csv:
            seen_csv[ann_id] = dict(row)
            seen_csv[ann_id]["_crop_filenames"] = [row["crop_filename"]]
        else:
            seen_csv[ann_id]["_crop_filenames"].append(row["crop_filename"])
```

If two distinct linked pairs share the same title (e.g., both named `"LA001"` — a realistic research scenario where a title scheme is reused across states), `_merge_linked_pairs` emits four rows all with `annotation_id="LA001"`. All four rows accumulate into the single `seen_csv["LA001"]` entry. The CSV emits one row with four crop filenames (two pairs merged), rather than two rows with two filenames each. All metadata from the second pair (its own `state_ids`, `x`, `y`, `coords`, `tags`, `note`, `created`, `modified`) is silently lost.

The same collision also means two distinct linked pairs produce overlapping ZIP crop filenames if they share both title and state_id, causing one crop to be silently overwritten in the archive.

**Fix:** Key `seen_csv` by annotation `id` (UUID), not by `annotation_id` (title). Carry the UUID through `_merge_linked_pairs` rows:

```python
# In _merge_linked_pairs, add to each linked-pair row:
"_pair_id": primary["id"],   # UUID, always unique

# In _build_csv:
seen_csv: dict = {}   # pair_id → first row
for row in _merge_linked_pairs(annotations):
    if row["_is_linked"]:
        pair_id = row["_pair_id"]
        if pair_id not in seen_csv:
            seen_csv[pair_id] = dict(row)
            seen_csv[pair_id]["_crop_filenames"] = [row["crop_filename"]]
        else:
            seen_csv[pair_id]["_crop_filenames"].append(row["crop_filename"])
    else:
        # independent — emit immediately (unchanged)
        ...
```

---

## Warnings

### WR-01: `_get_series_states` calls `iterdir()` without checking directory existence

**File:** `server/routes/export.py:411`

**Issue:** `_get_series_states` calls `safe_path` (which only checks for path traversal) and then immediately iterates the directory:

```python
series_dir = safe_path(settings.image_root, series_id)
...
state_dirs = [d.name for d in sorted(series_dir.iterdir()) ...]
```

If `series_dir` does not exist, `iterdir()` raises `FileNotFoundError`, which propagates as an unhandled 500 from `export_zip`. In the current call path this is unreachable because `_read_annotations_file` (called before `_get_series_states`) raises HTTP 404 for a missing series. However, the function is a standalone helper; if called in a future context or test without the prior existence check, it will produce a confusing 500 instead of 404.

**Fix:** Add a guard before `iterdir`:

```python
if not series_dir.is_dir():
    raise HTTPException(status_code=404, detail=f"Series not found: {series_id}")
state_dirs = [d.name for d in sorted(series_dir.iterdir()) ...]
```

---

### WR-02: `Content-Disposition` filename header is not sanitized — double-quotes in `series_id` break the header

**File:** `server/routes/export.py:459-460`, `538-539`

**Issue:** The download filename is constructed by direct string interpolation of `series_id` inside an HTTP `Content-Disposition` header:

```python
filename = f"{series_id}_{date_str}.csv"
return Response(
    ...
    headers={"Content-Disposition": f'attachment; filename="{filename}"'},
)
```

If `series_id` contains a double-quote character (a valid filesystem name on Linux), the resulting header becomes:

```
Content-Disposition: attachment; filename="series"id_2026-05-23.csv"
```

This is a malformed header; browsers parse it inconsistently. Some may download a truncated or empty filename, others may ignore the header. Per RFC 6266, the `filename` parameter value must have embedded quotes escaped as `\"`.

**Fix:** Strip or escape `"` from the filename before embedding it in the header:

```python
safe_filename = filename.replace('"', '_')
headers={"Content-Disposition": f'attachment; filename="{safe_filename}"'}
```

Apply the same fix to `export_zip` at line 538–539.

---

### WR-03: `_build_csv` outputs independent annotations before linked-pair rows, causing non-deterministic ordering

**File:** `server/routes/export.py:135-178`

**Issue:** The `_build_csv` loop emits independent annotations immediately (via `writer.writerow`) as it encounters them in the `_merge_linked_pairs` output, then emits all linked-pair rows from `seen_csv` at the end. The resulting CSV interleaves independent and linked rows based on annotation creation order, and the linked-pair block always appears last regardless of logical order. For a scholarly export tool, researchers will expect consistent, predictable row ordering (e.g., by state, or by annotation type).

Additionally, independent annotations may be emitted mid-stream while `seen_csv` is still accumulating linked-pair entries, making the logic harder to reason about and test.

**Fix:** Collect all rows first, then sort and write in a single pass:

```python
all_rows = []
for row in _merge_linked_pairs(annotations):
    if row["_is_linked"]:
        ...  # accumulate as before
    else:
        all_rows.append(row)   # collect instead of immediate write

for pair_id, r in seen_csv.items():
    all_rows.append({**r, "crop_filename": "; ".join(r["_crop_filenames"])})

all_rows.sort(key=lambda r: (r["state_ids"], r["annotation_id"]))
for row in all_rows:
    writer.writerow([...])
```

---

## Info

### IN-01: Test suite has no coverage for route handlers or `_build_thumbnail`

**File:** `tests/test_export_helpers.py`

**Issue:** The test file covers only `_merge_linked_pairs` and `_build_csv`. There are no tests for `_build_thumbnail` (the most complex function, with DZI parsing, tile stitching, and PIL usage), `_build_states_csv`, `_build_readme`, `_get_series_states`, or the two HTTP route handlers (`export_csv`, `export_zip`). The title-collision scenario described in CR-02 is not covered by any test, meaning the bug is undetectable without a specific test fixture.

**Fix:** Add at minimum:
- A test for `_build_csv` with two linked pairs sharing a title, asserting two CSV rows are emitted (would have caught CR-02).
- A test for `_build_states_csv` with known state metadata, asserting column order and blank-field handling.
- An integration test (using `httpx.AsyncClient` with a test `image_root`) for `export_csv` and `export_zip` verifying correct `Content-Disposition` headers and response codes for both `scope=series` and `scope=state`.

---

_Reviewed: 2026-05-23T00:00:00Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_

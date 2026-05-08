---
phase: 03-export
reviewed: 2026-05-08T00:00:00Z
depth: standard
files_reviewed: 7
files_reviewed_list:
  - frontend/index.html
  - frontend/src/export.js
  - frontend/src/main.js
  - frontend/src/styles/export.css
  - requirements.txt
  - server/main.py
  - server/routes/export.py
findings:
  critical: 3
  warning: 4
  info: 2
  total: 9
status: issues_found
---

# Phase 03: Code Review Report

**Reviewed:** 2026-05-08T00:00:00Z
**Depth:** standard
**Files Reviewed:** 7
**Status:** issues_found

## Summary

The export phase introduces CSV download, ZIP archive (with embedded thumbnails), and frontend scope-toggle wiring. The frontend (`export.js`, `main.js`, `index.html`) is minimal and largely correct. The backend (`server/routes/export.py`) contains the bulk of the new logic and carries the most significant defects.

Three blockers were found: (1) point annotations (which have no `w`/`h` in `coords`) cause an unhandled `KeyError` that crashes both CSV and ZIP exports; (2) annotation titles flow unsanitized into ZIP entry paths, enabling a ZIP-slip path traversal attack; (3) `_build_thumbnail` constructs a `state_dir` path from annotation-controlled `state_id` data without calling `safe_path`, bypassing the only traversal guard. Four warnings cover a tile-stitching pixel-alignment bug, `Content-Disposition` header injection, unhandled `ValueError`/`TypeError` for malformed DZI dimensions, and silent acceptance of invalid `scope` values.

---

## Critical Issues

### CR-01: KeyError crash on point annotations during CSV and ZIP export

**File:** `server/routes/export.py:56-59` and `76-79`

**Issue:** `_merge_linked_pairs` directly indexes `primary["coords"]["w"]` and `primary["coords"]["h"]` (and their `ann` equivalents) for every annotation unconditionally. Point annotations store `coords = {"x": int, "y": int}` with no `w` or `h` key (confirmed by `main.js:165-166` and `main.js:293`). Any series containing at least one point annotation will produce an uncaught `KeyError` at export time, returning a 500 response and aborting the export entirely for all annotation types — including rectangle annotations in the same series.

The same `KeyError` occurs in `_build_thumbnail` at lines 172-173 when called for a point annotation row, though that path is only reached if `_merge_linked_pairs` has already exited the `try` block — which it will not, since it crashes first.

**Fix:**
```python
# In _merge_linked_pairs, replace direct coord access with .get() and default to None:
"width": primary["coords"].get("w"),    # None for point annotations
"height": primary["coords"].get("h"),   # None for point annotations

# In _build_thumbnail, guard at the top:
if coords.get("w") is None or coords.get("h") is None:
    return None  # point annotations have no bounding box — no thumbnail
```

Also update `_build_csv` to emit empty strings for `width`/`height` when they are `None`:
```python
row["width"] if row["width"] is not None else "",
row["height"] if row["height"] is not None else "",
```

---

### CR-02: ZIP-slip path traversal via unsanitized annotation title in ZIP entry name

**File:** `server/routes/export.py:357-358`

**Issue:** The ZIP entry name for thumbnails is built as `f"thumbnails/{fname}.jpg"` where `fname = _thumbnail_filename(row)` returns `row["annotation_id"]`, which is the annotation's title string (e.g. `primary["fields"].get("title", primary["id"])`). Python's `zipfile.ZipFile.writestr` does **not** sanitise entry names — a title containing `../` (e.g. `"../evil"`) produces the entry name `"thumbnails/../evil.jpg"`. When extracted by a vulnerable unzip client (many command-line unzip implementations on Linux, macOS pre-Sonoma, and Windows), this writes a file outside the extraction directory.

Verified: `zipfile.ZipFile.writestr("thumbnails/../evil.csv", ...)` produces that exact name in the archive's central directory.

**Fix:**
```python
import posixpath, os

def _thumbnail_filename(row: dict) -> str:
    raw = row["annotation_id"] if (row["type"] == "LA" and not row["linked_to_id"]) \
          else f"{row['_primary_state_id']}_{row['annotation_id']}"
    # Strip path separators and leading dots to prevent ZIP-slip
    safe = os.path.basename(raw.replace("\\", "/"))
    return safe or row.get("_primary_state_id", "unknown")
```

---

### CR-03: `_build_thumbnail` constructs `state_dir` from annotation-controlled data without `safe_path` validation

**File:** `server/routes/export.py:141`

**Issue:** Inside `_build_thumbnail`, the path is constructed as:
```python
state_dir = image_root / series_id / state_id
```
where `state_id` is `row["_primary_state_id"]`, sourced from `ann["state_id"]` in the annotation JSON file. The export endpoints call `safe_path(settings.image_root, series_id)` to validate the URL-path `series_id`, but `state_id` coming from stored annotation data is never validated. A maliciously crafted `annotations.json` (e.g. manually edited, or injected via the annotation PUT endpoint if that path isn't hardened) with `state_id: "../../other_series"` would cause `_build_thumbnail` to traverse to a sibling directory outside the correct series. While the `except OSError: return None` prevents arbitrary file reads from crashing the server, ET.parse is called on any `.dzi` file found in the traversed directory, which can parse arbitrary XML on the filesystem that the server process has read access to.

**Fix:**
```python
# At the top of _build_thumbnail, validate state_dir is within image_root:
state_dir = image_root / series_id / state_id
try:
    safe_path(image_root, series_id, state_id)
except Exception:
    return None  # path traversal attempt — skip thumbnail silently
```

---

## Warnings

### WR-01: Tile-stitching paste positions are misaligned when DZI `Overlap > 0`

**File:** `server/routes/export.py:228-230`

**Issue:** The canvas paste position for each tile is calculated as:
```python
paste_x = (col - col_start) * tile_size
paste_y = (row - row_start) * tile_size
```
But interior tiles have their leading-edge overlap pixels cropped before pasting (lines 220-226). After cropping, tile `col` contributes `tile_size - overlap` pixels of real image content, not `tile_size`. Using `tile_size` as the paste stride means tiles are placed at pixel-grid positions that are `(col - col_start) * overlap` pixels off from their true image-space position. For `overlap=1` (DZI default) spanning 3 tile columns, the rightmost tile is pasted 2 pixels too far right. This causes the thumbnail content to be shifted relative to the annotation bounding box.

Given the project's constraint that coordinates must be pixel-accurate (CLAUDE.md critical constraint 1), this misalignment is a quality defect even though its visual impact is small for large annotations.

**Fix:**
```python
# Use effective tile size for paste stride:
effective_tile_size = tile_size - overlap  # pixels of real content per interior tile
paste_x = (col - col_start) * effective_tile_size if col > col_start else 0
paste_y = (row - row_start) * effective_tile_size if row > row_start else 0
# Also adjust canvas size:
canvas_w = (col_end - col_start - 1) * effective_tile_size + tile_size  # first tile full-width
canvas_h = (row_end - row_start - 1) * effective_tile_size + tile_size
```

---

### WR-02: `Content-Disposition` header injection via `series_id` containing double-quote

**File:** `server/routes/export.py:307-311` and `364-368`

**Issue:** The download filename is interpolated directly into the `Content-Disposition` header value:
```python
filename = f"{series_id}_{date_str}.csv"
headers={"Content-Disposition": f'attachment; filename="{filename}"'}
```
`series_id` is an HTTP path parameter validated only for directory traversal (via `safe_path`), not for header-special characters. A `series_id` containing a double-quote character (`"`) breaks the quoted-string token and can inject additional header directives. For example `series_id = 'foo"bar'` produces `attachment; filename="foo"bar_2024-01-01.csv"`. While this tool is localhost-only, the correct practice per RFC 6266 is to sanitise the filename or use `filename*=UTF-8''...` encoding.

**Fix:**
```python
import urllib.parse
safe_filename = filename.replace('"', '_').replace('\\', '_')
headers={"Content-Disposition": f'attachment; filename="{safe_filename}"'}
# Or for full RFC 6266 compliance:
encoded = urllib.parse.quote(filename, safe='')
headers={"Content-Disposition": f"attachment; filename*=UTF-8''{encoded}"}
```

---

### WR-03: `ValueError`/`TypeError` from malformed DZI dimensions propagate unhandled from `_build_thumbnail`

**File:** `server/routes/export.py:161-167`

**Issue:** If a DZI file has a missing or non-numeric `Width`/`Height` attribute (e.g. `Width=""` or the `Size` element has no `Width`), `int(size_el.get("Width"))` raises `TypeError` (if `get` returns `None`) or `ValueError` (if the string is non-numeric). Similarly, `math.log2(max(full_w, full_h))` raises `ValueError` if both dimensions are zero. Neither `TypeError` nor `ValueError` is caught by the outer `except OSError` block. These propagate uncaught through the `with zipfile.ZipFile(...)` context manager and out of `export_zip`, resulting in FastAPI returning a 500 response with an internal Python traceback rather than a clean error.

The `series.py` thumbnail endpoint (line 112) correctly wraps this in `try/(TypeError, ValueError)`. `export.py` should follow the same pattern.

**Fix:**
```python
try:
    full_w = int(size_el.get("Width"))
    full_h = int(size_el.get("Height"))
except (TypeError, ValueError) as exc:
    raise HTTPException(status_code=500, detail=f"Invalid DZI dimension values: {exc}") from exc
if full_w <= 0 or full_h <= 0:
    raise HTTPException(status_code=500, detail="DZI dimensions must be positive integers")
```

---

### WR-04: Invalid `scope` query parameter silently treated as `"series"` scope

**File:** `server/routes/export.py:291-304` and `316-332`

**Issue:** The `scope` parameter is accepted as a free-form `str`. Only the value `"state"` is branched on; any other value (including typos like `"state "` or `"all"`) silently returns the full series export — the same as `scope="series"`. This makes the API silent about caller mistakes and could produce unexpectedly large exports if a client intended a state-scoped export.

**Fix:**
```python
if scope not in ("series", "state"):
    raise HTTPException(status_code=400, detail=f"Invalid scope: {scope!r}. Must be 'series' or 'state'.")
```

---

## Info

### IN-01: `_merge_linked_pairs` uses direct `ann["fields"]` key access without `.get()` guard

**File:** `server/routes/export.py:52` and `72`

**Issue:** `primary["fields"].get("title", ...)` etc. assumes `"fields"` is always present in the annotation dict. While the `AnnotationPayload` model enforces `fields` on write, annotations stored in JSON before the schema was introduced (or manually edited) may lack this key, causing `KeyError`. The same issue applies to `ann["coords"]["x"]` / `ann["coords"]["y"]` (lines 56-57 and 76-77) for any annotation with a missing or malformed `coords` dict. These do not crash in current usage (the Pydantic model guarantees the key on all new writes) but are fragile.

**Fix:**
```python
fields = ann.get("fields") or {}
"annotation_id": fields.get("title", ann["id"]),
"tags": "; ".join(fields.get("tags") or []),
"note": fields.get("note", ""),
coords = ann.get("coords") or {}
"x": coords.get("x"),
```

---

### IN-02: `_build_readme` README.txt template strings use plain `{...}` markers inside a non-f-string, which appear literally in output

**File:** `server/routes/export.py:283-284`

**Issue:** Lines 283-284 are plain string literals (no `f` prefix) containing `{title}` and `{state_id}`:
```python
"  Linked pairs: {title}.jpg (one thumbnail covers both states)\n"
"  Independent:  {state_id}_{title}.jpg\n"
```
These are intentionally literal (they document the naming convention), but the inconsistency with the adjacent f-string lines in the same concatenation is visually confusing and invites future developers to accidentally add an `f` prefix, which would then fail with a `NameError` for the undefined names `title` and `state_id`.

**Fix:** Add a comment clarifying intentionality, or use escape-style to make the literalness explicit:
```python
"  Linked pairs: {{title}}.jpg (one thumbnail covers both states)\n"
"  Independent:  {{state_id}}_{{title}}.jpg\n"
```
(Using `{{}}` in an f-string renders as literal braces, making the intent unambiguous if the line is ever changed to an f-string.)

---

_Reviewed: 2026-05-08T00:00:00Z_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_

---
phase: 01-foundation
reviewed: 2026-05-06T00:00:00Z
depth: standard
files_reviewed: 21
files_reviewed_list:
  - config.toml
  - requirements.txt
  - server/__init__.py
  - server/config.py
  - server/main.py
  - server/models.py
  - server/routes/__init__.py
  - server/routes/project.py
  - server/routes/series.py
  - frontend/index.html
  - frontend/src/api/client.js
  - frontend/src/main.js
  - frontend/src/series/browser.js
  - frontend/src/series/filmstrip.js
  - frontend/src/series/reorder.js
  - frontend/src/styles/debug.css
  - frontend/src/styles/filmstrip.css
  - frontend/src/styles/layout.css
  - frontend/src/styles/reorder.css
  - frontend/src/styles/tokens.css
  - frontend/src/viewer/single.js
findings:
  critical: 2
  warning: 5
  info: 3
  total: 10
status: issues_found
---

# Phase 01: Code Review Report

**Reviewed:** 2026-05-06
**Depth:** standard
**Files Reviewed:** 21
**Status:** issues_found

## Summary

Phase 1 delivers a working FastAPI tile server, OSD single viewer, series/state navigation, filmstrip, and state reorder modal. The overall structure is sound and the critical CLAUDE.md constraints (atomic writes, API-before-StaticFiles mount order, no hardcoded IMAGE_ROOT) are respected.

Two blockers were found: a path-traversal bypass in `safe_path()` that allows escape to sibling directories sharing a name prefix with `image_root`, and unguarded `int()` casts on DZI XML attributes that crash the thumbnail endpoint on any malformed tile source. Five warnings cover uncaught exceptions that produce unhelpful 500s, a null-viewer crash path in the frontend, XML parsing without error handling, a modal stacking issue, and a CWD-dependent config path. Three info items cover the `config.toml` placeholder, `tmp` file residue on partial write failure, and `fmt` used without sanitization in a MIME type.

---

## Critical Issues

### CR-01: `safe_path()` allows escape to sibling directories via prefix collision

**File:** `server/routes/series.py:17`

**Issue:** The traversal check uses a bare string `startswith` comparison without a trailing separator. If `image_root` resolves to `/data/images`, a path that resolves to `/data/images-extra/secret` passes the check because `"/data/images-extra/secret".startswith("/data/images")` is `True`. An attacker (or misconfigured client) supplying `series_id = "../images-extra/secret"` would be rejected by `.resolve()` stripping the `..`, but a series_id or state_id whose name deliberately starts with the root's basename suffix (e.g. `images-extra`) causes the resolved path to sit outside the root while still passing the guard.

Concrete reproduction:
```
image_root = /data/images
series_id  = "../images-extra"          # after join+resolve → /data/images-extra
str(target).startswith("/data/images")  # True — check passes
```

**Fix:** Append a `/` to the resolved root string before comparing, or use `Path.is_relative_to()` (Python 3.9+):

```python
def safe_path(root: Path, *parts: str) -> Path:
    resolved_root = root.resolve()
    target = (root / Path(*parts)).resolve()
    if not target.is_relative_to(resolved_root):
        raise HTTPException(status_code=400, detail="Invalid path")
    return target
```

---

### CR-02: Unguarded `int()` casts on DZI XML attributes crash the thumbnail endpoint

**File:** `server/routes/series.py:103-104`

**Issue:** `int(size.get("Width"))` and `int(size.get("Height"))` are called without any exception handling. `size.get("Width")` returns `None` if the attribute is absent, causing `int(None)` to raise `TypeError`. A non-numeric value raises `ValueError`. Both propagate as unhandled exceptions, producing a raw 500 traceback instead of a controlled HTTP error. Any `.dzi` file with a missing or non-numeric dimension attribute (malformed by the HIROX export pipeline, or a partial write) silently kills the thumbnail for that state.

**Fix:**

```python
try:
    width = int(size.get("Width", ""))
    height = int(size.get("Height", ""))
except (TypeError, ValueError):
    raise HTTPException(status_code=500, detail="DZI Width/Height attributes missing or non-numeric")
```

---

## Warnings

### WR-01: `ET.parse()` on DZI file has no error handling — malformed XML raises unhandled exception

**File:** `server/routes/series.py:93`

**Issue:** `ET.parse(dzi_path)` raises `xml.etree.ElementTree.ParseError` if the file is not well-formed XML. This is not caught. Any DZI that was partially written or is corrupt produces an unhandled 500 with a Python traceback rather than a clean HTTP error.

**Fix:**

```python
try:
    tree = ET.parse(dzi_path)
except ET.ParseError as exc:
    raise HTTPException(status_code=500, detail=f"Malformed DZI XML: {exc}")
```

---

### WR-02: `config.toml` is read via a relative path — server must be started from the project root

**File:** `server/config.py:14`

**Issue:** `config_path = Path("config.toml")` is relative to the process working directory at call time. If `uvicorn` is invoked from any directory other than the project root (e.g. `uvicorn server.main:app` from `~/`), `open(config_path)` raises `FileNotFoundError`. The `lru_cache` decorator means this is evaluated exactly once, but that one evaluation must happen with the correct CWD. There is no error message pointing the user to the real problem.

**Fix:** Anchor the path to the file's location:

```python
_PROJECT_ROOT = Path(__file__).resolve().parent.parent
config_path = _PROJECT_ROOT / "config.toml"
```

---

### WR-03: Filmstrip click handler calls `loadState(viewer, …)` without guarding against `viewer` being `null`

**File:** `frontend/src/main.js:36`

**Issue:** `viewer` is module-level and initialised to `null`. It is assigned inside `init()` by `createViewer(…)`. If `window.OpenSeadragon` is undefined (the vendor script failed to load), `createViewer` throws and `viewer` remains `null`. The filmstrip click callback at line 36 calls `loadState(viewer, state.dzi_url)` unconditionally. `loadState` calls `viewer.open(…)`, so a null `viewer` produces an uncaught `TypeError` at the point the user first clicks a filmstrip item — far removed from the original load failure.

The guard on line 42 (`if (firstState && viewer)`) correctly protects the auto-load path but is absent from the filmstrip callback.

**Fix:**

```js
renderFilmstrip(seriesId, states, activeId, (state) => {
    if (!viewer) return;   // guard against failed OSD init
    loadState(viewer, state.dzi_url);
    setActiveState(state.id);
    updateActiveItem(state.id);
});
```

---

### WR-04: `openReorderModal` does not prevent stacking — calling it twice opens two modals

**File:** `frontend/src/series/reorder.js:116`

**Issue:** Each call to `openReorderModal` appends a new scrim and panel to `document.body` without checking whether one already exists. Rapid double-clicks on the "Reorder States" button (or programmatic calls) stack modals. The second modal's `escHandler` is registered on `document`, and since each `close()` only removes its own scrim/panel, the first modal's orphaned `escHandler` remains until the page is refreshed (event listener leak).

**Fix:** Guard at entry and/or disable the button while the modal is open:

```js
export function openReorderModal(seriesId, states) {
    if (document.querySelector(".reorder-scrim")) return; // already open
    // ... rest of function
}
```

---

### WR-05: `list_series` and `list_states` have no error handling around `iterdir()` — filesystem errors become raw 500s

**File:** `server/routes/series.py:27` and `server/routes/series.py:52`

**Issue:** `image_root.iterdir()` and `series_dir.iterdir()` are called without `try/except`. A `PermissionError` on any subdirectory (possible when the image archive is on network storage or a read-restricted mount) raises an unhandled exception, returning a raw 500 with a Python traceback. This is a quality issue for a shared research tool where multiple researchers may have different filesystem permissions.

**Fix:**

```python
try:
    entries = sorted(image_root.iterdir())
except OSError as e:
    raise HTTPException(status_code=500, detail=f"Cannot read image root: {e}")
for d in entries:
    ...
```

---

## Info

### IN-01: `config.toml` ships with a placeholder `image_root` that causes server startup to fail

**File:** `config.toml:1`

**Issue:** `image_root = "/path/to/hirox/images"` is a placeholder. The lifespan startup check in `main.py` raises `RuntimeError` if this path does not exist, which is intentional. However, there is no `config.toml.example` or equivalent, so first-time setup requires reading CLAUDE.md to understand what to do. The path `/path/to/hirox/images` clearly does not exist, which is fine for dev, but a `config.toml.example` alongside a gitignored `config.toml` would be the conventional pattern.

**Fix:** Add a `config.toml.example` with commented fields, and add `config.toml` to `.gitignore` to prevent accidental commits of real paths.

---

### IN-02: `.tmp` file left on disk if `os.replace()` fails after a successful `write_text()`

**File:** `server/routes/project.py:31-32`

**Issue:** If `tmp.write_text(…)` succeeds but `os.replace(tmp, target)` then fails (e.g. cross-device rename, out-of-space condition), the `.tmp` file is left on disk. On the next successful write it will be overwritten, so this is self-healing. However on a full disk the orphaned `.tmp` file provides no indication of what happened. This is low severity for a local research tool.

**Fix:** Add cleanup in the `except` block:

```python
except OSError as e:
    tmp.unlink(missing_ok=True)
    raise HTTPException(status_code=500, detail=f"Failed to write project.json: {e}")
```

---

### IN-03: `fmt` from DZI `Format` attribute used directly in `media_type` without sanitization

**File:** `server/routes/series.py:106` and `server/routes/series.py:122`

**Issue:** `fmt = root_elem.get("Format", "jpg")` is used verbatim in `media_type=f"image/{fmt}"`. The attribute value comes from a DZI file on disk within the validated `image_root`, so it is not attacker-controlled in any meaningful sense for a localhost tool. However, a DZI with `Format="jpeg; charset=utf-8"` or similar would produce a malformed `Content-Type` header. A one-line allowlist guards against this.

**Fix:**

```python
ALLOWED_FORMATS = {"jpg", "jpeg", "png", "tiff", "webp"}
fmt = root_elem.get("Format", "jpg").lower()
if fmt not in ALLOWED_FORMATS:
    raise HTTPException(status_code=500, detail=f"Unsupported DZI format: {fmt!r}")
```

---

_Reviewed: 2026-05-06_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_

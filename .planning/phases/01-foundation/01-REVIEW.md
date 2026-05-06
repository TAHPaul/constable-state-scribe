---
phase: 01-foundation
reviewed: 2026-05-06T00:00:00Z
depth: standard
files_reviewed: 25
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
  critical: 4
  warning: 8
  info: 5
  total: 17
status: issues_found
---

# Phase 01: Code Review Report

**Reviewed:** 2026-05-06
**Depth:** standard
**Files Reviewed:** 25
**Status:** issues_found

## Summary

Phase 1 delivers a working FastAPI tile server, OSD single viewer, series/state navigation, filmstrip, and state reorder modal. The overall structure is sound and the critical CLAUDE.md constraints (atomic writes, API-before-StaticFiles mount order, no hardcoded IMAGE_ROOT) are respected.

The original review found two blockers and five warnings in the server and initial frontend. Plan 06 gap-closure changes (filmstrip in-place refresh after reorder, viewport save/restore on state switch, reset button) introduce two new blockers and three new warnings in the four revised frontend files.

The most urgent new blocker is in `reorder.js`: `onReorderSave` fires unconditionally even when the server-side save fails, so the filmstrip can reflect an order that was never persisted. The second new blocker is in `single.js`: a `restoreViewport` handler is registered on every `loadState()` call but is never cleaned up when the tile load fails, causing stale saved coordinates from a prior failed load to silently corrupt the viewport on the next successful open.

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

### CR-03: `onReorderSave` fires unconditionally after a failed save — filmstrip reflects an unpersisted order (Updated after Plan 06 gap closure)

**File:** `frontend/src/series/reorder.js:103-110`

**Issue:** In `buildReorderList`, the `drop` event handler calls `await saveOrder(...)` then immediately calls `onReorderSave(newOrder)`. However, `saveOrder` catches its own error and always returns `undefined` — it never re-throws. As a result `onReorderSave` is invoked even when the PUT to the server failed. `main.js`'s callback then calls `getStates()` to re-fetch, which returns the server's unchanged order. The filmstrip is re-rendered from the server's (old) order, which silently discards the reorder the researcher just performed with no indication that the save failed.

The combination is: save silently fails, callback fires, `getStates()` returns the pre-reorder order, filmstrip is reset to the old order. From the researcher's perspective the drag happened but the result vanished.

```js
// drop handler — current code
await saveOrder(seriesId, newOrder);       // catches its own errors, always returns
if (typeof onReorderSave === "function") { // fires even after a failed save
    onReorderSave(newOrder);
}
```

**Fix:** Propagate the save result so the callback only fires on success. The simplest approach is to return a boolean from `saveOrder` and gate the callback on it:

```js
async function saveOrder(seriesId, newOrder) {
    try {
        const current = await getProjectJson();
        current.series_order = current.series_order || {};
        current.series_order[seriesId] = newOrder;
        await putProjectJson(current);
        return true;
    } catch (err) {
        console.error("[reorder] Failed to save state order:", err);
        return false;
    }
}

// In drop handler:
const saved = await saveOrder(seriesId, newOrder);
if (saved && typeof onReorderSave === "function") {
    onReorderSave(newOrder);
}
```

---

### CR-04: `restoreViewport` handler leaks on failed tile load — next successful open restores stale coordinates (Updated after Plan 06 gap closure)

**File:** `frontend/src/viewer/single.js:129-138`

**Issue:** `loadState()` registers a named `restoreViewport` handler via `viewer.addHandler("open", restoreViewport)` before calling `viewer.open(dziUrl)`. The handler removes itself with `viewer.removeHandler("open", restoreViewport)` only when `"open"` fires (successful load). If `dziUrl` fails to load, OSD fires `"open-failed"` instead of `"open"`, so `restoreViewport` is never removed. Each subsequent call to `loadState()` registers a new handler, stacking them. On the next successful open, all accumulated handlers fire in registration order, the last one winning — silently overriding the viewport position that was saved for the current call with coordinates saved from earlier failed loads.

Concrete scenario:
1. Researcher opens state A at zoom 5x, pans to detail. `loadState(viewer, stateB_url)` — saves zoom 5x, registers handler H1. Network times out, `open-failed` fires, H1 stays.
2. `loadState(viewer, stateC_url)` — saves zoom 1x (fit), registers H2. Load succeeds, `open` fires. Both H1 and H2 fire. H1 restores zoom 5x (stale). H2 restores zoom 1x. Final result depends on insertion order but both fire, wasting a viewport jump.
3. If H1 fires last, zoom 5x from state A is incorrectly applied to state C.

**Fix:** Remove the handler in the `"open-failed"` path as well:

```js
export function loadState(viewer, dziUrl) {
    let savedCenter = null;
    let savedZoom = null;

    if (viewer.world.getItemCount() > 0) {
        try {
            savedCenter = viewer.viewport.getCenter(true);
            savedZoom = viewer.viewport.getZoom(true);
        } catch (_) {
            savedCenter = null;
            savedZoom = null;
        }
    }

    function restoreViewport() {
        viewer.removeHandler("open", restoreViewport);
        viewer.removeHandler("open-failed", cleanupOnFail);
        if (savedCenter !== null && savedZoom !== null) {
            viewer.viewport.zoomTo(savedZoom, null, true);
            viewer.viewport.panTo(savedCenter, true);
        }
    }

    function cleanupOnFail() {
        viewer.removeHandler("open", restoreViewport);
        viewer.removeHandler("open-failed", cleanupOnFail);
    }

    viewer.addHandler("open", restoreViewport);
    viewer.addHandler("open-failed", cleanupOnFail);
    viewer.open(dziUrl);
}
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

**File:** `frontend/src/main.js:35`

**Issue:** `viewer` is module-level and initialised to `null`. It is assigned inside `init()` by `createViewer(…)`. If `window.OpenSeadragon` is undefined (the vendor script failed to load), `createViewer` throws and `viewer` remains `null`. The filmstrip click callback calls `loadState(viewer, state.dzi_url)` unconditionally. `loadState` calls `viewer.open(…)`, so a null `viewer` produces an uncaught `TypeError` at the point the user first clicks a filmstrip item — far removed from the original load failure.

The guard on line 41 (`if (firstState && viewer)`) correctly protects the auto-load path but is absent from the filmstrip callback.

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

**File:** `frontend/src/series/reorder.js:123`

**Issue:** Each call to `openReorderModal` appends a new scrim and panel to `document.body` without checking whether one already exists. Rapid double-clicks on the "Reorder States" button (or programmatic calls) stack modals. The second modal's `escHandler` is registered on `document`, and since each `close()` only removes its own scrim/panel, the first modal's orphaned `escHandler` remains until the page is refreshed (event listener leak).

The `draggedItem` module-level variable (line 9) is shared across all open modal instances, meaning concurrent drags in stacked modals would corrupt each other's drag state.

**Fix:** Guard at entry and/or disable the button while the modal is open:

```js
export function openReorderModal(seriesId, states, onReorderSave) {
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

### WR-06: `onReorderSave` callback re-renders filmstrip with `activeId` hardcoded to the first state in the new order — current researcher view is silently reset (Updated after Plan 06 gap closure)

**File:** `frontend/src/main.js:95`

**Issue:** Inside the `onReorderSave` callback, `renderFilmstrip` is called with `activeId = refreshed[0] ? refreshed[0].id : null`. This unconditionally marks the first state in the refreshed order as active, regardless of which state the researcher was actually viewing when they triggered the reorder. If the researcher had state 5 selected and reordered, after the filmstrip re-render the active highlight jumps back to state 1 (the new first item). The OSD viewer continues to show state 5's tiles — creating a mismatch between the highlighted filmstrip item and the displayed image.

`currentStates` is updated at line 94, but the currently active state ID is not tracked in module scope and is therefore unavailable when the filmstrip needs to be re-rendered.

**Fix:** Track the active state ID in module scope alongside `currentStates`:

```js
// Module-level state
let viewer = null;
let currentStates = [];
let currentSeriesId = null;
let currentStateId = null;   // ADD THIS

// In filmstrip callbacks:
renderFilmstrip(seriesId, states, currentStateId, (state) => {
    currentStateId = state.id;   // UPDATE on click
    loadState(viewer, state.dzi_url);
    setActiveState(state.id);
    updateActiveItem(state.id);
});

// In onReorderSave callback:
const activeId = currentStateId ?? (refreshed[0] ? refreshed[0].id : null);
renderFilmstrip(currentSeriesId, refreshed, activeId, (state) => {
    currentStateId = state.id;
    // ...
});
```

---

### WR-07: Inner filmstrip callback in `onReorderSave` is missing the null-viewer guard (Updated after Plan 06 gap closure)

**File:** `frontend/src/main.js:96-100`

**Issue:** The filmstrip callback re-registered inside the `onReorderSave` block (lines 96–100) calls `loadState(viewer, state.dzi_url)` without a null check on `viewer`. WR-03 identified the same problem in the outer `renderFilmstrip` callback at line 35. The fix applied to the outer callback (if applied) was not replicated here, so the new code path has the same vulnerability: if `viewer` is null due to a failed OSD init, clicking a filmstrip item after a reorder throws `TypeError`.

**Fix:**

```js
renderFilmstrip(currentSeriesId, refreshed, activeId, (state) => {
    if (!viewer) return;   // guard — same as outer filmstrip callback
    loadState(viewer, state.dzi_url);
    setActiveState(state.id);
    updateActiveItem(state.id);
});
```

---

### WR-08: `resetViewport` export is unguarded — called with null viewer throws `TypeError` (Updated after Plan 06 gap closure)

**File:** `frontend/src/viewer/single.js:143-145`

**Issue:** `resetViewport(viewer)` calls `viewer.viewport.goHome(true)` with no null check on `viewer`. `main.js` guards the button wire-up at line 110 with `if (resetBtn && viewer)`, which protects the click handler registered at init time. However, the export itself is an unguarded one-liner. If a future caller (Phase 2 comparison mode, test code) invokes `resetViewport(null)` or `resetViewport(undefined)`, a `TypeError` is thrown. Defensive programming at the export boundary is appropriate for a shared utility.

**Fix:**

```js
export function resetViewport(viewer) {
    if (!viewer) return;
    viewer.viewport.goHome(true);
}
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

### IN-04: `reset-btn` styles are fully inline — bypasses CSS token system (Updated after Plan 06 gap closure)

**File:** `frontend/index.html:31`

**Issue:** The `reset-btn` button carries a long inline `style` attribute (`position:absolute;top:8px;right:8px;z-index:10;padding:4px 10px;background:rgba(30,30,30,0.85);color:#e8e0d0;border:1px solid #555;border-radius:3px;cursor:pointer;font-size:0.75rem;`). Hardcoded colour values (`rgba(30,30,30,0.85)`, `#e8e0d0`, `#555`) bypass the design token system established in `tokens.css`. This makes future theme changes (dark/light mode toggle, accessibility contrast pass) require touching raw HTML rather than CSS. All other buttons in the project (`#reorder-btn`, `.reorder-close`) use CSS rules that reference tokens.

**Fix:** Move styles to `layout.css` (or a new `viewer.css`) and use token variables:

```css
#reset-btn {
    position: absolute;
    top: var(--space-sm);
    right: var(--space-sm);
    z-index: 10;
    padding: 4px 10px;
    background: rgba(30, 30, 30, 0.85); /* semi-transparent overlay — intentional */
    color: var(--color-text-primary);
    border: 1px solid var(--color-border);
    border-radius: 3px;
    cursor: pointer;
    font-size: 0.75rem;
}
```

---

### IN-05: Coordinate validation test point at (1000, 1000) is outside image bounds for small images (Updated after Plan 06 gap closure)

**File:** `frontend/src/viewer/single.js:29`

**Issue:** `runCoordinateValidation` uses `new OpenSeadragon.Point(1000, 1000)` as a fixed test point in image pixel space. If the loaded image is smaller than 1000×1000 px (possible with thumbnails or test fixtures), OSD's coordinate math clamps the point to the image boundary, and the round-trip still passes — but the test is validating clamped coordinates rather than a genuine interior point. The validation gives a false-positive PASS while doing nothing to detect drift in the actual working area of the image. This is a correctness issue for the validation mechanism, not for production annotation storage.

**Fix:** Derive the test point from the image's actual dimensions after open:

```js
const tiledImage = viewer.world.getItemAt(0);
const imgSize = tiledImage.getContentSize();
const testPx = new OpenSeadragon.Point(
    Math.floor(imgSize.x / 2),
    Math.floor(imgSize.y / 2)
);
```

---

_Reviewed: 2026-05-06_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_

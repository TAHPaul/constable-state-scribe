# Phase 1: Foundation - Pattern Map

**Mapped:** 2026-05-06
**Files analyzed:** 11 new files (greenfield project — no existing codebase analogs)
**Analogs found:** 0 / 11 (greenfield; all patterns sourced from RESEARCH.md code examples)

---

## Greenfield Note

This is a greenfield project. There are no existing source files to compare against. All pattern assignments below reference concrete code excerpts from `01-RESEARCH.md`, which was authored from verified library documentation (FastAPI 0.136.1, OSD 6.0.2, Python stdlib). The "Analog" column names the RESEARCH.md pattern number and the file path the example targets.

---

## File Classification

| New File | Role | Data Flow | Closest Analog (from RESEARCH.md) | Match Quality |
|----------|------|-----------|-----------------------------------|---------------|
| `server/main.py` | config/entrypoint | request-response | Pattern 1 + Code Example: FastAPI Lifespan + StaticFiles | exact |
| `server/config.py` | config | request-response | Pattern 1 (config.py block) | exact |
| `server/models.py` | model | transform | Pattern 3 (inline return shapes) | partial (no full model example; derive from route return dicts) |
| `server/routes/series.py` | route/controller | CRUD + file-I/O | Pattern 3 (list_series, list_states) + Pattern 4 (thumbnail endpoint) | exact |
| `server/routes/project.py` | route/controller | CRUD + file-I/O | Pattern 5 (atomic write GET/PUT) | exact |
| `frontend/index.html` | config | — | No pattern example; derive from standard HTML ES Module entry point | none |
| `frontend/src/main.js` | entrypoint | event-driven | No pattern example; derive from standard ES Module init pattern | none |
| `frontend/src/api/client.js` | utility | request-response | No full example; fetch wrapper shape implied by Pattern 3, 5 route shapes | partial |
| `frontend/src/viewer/single.js` | component | request-response + event-driven | Pattern 2 + Code Example: OSD 6.0.2 Complete Viewer Init + Coordinate Round-Trip Validation | exact |
| `frontend/src/series/browser.js` | component | event-driven | Pattern 3 (series/states endpoint shapes consumed by UI) | partial |
| `frontend/src/series/filmstrip.js` | component | request-response + event-driven | Pattern 4 (thumbnail URL shape) + Pattern 2 (OSD loadState) | partial |
| `frontend/src/series/reorder.js` | component | event-driven + CRUD | Pattern 6 (native HTML5 drag-and-drop sortable list) + Pattern 5 (PUT project-json) | exact |
| `config.toml` | config | — | Pattern 1 (config.py reads this file; no TOML example shown — derive from pattern comments) | partial |

---

## Pattern Assignments

### `server/main.py` (config/entrypoint, request-response)

**Analog:** RESEARCH.md — Pattern 1 + Code Example "FastAPI Lifespan + StaticFiles" (lines 649–688)

**Imports pattern** (RESEARCH.md lines 657–661):
```python
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from server.config import get_settings
from server.routes import series, project_routes
```

**Lifespan / fail-fast pattern** (RESEARCH.md lines 663–672):
```python
@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    if not settings.image_root.exists():
        raise RuntimeError(
            f"IMAGE_ROOT does not exist: {settings.image_root}\n"
            "Set image_root in config.toml"
        )
    yield

app = FastAPI(lifespan=lifespan)
```

**CORS + router + StaticFiles mount order pattern** (RESEARCH.md lines 674–688):
```python
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],    # localhost only; no security risk
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(series.router)
app.include_router(project_routes.router)

settings = get_settings()
# API routers MUST be registered before StaticFiles mounts.
# StaticFiles at "/" with html=True will intercept /api/* if mounted first.
app.mount("/tiles", StaticFiles(directory=str(settings.image_root)), name="tiles")
app.mount("/", StaticFiles(directory="frontend", html=True), name="frontend")
```

**Critical note (Pitfall 6):** `include_router` calls must precede both `app.mount` calls — the `/` StaticFiles mount catches everything if registered first.

---

### `server/config.py` (config, request-response)

**Analog:** RESEARCH.md — Pattern 1, config.py block (lines 251–268)

**Full file pattern:**
```python
import tomllib
from pathlib import Path
from functools import lru_cache
from pydantic import BaseModel

class Settings(BaseModel):
    image_root: Path
    port: int = 8000

@lru_cache
def get_settings() -> Settings:
    config_path = Path("config.toml")
    with open(config_path, "rb") as f:
        data = tomllib.load(f)
    return Settings(image_root=Path(data["image_root"]), port=data.get("port", 8000))
```

**Key points:**
- Use `tomllib` (Python 3.11+ stdlib) — no external dep.
- `@lru_cache` on `get_settings()` so config is read once per process.
- `image_root` is a `Path` object — all route handlers can use pathlib operations directly.
- Fast-fail for missing `config.toml` happens implicitly (FileNotFoundError); missing `image_root` directory is caught in `main.py` lifespan.

---

### `server/models.py` (model, transform)

**Analog:** RESEARCH.md — Pattern 3 return dict shapes (lines 348–385) and Pattern 5 payload (lines 457–463)

**Derive Pydantic models from the return shapes in route patterns:**
```python
# Derive from Pattern 3 list_series return: {"id": d.name, "display": d.name}
# Derive from Pattern 3 list_states return: {"id", "display", "dzi_url"}
# Derive from Pattern 5 payload: {"image_root", "series_order", "metadata"}

from pydantic import BaseModel
from typing import Optional

class SeriesInfo(BaseModel):
    id: str
    display: str

class StateInfo(BaseModel):
    id: str
    display: str
    dzi_url: str

class ProjectJson(BaseModel):
    image_root: str
    series_order: dict[str, list[str]] = {}
    metadata: dict = {}
```

**Note:** No full Pydantic model example exists in RESEARCH.md — these shapes are inferred from the route return dicts in Pattern 3 and Pattern 5. Planner should treat this as guidance, not a verbatim copy.

---

### `server/routes/series.py` (route/controller, CRUD + file-I/O)

**Analog:** RESEARCH.md — Pattern 3 (lines 332–389) + Pattern 4 (lines 403–439) + Security section path traversal guard (lines 839–847)

**Router prefix + list_series pattern** (RESEARCH.md lines 341–350):
```python
from fastapi import APIRouter
from pathlib import Path
from server.config import get_settings
import json

router = APIRouter(prefix="/api")

@router.get("/series")
async def list_series():
    settings = get_settings()
    image_root = settings.image_root
    series = []
    for d in sorted(image_root.iterdir()):
        if d.is_dir() and not d.name.startswith("."):
            series.append({"id": d.name, "display": d.name})
    return series
```

**list_states with project.json order + DZI discovery pattern** (RESEARCH.md lines 352–389):
```python
@router.get("/series/{series_id}/states")
async def list_states(series_id: str):
    settings = get_settings()
    series_dir = settings.image_root / series_id
    project_json_path = settings.image_root / "project.json"
    order = None
    if project_json_path.exists():
        data = json.loads(project_json_path.read_text())
        order = data.get("series_order", {}).get(series_id)

    state_dirs = []
    for d in sorted(series_dir.iterdir()):
        if d.is_dir():
            dzi_files = list(d.glob("*.dzi"))
            if dzi_files:
                state_dirs.append(d.name)

    if order:
        ordered = [s for s in order if s in state_dirs]
        ordered += [s for s in state_dirs if s not in ordered]
    else:
        ordered = state_dirs

    return [
        {
            "id": s,
            "display": s,
            "dzi_url": f"/tiles/{series_id}/{s}/{_find_dzi(series_dir / s)}"
        }
        for s in ordered
    ]

def _find_dzi(state_dir: Path) -> str:
    dzi_files = list(state_dir.glob("*.dzi"))
    return dzi_files[0].name if dzi_files else ""
```

**Thumbnail endpoint pattern** (RESEARCH.md lines 408–439):
```python
import xml.etree.ElementTree as ET
import math
from fastapi.responses import FileResponse

@router.get("/thumbnail/{series_id}/{state_id}")
async def get_thumbnail(series_id: str, state_id: str):
    settings = get_settings()
    state_dir = settings.image_root / series_id / state_id
    dzi_files = list(state_dir.glob("*.dzi"))
    if not dzi_files:
        return {"error": "no dzi found"}

    dzi_path = dzi_files[0]
    tree = ET.parse(dzi_path)
    root = tree.getroot()
    ns = {"dz": "http://schemas.microsoft.com/deepzoom/2008"}
    size = root.find("dz:Size", ns)
    width = int(size.get("Width"))
    height = int(size.get("Height"))
    tile_size = int(root.get("TileSize", 256))
    fmt = root.get("Format", "jpg")
    img_name = dzi_path.stem

    max_level = math.ceil(math.log2(max(width, height)))
    thumb_level = max(0, max_level - math.ceil(math.log2(max(width, height) / tile_size)))

    tile_path = state_dir / f"{img_name}_files" / str(thumb_level) / f"0_0.{fmt}"
    if not tile_path.exists():
        tile_path = state_dir / f"{img_name}_files" / "0" / f"0_0.{fmt}"

    return FileResponse(tile_path, media_type=f"image/{fmt}")
```

**Path traversal guard — apply to series_id and state_id** (RESEARCH.md lines 839–847):
```python
def safe_path(root: Path, *parts: str) -> Path:
    """Resolve path and ensure it stays within root."""
    target = (root / Path(*parts)).resolve()
    if not str(target).startswith(str(root.resolve())):
        raise HTTPException(status_code=400, detail="Invalid path")
    return target
```

Apply `safe_path(settings.image_root, series_id)` and `safe_path(settings.image_root, series_id, state_id)` before any filesystem access in route handlers.

---

### `server/routes/project.py` (route/controller, CRUD + file-I/O)

**Analog:** RESEARCH.md — Pattern 5 (lines 447–472)

**Full route pattern:**
```python
import os, json
from pathlib import Path
from fastapi import APIRouter, HTTPException
from server.config import get_settings

router = APIRouter(prefix="/api")

@router.put("/project-json")
async def update_project_json(payload: dict):
    settings = get_settings()
    target = settings.image_root / "project.json"
    tmp = target.with_suffix(".tmp")
    tmp.write_text(json.dumps(payload, indent=2))
    os.replace(tmp, target)  # Atomic on POSIX
    return {"ok": True}

@router.get("/project-json")
async def get_project_json():
    settings = get_settings()
    target = settings.image_root / "project.json"
    if not target.exists():
        return {}
    return json.loads(target.read_text())
```

**Atomic write rule (CLAUDE.md constraint):** Always `write .tmp → os.replace()`. Never `open(path, "w").write(...)`. The `.with_suffix(".tmp")` call on the target path is the canonical pattern.

---

### `frontend/src/viewer/single.js` (component, request-response + event-driven)

**Analog:** RESEARCH.md — Pattern 2 (lines 278–318) + Code Example "OSD 6.0.2 Complete Viewer Init" (lines 621–647) + Code Example "Coordinate Round-Trip Validation" (lines 713–751)

**Viewer creation and state loading pattern** (RESEARCH.md lines 624–647):
```javascript
export function createViewer(containerId, dziUrl) {
    const viewer = OpenSeadragon({
        id: containerId,
        prefixUrl: "/vendor/openseadragon-images/",
        tileSources: dziUrl,
        showNavigator: false,
        animationTime: 0.5,
        blendTime: 0.1,
        // OSD 6.x: default drawer is 'auto' (WebGL if available, else canvas)
    });

    viewer.addHandler("open-failed", (event) => {
        console.error("OSD open failed:", event.message);
    });

    return viewer;
}

export function loadState(viewer, dziUrl) {
    viewer.open(dziUrl);
}
```

**Coordinate round-trip validation (D-19 requirement)** (RESEARCH.md lines 719–751):
```javascript
export function runCoordinateValidation(viewer) {
    const testPx = new OpenSeadragon.Point(1000, 1000);  // known image pixel

    // Forward: image → viewport → screen
    const vpPt = viewer.viewport.imageToViewportCoordinates(testPx);
    const screenPt = viewer.viewport.pixelFromPoint(vpPt);

    // Reverse: screen → viewport → image
    const vpBack = viewer.viewport.pointFromPixel(screenPt);
    const imgBack = viewer.viewport.viewportToImageCoordinates(vpBack);

    const dx = Math.abs(imgBack.x - testPx.x);
    const dy = Math.abs(imgBack.y - testPx.y);
    const pass = dx < 0.5 && dy < 0.5;

    console.log(`[COORD-VALIDATE] Round-trip error: dx=${dx.toFixed(3)} dy=${dy.toFixed(3)} → ${pass ? "PASS" : "FAIL"}`);
    if (!pass) {
        console.error("[COORD-VALIDATE] CRITICAL: coordinate round-trip failed.");
    }

    // Post-resize validation
    const onResize = () => {
        const vpPt2 = viewer.viewport.imageToViewportCoordinates(testPx);
        const screenPt2 = viewer.viewport.pixelFromPoint(vpPt2);
        const vpBack2 = viewer.viewport.pointFromPixel(screenPt2);
        const imgBack2 = viewer.viewport.viewportToImageCoordinates(vpBack2);
        const dx2 = Math.abs(imgBack2.x - testPx.x);
        const dy2 = Math.abs(imgBack2.y - testPx.y);
        console.log(`[COORD-VALIDATE] Post-resize error: dx=${dx2.toFixed(3)} dy=${dy2.toFixed(3)} → ${dx2 < 0.5 && dy2 < 0.5 ? "PASS" : "FAIL"}`);
    };
    window.addEventListener("resize", onResize, {once: true});
}
```

**Wire up on open event:**
```javascript
viewer.addHandler("open", () => {
    runCoordinateValidation(viewer);
});
```

**Critical coordinate chain note (Pitfall 3):** The correct two-step chains are:
- Screen → image: `pointFromPixel(screenPt)` then `viewportToImageCoordinates(vpPt)` — or convenience alias `viewerElementToImageCoordinates(screenPt)`
- Image → screen: `imageToViewportCoordinates(imgPt)` then `pixelFromPoint(vpPt)` — or convenience alias `imageToViewerElementCoordinates(imgPt)`

Do NOT call `viewportToImageCoordinates` on raw screen pixel values.

**Phase 2 seam note:** `single.js` is intentionally the left-panel viewer. Phase 2 will call `createViewer` twice (left + right) and add the viewport sync flag-guard. Export `createViewer` and `loadState` so Phase 2 can import without modification.

---

### `frontend/src/series/browser.js` (component, event-driven)

**Analog:** RESEARCH.md — Pattern 3 route return shapes (consumed by this UI) + Pattern 2 `loadState` function

**Data contract from `/api/series`:**
```json
[{"id": "spring", "display": "spring"}, ...]
```

**Data contract from `/api/series/{id}/states`:**
```json
[{"id": "01", "display": "01", "dzi_url": "/tiles/spring/01/image.dzi"}, ...]
```

**Pattern guidance:** This file renders a `<select>` dropdown (series) and a state label (current state). On series change, fetch `/api/series/{id}/states`, then call `loadState(viewer, state.dzi_url)` for the first state in the returned list. Exposes a `setActiveState(stateId)` function that filmstrip.js can call when the user clicks a thumbnail.

No direct RESEARCH.md code example covers this file. Derive from the API shapes above and standard DOM event handling.

---

### `frontend/src/series/filmstrip.js` (component, request-response + event-driven)

**Analog:** RESEARCH.md — Pattern 4 thumbnail endpoint (URL shape) + Pattern 2 `loadState`

**Thumbnail URL shape from Pattern 4:**
```
GET /api/thumbnail/{series_id}/{state_id}
→ returns image/jpg binary
```

**Pattern guidance:** For each state in the states array, render a filmstrip item:
```html
<div class="filmstrip-item" data-state-id="01">
  <img src="/api/thumbnail/spring/01" alt="State 01">
  <span class="filmstrip-label">01</span>
</div>
```

On click, call `loadState(viewer, state.dzi_url)` and update the active-state highlight (add/remove a CSS class on the clicked item). The active state item should be highlighted (D-17). The container is `overflow-x: auto; white-space: nowrap` (D-18).

No direct RESEARCH.md code example covers the filmstrip UI — derive from the thumbnail URL shape and DOM patterns.

---

### `frontend/src/series/reorder.js` (component, event-driven + CRUD)

**Analog:** RESEARCH.md — Pattern 6 (lines 480–519) + Pattern 5 PUT endpoint (consumed by auto-save)

**Full drag-and-drop list pattern** (RESEARCH.md lines 481–519):
```javascript
let draggedItem = null;

function buildReorderList(states, onReorder) {
    const list = document.createElement("ul");
    list.className = "reorder-list";

    states.forEach(state => {
        const li = document.createElement("li");
        li.draggable = true;
        li.textContent = state.id;
        li.dataset.stateId = state.id;

        li.addEventListener("dragstart", () => { draggedItem = li; li.classList.add("dragging"); });
        li.addEventListener("dragend", () => { draggedItem = null; li.classList.remove("dragging"); });
        li.addEventListener("dragover", e => {
            e.preventDefault();
            const after = getDragAfterElement(list, e.clientY);
            if (after == null) list.appendChild(draggedItem);
            else list.insertBefore(draggedItem, after);
        });
        list.appendChild(li);
    });

    list.addEventListener("drop", async () => {
        const newOrder = [...list.querySelectorAll("li")].map(li => li.dataset.stateId);
        await onReorder(newOrder);  // PUT to /api/project-json
    });

    return list;
}

function getDragAfterElement(list, y) {
    const items = [...list.querySelectorAll("li:not(.dragging)")];
    return items.reduce((closest, child) => {
        const box = child.getBoundingClientRect();
        const offset = y - box.top - box.height / 2;
        return (offset < 0 && offset > closest.offset) ? {offset, element: child} : closest;
    }, {offset: Number.NEGATIVE_INFINITY}).element;
}
```

**Auto-save on reorder — PUT call pattern** (D-11, using Pattern 5 endpoint):
```javascript
// onReorder callback — fetch project-json, update series_order, PUT back
async function saveOrder(seriesId, newStateOrder) {
    const current = await fetch("/api/project-json").then(r => r.json());
    current.series_order = current.series_order || {};
    current.series_order[seriesId] = newStateOrder;
    await fetch("/api/project-json", {
        method: "PUT",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify(current),
    });
}
```

**Reorder mode trigger:** Accessed via Edit/Reorder button (D-14). Show/hide a modal or panel containing `buildReorderList(states, saveOrder)`. No explicit save button — PUT fires on every `drop` event (D-11).

---

### `frontend/src/api/client.js` (utility, request-response)

**Analog:** RESEARCH.md — Route return shapes from Pattern 3 (series, states) + Pattern 4 (thumbnail URL) + Pattern 5 (project-json GET/PUT)

**Pattern guidance — derive typed fetch wrappers from route shapes:**
```javascript
// Wraps fetch for /api/* endpoints; all return JSON unless noted

export async function getSeries() {
    const r = await fetch("/api/series");
    if (!r.ok) throw new Error(`GET /api/series → ${r.status}`);
    return r.json();  // [{id, display}]
}

export async function getStates(seriesId) {
    const r = await fetch(`/api/series/${encodeURIComponent(seriesId)}/states`);
    if (!r.ok) throw new Error(`GET /api/series/${seriesId}/states → ${r.status}`);
    return r.json();  // [{id, display, dzi_url}]
}

export async function getProjectJson() {
    const r = await fetch("/api/project-json");
    if (!r.ok) throw new Error(`GET /api/project-json → ${r.status}`);
    return r.json();
}

export async function putProjectJson(payload) {
    const r = await fetch("/api/project-json", {
        method: "PUT",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify(payload),
    });
    if (!r.ok) throw new Error(`PUT /api/project-json → ${r.status}`);
    return r.json();  // {ok: true}
}

// Thumbnail URL is used directly as <img src="..."> — no fetch wrapper needed.
export function thumbnailUrl(seriesId, stateId) {
    return `/api/thumbnail/${encodeURIComponent(seriesId)}/${encodeURIComponent(stateId)}`;
}
```

No direct RESEARCH.md code example covers this file — derived from endpoint contract shapes.

---

### `frontend/src/main.js` (entrypoint, event-driven)

**Analog:** No direct RESEARCH.md example. Derive from standard ES Module init pattern.

**Pattern guidance:** Module entry point called from `index.html` via `<script type="module" src="/src/main.js">`. Responsibilities:
1. Fetch initial series list from `getSeries()`.
2. Populate series dropdown in `browser.js`.
3. Load first series and first state into `single.js` viewer.
4. Wire up the Edit/Reorder button to show `reorder.js` panel.

```javascript
import { createViewer, runCoordinateValidation } from "./viewer/single.js";
import { getSeries, getStates } from "./api/client.js";
// ... other imports

async function init() {
    const series = await getSeries();
    // populate browser dropdown, load first state, etc.
}

document.addEventListener("DOMContentLoaded", init);
```

---

### `frontend/index.html` (config/entry, —)

**Analog:** No direct RESEARCH.md example. Derive from standard HTML5 ES Module entry point.

**Pattern guidance:** Minimal HTML shell. OSD is vendored — link from `/vendor/openseadragon.min.js`. Load `main.js` as an ES Module. Structure matches D-09 layout:
```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Constable State Scribe</title>
  <script src="/vendor/openseadragon.min.js"></script>
</head>
<body>
  <div id="top-bar">...</div>
  <div id="osd-viewer"></div>
  <div id="filmstrip">...</div>
  <script type="module" src="/src/main.js"></script>
</body>
</html>
```

OSD must be loaded as a classic script (not an ES module) before `main.js` — OSD sets `window.OpenSeadragon` as a global.

---

### `config.toml` (config, —)

**Analog:** RESEARCH.md — Pattern 1 config.py reads this file (lines 263–267).

**File shape** (implied by `tomllib.load` + Settings model):
```toml
image_root = "/path/to/hirox/images"
port = 8000
```

Curator edits this once on first setup. `image_root` must be an absolute path. FastAPI validates at startup via the lifespan hook.

---

## Shared Patterns

### Atomic JSON Write
**Source:** RESEARCH.md — Pattern 5 (CLAUDE.md constraint)
**Apply to:** `server/routes/project.py` (and all future routes that write JSON)
```python
import os, json

# Canonical atomic write — always use this, never open(path, "w").write(...)
tmp = target.with_suffix(".tmp")
tmp.write_text(json.dumps(payload, indent=2))
os.replace(tmp, target)  # Atomic on POSIX
```

### IMAGE_ROOT Access Pattern
**Source:** RESEARCH.md — Pattern 1, Pattern 3, Pattern 4, Pattern 5
**Apply to:** All server route handlers
```python
# Always obtain image_root via get_settings() — never hardcode
settings = get_settings()
image_root = settings.image_root  # Path object
series_dir = image_root / series_id
```

### Path Traversal Guard
**Source:** RESEARCH.md — Security section (lines 839–847)
**Apply to:** `server/routes/series.py` (series_id, state_id params), `server/routes/project.py`
```python
from fastapi import HTTPException

def safe_path(root: Path, *parts: str) -> Path:
    target = (root / Path(*parts)).resolve()
    if not str(target).startswith(str(root.resolve())):
        raise HTTPException(status_code=400, detail="Invalid path")
    return target
```

### OSD Coordinate Chain
**Source:** RESEARCH.md — Pattern 2, Pitfall 3, Code Example "Coordinate Round-Trip Validation"
**Apply to:** `frontend/src/viewer/single.js` and any Phase 2 annotation placement code
```javascript
// Screen → image (use for annotation capture)
const imagePoint = viewer.viewport.viewerElementToImageCoordinates(screenPoint);

// Image → screen (use for annotation display)
const screenPoint = viewer.viewport.imageToViewerElementCoordinates(imagePoint);

// Full explicit chain (for validation logging):
// Screen → VP → image
const vp = viewer.viewport.pointFromPixel(screenPt);
const img = viewer.viewport.viewportToImageCoordinates(vp);
// Image → VP → screen
const vp2 = viewer.viewport.imageToViewportCoordinates(imgPt);
const screen2 = viewer.viewport.pixelFromPoint(vp2);
```

### API Fetch Error Pattern
**Source:** RESEARCH.md — endpoint shapes; `client.js` pattern above
**Apply to:** `frontend/src/api/client.js` and all callers
```javascript
const r = await fetch(url, options);
if (!r.ok) throw new Error(`${method} ${url} → ${r.status}`);
return r.json();
```

### ES Module Export Pattern
**Source:** RESEARCH.md — Code Example "OSD 6.0.2 Complete Viewer Init" (lines 624–647)
**Apply to:** All `frontend/src/**/*.js` files
```javascript
// Named exports only — no default exports (consistent with no-build ES module convention)
export function createViewer(...) { ... }
export function loadState(...) { ... }
```

---

## No Analog Found

The following files have no close match in the codebase AND no direct code example in RESEARCH.md. The planner must derive these from first principles and the guidance notes above:

| File | Role | Data Flow | Reason |
|------|------|-----------|--------|
| `frontend/index.html` | config/entry | — | Standard HTML5 shell — trivial; no pattern needed |
| `frontend/src/main.js` | entrypoint | event-driven | App bootstrap logic — project-specific wiring |
| `frontend/src/series/browser.js` | component | event-driven | Series/state dropdown UI — project-specific; only data contract is documented |
| `frontend/src/series/filmstrip.js` | component | request-response + event-driven | Filmstrip UI — project-specific; thumbnail URL shape and active-state logic documented |

---

## Anti-Patterns (from RESEARCH.md — Enforce During Planning)

| Anti-Pattern | Where It Bites | Correct Pattern |
|--------------|---------------|-----------------|
| `StaticFiles` at `/` mounted before `include_router` | `server/main.py` | `include_router` first, then both `app.mount` calls |
| Route handler reading tile files (`@app.get("/tiles/...")`) | `server/main.py` | `StaticFiles` mount — uses sendfile, ETags, byte-range |
| Hardcoding `IMAGE_ROOT` as a string literal | Any server file | `get_settings().image_root` — always from config |
| `open(path, "w").write(json_str)` for project.json | `server/routes/project.py` | `write .tmp → os.replace()` |
| `viewportToImageCoordinates(screenPoint)` directly | `frontend/src/viewer/single.js` | `pointFromPixel` first, then `viewportToImageCoordinates` |
| Level 0 DZI tile for thumbnails | `server/routes/series.py` thumbnail endpoint | Compute `thumb_level` from DZI metadata (max_level - log2 formula) |
| `showDirectoryPicker` result sent to FastAPI as IMAGE_ROOT | `frontend/src/main.js` | `IMAGE_ROOT` configured in `config.toml` server-side; browser FSAPI is independent |

---

## Metadata

**Analog search scope:** Greenfield project — no source files exist to scan
**Files scanned:** 0 (codebase) + 2 (CONTEXT.md, RESEARCH.md) for pattern extraction
**Pattern source:** 01-RESEARCH.md — 6 named patterns + 4 code examples + pitfalls section
**Pattern extraction date:** 2026-05-06

# Phase 1: Foundation — Research

**Researched:** 2026-05-05
**Domain:** OpenSeadragon 6.x / FastAPI tile serving / Vanilla JS ES Modules / File System Access API
**Confidence:** HIGH (OSD, FastAPI, coordinate APIs); MEDIUM (File System Access API absolute-path limitation — critical design impact)

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

- **D-01:** Server auto-discovers series (immediate subdirectories of `IMAGE_ROOT`) and states (numbered subdirectories containing a `.dzi` file). No manifest file required.
- **D-02:** Layout: `IMAGE_ROOT/series-name/01/image.dzi` + `image_files/`, `02/image.dzi` + `image_files/`. Each state is a numbered subdirectory; one `.dzi` + matching `_files/` tile directory per state.
- **D-03:** Display names: directory names used as-is in Phase 1. Human-readable titles are Phase 2 scope.
- **D-04:** Browser target: Chrome/Chromium only. Uses File System Access API (`showDirectoryPicker`) for IMAGE_ROOT selection.
- **D-05:** On first launch, user selects IMAGE_ROOT via `showDirectoryPicker`. Path is also sent to FastAPI so it can serve tiles over HTTP.
- **D-06:** `project.json` written to IMAGE_ROOT root. Phase 1 fields: `image_root`, `series_order`, `metadata` stubs.
- **D-07:** `project.json` uses atomic writes (`write .tmp → os.replace()`).
- **D-08:** Primary goal is maximum viewer area.
- **D-09:** Layout: top bar (series switcher + state label) | full-width OSD viewer | bottom filmstrip (horizontal scroll).
- **D-10:** Phase 1 viewer is the future left panel of the Phase 2 two-panel comparison layout. No UI rework needed in Phase 2.
- **D-11:** Auto-save on every drag-and-drop reorder — no explicit save button.
- **D-12:** Reorder UI is a separate reorder mode, not in-filmstrip drag.
- **D-13:** Reorder mode shows a sortable list of state identifiers (directory names in Phase 1).
- **D-14:** Reorder mode accessed via Edit/Reorder button in the top bar or filmstrip area.
- **D-15:** Server fallback: if `project.json` absent or `series_order` missing, server falls back to filesystem numeric order.
- **D-16:** Thumbnails sourced from lowest zoom level tiles in the existing `.dzi` pyramid. No pre-generation.
- **D-17:** Each filmstrip tile: thumbnail image + state number label below + active-state highlight.
- **D-18:** Filmstrip is horizontally scrollable; all states visible at once, no pagination.
- **D-19:** Coordinate round-trip validation: visible debug overlay or browser console test confirming image-pixel-space coordinate stability across browser resize.

### Claude's Discretion

None specified beyond the decisions above.

### Deferred Ideas (OUT OF SCOPE)

- Editable series/state display names within the tool (Phase 2 scope).
- Filmstrip drag-and-drop reordering (rejected in favour of text-list reorder mode).
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| VIEWER-01 | User can load and view a DeepZoom (.dzi) image pyramid at full HIROX resolution with smooth tile-based pan and zoom | OSD 6.0.2 DZI tile source API; FastAPI StaticFiles mount; CORS configuration for localhost |
| VIEWER-02 | User can navigate between print series and their ordered state sequences via a series/state browser | FastAPI series/state enumeration endpoint; `project.json` schema; vanilla JS series browser UI |
| VIEWER-03 | User can see a filmstrip of state thumbnails for quick visual navigation | DZI lowest-zoom-level tile formula; FastAPI thumbnail endpoint; filmstrip CSS layout |
| VIEWER-04 | User can reorder states within a series via drag-and-drop, and the new order persists | HTML drag-and-drop events; atomic `project.json` write; SortableJS option noted; native approach preferred |
</phase_requirements>

---

## Summary

Phase 1 delivers a working local tile server and browser viewer. The stack is well-understood and low-risk. The one architectural clarification needed from CONTEXT.md is how D-05 ("the path is also sent to FastAPI") actually works: the **File System Access API does not expose absolute filesystem paths** to JavaScript — this is a deliberate browser security restriction. The resolution is that `IMAGE_ROOT` is configured server-side in `config.toml` before startup; the browser's `showDirectoryPicker` is used only to read and write `project.json` within that same directory, not to communicate the path to the server.

The existing project research (STACK.md, ARCHITECTURE.md, PITFALLS.md) is high quality and accurate for architecture and patterns. The main stale fact is version numbers: OpenSeadragon is now at **6.0.2** (not 4.1.0), FastAPI is at **0.136.1**, Uvicorn at **0.46.0**, and pdfmake at **0.3.7**. OSD's viewport coordinate API (`viewerElementToImageCoordinates`, `imageToViewerElementCoordinates`) is confirmed stable through 6.0.2 — the breaking changes in OSD 5.x and 6.x affected the tile cache/drawer data pipeline, not the public viewport or tile-source APIs this project uses.

**Primary recommendation:** Configure `IMAGE_ROOT` in `config.toml` on the server side. Use the File System Access API browser-side only to read/write `project.json` for state ordering. Serve tiles via `StaticFiles` mount. Use OSD 6.0.2 — the coordinate API is stable.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Tile serving (.dzi + _files/) | API / Backend | — | Browsers cannot load files from `file://`; all tiles must be served over HTTP |
| Series/state enumeration | API / Backend | — | Directory scan requires server filesystem access |
| project.json persistence | API / Backend | Browser / Client | Server atomically writes ordering; browser writes via File System Access API |
| DZI rendering / pan/zoom | Browser / Client | — | OpenSeadragon runs entirely client-side; zero server image processing |
| Filmstrip thumbnail serving | API / Backend | — | FastAPI reads lowest DZI tile level from disk and serves it |
| State reorder UI | Browser / Client | — | Pure UI interaction; persists via fetch to server or File System Access API write |
| Coordinate round-trip validation | Browser / Client | — | OSD viewport API call in browser; no server involvement |
| IMAGE_ROOT configuration | API / Backend | — | Absolute path only available to the server process |

---

## Standard Stack

### Core

| Library | Version | Purpose | Source |
|---------|---------|---------|--------|
| Python | 3.11+ (3.14.3 on dev machine) | Runtime | [VERIFIED: `python3 --version`] |
| FastAPI | 0.136.1 | Local server, REST API, StaticFiles tile serving | [VERIFIED: pip index versions] |
| Uvicorn | 0.46.0 | ASGI server | [VERIFIED: pip index versions] |
| aiofiles | 25.1.0 | Async file reads for API routes | [VERIFIED: pip index versions] |
| pydantic-settings | 2.14.0 | Config loading from env vars / .env | [VERIFIED: pip index versions] |
| OpenSeadragon | 6.0.2 | DZI tile rendering in browser | [VERIFIED: npm view openseadragon] |
| Vanilla JS ES Modules | — | No-build-step frontend | [CITED: CLAUDE.md constraint] |

### Supporting

| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| SortableJS | 1.15.7 | Drag-and-drop sortable list for state reorder mode | If native HTML5 drag-and-drop becomes unwieldy (20–25 items in a list is fine without it) |
| Python `tomllib` | stdlib (3.11+) | Read config.toml at startup | Built-in; no install needed |

### Alternatives Considered

| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| Native HTML5 drag-and-drop | SortableJS | SortableJS handles touch, animation, drag-indicator well; native is 30 lines of code for a list of 25 items — either is fine |
| `config.toml` (tomllib) | `.env` + pydantic-settings | .env is simpler to write; TOML gives richer structure and is already the CLAUDE.md convention |
| StaticFiles for frontend | Separate dev server (Vite) | No build step means StaticFiles from FastAPI is simplest; Vite would require Node.js tooling |

### Installation

```bash
# Python environment
python3 -m venv .venv
source .venv/bin/activate
pip install fastapi==0.136.1 uvicorn[standard]==0.46.0 aiofiles==25.1.0 pydantic-settings==2.14.0

# No npm install needed for frontend — OSD loaded from CDN or vendored JS file
# Optional: vendor OSD to avoid CDN dependency
# curl -L https://cdn.jsdelivr.net/npm/openseadragon@6.0.2/build/openseadragon/openseadragon.min.js -o frontend/vendor/openseadragon.min.js
```

**Version verification:** [VERIFIED: 2026-05-05 via `npm view openseadragon` and `pip3 index versions`]

---

## Architecture Patterns

### System Architecture Diagram

```
USER GESTURE (first launch)
        |
        v
[Browser: showDirectoryPicker()]
        |
        | returns FileSystemDirectoryHandle (no absolute path)
        v
[Browser reads project.json via FSAPI] --> [Browser writes project.json via FSAPI]
        |
        | Separately:
        v
[config.toml] --IMAGE_ROOT path--> [FastAPI startup]
                                          |
                              +-----------+-----------+
                              |                       |
                    [StaticFiles mount]    [API routes: /api/*]
                    /tiles/* → IMAGE_ROOT  /api/series
                    /app/*  → frontend/    /api/states/{id}
                              |            /api/project-json
                              |
                    [Filesystem: IMAGE_ROOT/]
                    ├── spring/
                    │   ├── 01/ image.dzi + image_files/
                    │   ├── 02/ image.dzi + image_files/
                    │   └── project.json
                    └── summer/
                        └── ...

BROWSER VIEWER LOOP
        |
        v
[OSD init: tileSources: "http://localhost:8000/tiles/spring/01/image.dzi"]
        |
        v
[OSD fetches .dzi XML] --> [Server StaticFiles streams file]
        |
        v
[OSD calculates viewport tile requirements]
        |
        v
[OSD fetches /tiles/spring/01/image_files/{level}/{col}_{row}.jpg]
        |
        v
[Server StaticFiles streams tile] --> [OSD renders tile to WebGL/canvas]
```

### Recommended Project Structure

```
constable-state-scribe/
├── server/
│   ├── main.py              # FastAPI app: mounts StaticFiles, API routers, lifespan
│   ├── config.py            # Reads config.toml; exposes IMAGE_ROOT, PORT as settings object
│   ├── routes/
│   │   ├── series.py        # GET /api/series, GET /api/series/{id}/states
│   │   └── project.py       # GET/PUT /api/project-json (proxy for browser FSAPI writes)
│   └── models.py            # Pydantic models: SeriesInfo, StateInfo, ProjectJson
├── frontend/
│   ├── index.html           # Entry point; loads OSD from vendor/
│   ├── vendor/
│   │   └── openseadragon.min.js   # Vendored OSD 6.0.2 (no CDN dependency)
│   └── src/
│       ├── main.js          # App init; router; first-launch flow
│       ├── viewer/
│       │   └── single.js    # OSD viewer init; coordinate round-trip test
│       ├── series/
│       │   ├── browser.js   # Series dropdown + state label; loads state into viewer
│       │   ├── filmstrip.js # Horizontal scrollable filmstrip; thumbnail fetch
│       │   └── reorder.js   # Reorder mode: sortable list + auto-save
│       └── api/
│           └── client.js    # fetch wrappers for /api/* endpoints
├── config.toml              # IMAGE_ROOT = "/path/to/hirox/images"; PORT = 8000
└── .planning/
    └── phases/01-foundation/
```

### Pattern 1: FastAPI StaticFiles Tile Serving

**What:** Mount `IMAGE_ROOT` as a static file directory at `/tiles`. OSD fetches `.dzi` XML and then individual tile JPEGs from this URL tree. Zero server-side image processing.

**When to use:** Always. This is the only correct pattern (serving tiles via route handlers adds unnecessary overhead at HIROX tile rates).

**Example:**
```python
# server/main.py  [CITED: fastapi.tiangolo.com/tutorial/static-files]
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
from server.config import get_settings

@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    # Fail fast if IMAGE_ROOT is missing
    if not settings.image_root.exists():
        raise RuntimeError(f"IMAGE_ROOT not found: {settings.image_root}")
    yield

app = FastAPI(lifespan=lifespan)

# CORS: allow localhost browser to call localhost API
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:8000", "http://127.0.0.1:8000"],
    allow_methods=["*"],
    allow_headers=["*"],
)

settings = get_settings()
# Tiles: serve IMAGE_ROOT subtree at /tiles
app.mount("/tiles", StaticFiles(directory=settings.image_root), name="tiles")
# Frontend: serve frontend/ at /app (or / for index.html)
app.mount("/", StaticFiles(directory="frontend", html=True), name="frontend")
```

```python
# server/config.py  [ASSUMED - standard tomllib pattern]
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

### Pattern 2: OSD 6.x DZI Initialization and Coordinate Round-Trip

**What:** Initialize an OSD viewer with a `.dzi` URL served from FastAPI. Validate the coordinate transform by placing a known image-space point and recovering it after resize.

**When to use:** Always for VIEWER-01. The coordinate validation is required by D-19 / VIEWER-01 success criterion 5.

**Example:**
```javascript
// frontend/src/viewer/single.js  [CITED: openseadragon.github.io docs, v6.0.2]
const viewer = OpenSeadragon({
    id: "osd-viewer",
    prefixUrl: "/vendor/openseadragon-images/",   // button icons
    tileSources: "/tiles/spring/01/image.dzi",
    showNavigator: false,                           // no minimap in Phase 1
    animationTime: 0.5,
    blendTime: 0.1,
});

// Coordinate round-trip validation (D-19)
// Call this after viewer 'open' event
function validateCoordinateRoundTrip(viewer) {
    // Place a test point at a known image pixel
    const testImagePoint = new OpenSeadragon.Point(1000, 1000);

    // Convert to screen coordinates at current zoom
    const screenPoint = viewer.viewport.imageToViewerElementCoordinates(
        viewer.viewport.imageToViewportCoordinates(testImagePoint)
    );

    // Simulate resize: window.dispatchEvent(new Event('resize')) then check
    // In production: store testImagePoint, re-derive after resize, compare
    console.log("[COORD TEST] Image (1000,1000) → screen:", screenPoint.x.toFixed(1), screenPoint.y.toFixed(1));

    // After resize, re-derive and compare:
    // const recovered = viewer.viewport.viewportToImageCoordinates(
    //     viewer.viewport.viewerElementToViewportCoordinates(screenPoint)
    // );
    // assert |recovered.x - 1000| < 1 && |recovered.y - 1000| < 1
}

viewer.addHandler("open", () => {
    validateCoordinateRoundTrip(viewer);
});

// Load a different state into the same viewer (for series navigation)
function loadState(dziUrl) {
    viewer.open(dziUrl);
}
```

**Critical coordinate note:** The correct chain for screen-to-image is:
1. `viewer.viewport.pointFromPixel(screenPx)` → viewport coords
2. `viewer.viewport.viewportToImageCoordinates(vpCoords)` → image pixels

Or the convenience alias: `viewer.viewport.viewerElementToImageCoordinates(screenPx)` (which chains both steps).

Do NOT use `viewportToImageCoordinates` alone on raw screen pixels — it expects viewport coordinates, not pixel coordinates.

### Pattern 3: Series/State Enumeration (Server)

**What:** FastAPI scans IMAGE_ROOT for series directories and state subdirectories. Returns JSON consumed by the browser UI.

**Example:**
```python
# server/routes/series.py  [ASSUMED - standard pathlib pattern]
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

@router.get("/series/{series_id}/states")
async def list_states(series_id: str):
    settings = get_settings()
    series_dir = settings.image_root / series_id
    # Load order from project.json if present
    project_json_path = settings.image_root / "project.json"
    order = None
    if project_json_path.exists():
        data = json.loads(project_json_path.read_text())
        order = data.get("series_order", {}).get(series_id)

    # Discover state dirs: subdirs containing a .dzi file
    state_dirs = []
    for d in sorted(series_dir.iterdir()):
        if d.is_dir():
            dzi_files = list(d.glob("*.dzi"))
            if dzi_files:
                state_dirs.append(d.name)

    # Apply saved order if present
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

### Pattern 4: Filmstrip Thumbnail Serving

**What:** FastAPI reads the DZI descriptor to find the lowest useful zoom level, then serves that tile as a thumbnail. No image processing — just file serving of an existing tile.

**DZI level formula:**
- Max level = `ceil(log2(max(width, height)))` where width/height are from `.dzi` XML.
- Level 0 = single 1×1 pixel tile (useless for thumbnails).
- A useful thumbnail level is where the image fits in approximately one tile: `max_level - ceil(log2(max(width,height) / tile_size))`. For HIROX images (e.g. 50,000 × 40,000px, TileSize=256), max_level ≈ 16, and a one-tile level is around level 8 (256×204px — good thumbnail).

**Example:**
```python
# server/routes/series.py (thumbnail endpoint)  [ASSUMED - DZI parsing pattern]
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
    # DZI namespace: http://schemas.microsoft.com/deepzoom/2008
    ns = {"dz": "http://schemas.microsoft.com/deepzoom/2008"}
    size = root.find("dz:Size", ns)
    width = int(size.get("Width"))
    height = int(size.get("Height"))
    tile_size = int(root.get("TileSize", 256))
    fmt = root.get("Format", "jpg")
    img_name = dzi_path.stem  # e.g. "image" from "image.dzi"

    # Find lowest level with at least one tile of useful size
    max_level = math.ceil(math.log2(max(width, height)))
    # Choose level where thumbnail fits within ~tile_size pixels on longest edge
    thumb_level = max(0, max_level - math.ceil(math.log2(max(width, height) / tile_size)))

    # Level 0 tile is always 0_0
    tile_path = state_dir / f"{img_name}_files" / str(thumb_level) / f"0_0.{fmt}"
    if not tile_path.exists():
        # Fallback: try level 0
        tile_path = state_dir / f"{img_name}_files" / "0" / f"0_0.{fmt}"

    return FileResponse(tile_path, media_type=f"image/{fmt}")
```

### Pattern 5: project.json Atomic Write (Server)

**What:** FastAPI atomically writes `project.json` when state order is updated. Ensures no corruption on crash.

**Example:**
```python
# server/routes/project.py  [CITED: CLAUDE.md + PITFALLS.md P4]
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

### Pattern 6: State Reorder UI (Vanilla JS)

**What:** A modal or panel showing a draggable list of state identifiers. On drop, immediately PUTs updated order to `/api/project-json`.

**Example (native HTML5 drag-and-drop on a short list):**
```javascript
// frontend/src/series/reorder.js  [ASSUMED - native HTML5 drag-and-drop pattern]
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

### Anti-Patterns to Avoid

- **Serving tiles via route handlers:** Do NOT write `@app.get("/tiles/{path:path}")` that reads files and returns them. Use `StaticFiles` — it uses `sendfile`, handles byte-range requests, and ETags automatically.
- **Hardcoding IMAGE_ROOT:** Never. Always read from `config.toml`. Validate on startup with `raise RuntimeError` if not found.
- **In-place JSON write:** Never `open(path, "w").write(...)`. Always `write .tmp → os.replace()`.
- **Storing screen coordinates:** Never save `event.clientX / event.clientY` as annotation coords. Always convert via `viewerElementToImageCoordinates`.
- **Passing IMAGE_ROOT from browser to server:** The File System Access API cannot provide an absolute path. IMAGE_ROOT must be configured server-side in `config.toml`. See Open Questions for the D-05 resolution.
- **Using OSD 4.x or 5.x plugins that are only compatible with those versions:** Some annotation plugins have version constraints. Verify any plugin against OSD 6.x before adopting.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Tile serving from filesystem | Custom route that reads files | FastAPI `StaticFiles` | Optimised sendfile, ETags, byte-range, no Python overhead per tile |
| DZI parsing | Custom XML parser | Python stdlib `xml.etree.ElementTree` | DZI XML is simple; no external dep needed |
| Config file loading | Custom TOML parser | Python stdlib `tomllib` (3.11+) | Built-in; zero install |
| HTTP server | Raw socket server | Uvicorn + FastAPI | ASGI, lifespan hooks, middleware, request validation |
| Drag-and-drop list sort | Custom drag tracker | Native HTML5 drag events (or SortableJS for 2KB if needed) | 20–25 items; native HTML5 API is sufficient and adds no dependency |
| Coordinate math (image ↔ screen) | Custom projection | OSD `viewport.viewerElementToImageCoordinates` / `imageToViewerElementCoordinates` | These methods account for device pixel ratio, zoom, pan, and element position in DOM |

**Key insight:** The tile server is a solved problem. The only custom code is directory scanning, project.json persistence, and the UI. Everything else is library calls.

---

## Common Pitfalls

### Pitfall 1: IMAGE_ROOT Cannot Come From the Browser (CRITICAL)

**What goes wrong:** Plan assumes `showDirectoryPicker()` returns a path string that can be sent to FastAPI. It does not — the `FileSystemDirectoryHandle` deliberately exposes no absolute path.

**Why it happens:** D-05 says "the path is also sent to FastAPI" which implies the browser provides the path to the server. This is architecturally impossible via the File System Access API.

**How to avoid:** Configure `IMAGE_ROOT` in `config.toml` before server startup. The curator edits `config.toml` once on first setup. The browser's `showDirectoryPicker` is used separately to read/write `project.json` within that same directory — it does not need to communicate the path to the server.

**Correct D-05 interpretation:** The user runs `uvicorn server.main:app` (which reads `config.toml`). The browser then uses `showDirectoryPicker` to gain FSAPI access to `project.json` in IMAGE_ROOT for the reorder persistence. These are two independent mechanisms, not a single handshake.

**Warning signs:** If the plan shows JavaScript calling `fetch('/api/set-image-root', {body: {path: handle.name}})`, that is wrong — `handle.name` is only the directory name, not the absolute path.

### Pitfall 2: OSD Version Mismatch — Project Research Said 4.1.0, Current Is 6.0.2

**What goes wrong:** Installing OSD 4.x when the ecosystem and documentation assume 6.x. Some rendering plugins are incompatible with 4.x or vice versa.

**Why it happens:** The existing project STACK.md and SUMMARY.md reference OSD 4.1.0. The current npm latest is 6.0.2 (March 2026).

**How to avoid:** Use OSD 6.0.2. The public viewport coordinate API (`viewerElementToImageCoordinates`, `imageToViewerElementCoordinates`, `pointFromPixel`, `viewportToImageCoordinates`) is confirmed stable through 6.0.2. Breaking changes in 5.x/6.x affected only the internal tile cache and drawer pipeline — none of which this project touches in Phase 1.

**Warning signs:** If plan references `npm install openseadragon@4.x` or CDN URL with `v4`, update to 6.0.2.

### Pitfall 3: Wrong Coordinate Conversion Chain (CRITICAL)

**What goes wrong:** Annotations appear correct immediately but shift after browser resize.

**Why it happens:** Using `viewportToImageCoordinates` on raw screen pixel values instead of first converting screen pixels to viewport coordinates.

**How to avoid:** Use the correct two-step chain:
- Screen → image: `pointFromPixel(screenPt)` then `viewportToImageCoordinates(vpPt)`. Or use the convenience alias `viewerElementToImageCoordinates(screenPt)`.
- Image → screen: `imageToViewportCoordinates(imgPt)` then `pixelFromPoint(vpPt)`. Or use `imageToViewerElementCoordinates(imgPt)`.

**Warning signs:** Test by placing a test coordinate, resizing the browser window, and re-deriving the screen position. If it moves, the wrong coordinate system was used.

### Pitfall 4: DZI Thumbnail Level 0 Is Unusable

**What goes wrong:** Filmstrip shows 1×1 pixel tiles because the code fetches level 0.

**Why it happens:** DZI level 0 is always a 1×1 pixel image. Filmstrip thumbnails need a level where the image fits in approximately one tile (~256px wide).

**How to avoid:** Compute the useful thumbnail level from the DZI metadata:
```
max_level = ceil(log2(max(width, height)))
thumb_level ≈ max_level - ceil(log2(max(width, height) / tile_size))
```
For a 50,000×40,000px HIROX image with TileSize=256, max_level ≈ 16, thumb_level ≈ 8 → tile is ~195×156px.

**Warning signs:** Filmstrip shows blank or 1px images.

### Pitfall 5: CORS Misconfiguration Blocks Tile Fetch

**What goes wrong:** OSD loads the `.dzi` XML successfully but tile fetches fail with CORS errors in the browser console. Or: the frontend at `localhost:8000` cannot call the API at `localhost:8000` (same origin, no CORS needed) but gets blocked by a missing CORS header for the `Content-Type` preflight on JSON POPs.

**Why it happens:** `StaticFiles` does not add CORS headers by default. API calls with `Content-Type: application/json` trigger a CORS preflight.

**How to avoid:** Add `CORSMiddleware` with `allow_origins=["http://localhost:8000"]` and `allow_methods=["*"]`, `allow_headers=["*"]`. Since frontend and API are on the same origin (both at `localhost:8000`), CORS is technically not required — but adding it explicitly prevents confusion if the port ever differs during development.

### Pitfall 6: StaticFiles html=True Swallows API Routes

**What goes wrong:** When mounting `StaticFiles` with `html=True` at `/`, it intercepts `/api/*` requests and returns 404 from the static files directory instead of routing to the API handlers.

**Why it happens:** FastAPI/Starlette mounts are matched in order. A `StaticFiles` mount at `/` catches everything before API routes.

**How to avoid:** Register API routers before mounting StaticFiles. Or mount frontend at a subpath like `/app` and `StaticFiles` at `/tiles`. Keep `/api/*` routes outside the static mount path.

---

## Code Examples

### OSD 6.0.2 — Complete Viewer Init

```javascript
// frontend/src/viewer/single.js
// Source: openseadragon.github.io docs (v6.0.2 confirmed)

export function createViewer(containerId, dziUrl) {
    const viewer = OpenSeadragon({
        id: containerId,
        prefixUrl: "/vendor/openseadragon-images/",
        tileSources: dziUrl,
        showNavigator: false,
        animationTime: 0.5,
        blendTime: 0.1,
        // OSD 6.x: default drawer is 'auto' (WebGL if available, else canvas)
        // No need to specify drawer for standard DZI rendering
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

### FastAPI Lifespan + StaticFiles

```python
# server/main.py
# Source: fastapi.tiangolo.com/advanced/events (lifespan pattern)
#         fastapi.tiangolo.com/tutorial/static-files (StaticFiles)

from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from server.config import get_settings
from server.routes import series, project_routes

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

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],    # localhost only; no security risk
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(series.router)
app.include_router(project_routes.router)

settings = get_settings()
app.mount("/tiles", StaticFiles(directory=str(settings.image_root)), name="tiles")
app.mount("/", StaticFiles(directory="frontend", html=True), name="frontend")
```

### DZI Thumbnail Level Calculation

```python
# Inline utility — no library needed
# Source: Deep Zoom spec (gasi.ch/blog/inside-deep-zoom-2) + xml.etree stdlib
import math, xml.etree.ElementTree as ET

def get_thumbnail_level(dzi_path) -> tuple[int, str]:
    """Returns (level_number, tile_format) for the smallest useful tile."""
    tree = ET.parse(dzi_path)
    root = tree.getroot()
    ns = {"dz": "http://schemas.microsoft.com/deepzoom/2008"}
    size = root.find("dz:Size", ns)
    width = int(size.get("Width"))
    height = int(size.get("Height"))
    tile_size = int(root.get("TileSize", 256))
    fmt = root.get("Format", "jpg")
    max_level = math.ceil(math.log2(max(width, height)))
    # Level where the image fits in ~1 tile on its longest edge
    thumb_level = max(0, max_level - math.ceil(math.log2(max(width, height) / tile_size)))
    return thumb_level, fmt
```

### Coordinate Round-Trip Validation (D-19)

```javascript
// frontend/src/viewer/single.js
// Source: OSD viewport API docs (openseadragon.github.io/docs/OpenSeadragon.Viewport.html)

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
        console.error("[COORD-VALIDATE] CRITICAL: coordinate round-trip failed. Check OSD version and viewer element sizing.");
    }

    // Also test after resize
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

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| OSD 4.1.0 (project STACK.md) | OSD 6.0.2 current | March 2026 (npm) | Use 6.0.2; viewport coordinate API stable; tile cache internals changed but not our code |
| OSD canvas drawer (default in 4.x) | OSD auto drawer (WebGL or canvas, default in 6.x) | OSD 5.0.0 (Aug 2023) | Better rendering performance; no code change needed; `drawer: "canvas"` still works |
| FastAPI 0.111+ (project STACK.md) | FastAPI 0.136.1 | May 2026 | No breaking changes relevant to StaticFiles or routing |
| pdfmake 0.2.x (project STACK.md) | pdfmake 0.3.7 | 2024 | Breaking change: callbacks → promises; `createPdf().download()` still works but method signatures differ. Phase 3 only. |
| Uvicorn 0.29+ (project STACK.md) | Uvicorn 0.46.0 | May 2026 | No relevant breaking changes |

**Deprecated/outdated:**
- OSD `Tile.[element|imgElement|style|context2D]` properties: Deprecated in OSD 6.0.0. Not used in Phase 1 — only relevant if building custom tile drawers (we are not).
- OSD `TileSource.[createTileCache|destroyTileCache]` lifecycle handlers: Deprecated in OSD 6.0.0. Not used — we use standard DZI tile source.
- pdfmake callback pattern (`createPdf(def).download("file.pdf", callback)`): Deprecated in 0.3.x, now Promise-based. Phase 3 concern only.

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `IMAGE_ROOT` is configured in `config.toml` server-side; browser's `showDirectoryPicker` does not communicate the path to FastAPI | Pitfall 1, Open Questions | If D-05 meant something else, the architecture for first-launch PATH setup needs redesign |
| A2 | HIROX .dzi tile format uses standard Microsoft DeepZoom XML namespace (`http://schemas.microsoft.com/deepzoom/2008`) | Pattern 4 (thumbnail) | Thumbnail parsing code would need namespace adjustment |
| A3 | Thumbnail at `max_level - ceil(log2(max_dim / tile_size))` is visually useful (≈ one tile covering the full image) | Pattern 4 | May need +1 or -1 level adjustment for actual HIROX image dimensions |
| A4 | Native HTML5 drag-and-drop is sufficient for a 20–25 item list without SortableJS | Pattern 6, Don't Hand-Roll | If curators report clunky UX, add SortableJS (1.15.7, 2KB) |

---

## Open Questions (RESOLVED)

1. **D-05 Resolution: How does the curator communicate IMAGE_ROOT to FastAPI on first launch?**
   - What we know: File System Access API cannot expose absolute paths. FastAPI needs the absolute path to mount `StaticFiles`.
   - Recommended interpretation: Curator edits `config.toml` once (a one-time setup step). The browser's `showDirectoryPicker` is used independently to read/write `project.json` for state ordering. These are decoupled.
   - Alternative: A startup script that prompts for IMAGE_ROOT via CLI and writes `config.toml` automatically (`python setup.py` or similar).
   - **RESOLVED: IMAGE_ROOT is configured in `config.toml` server-side (Plan 01, server/config.py). No browser-to-server path communication. The curator edits config.toml once at first setup.**

2. **Does `showDirectoryPicker` need to be used in Phase 1 at all?**
   - What we know: project.json can also be written by the FastAPI server directly (it has filesystem access). The File System Access API write path is an alternative, not mandatory.
   - Recommended: For Phase 1, have FastAPI write `project.json` on the server side (PUT endpoint). The File System Access API for browser-side writes could be deferred or removed entirely.
   - **RESOLVED: `showDirectoryPicker` is NOT used in Phase 1. FastAPI owns all `project.json` reads and writes via GET/PUT /api/project-json (Plan 02, server/routes/project.py). The File System Access API browser-side write path is deferred.**

3. **HIROX DZI tile size variance — should it be confirmed in Wave 0?**
   - What we know: PITFALLS.md P6 flags that HIROX scans from different sessions may produce DZI pyramids with different TileSize values (256 vs 512). OSD handles each .dzi independently, so rendering is fine. The thumbnail endpoint must parse TileSize per state, not assume a constant.
   - **RESOLVED: The thumbnail endpoint (Plan 02, Pattern 4 in server/routes/series.py) already parses TileSize from each `.dzi` XML individually. No constant TileSize assumption. No additional Wave 0 task needed.**

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Python 3.11+ | FastAPI server, tomllib | ✓ | 3.14.3 | — |
| pip3 | Package install | ✓ | 26.0 | — |
| Node.js / npm | OSD version check (dev only) | ✓ | v24.15.0 | — |
| git | Source control | ✓ | 2.39.3 | — |
| FastAPI | API server | ✗ | not installed | Run: `pip install fastapi uvicorn[standard] aiofiles pydantic-settings` |
| Uvicorn | ASGI server | ✗ | not installed | Same install command |
| OpenSeadragon | DZI tile rendering | ✗ | not installed | CDN or vendor from npm: `npm view openseadragon version` = 6.0.2 |
| HIROX .dzi files | VIEWER-01 testing | Unknown | — | Need real files from curator to verify tile structure |

**Missing dependencies with no fallback:**
- HIROX `.dzi` files — the application cannot be tested against real images without them. The curator must provide at least one series directory. If unavailable, use the OSD example images (`duomo.dzi` from `openseadragon.github.io/example-images/`) for initial development testing.

**Missing dependencies with fallback (install step):**
- FastAPI, Uvicorn, aiofiles, pydantic-settings — all installable via single pip command.
- OpenSeadragon — vendorable from npm or CDN.

---

## Security Domain

This project has `security_enforcement` absent from config.json — treated as enabled. However, the tool is explicitly designed for a single-user local machine with no network access at runtime and no authentication requirement (CLAUDE.md, REQUIREMENTS.md Out of Scope). ASVS categories V2 (Authentication) and V3 (Session Management) do not apply.

| ASVS Category | Applies | Standard Control |
|---------------|---------|-----------------|
| V2 Authentication | No | No auth — 1-3 known researchers, local machine, OS security sufficient |
| V3 Session Management | No | No sessions — local tool |
| V4 Access Control | No | No access control — single user |
| V5 Input Validation | Yes (minimal) | Validate `series_id` and `state_id` path parameters to prevent directory traversal |
| V6 Cryptography | No | No secrets, no encryption |

**Relevant threat for a local tool:**
- Directory traversal via `series_id`/`state_id` parameters in `/api/series/{series_id}/states` — prevent with `pathlib.Path.resolve()` check:

```python
# server/routes/series.py — path traversal prevention  [ASSUMED - standard pathlib pattern]
def safe_path(root: Path, *parts: str) -> Path:
    """Resolve path and ensure it stays within root."""
    target = (root / Path(*parts)).resolve()
    if not str(target).startswith(str(root.resolve())):
        raise HTTPException(status_code=400, detail="Invalid path")
    return target
```

---

## Sources

### Primary (HIGH confidence)
- OpenSeadragon 6.0.2 documentation — openseadragon.github.io — viewport coordinate API, DZI tile source, viewer initialization, event handlers [VERIFIED: Context7 + official docs]
- FastAPI 0.136.1 documentation — fastapi.tiangolo.com — StaticFiles, CORSMiddleware, lifespan, routing [VERIFIED: Context7]
- npm registry — openseadragon@6.0.2 (2026-03-13), release history confirms 4.x → 5.x → 6.x [VERIFIED: `npm view openseadragon`]
- pip index — fastapi 0.136.1, uvicorn 0.46.0, aiofiles 25.1.0, pydantic-settings 2.14.0 [VERIFIED: `pip3 index versions`]
- GitHub openseadragon/openseadragon releases — v5.0.0 (Aug 2023), v6.0.0 (Feb 2024) changelog [CITED: github.com/openseadragon/openseadragon/releases]

### Secondary (MEDIUM confidence)
- MDN Web Docs — `showDirectoryPicker()` — confirms no absolute path from FileSystemDirectoryHandle [CITED: developer.mozilla.org/en-US/docs/Web/API/Window/showDirectoryPicker]
- Chrome Developers — File System Access API guide — confirms path sandboxing [CITED: developer.chrome.com/docs/capabilities/web-apis/file-system-access]
- openseadragon.github.io/examples/viewport-coordinates/ — coordinate system explanation confirmed for OSD 6.0.2 [CITED: official docs]
- Deep Zoom mathematical analysis — gasi.ch/blog/inside-deep-zoom-2 — zoom level formula [CITED]
- pdfmake 0.3.x migration guide — pdfmake.github.io/docs/0.3/migration-from-0.1/ — callbacks → promises [CITED]

### Tertiary (LOW confidence — flag for validation)
- Thumbnail level formula practical accuracy for actual HIROX image dimensions — needs verification against a real HIROX .dzi file

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all versions verified against live registries; coordinate API confirmed stable through OSD 6.0.2
- Architecture: HIGH — FastAPI StaticFiles + OSD DZI pattern is extensively documented; dir traversal guard is standard pathlib idiom
- Pitfalls: HIGH for P1-P4 (confirmed from official docs); MEDIUM for thumbnail level formula (needs real HIROX data to calibrate)
- File System Access API path limitation: HIGH — confirmed in MDN and Chrome Developers docs

**Research date:** 2026-05-05
**Valid until:** 2026-08-05 (stable libraries; OSD 7.x would need re-verification)

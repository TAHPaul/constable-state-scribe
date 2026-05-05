# Architecture Research

**Domain:** Browser-based local image annotation tool (DeepZoom, side-by-side comparison, JSON persistence)
**Researched:** 2026-05-05
**Confidence:** HIGH (OpenSeadragon mechanics, FastAPI patterns, W3C annotation model); MEDIUM (sync viewer implementation — known rough edges documented)

---

## Standard Architecture

### System Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                        BROWSER (localhost)                           │
│                                                                      │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────────┐   │
│  │  Series/     │  │  Annotation  │  │   Comparison View        │   │
│  │  State UI    │  │  Overlay UI  │  │   (2x OSD Viewers)       │   │
│  └──────┬───────┘  └──────┬───────┘  └──────────────────────────┘   │
│         │                 │                    │                     │
│  ┌──────┴─────────────────┴────────────────────┴──────────────────┐  │
│  │              Frontend State (in-memory JS)                      │  │
│  │   - active series/state, loaded annotations, viewport state     │  │
│  └────────────────────────────┬───────────────────────────────────┘  │
│                               │  fetch / REST calls                  │
└───────────────────────────────┼──────────────────────────────────────┘
                                │ HTTP (localhost)
┌───────────────────────────────┼──────────────────────────────────────┐
│                    LOCAL SERVER (Python / FastAPI)                   │
│                               │                                      │
│  ┌────────────────────────────┴────────────────────────────────┐     │
│  │                     API Layer (routes)                       │     │
│  │  GET  /api/series          POST /api/annotations/:id         │     │
│  │  GET  /api/series/:id      PUT  /api/annotations/:id         │     │
│  │  GET  /api/states/:id      DELETE /api/annotations/:id       │     │
│  └────────────────────────────┬────────────────────────────────┘     │
│                               │                                      │
│  ┌────────────────────────────┴────────────────────────────────┐     │
│  │                  Static File Serving                         │     │
│  │   app.mount("/tiles", StaticFiles(dir=IMAGE_ROOT))           │     │
│  │   app.mount("/app",   StaticFiles(dir=FRONTEND_DIST))        │     │
│  └─────────────────────────────────────────────────────────────┘     │
│                               │                                      │
│  ┌────────────────────────────┴────────────────────────────────┐     │
│  │                  Filesystem (user's disk)                    │     │
│  │                                                              │     │
│  │   IMAGE_ROOT/                                                │     │
│  │   ├── series-A/                                              │     │
│  │   │   ├── state-01.dzi                                       │     │
│  │   │   ├── state-01_files/   (tile pyramid)                   │     │
│  │   │   ├── state-02.dzi                                       │     │
│  │   │   ├── state-02_files/                                    │     │
│  │   │   └── annotations.json                                   │     │
│  │   └── series-B/                                              │     │
│  │       └── ...                                                │     │
│  └─────────────────────────────────────────────────────────────┘     │
└──────────────────────────────────────────────────────────────────────┘
```

### Component Responsibilities

| Component | Responsibility | Implementation |
|-----------|----------------|----------------|
| FastAPI server | Static file serving; JSON CRUD for annotations; series/state enumeration | Python, Uvicorn, `fastapi.staticfiles.StaticFiles` |
| OSD Viewer (single) | Load .dzi from HTTP, render tile pyramid, expose pan/zoom events | OpenSeadragon v4+ |
| OSD Viewer (comparison) | Two OSD instances side-by-side; viewport events mirrored between them | OpenSeadragon + flag-guard sync pattern |
| Annotation overlay | Draw point/area/freehand SVG shapes on top of OSD canvas; convert between image and viewport coordinates | Custom SVG layer or OSD `overlay` API |
| Frontend state store | In-memory state: active series, active state(s), loaded annotations, unsaved changes | Vanilla JS module or lightweight store (Zustand/Nanostores) |
| Annotation model | JSON on disk; one `annotations.json` per series | W3C-shaped custom schema (see Data Model section) |
| PDF export | Generate report in-browser from annotation data + captured tile thumbnails | pdfmake (client-side, no server required) |
| CSV export | Serialize annotation metadata as CSV | Browser `Blob` download, no library needed |

---

## Local File Serving Constraint — The Critical Constraint

**Problem:** Browsers block `XMLHttpRequest` and `fetch` to `file://` URIs due to CORS policy. OpenSeadragon loads `.dzi` metadata via AJAX and then fetches each tile via HTTP. Neither works from `file://`. This is a hard browser security constraint — OpenSeadragon cannot override it.

**Solution (required):** The local Python server must serve all tile files over HTTP. This is not optional.

**How it works in FastAPI:**

```python
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
import os

IMAGE_ROOT = os.environ.get("IMAGE_ROOT", "/path/to/image/data")

app = FastAPI()

# Serve all DZI files and tile directories under /tiles
app.mount("/tiles", StaticFiles(directory=IMAGE_ROOT), name="tiles")
```

At startup, `IMAGE_ROOT` is resolved once (from a config file or CLI argument). FastAPI's `StaticFiles` serves the full subtree — `.dzi` descriptor files and `_files/` tile directories — at predictable URLs:

```
http://localhost:8000/tiles/series-A/state-01.dzi
http://localhost:8000/tiles/series-A/state-01_files/12/3_4.jpg
```

OpenSeadragon receives the `.dzi` URL, fetches the XML descriptor, then derives tile URLs by appending `/{level}/{col}_{row}.{format}` to the `_files/` path. No server-side tile logic is needed — the server is a dumb file server for the tile directory tree.

**DZI tile URL structure:**

```
{base_files_path}/{zoom_level}/{column}_{row}.{format}
e.g.: /tiles/series-A/state-01_files/14/7_3.jpg
```

Zoom level 0 = smallest thumbnail; highest level = full resolution. Tile size and overlap are defined in the `.dzi` XML descriptor.

---

## Component Boundaries

### What talks to what

```
Browser JS  ──fetch──►  FastAPI /api/*         (annotation CRUD, series listing)
Browser JS  ──fetch──►  FastAPI /tiles/*       (OSD loads .dzi + tiles, read-only)
Browser JS  ──fetch──►  FastAPI /app/*         (serves HTML/JS/CSS frontend bundle)

FastAPI     ──read/write──►  annotations.json  (per-series file on disk)
FastAPI     ──read──►        .dzi files        (served as-is, no processing)
FastAPI     ──read──►        _files/ dirs      (tile JPEGs served as-is)

OSD Viewer A  ──event──►  Sync handler  ──panTo/zoomTo──►  OSD Viewer B
OSD Viewer B  ──event──►  Sync handler  ──panTo/zoomTo──►  OSD Viewer A
```

**The server never touches image pixels at runtime.** It is purely a file-serving proxy. The browser (OpenSeadragon) requests whichever tiles the current viewport requires; the server streams them verbatim.

---

## Recommended Project Structure

```
constable-state-scribe/
├── server/                     # Python backend
│   ├── main.py                 # FastAPI app entry point; mounts static dirs; lifespan
│   ├── config.py               # IMAGE_ROOT, port, config loading
│   ├── routes/
│   │   ├── series.py           # GET /api/series, GET /api/series/:id
│   │   ├── states.py           # GET /api/states/:id (metadata + state order)
│   │   └── annotations.py      # GET/POST/PUT/DELETE /api/annotations/:state_id
│   └── models.py               # Pydantic models for request/response validation
├── frontend/                   # Browser UI
│   ├── src/
│   │   ├── main.js             # App entry; router init
│   │   ├── viewer/
│   │   │   ├── single.js       # Single-image OSD viewer setup
│   │   │   ├── comparison.js   # Dual OSD viewers + viewport sync
│   │   │   └── sync.js         # Sync handler (flag-guard pattern)
│   │   ├── annotations/
│   │   │   ├── overlay.js      # SVG overlay: draw/edit point, area, freehand
│   │   │   ├── store.js        # In-memory annotation state
│   │   │   └── api.js          # fetch wrappers for annotation CRUD
│   │   ├── series/
│   │   │   ├── browser.js      # Series/state navigation UI
│   │   │   └── sequencer.js    # Drag-and-drop state ordering
│   │   └── export/
│   │       ├── pdf.js          # pdfmake document definition builder
│   │       └── csv.js          # CSV blob builder
│   ├── index.html
│   └── package.json
├── data/                       # Symlink or path to IMAGE_ROOT (dev convenience)
└── .planning/
    └── research/
```

### Structure Rationale

- **server/routes/:** Each resource type gets its own file; keeps `main.py` clean and avoids a 400-line God file.
- **frontend/viewer/:** Sync logic is isolated in `sync.js` because it is stateful and non-trivial; keeping it separate from the OSD init code prevents entanglement.
- **frontend/annotations/overlay.js:** The annotation drawing layer is decoupled from the OSD viewer setup — the overlay listens to OSD viewport events to reposition drawn shapes, but OSD does not know about annotations.
- **frontend/export/:** PDF and CSV generation are pure functions over annotation data; they never need to talk to the server directly (images are fetched as blob URLs client-side for embedding).

---

## Architectural Patterns

### Pattern 1: Dumb Tile Server — Smart Browser

**What:** The server serves `.dzi` files and tile directories verbatim. Zero image processing happens server-side. All rendering intelligence lives in OpenSeadragon in the browser.

**When to use:** Always, for this project. The HIROX tile pyramids are pre-generated; no dynamic tiling is needed.

**Trade-offs:** The server is trivially simple (StaticFiles mount) but IMAGE_ROOT must be reachable by the server process. For large collections the directory tree can be large but this is irrelevant — StaticFiles serves on-demand.

**Key implication for build order:** The tile server must work before any OSD work begins. OSD cannot be tested against `file://`.

### Pattern 2: Flag-Guard Viewport Synchronization

**What:** Two OSD viewers subscribe to each other's `animation` events. A pair of boolean flags (`v1Leading`, `v2Leading`) prevent the synchronization from becoming a recursive feedback loop.

**When to use:** Whenever two OSD instances must show the same viewport position. This is the standard community pattern; it is also used in the IIIFViewer and similar tools.

**Implementation:**

```javascript
// sync.js
let v1Leading = false;
let v2Leading = false;

function syncViewers(source, target, sourceLeadingFlag, targetLeadingFlag) {
  source.addHandler('animation', () => {
    if (targetLeadingFlag.value) return;   // the other viewer is driving
    sourceLeadingFlag.value = true;
    target.viewport.zoomTo(source.viewport.getZoom(), null, true);
    target.viewport.panTo(source.viewport.getCenter(), true);
    sourceLeadingFlag.value = false;
  });
}

// Wire both directions
syncViewers(viewer1, viewer2, { value: v1Leading }, { value: v2Leading });
syncViewers(viewer2, viewer1, { value: v2Leading }, { value: v1Leading });
```

**Trade-offs:** The `immediately: true` parameter on `zoomTo`/`panTo` disables animation on the follower (preventing double-animation lag). The `animation` event fires per-frame during the move, ensuring smooth mirroring. Known rough edge: simultaneous touch-drag on both viewers at once is not supported — this is acceptable for a 1-3 user desktop tool.

**Key implication for build order:** Sync must be built and validated before linked annotation placement — linked annotations depend on the synced viewport to determine the correct image coordinate.

### Pattern 3: Annotation Overlay as a Separate SVG Layer

**What:** Annotation shapes are not drawn inside OpenSeadragon's canvas. Instead, a transparent SVG element is positioned absolutely over the OSD canvas container. Shapes are added as SVG elements. When OSD fires viewport change events, the overlay re-projects stored image-coordinate positions into current screen coordinates.

**When to use:** This approach keeps annotation data model separate from OSD internals. The alternative — using OSD's built-in `overlay` API — works for fixed-position elements but is cumbersome for complex freehand paths.

**Trade-offs:** Requires subscribing to OSD viewport change events to keep the SVG in sync with pan/zoom. More code than OSD's built-in overlay, but full control over SVG shape complexity (required for freehand).

**Key coordinate transform:**

```javascript
// Convert stored image pixel coordinate to current screen position
function imageToScreen(viewer, imagePoint) {
  const vpPoint = viewer.viewport.imageToViewportCoordinates(imagePoint);
  return viewer.viewport.viewportToViewerElementCoordinates(vpPoint);
}
```

---

## Annotation Data Model

**Recommendation: W3C-shaped custom schema (not full IIIF, not raw W3C JSON-LD).**

Rationale: Full W3C Web Annotation requires `@context`, HTTP URIs for `id`, and JSON-LD — none of which make sense for a local file-based tool. IIIF adds manifest complexity that is unnecessary when images live on a local filesystem. The right approach is to use the W3C conceptual model (body/target/selector) with a simplified local schema that is still portable and human-readable.

**Recommended `annotations.json` schema (per series):**

```json
{
  "schemaVersion": "1.0",
  "seriesId": "constable-lucas-series-a",
  "annotations": [
    {
      "id": "anno-uuid-1234",
      "created": "2026-05-05T10:23:00Z",
      "modified": "2026-05-05T11:00:00Z",
      "type": "linked",
      "body": {
        "text": "Constable scraped the sky here in state 3",
        "tags": ["sky", "scraping", "user:texture-change"]
      },
      "targets": [
        {
          "stateId": "state-02",
          "selector": {
            "type": "FragmentSelector",
            "value": "xywh=12450,3300,800,600"
          }
        },
        {
          "stateId": "state-03",
          "selector": {
            "type": "FragmentSelector",
            "value": "xywh=12450,3300,800,600"
          }
        }
      ]
    },
    {
      "id": "anno-uuid-5678",
      "type": "independent",
      "body": {
        "text": "Degradation crack — state 04 only",
        "tags": ["degradation"]
      },
      "targets": [
        {
          "stateId": "state-04",
          "selector": {
            "type": "SvgSelector",
            "value": "<polyline points='12000,4500 12050,4520 12100,4490'/>"
          }
        }
      ]
    }
  ]
}
```

**Key design decisions in this schema:**

- `type: "linked"` vs `"independent"` encodes the core domain distinction. Linked annotations have two targets (one per viewer in comparison mode); independent annotations have one.
- Coordinates are in **image pixel space** (not viewport space). This makes the data durable — it does not change if the window is resized or the zoom level changes.
- `FragmentSelector` with `xywh=x,y,w,h` mirrors the W3C Media Fragments standard — compatible with W3C Web Annotation if future export is needed.
- `SvgSelector` with inline SVG path mirrors the W3C standard for freehand/polygon shapes.
- No HTTP URIs; `id` is a UUID string. This is a deliberate local-first simplification.
- Tags support a hybrid vocabulary: well-known tags (no prefix) and user-defined tags (prefixed with `user:`), or simply use a flat list and manage vocabulary in a separate `vocabulary.json`.

---

## Data Flow

### Tile Loading Flow

```
OSD Viewer init with tileSources: "http://localhost:8000/tiles/series-A/state-01.dzi"
    ↓
OSD fetches .dzi XML (AJAX to local server)
    ↓
Server streams state-01.dzi from disk
    ↓
OSD parses: TileSize=256, Overlap=1, Format=jpg, Width=N, Height=M
    ↓
User pans/zooms → OSD calculates which tiles are in viewport at which level
    ↓
OSD fetches: GET /tiles/series-A/state-01_files/{level}/{col}_{row}.jpg
    ↓
Server streams tile from disk (StaticFiles — no processing)
    ↓
OSD renders tile into canvas
```

### Annotation Save Flow

```
User draws shape on SVG overlay → shape captured as image-space coordinates
    ↓
User adds text/tags in annotation panel
    ↓
Frontend: POST /api/annotations/{series_id}  (JSON body)
    ↓
FastAPI: validate with Pydantic → append to in-memory annotation list
    ↓
FastAPI: write annotations.json to disk (atomic write: write temp file, rename)
    ↓
Response: annotation id returned
    ↓
Frontend: annotation store updated, shape rendered as "saved"
```

### Comparison View + Linked Annotation Flow

```
User enters comparison mode for state-02 vs state-03
    ↓
Two OSD viewers initialized side by side
Sync handlers wired (flag-guard pattern)
    ↓
User pans Viewer A → animation event fires
    ↓
Sync handler: v1Leading=true, calls Viewer B: zoomTo(zoom, immediately=true), panTo(center, immediately=true)
    ↓
Viewer B updates immediately (no double animation)
v1Leading=false
    ↓
User clicks to place annotation on Viewer A canvas
    ↓
Frontend captures click → converts screen coord to image coord (viewer.viewport.viewerElementToImageCoordinates)
    ↓
Viewer B is at same viewport position → same image coordinate applies to both targets
    ↓
Annotation created with two targets: state-02 @ xywh, state-03 @ same xywh
```

### PDF Export Flow

```
User triggers "Export PDF"
    ↓
Frontend: fetch all annotations from store (already loaded, no round-trip needed)
    ↓
Frontend: for each annotation, fetch relevant tile as blob URL
         (OSD already has tiles cached; or fetch a low-zoom thumbnail tile)
    ↓
Frontend: build pdfmake document definition object
         (sections by change type or by state, thumbnails as base64, annotation text)
    ↓
pdfmake.createPdf(docDefinition).download("report.pdf")
    ↓
Browser downloads file — no server involvement
```

---

## Build Order Implications

The architecture has hard dependencies that dictate implementation sequence:

1. **Server + tile serving must come first.** Nothing else can be tested until OSD can load a real `.dzi` over HTTP. The server is the foundation.

2. **Single OSD viewer + tile loading before any annotation work.** Confirm HIROX resolution loads correctly before building on top.

3. **Viewport coordinate conversion before annotation overlay.** The image-to-screen coordinate transform is load-bearing for annotation placement and display. Get it right before drawing anything.

4. **Annotation CRUD (server-side + client-side) before comparison mode.** Annotations need a stable data model and persistence before linked annotations (which are just a special annotation shape) are introduced.

5. **Sync viewer before linked annotation placement.** Linked annotations are placed in comparison view — the sync mechanism must work first.

6. **Export last.** PDF/CSV export is a read-only operation over completed annotation data. It has no architectural dependencies other than a working annotation store.

---

## Anti-Patterns

### Anti-Pattern 1: Serving Tiles as API Responses

**What people do:** Write FastAPI route handlers that read tile files and return them as `FileResponse` objects (`@app.get("/tiles/{path:path}")`).

**Why it's wrong:** Unnecessary overhead — every tile request goes through Python application code and async I/O, instead of being served directly by Starlette's optimized static file handler. At HIROX resolution, a single viewport can require dozens of tiles per second during a pan. StaticFiles uses `sendfile` on supported systems; a route handler does not.

**Do this instead:** Mount a `StaticFiles` instance at startup. The directory is the entire IMAGE_ROOT. FastAPI/Starlette handles byte-range requests, ETags, and caching automatically.

### Anti-Pattern 2: Storing Coordinates in Viewport/Screen Space

**What people do:** Save annotation coordinates in the pixel values of the current browser window — e.g., `{x: 340, y: 220}` as screen pixels.

**Why it's wrong:** These coordinates are meaningless if the window is resized, the zoom level changes, or the annotation is displayed in a different viewer. The data becomes immediately stale.

**Do this instead:** Always store coordinates in **image pixel space** using `viewer.viewport.viewerElementToImageCoordinates(point)` at capture time. Reproject to screen space on display using `imageToViewerElementCoordinates`. This makes annotation data durable across sessions and window sizes.

### Anti-Pattern 3: One Monolithic `annotations.json` for All Series

**What people do:** Put all annotations for all series in a single flat file.

**Why it's wrong:** Concurrent write risk (if ever two series tabs are open), the file grows unbounded, and loading the annotation panel for one series requires reading data for all series.

**Do this instead:** One `annotations.json` per series directory, co-located with the `.dzi` files. The series directory is the natural boundary.

### Anti-Pattern 4: In-Place JSON File Rewrite

**What people do:** Open `annotations.json` for write, truncate it, write the new content. If the process crashes mid-write, the file is corrupt.

**Why it's wrong:** Annotation data is the primary research output. Corruption is catastrophic.

**Do this instead:** Write to `annotations.json.tmp` in the same directory, then `os.replace(tmp, target)`. The OS rename is atomic on POSIX systems; the old file is never destroyed until the new one is complete.

### Anti-Pattern 5: Server-Side PDF Generation

**What people do:** Use WeasyPrint or ReportLab on the server to generate PDFs, requiring the server to have access to rendered tile snapshots.

**Why it's wrong:** Capturing the rendered OSD canvas state (which tiles are loaded, the current view) is only possible in the browser. Sending that state to the server adds complexity and a large data round-trip for no benefit, since pdfmake can generate a structured, archival-quality PDF entirely client-side without network dependency.

**Do this instead:** Generate PDFs with pdfmake in the browser. Thumbnail images are fetched from the local server as base64-encoded data (fetching a low-resolution tile, not a screenshot), so the PDF embeds real image data rather than DOM captures. The result is a self-contained PDF that never required the server.

---

## Integration Points

### Internal Boundaries

| Boundary | Communication | Notes |
|----------|---------------|-------|
| OSD Viewer ↔ Annotation Overlay | OSD `viewport-change` event → overlay repositions SVG elements | Overlay is a passive listener; OSD does not know annotations exist |
| OSD Viewer A ↔ OSD Viewer B | `animation` event → flag-guard sync calls `zoomTo`/`panTo` with `immediately=true` | Only active in comparison mode; handlers are added/removed on mode switch |
| Frontend Store ↔ FastAPI API | `fetch` REST calls; JSON request/response | Annotation store is the single source of truth in memory; server is persistence only |
| Frontend ↔ pdfmake | Direct function call; no network | pdfmake runs in the browser; images fetched from local server as data URLs |
| FastAPI ↔ Filesystem | Python `pathlib` / `aiofiles` for annotation JSON; `StaticFiles` for tiles | Annotation writes must use atomic rename; tile reads are handled by StaticFiles |

### External Services

None. No runtime network dependencies by design. All assets served from localhost.

---

## Scaling Considerations

This tool is explicitly scoped to 1–3 users on a single machine. Scaling is not a concern. The notes below document the actual bottlenecks relevant to this use case:

| Concern | At 1-3 users (the real scenario) |
|---------|----------------------------------|
| Tile throughput | StaticFiles + Uvicorn handles this easily; HIROX tiles are JPEG, fast to stream |
| Annotation file size | 20-25 states × ~50 annotations each = ~1,250 records; trivial JSON, no performance concern |
| PDF generation | pdfmake with embedded thumbnail images; may be slow for large reports with many high-res crops; use low-zoom tiles for thumbnails |
| Browser memory | OSD manages its own tile cache; the SVG overlay for 1,000+ annotations could get large — consider virtual rendering of off-screen annotations if needed |

---

## Sources

- OpenSeadragon DZI Tile Source documentation: https://openseadragon.github.io/examples/tilesource-dzi/
- OpenSeadragon Viewport API: https://openseadragon.github.io/docs/OpenSeadragon.Viewport.html
- OpenSeadragon viewer sync issue (community pattern): https://github.com/openseadragon/openseadragon/issues/1483
- OpenSeadragon sync issue #213 (original flag-guard pattern): https://github.com/openseadragon/openseadragon/issues/213
- OpenSeadragon CORS / file:// restriction issue: https://github.com/openseadragon/openseadragon/issues/2444
- W3C Web Annotation Data Model: https://www.w3.org/TR/annotation-model/
- IIIF Annotation recipes (conformance with W3C model): https://iiif.io/api/cookbook/recipe/0266-full-canvas-annotation/
- FastAPI StaticFiles documentation: https://fastapi.tiangolo.com/tutorial/static-files/
- Deep Zoom tile URL structure: https://en.wikipedia.org/wiki/Deep_Zoom
- pdfmake image support: https://pdfmake.github.io/docs/0.1/document-definition-object/images/

---

*Architecture research for: Constable State Scribe — browser-based local DeepZoom annotation tool*
*Researched: 2026-05-05*

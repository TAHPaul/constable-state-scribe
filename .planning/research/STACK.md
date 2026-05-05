# Stack Research

**Domain:** Browser-based local DeepZoom annotation tool (museum research, HIROX mezzotint prints)
**Researched:** 2026-05-05
**Confidence:** HIGH (OpenSeadragon, FastAPI, Annotorious); MEDIUM (PDF generation approach)

---

## Recommended Stack

### Core Decision: Python Local Server + Vanilla JS Frontend

A Python FastAPI backend serves tiles and persists JSON annotations. The frontend is browser-based (no build step required for v1) with OpenSeadragon for tile rendering. No framework overhead — the UI logic is contained enough that vanilla JS or a lightweight module approach outperforms the cost of introducing React/Vue.

---

## Technology Choices

### Tile Rendering: OpenSeadragon 4.x

**Recommendation:** OpenSeadragon (current stable: 4.1.0)

**Why:** The de-facto standard for DeepZoom (.dzi) rendering in browser-based applications. Handles tile-based lazy loading at arbitrary zoom levels, native .dzi format support, robust viewport API for coordinate transforms, large active community, and used by IIIF viewers (Mirador, Universal Viewer), Butterfly Viewer, and museum digital projects worldwide. No viable alternative exists with equivalent DZI support.

**Do NOT use:**
- Leaflet.js — tile layer model is geographic (EPSG:3857); requires hacks for non-geo use; coordinate system is wrong for image annotation
- OpenLayers — same geographic origins as Leaflet; not designed for deep zoom image pyramids
- PhotoSwipe — full-image loading only; cannot stream tile pyramids; will OOM on HIROX files

**Key APIs used:**
- `new OpenSeadragon.Viewer({ tileSources: "path/to/image.dzi" })` — DZI loading
- `viewer.viewport.imageToViewerElementCoordinates()` — annotation coordinate display
- `viewer.viewport.viewerElementToImageCoordinates()` — annotation coordinate capture
- `viewer.addHandler('animation', fn)` — viewport sync between two viewers

---

### Annotation Overlay: Annotorious 3.x (OpenSeadragon plugin)

**Recommendation:** Annotorious for OpenSeadragon (current stable: 3.x)

**Why:** Purpose-built as an OpenSeadragon plugin. Handles the SVG overlay layer, coordinate transforms, shape drawing (rectangle, point), and W3C Web Annotation data model out of the box. Freehand polygon is available as a plugin (`@annotorious/plugin-tools`). Eliminates the need to write coordinate projection logic from scratch — the hardest part of annotation overlay.

**Key capability:** Annotorious stores coordinates in image pixel space natively (not screen/viewport space) — exactly the durability requirement for this project.

**If Annotorious proves insufficient for freehand or linked annotation UX:** Fall back to a custom SVG overlay layer as described in ARCHITECTURE.md (Pattern 3). The architecture supports either approach — Annotorious is the preferred starting point.

**Do NOT use:**
- Fabric.js — requires significant custom work to integrate with OSD viewport events; no DZI awareness; coordinate system management is manual
- Konva.js — same issues as Fabric.js; canvas-based not SVG; worse for annotation export

---

### Local Server: Python + FastAPI + Uvicorn

**Recommendation:** Python 3.11+ with FastAPI (0.111+) and Uvicorn (0.29+)

**Why:** FastAPI's `StaticFiles` mount handles the entire tile-serving requirement in one line of code. Pydantic gives free request validation for annotation payloads. `aiofiles` for atomic JSON writes. Uvicorn starts in under 1 second. The Python ecosystem is standard in digital humanities and museum tech — easier for the Fitzwilliam team to maintain or hand off than a Node.js stack.

**Alternative considered:** Node.js + Express — viable, but no advantage for a tool that does zero image processing. Python's `pathlib` and `os.replace()` atomic write pattern is idiomatic for this use case.

**Do NOT use:**
- Flask — synchronous; less ergonomic than FastAPI for request validation; no async file I/O without extensions
- Django — massive overhead for what is essentially a file server with 5 API routes
- Electron — packages Chromium + Node.js as a desktop app; 150MB+ install; no advantage over a browser tab opening localhost; harder to update

---

### PDF Generation: pdfmake (client-side)

**Recommendation:** pdfmake 0.2.x (browser bundle)

**Why:** Runs entirely in the browser — no server round-trip, no server-side image capture required. Supports embedded images (base64), tables, multi-page documents, and custom fonts. The PDF is generated from annotation data + thumbnail crops fetched from the local tile server, then downloaded directly. Self-contained output satisfies the "permanent software-independent record" requirement.

**Alternative considered:** jsPDF — lower-level; requires more manual layout code; pdfmake's document definition model is more structured and maintainable.

**Do NOT use:**
- ReportLab (Python server-side) — requires the server to have access to rendered viewport state, which only exists in the browser; adds unnecessary complexity
- WeasyPrint — HTML-to-PDF; good approach but requires running headless Chrome or WeasyPrint on the server; no benefit over client-side pdfmake for this use case
- Puppeteer/screenshot capture — captures DOM state, not data — results in rasterized PDF; not archival quality

---

### CSV Export: Browser Blob (no library)

**Recommendation:** Native browser `Blob` API

**Why:** CSV is trivially generated from annotation data. A 20-line function producing a comma-delimited string and triggering a download is all that's needed. No library required.

---

### Frontend: Vanilla JS (ES Modules)

**Recommendation:** No framework. ES Modules in modern browsers.

**Why:** The frontend is ~5 UI surfaces: series browser, single viewer, comparison viewer, annotation panel, export controls. A framework adds a build step, dependency management overhead, and learning curve with no benefit at this scale. Vanilla JS ES modules work in all modern browsers with no build step. If complexity grows, migrate to a framework — but v1 doesn't need it.

**State management:** A lightweight module (`store.js`) with a simple observer pattern or Zustand (if a build step is introduced). For v1: a plain JS module with exported state objects is sufficient.

---

### Development Tooling

| Tool | Purpose | Why |
|------|---------|-----|
| `uv` or `pip` + `venv` | Python dependency management | Standard; `uv` is 10-100x faster |
| `python -m uvicorn` | Local server startup | Single command; no daemon required |
| Browser DevTools | Frontend debugging | No separate devtools setup needed |
| `pytest` | Python API testing | Standard; FastAPI's TestClient is built-in |

No build step required for v1. If CSS/JS grows complex, introduce Vite as a dev server — it handles ES modules natively and has a zero-config mode.

---

## Dependency Versions (verified 2026-05)

| Package | Version | Notes |
|---------|---------|-------|
| Python | 3.11+ | 3.12 preferred; 3.11 minimum for `tomllib` |
| FastAPI | 0.111+ | Starlette 0.37+; Pydantic v2 |
| Uvicorn | 0.29+ | ASGI server; `uvicorn[standard]` for lifespan |
| aiofiles | 23.2+ | Async file I/O for annotation writes |
| OpenSeadragon | 4.1.0 | CDN or vendored; verify at openseadragon.github.io |
| Annotorious | 3.x | `@annotorious/openseadragon`; verify at annotorious.dev |
| pdfmake | 0.2.x | CDN bundle; `pdfmake.min.js` + `vfs_fonts.js` |

---

## What NOT to Use

| Tool | Why Not |
|------|---------|
| React / Vue / Svelte | Framework overhead not justified at this UI complexity; adds build step |
| TypeScript | Adds build step; for a 3-user internal tool, type safety benefit doesn't outweigh setup cost |
| SQLite (database) | User chose JSON files on disk; SQLite would require migration path and sqlite3 module |
| Electron | 150MB+ install; no UX improvement over `localhost` in browser for internal tool |
| Docker | Adds container runtime dependency; unnecessary for a local-machine tool |
| IIIF image server (Cantaloupe, Loris) | Overkill; these serve tiles from non-DZI formats and add Java/Python server process; DZI is self-contained |

---

*Stack research for: Constable State Scribe — browser-based local DeepZoom annotation tool*
*Researched: 2026-05-05*

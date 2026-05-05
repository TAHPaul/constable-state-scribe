# Project Research Summary

**Project:** Constable State Scribe
**Domain:** Browser-based local DeepZoom annotation tool — museum research (HIROX mezzotint prints)
**Researched:** 2026-05-05
**Confidence:** HIGH

## Executive Summary

Constable State Scribe is a local-first, single-machine research tool for Fitzwilliam Museum curators studying Constable/Lucas mezzotint print states. The domain is well-understood: OpenSeadragon is the unambiguous choice for DeepZoom tile rendering, FastAPI is the right local server, and Annotorious provides the annotation overlay. The architecture pattern is "dumb tile server, smart browser" — FastAPI serves files verbatim, all rendering and annotation intelligence lives in the browser. The stack carries no significant uncertainty.

The tool's reason for existing is two features no general-purpose annotation tool provides: linked annotations across two print states in a side-by-side synced comparison view, and a domain-specific change-type vocabulary for mezzotint scholarship. Everything else (series browsing, annotation CRUD, export) is well-documented territory with established patterns. The build order is architecturally constrained — tile serving must precede OSD work, which must precede annotation overlay, which must precede comparison mode, which must precede export.

The primary risks are coordinate-space errors (annotations shifting position after window resize) and viewport sync feedback loops (oscillating comparison viewers). Both are entirely preventable with specific, documented techniques; neither is novel or uncertain. The data model must be designed correctly before any export work begins, and atomic JSON writes must be used from the first line of persistence code. With those constraints respected, this is a low-ambiguity build.

---

## Key Findings

### Recommended Stack

A Python FastAPI backend (Python 3.11+, FastAPI 0.111+, Uvicorn 0.29+) serves tiles and persists JSON annotations. The frontend is vanilla JS with ES Modules — no build step required for v1. OpenSeadragon 4.1.0 handles DZI tile rendering; Annotorious 3.x (OpenSeadragon plugin) handles the annotation overlay. PDF export uses pdfmake 0.2.x in the browser; CSV export needs no library.

The Python stack is the right choice for a Fitzwilliam handoff — digital humanities teams are more likely to maintain Python than Node.js. FastAPI's `StaticFiles` mount handles the entire tile-serving requirement in one line. No Electron, no Docker, no IIIF server, no React — all add cost with no benefit for a 3-user local tool.

**Core technologies:**
- OpenSeadragon 4.1.0: DZI tile rendering — the only viable option; no alternative has equivalent DZI support
- Annotorious 3.x (OSD plugin): annotation overlay — eliminates coordinate projection logic; purpose-built for OSD
- FastAPI + Uvicorn: local server and tile serving — `StaticFiles` mount handles tiles; Pydantic validates annotation payloads
- pdfmake 0.2.x: client-side PDF generation — runs in browser, no server round-trip, supports embedded image thumbnails
- Vanilla JS ES Modules: no framework overhead — ~5 UI surfaces, no build step needed for v1

**Do not use:** Leaflet/OpenLayers (geographic tile model, wrong for image annotation), Electron (150MB overhead, no UX benefit), SQLite (user chose JSON), React/Vue/Svelte (unjustified at this UI complexity), IIIF image server (overkill for local DZI).

### Expected Features

The full feature set is documented in `FEATURES.md`. Summary for roadmap purposes:

**Must have (table stakes — v1 launch):**
- DeepZoom viewer with pan/zoom — the tool's reason for existing; nothing else works without it
- Series browser with ordered state list — researchers manage 20-25 states; flat navigation is a dead end
- Annotation placement (point, rectangle, freehand) with text note and tag
- Annotation list panel with filter by tag — required to navigate annotations without hunting the image
- Edit and delete annotations (Cmd+Z undo)
- Side-by-side synced comparison with viewport lock — primary research workflow
- Linked annotations across two states — the core differentiator; no existing tool does this
- Independent (state-specific) annotations — degradation/impression marks are single-state observations
- CSV export and PDF annotation report with embedded thumbnails

**Should have (v1.x, after core validation):**
- Keyboard shortcuts for tool switching
- Multiple PDF grouping options (by state vs by change type)
- State metadata fields (date, title, provenance notes)
- Annotation count statistics per state

**Defer to v2+:**
- Opacity blend/overlay comparison — requires image registration (pixel-alignment across states), a separate engineering problem; side-by-side is safer for unregistered images
- Annotator attribution per session
- W3C Web Annotation JSON export (IIIF-compatible)
- Image registration/alignment tool

**Anti-features to avoid:** Real-time multi-user collaboration (websocket + OT overhead for 3 people in the same building), user accounts/auth (OS provides security on a local machine), automated AI change detection (no training data; the scholarly value is human interpretation), full IIIF manifest compliance (protocol overhead, zero interoperability benefit for a local-first tool).

### Architecture Approach

The architecture follows a "dumb tile server, smart browser" pattern. FastAPI serves `.dzi` files and tile directories verbatim via a `StaticFiles` mount — zero image processing server-side. All rendering intelligence lives in OpenSeadragon. Annotations are stored as one `annotations.json` per series directory (co-located with `.dzi` files), written atomically using `os.replace()`. The comparison view wires two OSD instances with a flag-guard sync pattern. PDF export runs entirely client-side via pdfmake, fetching low-zoom thumbnail tiles for embedded images.

**Major components:**
1. FastAPI server (`server/main.py`, `server/routes/`) — static file serving (tiles + frontend); annotation CRUD API; series/state enumeration
2. OSD Viewer — single (`frontend/viewer/single.js`) and comparison (`frontend/viewer/comparison.js`) with flag-guard sync (`frontend/viewer/sync.js`)
3. Annotation overlay (`frontend/annotations/overlay.js`) — SVG layer over OSD canvas; listens to OSD viewport events; stores/displays in image pixel space
4. Annotation store (`frontend/annotations/store.js`) — in-memory single source of truth; syncs to server via `fetch`
5. Export layer (`frontend/export/pdf.js`, `frontend/export/csv.js`) — pure functions over annotation data; no server involvement

**Annotation data model:** W3C-shaped custom schema (not full JSON-LD). `type: "linked"` annotations have two targets (one per state); `type: "independent"` annotations have one. Coordinates stored in image pixel space using `FragmentSelector` (`xywh=x,y,w,h`) for rectangles/points and `SvgSelector` for freehand paths. This is the load-bearing schema decision — it must be finalized before any export work begins.

### Critical Pitfalls

1. **Wrong coordinate space (CRITICAL, HIGH likelihood)** — Store annotation coordinates in image pixel space at capture time (`viewerElementToImageCoordinates`), reproject to screen at display time (`imageToViewerElementCoordinates`). Test by resizing the browser window immediately after placing an annotation. Address in Phase 1 before any annotation overlay work.

2. **Viewport sync feedback loop (CRITICAL, HIGH likelihood)** — Use the flag-guard pattern with `immediately: true` on `panTo`/`zoomTo`. Without `immediately: true`, the follower's own animation event fires and loops. Address in Phase 2 before any linked annotation work.

3. **IMAGE_ROOT not configurable (HIGH, HIGH likelihood)** — Configure `IMAGE_ROOT` via `config.toml` or environment variable at startup; validate it exists and is readable; fail fast with a clear error. Never hardcode. Address in Phase 1.

4. **JSON file corruption (HIGH, MEDIUM likelihood)** — Always use atomic write: write to `annotations.json.tmp`, then `os.replace(tmp, target)`. One-function implementation; must be used from the first annotation write. Address in Phase 1.

5. **PDF OOM with high-resolution crops (MEDIUM, LOW likelihood)** — Fetch thumbnails from a low zoom level of the tile pyramid (level 8-10), not the max level. Cap thumbnail dimensions at ~400x300px in pdfmake. Design this strategy before implementing the full PDF report. Address in Phase 3.

---

## Implications for Roadmap

The architecture has hard sequential dependencies that dictate phase structure. This is not a project where phases can overlap freely — each phase is a prerequisite for the next.

### Phase 1: Foundation — Server, Tile Serving, and Single Viewer

**Rationale:** Nothing else can be built or tested without a working tile server. OpenSeadragon requires HTTP (not `file://`) to load DZI files; this is a hard browser security constraint. The single viewer and coordinate transform are the load-bearing layer for all annotation work in every subsequent phase. Two critical pitfalls (wrong coordinate space, IMAGE_ROOT configuration) must be addressed here, not retrofitted.

**Delivers:**
- FastAPI server with configurable `IMAGE_ROOT` and `StaticFiles` tile serving
- Series and state enumeration API (`/api/series`, `/api/states/:id`)
- Single OSD viewer loading a real HIROX `.dzi` file over HTTP
- Viewport coordinate transform verified (image-space round-trip test)
- Annotation CRUD API with atomic JSON writes (`annotations.json` per series)
- Basic series browser UI (series list to state list to open state)
- State sequence ordering (display + drag-and-drop reorder)

**Features addressed:** DeepZoom viewer, pan/zoom, series browser, state sequence management, annotation data model
**Pitfalls to prevent:** P1 (coordinate space), P3 (IMAGE_ROOT), P4 (JSON corruption), P6 (DZI tile size mismatch — parse TileSize/Overlap per state at series load)

**Research flag:** Standard patterns — no research phase needed. FastAPI StaticFiles and OSD DZI loading are thoroughly documented.

---

### Phase 2: Annotation and Comparison

**Rationale:** Annotation overlay requires a working single viewer (Phase 1). The comparison view requires a working annotation system to validate linked annotation placement. This phase delivers the tool's two core differentiators: the linked annotation workflow and the synced comparison view. Both the flag-guard sync pattern and the comparison-mode coordinate transform (P5) must be validated before linked annotation placement is wired.

**Delivers:**
- Annotation overlay (SVG layer on OSD canvas): point, rectangle, freehand shapes
- Text note and tag with predefined change-type vocabulary + custom entry
- Annotation list panel with filter by tag and jump-to-annotation
- Edit, delete, and undo (Cmd+Z) for annotations
- Side-by-side comparison view: two OSD instances with flag-guard viewport sync
- Independent (state-specific) annotations — scoped to one state, visually distinguished
- Linked annotations (cross-state) — placed in comparison view, two targets per annotation
- Freehand path simplification (Ramer-Douglas-Peucker via Annotorious configuration)

**Features addressed:** All P1 annotation features; side-by-side comparison; linked annotations; independent annotations; annotation list panel
**Pitfalls to prevent:** P2 (viewport sync loop), P5 (coordinate transform in comparison mode), P8 (freehand path accumulation), P9 (linked annotation sync precision)

**Research flag:** Viewport sync and linked annotation placement have known rough edges documented in the OpenSeadragon community. No research phase needed (patterns are documented in ARCHITECTURE.md) but implementation must follow the flag-guard pattern exactly. Validate Annotorious freehand plugin simplification tolerance against real HIROX images before committing.

---

### Phase 3: Export and Polish

**Rationale:** Export is a read-only operation over completed annotation data. It has no architectural dependencies other than a stable annotation store and data model — both delivered by Phase 2. The data model must be stable before export is implemented; this is satisfied by Phase 2. PDF thumbnail strategy (low-zoom tiles, capped dimensions) must be designed before implementation to avoid browser OOM.

**Delivers:**
- CSV export (browser Blob download): annotation id, state, type, text, coordinates, date, tags
- PDF annotation report (pdfmake, client-side): embedded thumbnail crops from low-zoom tile pyramid, annotation text, grouped by state or by change type
- Keyboard shortcuts for common actions (tool switching, navigation)
- State metadata fields (date, title, provenance notes)
- v1.x polish: multiple PDF grouping options, annotation count per state

**Features addressed:** CSV export, PDF report, keyboard shortcuts, state metadata, annotation statistics
**Pitfalls to prevent:** P7 (PDF OOM — use low-zoom tiles for thumbnails, cap at 400x300px)

**Research flag:** pdfmake embedded image support has MEDIUM confidence. Validate thumbnail embedding with a minimal PDF containing one embedded tile before building the full report layout. Fallback: include tile URLs as hyperlinks rather than embedded images if embedding proves problematic.

---

### Phase Ordering Rationale

- **Server before viewer:** OSD cannot be tested against `file://`; HTTP tile serving is a hard prerequisite for all browser work
- **Single viewer before comparison:** The coordinate transform must be verified in the simpler case (one viewer, full-width container) before introducing split-layout complexity that causes P5
- **Annotation CRUD before comparison mode:** The data model and persistence must be stable before linked annotations (a special annotation type) are introduced
- **Sync before linked annotation placement:** Linked annotations are placed in comparison view — the sync mechanism must be verified first (P9)
- **Export last:** Pure read operation; no earlier phase depends on it; can be polished without risk to core functionality

### Research Flags

No additional research phases are recommended. The stack, architecture, and pitfall mitigations are well-documented. Key areas to validate during implementation rather than pre-research:

- **Phase 2 — Annotorious freehand plugin:** Confirm `@annotorious/plugin-tools` freehand simplification tolerance is suitable for mezzotint annotation precision (test with a real HIROX image). Fallback: custom SVG freehand capture with manual Ramer-Douglas-Peucker, as documented in ARCHITECTURE.md Pattern 3.
- **Phase 3 — pdfmake thumbnail embedding:** Validate that fetching a low-zoom tile as a base64 data URL and embedding in pdfmake works at the expected file size before building the full report. This is the only MEDIUM-confidence component in the stack.

---

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | OpenSeadragon, FastAPI, Annotorious verified against official docs and community patterns; pdfmake is MEDIUM on PDF edge cases |
| Features | HIGH | Domain conventions well-established in IIIF/annotation ecosystem; linked annotation as differentiator confirmed by competitor analysis |
| Architecture | HIGH | Flag-guard sync, StaticFiles tile serving, atomic JSON writes — all documented with community-verified implementation patterns |
| Pitfalls | HIGH | Coordinate space and sync loop pitfalls thoroughly documented with specific prevention code; PDF OOM is MEDIUM depending on annotation volume |

**Overall confidence:** HIGH

### Gaps to Address

- **Annotorious freehand plugin maturity:** STACK.md flags Annotorious 3.x freehand via `@annotorious/plugin-tools`. Verify the plugin is stable and its simplification tolerance is appropriate for detail annotation at HIROX resolution before committing in Phase 2. The fallback custom SVG overlay architecture is documented.

- **DZI tile size variance in the actual HIROX dataset:** PITFALLS.md P6 warns that HIROX scans from different sessions may produce DZI pyramids with different tile sizes. Enumerate the actual tile metadata across the Fitzwilliam dataset early in Phase 1 to confirm whether this is a real concern or theoretical.

- **PDF report format validation with curators:** The PDF grouping options (by state vs by change type) should be validated with the Fitzwilliam researchers before the full report layout is built. Start with one grouping in Phase 3 and add the second only after the format is confirmed useful.

---

## Sources

### Primary (HIGH confidence)
- OpenSeadragon documentation (openseadragon.github.io) — DZI tile source, viewport API, coordinate transforms, viewer sync community patterns
- Annotorious documentation (annotorious.dev) — OSD plugin API, W3C data model, shape support, freehand plugin
- FastAPI documentation (fastapi.tiangolo.com) — StaticFiles, Pydantic v2, async file I/O
- W3C Web Annotation Data Model (w3.org/TR/annotation-model/) — body/target/selector schema, FragmentSelector, SvgSelector

### Secondary (MEDIUM confidence)
- OpenSeadragon GitHub issues #213, #1483 — flag-guard viewport sync pattern (community-verified)
- Butterfly Viewer README — synchronized pan/zoom for art research use cases
- Mirador project (projectmirador.org) — multi-up workspace comparison patterns
- pdfmake documentation — embedded image support, document definition model

### Tertiary (validate during implementation)
- Annotorious plugin-tools (freehand) — path simplification tolerance for high-precision art annotation
- pdfmake base64 image embedding at scale — PDF OOM behaviour with many thumbnails

---
*Research completed: 2026-05-05*
*Ready for roadmap: yes*

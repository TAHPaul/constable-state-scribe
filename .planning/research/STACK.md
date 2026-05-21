# Technology Stack

**Domain:** Browser-based local DeepZoom annotation tool (museum research, HIROX mezzotint prints)
**Researched (v1):** 2026-05-05
**Updated (v2):** 2026-05-21
**Confidence:** HIGH (all four areas verified via official docs and Context7)

---

## v1 Stack (unchanged — validated and shipped)

| Component | Choice | Version |
|-----------|--------|---------|
| Backend | Python + FastAPI + Uvicorn | fastapi==0.136.1, uvicorn[standard]==0.46.0 |
| Frontend | Vanilla JS ES Modules, no build step | — |
| Tile rendering | OpenSeadragon | 6.0.2 (vendored) |
| Annotation overlay | Annotorious 3.x (OSD plugin) | vendored annotorious-openseadragon.js |
| Image processing | Pillow | pillow==12.1.0 |
| Data persistence | JSON files on disk, atomic writes | — |
| Export | Python zipfile + Pillow tile-stitching + csv module | stdlib |

The v1 stack decisions, rationale, and what-not-to-use reasoning remain valid and are preserved below.

---

## v2 Stack Additions and Changes

The four new capability areas require **no new packages and no library version bumps**. All changes are configuration, API usage within existing libraries, and data model extensions.

---

### Capability Area 1: Annotation Styling at Runtime

**Goal:** Per-annotation opacity, colour, outline-only mode, visibility toggles, colour groups (by change type / linked vs independent).

#### Recommended Approach

The existing `setStyle` wiring in `frontend/src/annotations/overlay.js` and `main.js` is already the correct integration point. The Annotorious 3.x `setStyle` and `setFilter` APIs fully cover all styling requirements:

**Per-annotation colour and opacity:** `setStyle` accepts a callback `(annotation, state) => DrawingStyle`. The callback receives the full annotation object, so colour and opacity decisions can be driven by any field stored on the annotation (e.g. a `color_group` key inside `fields`, or the existing `tags` array). The callback fires per-annotation on every render; changing the style function and calling `setStyle` again forces a full re-render pass.

**Outline-only mode:** Set `fillOpacity: 0` in the returned style object. No special mode or separate API. The SVG fill rect disappears; only the stroke ring remains.

**Per-annotation visibility toggle:** `anno.setFilter(fn)` where `fn` is `(annotation) => boolean`. Returning `false` hides the annotation from the SVG overlay without removing it from the in-memory store or from `annotations.json`. Call `anno.setFilter()` (no argument) to clear all filters and show everything. This is the official Annotorious 3.x mechanism — confirmed in docs at annotorious.dev/api-reference/openseadragon-annotator/.

**Whole-layer on/off:** `anno.setVisible(false)` / `anno.setVisible(true)` hides or shows the entire annotation SVG layer. Useful for a "hide all annotations" mode.

#### DrawingStyle Properties (Annotorious 3.x, verified via official docs + Context7)

| Property | Type | Default | Notes |
|----------|------|---------|-------|
| `fill` | Color string | `#ffffff` | RGB, RGBA, or hex |
| `fillOpacity` | 0–1 | 0.25 | Set to `0` for outline-only |
| `stroke` | Color string | `#000000` | RGB, RGBA, or hex |
| `strokeOpacity` | 0–1 | 1 | |
| `strokeWidth` | number (px) | 1.5 | |

All five properties are supported by the current vendored file. The `setStyle` callback approach is stable from v3.0 through v3.7.x (latest npm as of May 2026: `@annotorious/openseadragon@3.7.6`).

#### What to Avoid

- Do NOT reach into the Annotorious SVG DOM to set styles directly. Annotorious re-renders SVG elements on every zoom event; any direct DOM mutation is immediately overwritten.
- Do NOT use CSS variables or `:root` overrides on the Annotorious SVG. There is no documented CSS variable surface; the only supported styling path is `setStyle`.
- Do NOT call `setAnnotations` to reload the annotation set as a visibility workaround. It replaces all annotations and triggers unnecessary DOM churn. Use `setFilter` instead.

#### Version / Packages

No version bump. No new packages. The vendored `annotorious-openseadragon.js` already exposes `setStyle`, `setFilter`, and `setVisible`.

---

### Capability Area 2: Per-Annotation Crops at Correct DZI Zoom Level

**Goal:** Per-annotation JPEG crops exported from the DZI pyramid at a resolution appropriate to the annotation box size, with configurable quality, two crops per linked pair, and a clean folder hierarchy.

#### Recommended Approach

The existing `_build_thumbnail` function in `server/routes/export.py` already implements the correct DZI tile-stitching algorithm and level-selection logic. v2 extends it rather than replacing it.

**Level-selection logic — preserve as-is.** The current algorithm picks the lowest level (fewest tiles, smallest network reads) where the padded crop region at that level is at least `target_w` pixels wide. This prevents upscaling from a coarser level when a finer level has enough pixels. For configurable-resolution export crops, `target_w` and `target_h` become parameters driven by the user-supplied quality setting rather than the current hardcoded 400×300.

**Quality setting.** Thread a `quality: int` parameter (range 75–95) through from the export request to `Image.save(format="JPEG", quality=quality)`. The default should remain 85. Maximum archival quality should be 95 — Pillow's docs state that values above 95 disable JPEG DCT compression stages and produce disproportionately large files with no perceptible quality gain (confirmed via Pillow 12.2.0 docs).

**Linked pair crops — two crops per linked pair.** Currently `_build_thumbnail` generates one crop using `_primary_state_id` from the merged row. The `_merge_linked_pairs` function already retains the secondary annotation object (`secondary["state_id"]`); for v2, the ZIP builder iterates both primary and secondary for linked rows and generates two named crops (`{title}_A.jpg`, `{title}_B.jpg`).

**Folder hierarchy.** The v2 ZIP restructure places files as:
```
{series}_{date}.zip
  /csv/annotations.csv
  /crops/{annotation_id}.jpg          (independent)
  /crops/{annotation_id}_A.jpg        (linked primary)
  /crops/{annotation_id}_B.jpg        (linked secondary)
  /metadata/states.csv
  /metadata/series.json
  README.txt
```
This is a ZIP path-string change inside the ZIP builder, not a library change.

#### Pillow APIs Needed (all available in pillow==12.1.0)

| API | Purpose | Already in export.py? |
|-----|---------|----------------------|
| `Image.open(path)` | Load DZI tiles | Yes |
| `Image.new("RGB", size)` | Stitching canvas | Yes |
| `canvas.paste(tile, offset)` | Assemble tile grid | Yes |
| `canvas.crop(box)` | Cut annotation region | Yes |
| `cropped.thumbnail((w, h), Image.Resampling.LANCZOS)` | Downscale to target | Yes |
| `cropped.save(buf, format="JPEG", quality=q)` | Write bytes | Yes — quality param needs threading |

No new Pillow APIs are required.

#### What to Avoid

- Do NOT use max level for all crops regardless of annotation size. A 100×100 px annotation on a gigapixel HIROX image would require reading hundreds of tiles. The existing level-selection math keeps tile I/O proportional to annotation size.
- Do NOT use `quality=100`. This disables JPEG compression stages entirely and produces files 3–5× larger than `quality=95` with no archival benefit.
- Do NOT use `Image.Resampling.NEAREST` for the final resize. `LANCZOS` preserves mezzotint engraving line detail at small output sizes.
- Do NOT add `pillow-simd` or any Pillow fork. The export runs on the researcher's local machine and is not performance-critical; keeping the dependency surface minimal is more important than speed.

#### Version / Packages

`pillow==12.1.0` is current and sufficient. An upgrade to `pillow==12.2.0` (released 2026-04-01) is optional — the release contains security hardening and lazy plugin loading but no API changes relevant to this use case. **No functional reason to bump for v2.**

No new packages needed.

---

### Capability Area 3: DeepZoom Loading Performance on a Slow Network Drive

**Goal:** Reduce tile stutter and blank-frame latency when HIROX pyramids are on an SMB/NAS network drive.

#### Context

The bottleneck on a slow network drive is per-read latency, not bandwidth. Tiles are already pre-generated (DZI format). The FastAPI server runs on localhost and proxies tile bytes from the network-mounted path. Each tile is served over `localhost` HTTP, but the actual file read crosses the network interface.

#### Recommended OSD Configuration Changes in `createViewer` (single.js)

Add these four options to the `OpenSeadragon({...})` call in `frontend/src/viewer/single.js`:

```javascript
maxImageCacheCount: 500,
imageLoaderLimit: 8,
maxTilesPerFrame: 2,
loadDestinationTilesOnAnimation: false,
```

**Rationale:**

`maxImageCacheCount: 500` (default: 200). Researchers switch between 20–25 states repeatedly. At ~40–80 KB per HIROX JPEG tile and a typical viewport showing 9–16 tiles at the working zoom level, 500 cache slots comfortably holds 3–4 recently-viewed states in memory. State switch-backs avoid all network reads for already-cached tiles.

`imageLoaderLimit: 8` (default: 0 = browser max). The FastAPI/Uvicorn server uses HTTP/1.1 over localhost, and modern browsers cap at 6 concurrent requests per host under HTTP/1.1. Setting `imageLoaderLimit` to 8 makes the OSD limit explicit at a safe value aligned with browser behaviour. Setting it lower (e.g. 4) causes visible pan stutter; setting it higher has no benefit.

`maxTilesPerFrame: 2` (default: 1). Loads two tiles per animation frame rather than one. Measurably reduces time-to-initial-render on state switch without flooding the network drive. The OSD test suite uses `maxTilesPerFrame: 3` as the reference "reasonable" value — 2 is conservative and appropriate for network drive latency.

`loadDestinationTilesOnAnimation: false` (default: true). Prevents OSD from firing tile requests for intermediate zoom levels during pan/zoom animations. Only tiles needed at the animation endpoint are requested. This eliminates the burst of wasted requests that occurs during fast navigation across a large print, which is the primary cause of tile backlog on slow drives.

#### What NOT to Change

- Do NOT set `immediateRender: true`. This skips progressive low-res-to-high-res rendering and shows a blank or stale frame while waiting for full-resolution tiles. On a slow drive this is visibly worse than progressive blur.
- Do NOT set `preload: true`. This loads adjacent images in the background and would saturate the network drive while the researcher is actively annotating.
- Do NOT increase `maxTilesPerFrame` above 3. Higher values create request bursts that SMB/NFS connections handle poorly.
- Do NOT enable `loadTilesWithAjax: true`. The FastAPI StaticFiles mount already serves tiles over HTTP via `<img>` tag fetches; AJAX adds per-request overhead with no gain in this architecture.

#### Version / Packages

OSD 6.0.2 is already vendored. These are runtime constructor parameters only. No version bump, no new packages.

---

### Capability Area 4: State/Series Metadata Persistence

**Goal:** Structured fields (paper, condition, inking, Shirley catalogue ref) and free-text notes per state and per series; persisted alongside annotations; included in export.

#### Recommended Approach

**Storage location: extend `annotations.json` from a flat list to a keyed object.** Do not create a new file. `annotations.json` is already series-scoped, atomically written via `os.replace()`, and loaded by the export route. Adding metadata to the same file keeps all series data in one atomic unit.

**v2 `annotations.json` format:**

```json
{
  "annotations": [ ...existing annotation records unchanged... ],
  "state_metadata": {
    "state_001": {
      "paper": "wove",
      "condition": "good",
      "inking": "heavy",
      "shirley_ref": "S-45",
      "notes": "Free text."
    }
  },
  "series_metadata": {
    "paper": "",
    "condition": "",
    "inking": "",
    "shirley_ref": "",
    "notes": ""
  }
}
```

**Backwards compatibility:** The `_load_annotations` function currently does `json.loads(...) → list`. After the format change it must handle both: if the loaded JSON is a `list`, treat it as a v1 file and return `{"annotations": the_list, "state_metadata": {}, "series_metadata": {}}`. This lazy migration means no migration script is needed; the format upgrades on first save.

**New API routes** in `server/routes/annotations.py` (or a new `metadata.py` route file):

```
GET  /api/series/{series_id}/metadata          → returns state_metadata + series_metadata
PUT  /api/series/{series_id}/metadata          → atomic write of metadata section only
```

The PUT reads the current `annotations.json`, merges the new metadata, and writes back atomically via `os.replace()`.

**Pydantic models** in `server/models.py` (pydantic-settings==2.14.0 / Pydantic v2, already installed):

```python
class StateMetadata(BaseModel):
    paper: Optional[str] = None
    condition: Optional[str] = None
    inking: Optional[str] = None
    shirley_ref: Optional[str] = None
    notes: Optional[str] = None

class SeriesMetadata(BaseModel):
    paper: Optional[str] = None
    condition: Optional[str] = None
    inking: Optional[str] = None
    shirley_ref: Optional[str] = None
    notes: Optional[str] = None

class MetadataPayload(BaseModel):
    state_id: Optional[str] = None   # present for state-level updates
    state_metadata: Optional[StateMetadata] = None
    series_metadata: Optional[SeriesMetadata] = None
```

All fields `Optional[str] = None` so a partial update (e.g. updating only the notes field) does not silently wipe other fields.

**Export integration:** The `_build_readme` and ZIP builder in `export.py` include metadata. The cleanest archival layout is:
- `/metadata/states.csv` — one row per state with the structured fields
- `/metadata/series.json` — series-level structured fields + notes

This keeps the annotation CSV (`/csv/annotations.csv`) focused on annotation records and avoids mixing metadata columns with spatial data columns.

#### What to Avoid

- Do NOT store state/series metadata in `project.json`. That file is owned by the series reorder/management UI. Mixing metadata there creates a write-conflict risk when the reorder route and a metadata save occur close together.
- Do NOT create a separate `state_metadata.json` per state directory. The single series-scoped `annotations.json` provides the correct granularity, avoids scattered files, and keeps the atomic write guarantee in one place.
- Do NOT add `jsonschema` as a validation dependency. Pydantic v2 (already present) handles all validation. Extra packages add install friction with no benefit.
- Do NOT use a SQLite database. The project constraint is JSON files alongside image pyramids — inspectable, backupable, not locked to a database engine.

#### Version / Packages

`pydantic-settings==2.14.0` (which pins Pydantic v2) is already installed and sufficient. No version bump needed. No new packages needed.

---

## Summary: v2 Changes

| Area | New Package | Version Bump | What Changes |
|------|------------|-------------|--------------|
| Annotation styling | None | None | `overlay.js` and `main.js`: extend style callback to read `fields` data; add `setFilter` call for per-annotation visibility |
| DZI export crops | None | None (pillow bump optional) | `export.py`: thread `quality` param; generate two crops for linked pairs; restructure ZIP folder paths |
| OSD network performance | None | None | `single.js`: add 4 constructor params to `createViewer` |
| State/series metadata | None | None | New Pydantic models; new API routes; `_load_annotations`/`_save_annotations` handle v1+v2 formats; export includes `/metadata/` folder |

**v2 adds zero new runtime dependencies.**

---

## v1 Stack Decisions (preserved for reference)

### Tile Rendering: OpenSeadragon 6.0.2

The de-facto standard for DeepZoom (.dzi) rendering in browser-based applications. Handles tile-based lazy loading at arbitrary zoom levels, native .dzi format support, robust viewport API for coordinate transforms. Used by IIIF viewers (Mirador, Universal Viewer) and museum digital projects worldwide. No viable alternative with equivalent DZI support.

Do NOT use: Leaflet (geographic tile model, wrong coordinate system), OpenLayers (same issue), PhotoSwipe (full-image loading only — will OOM on HIROX files).

### Annotation Overlay: Annotorious 3.x

Purpose-built as an OpenSeadragon plugin. Handles SVG overlay, coordinate transforms, rectangle drawing, and W3C Web Annotation data model. Stores coordinates in image pixel space natively — the durability requirement for this project.

### Backend: Python + FastAPI + Uvicorn

FastAPI StaticFiles handles tile-serving in one line. Pydantic handles request validation. `os.replace()` atomic writes. Python ecosystem is standard in digital humanities.

### Data Storage: JSON files on disk

Simple, portable, alongside image pyramids, no database setup. Atomic writes via `os.replace()` guarantee no partial-write corruption.

### Export: Python zipfile + Pillow tile-stitching

Server-side ZIP generation with Pillow DZI tile-stitching produces JPEG crops without loading full-resolution images into memory. Client-side CSV via browser Blob API.

### Frontend: Vanilla JS ES Modules

No build step for a 3-user internal tool. ES Modules in modern browsers. Framework cost not justified at this UI complexity.

---

## Source References

- Annotorious DrawingStyle API: https://annotorious.dev/api-reference/drawing-style/
- Annotorious setFilter API: https://annotorious.dev/api-reference/openseadragon-annotator/
- Annotorious setVisible: https://annotorious.dev/api-reference/image-annotator/
- @annotorious/openseadragon (v3.7.6, May 2026): https://www.npmjs.com/package/@annotorious/openseadragon
- OpenSeadragon configuration reference: https://openseadragon.github.io/docs/OpenSeadragon.html
- OpenSeadragon maxTilesPerFrame source: https://github.com/openseadragon/openseadragon/blob/master/test/demo/max-tiles-per-frame.html
- Pillow JPEG quality: https://pillow.readthedocs.io/en/stable/handbook/image-file-formats.html
- Pillow 12.2.0 release notes: https://pillow.readthedocs.io/en/stable/releasenotes/12.2.0.html

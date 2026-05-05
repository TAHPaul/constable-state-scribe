# Phase 1: Foundation - Context

**Gathered:** 2026-05-05
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 1 delivers a working local tile server and browser-based viewer that Fitzwilliam curators can use to open any HIROX DeepZoom image, navigate their print series and state sequences, reorder states, and validate that image-space coordinates are preserved correctly — establishing the foundation every subsequent phase depends on.

Requirements: VIEWER-01, VIEWER-02, VIEWER-03, VIEWER-04

</domain>

<decisions>
## Implementation Decisions

### Series and State Discovery

- **D-01:** Filesystem convention — server auto-discovers series (immediate subdirectories of `IMAGE_ROOT`) and states (numbered subdirectories containing a `.dzi` file). No manifest file required.
- **D-02:** Expected layout: `IMAGE_ROOT/series-name/01/image.dzi` + `image_files/`, `02/image.dzi` + `image_files/`, etc. Each state is its own numbered subdirectory; one `.dzi` + matching `_files/` tile directory per state.
- **D-03:** Display names: directory names used as-is in Phase 1 (e.g. series `spring`, state `01`). Curators name directories meaningfully when setting up IMAGE_ROOT. Human-readable names (title, inventory number) are Phase 2 metadata.
- **D-04:** Browser target: **Chrome/Chromium** — the tool uses the File System Access API (`showDirectoryPicker`) for the initial IMAGE_ROOT selection. No Safari support required.

### Project File (project.json)

- **D-05:** On first launch, the user selects their IMAGE_ROOT folder via `showDirectoryPicker`. The path is also sent to FastAPI so it can serve tiles over HTTP (OSD loads tiles via HTTP, not via File System Access API directly).
- **D-06:** `project.json` is written to IMAGE_ROOT root. Phase 1 contents:
  - `image_root` — absolute path to IMAGE_ROOT
  - `series_order` — per-series array of state subdirectory names in scholarly sequence
  - `metadata` — per-series and per-state stubs with `title: ""` and `inv_nr: ""` fields (empty in Phase 1; editing UI built in Phase 2)
- **D-07:** `project.json` uses atomic writes (`write .tmp → os.replace()`) consistent with the annotation persistence pattern.

### UI Layout

- **D-08:** Primary goal is maximum viewer area — curators spend long periods on a single series, frequently switching between states to check differences.
- **D-09:** Layout structure:
  ```
  +------------------------------------------+
  | [Series: Spring  v]   State 01           |  ← top bar
  +------------------------------------------+
  |                                          |
  |      OSD Viewer (full-width, max height) |  ← viewer area
  |                                          |
  +------------------------------------------+
  | [01][02][03][04][05]...  (filmstrip)     |  ← bottom filmstrip
  +------------------------------------------+
  ```
  - **Top bar:** series switcher dropdown (infrequent use) + current state label
  - **Main area:** single OSD viewer panel, full-width and full remaining height
  - **Bottom filmstrip:** horizontally scrollable thumbnail strip — primary state navigation
  - No persistent left sidebar
- **D-10:** Phase 1 viewer is deliberately positioned as the **left panel** of the future two-panel comparison layout. Phase 2 splits the viewer area in two — no UI rework required. The filmstrip and top bar are unchanged; the top bar gains a `State 01 vs State 03` selector in Phase 2.

### State Ordering Persistence

- **D-11:** Auto-save on every drag-and-drop reorder — no explicit save button. Order persists to `project.json` immediately.
- **D-12:** Reorder UI is a **separate reorder mode**, not in-filmstrip drag. Reason: mezzotint states at different development stages look nearly identical at small thumbnail scale — curators sort by identifier (inventory number), not visual thumbnail.
- **D-13:** Reorder mode shows a **sortable list** of state identifiers. In Phase 1, identifiers are directory names (`01`, `02`, `03`…). In Phase 2, inventory numbers replace them once the metadata editing UI is built.
- **D-14:** Reorder mode is accessed via an Edit/Reorder button in the top bar or filmstrip area.
- **D-15:** Server fallback: if `project.json` is absent or `series_order` field is missing for a series, server falls back to filesystem numeric order of subdirectories.

### Filmstrip Thumbnails

- **D-16:** Thumbnails are sourced from the **lowest zoom level tiles** in the existing `.dzi` pyramid — a FastAPI endpoint reads the lowest tile level and serves it. No pre-generation step, no extra storage; thumbnails are always in sync with the image data.
- **D-17:** Each filmstrip tile shows: **thumbnail image + state number label below + active-state highlight**. The currently-loaded state is visually highlighted so curators always know their position in the sequence.
- **D-18:** Filmstrip is **horizontally scrollable**, all states visible at once (no pagination). Series have 20–25 states — a single scrollable row lets curators scrub through the full sequence quickly.

### Coordinate Validation

- **D-19:** Phase 1 must validate image-space coordinate round-trip before Phase 2 begins. Implementation: a visible debug overlay or browser console test that confirms a coordinate placed at a known image pixel, then re-derived after a browser resize, returns to the same image pixel location.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Project Planning
- `.planning/PROJECT.md` — project context, constraints, coordinate-space requirement, stack decisions, key architectural choices
- `.planning/REQUIREMENTS.md` — all 21 v1 requirements with traceability table; Phase 1 delivers VIEWER-01/02/03/04
- `.planning/ROADMAP.md` — Phase 1 goal, success criteria (5 items), registration-seam note, phase build order

### Critical Constraints (from CLAUDE.md — MUST be followed)
- **Coordinate space:** Always store annotation coordinates in image pixel space (not screen/viewport). Use `viewer.viewport.viewerElementToImageCoordinates()` at capture, `imageToViewerElementCoordinates()` at display.
- **Tile serving:** Browsers cannot load `.dzi` tiles from `file://` — FastAPI must serve all tiles over HTTP via `StaticFiles` mount. Never hardcode `IMAGE_ROOT`.
- **Atomic JSON writes:** Always write `.json.tmp` then `os.replace(tmp, target)` — never truncate-and-write directly.
- **Registration seam:** Leave a clean integration hook for a future image registration algorithm (applied mathematics dept). Do not build registration.

### Stack
- **OpenSeadragon 4.x** — DeepZoom tile rendering (browser-native, no build step)
- **FastAPI + StaticFiles** — tile serving over HTTP
- **Vanilla JS ES Modules** — no build step for v1
- **File System Access API** (`showDirectoryPicker`) — Chrome/Chromium only; used for IMAGE_ROOT selection on first launch

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- None yet — greenfield project. No existing components to reuse.

### Established Patterns
- Atomic JSON writes (`write .tmp → os.replace()`) — established for `annotations.json`; apply the same pattern to `project.json`.
- `IMAGE_ROOT` from config — never hardcoded; validated on startup with fast-fail if missing.

### Integration Points
- FastAPI `StaticFiles` mount at `IMAGE_ROOT` — OSD's `.dzi` path URLs must resolve through this mount.
- `project.json` at IMAGE_ROOT — written by browser (via File System Access API), read by FastAPI on startup to know IMAGE_ROOT and state ordering.
- Coordinate validation point — Phase 1 must expose the OSD coordinate round-trip test so Phase 2 can build on a verified coordinate system.
- Registration seam — architecture must leave a clean hook point (e.g. a developer tab or designated API surface) for future registration algorithm output without building it now.

</code_context>

<specifics>
## Specific Ideas

- Curator workflow: researchers spend weeks on a single series, switching between states frequently — the filmstrip is the primary navigation affordance and must be fast and always visible.
- Reorder mode rationale: mezzotint states look nearly identical at small size; a text-based sortable list with inventory numbers (Phase 2) is more useful than thumbnail drag-and-drop.
- Phase 2 layout expansion: Phase 1 viewer is the left panel of the future two-panel layout — no UI rework when Phase 2 adds the right panel.
- project.json metadata stubs: `title` and `inv_nr` fields on series and states are empty in Phase 1 but reserved so Phase 2 doesn't need to migrate existing project files.

</specifics>

<deferred>
## Deferred Ideas

- **Editable series/state display names within the tool** — user wants curators to edit titles and inventory numbers inside the tool UI; this is Phase 2 scope (v2 requirement: State metadata fields). Phase 1 uses directory names as display names. project.json stubs reserve the fields.
- **Filmstrip drag-and-drop reordering** — direct drag in the filmstrip was considered but rejected because mezzotint states are visually indistinguishable at thumbnail scale. A text-list reorder mode is used instead. No plan to revisit filmstrip drag.

</deferred>

---

*Phase: 1-Foundation*
*Context gathered: 2026-05-05*

# Phase 2: Annotation and Comparison - Context

**Gathered:** 2026-05-06
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 2 delivers the tool's core scholarly capability: curators can place, edit, and manage point and rectangle annotations on HIROX states, attach titles/notes/change-type tags, undo mistakes, view all annotations in a sidebar list, open a side-by-side comparison view of any two states with synced pan/zoom, and place linked annotations that record the same region on both states simultaneously.

Requirements: ANNOT-01, ANNOT-02, ANNOT-04, ANNOT-05, ANNOT-06, ANNOT-07, ANNOT-08, ANNOT-09, ANNOT-10, LINK-01, LINK-02, COMP-01, COMP-02, COMP-03

**Note: ANNOT-03 (freehand) explicitly out of scope for Phase 2** — dropped by researcher as not needed. Point + rectangle only.

</domain>

<decisions>
## Implementation Decisions

### Annotation Shape Types

- **D-01:** Supported shapes: **point** and **rectangle** only. Freehand (ANNOT-03) is explicitly dropped — the researcher confirmed it won't be used. No freehand plugin required.
- **D-02:** Use **Annotorious 3.x** (OpenSeadragon plugin) as the drawing interaction layer only — intercept its events, extract coordinates, store our own JSON structure. Do NOT store W3C Web Annotation format; Annotorious is used for UX, not as a data model.

### Annotation Data Model

- **D-03:** Store annotations in our own JSON structure per annotation:
  ```json
  {
    "id": "<uuid>",
    "type": "point" | "rectangle",
    "state_id": "<state-dir-name>",
    "series_id": "<series-dir-name>",
    "coords": { /* image pixel space — see D-04 */ },
    "linked_annotation_id": "<uuid> | null",
    "fields": { "<field_key>": "<value>", ... },
    "created": "<ISO timestamp>",
    "modified": "<ISO timestamp>"
  }
  ```
- **D-04:** **Coordinates MUST be stored in image pixel space** (CLAUDE.md critical constraint). Use `viewer.viewport.viewerElementToImageCoordinates()` at capture, `imageToViewerElementCoordinates()` at display. Never store screen/viewport coordinates.
- **D-05:** Persistence: one `annotations.json` file per series directory (e.g. `IMAGE_ROOT/spring/annotations.json`). Atomic writes: write `.tmp` then `os.replace()` — same pattern as `project.json`.
- **D-06:** Linked annotations: two separate annotation records, each with `linked_annotation_id` pointing to the other. Breaking the link: nulls `linked_annotation_id` on the surviving record AND deletes the annotation from the other state entirely.

### Annotation Metadata Fields

- **D-07:** Phase 2 launch fields: **title** (short label for sidebar scanning), **note** (free-text observation), **change-type tags** (from vocabulary). All shown in the annotation placement/edit form.
- **D-08:** Fields are extensible via `project.json`. A new `annotation_fields` array defines which fields exist, their keys, labels, and input type (text, tags, select). The frontend renders the form dynamically from this definition. Adding a new field = edit `project.json`, no code change required.
- **D-09:** **Tag vocabulary** is stored in `project.json` as a `vocabulary` array of strings. A **vocabulary editor screen** (separate modal or settings view) lets curators add, remove, and rename terms. Curators can also add custom tags inline when annotating — new inline tags are auto-saved to `project.json`'s vocabulary list.
- **D-10:** `project.json` schema additions for Phase 2:
  - `vocabulary: string[]` — change-type tag vocabulary
  - `annotation_fields: [{ key, label, type }]` — field definitions
  - Initialized with defaults on first annotation: `vocabulary: ["burnishing", "reworking", "degradation"]`, `annotation_fields: [{key:"title", label:"Title", type:"text"}, {key:"note", label:"Note", type:"text"}, {key:"tags", label:"Change type", type:"tags"}]`

### Undo/Redo

- **D-11:** Session-only undo/redo (Cmd+Z / Cmd+Shift+Z). In-memory action stack, cleared on page reload. No disk snapshotting. Covers: place, edit, delete annotation actions.

### Comparison Mode Layout

- **D-12:** **Fixed 50/50 split** — two equal-width OSD viewer panes in the main area. Phase 1 viewer (`viewer-pane--left`) becomes the left pane; Phase 2 creates a matching right pane. Filmstrip stays visible at bottom throughout.
- **D-13:** A **"Compare" toggle button** in the top bar switches between single-view and comparison view. Top bar shows both state labels in comparison mode (e.g. "State 01 | State 03").
- **D-14:** **State selection in comparison mode**: single filmstrip click → loads into left panel (existing behavior). Ctrl/Cmd+click → loads into right panel. No extra UI required.
- **D-15:** **Viewport sync** (COMP-02): pan/zoom in either panel mirrors to the other using the existing flag-guard pattern (CLAUDE.md constraint). Flag guard prevents infinite sync loop between two OSD viewers.

### Annotation Sidebar

- **D-16:** **Always-visible right panel** in single-view mode showing the annotation list for the current state. In comparison mode, one shared sidebar shows annotations for whichever viewer was last clicked ("active" panel).
- **D-17:** Clicking an annotation in the sidebar **pans and zooms the OSD viewer** to center on that annotation's image coordinates.
- **D-18:** **"Pop out" detach button** on the sidebar opens the annotation list in a new browser window. Curators can drag the window to a second monitor for full-width tile viewing on the primary screen. Sync mechanism: `BroadcastChannel` API (same-origin) — changes in the main window push annotation updates to the popup in real time.

### Linked vs. Independent Annotations

- **D-19:** **Annotation type is implicit from view context**:
  - In comparison mode: new annotations are linked by default (automatically mirrors to the other state panel using viewport-synced coordinates)
  - In single-view mode: all annotations are independent
- **D-20:** After placing a linked annotation in comparison mode, the curator can select it and **toggle it to independent** — this removes `linked_annotation_id` from the surviving annotation and **deletes the annotation from the other state entirely**. No copy is kept on the other state.
- **D-21:** Linked annotations are placed by drawing in **either panel** — the shape appears on both states simultaneously using the same image-space coordinates (synced viewport ensures the region is the same on both states).

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Project Planning
- `.planning/PROJECT.md` — project context, constraints, stack decisions
- `.planning/REQUIREMENTS.md` — all v1 requirements; Phase 2 delivers ANNOT-01/02/04–10, LINK-01/02, COMP-01/02/03
- `.planning/ROADMAP.md` — Phase 2 goal, success criteria, registration-seam constraint

### Critical Constraints (CLAUDE.md — MUST be followed)
- **Coordinate space:** Image pixel space for all annotation storage. `viewerElementToImageCoordinates()` at capture, `imageToViewerElementCoordinates()` at display. Never store screen coordinates.
- **Atomic JSON writes:** `.json.tmp` → `os.replace()` for `annotations.json` and `project.json` — same pattern as Phase 1.
- **Viewport sync flag-guard:** Prevent infinite loop between two OSD viewers in comparison mode — this pattern is explicitly required in CLAUDE.md.
- **Registration seam:** Do not build image registration. Leave the architecture open for future integration.

### Phase 1 Foundation (what Phase 2 builds on)
- `.planning/phases/01-foundation/01-CONTEXT.md` — all Phase 1 decisions; layout seam (D-08/D-09/D-10), project.json schema (D-05/D-06), filmstrip patterns
- `frontend/src/viewer/single.js` — `createViewer()` designed for two-panel use; `loadState()`, `resetViewport()` exports; coordinate validation logic
- `frontend/src/main.js` — module-level state, viewer wiring patterns
- `frontend/src/api/client.js` — fetch patterns, `getProjectJson`/`putProjectJson` used by Phase 2 for annotation persistence
- `server/routes/project.py` — atomic write pattern for Phase 2's annotation routes
- `server/main.py` — route registration order (include_router before app.mount)

### Annotorious
- Annotorious 3.x OSD plugin — drawing interaction layer only; events intercepted, coordinates extracted, stored in our own JSON. W3C format not used.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `frontend/src/viewer/single.js` → `createViewer(containerId, dziUrl)` — call twice for comparison mode. Already designed for this use case (Phase 1 comment).
- `frontend/src/viewer/single.js` → `loadState(viewer, dziUrl)` — viewport save/restore already implemented; reuse for right panel.
- `frontend/src/api/client.js` → `getProjectJson()` / `putProjectJson()` — reuse for reading/updating vocabulary and annotation_fields.
- `frontend/src/main.js` — module-level `viewer`, `currentStates`, `currentSeriesId` pattern; Phase 2 extends with `viewerRight`, `currentRightStateId`, `isComparisonMode`.
- `server/routes/project.py` — atomic write pattern (`write .tmp → os.replace()`); copy for `annotations.json` route.

### Established Patterns
- **Atomic JSON write** — established for `project.json`; apply identically to `annotations.json`.
- **`safe_path()`** — HTTP 400 for path traversal; apply to all annotation routes using `series_id`.
- **`get_settings().image_root`** — never hardcode; all annotation routes derive paths from `image_root`.
- **Include router before app.mount** — enforced in `server/main.py`; new annotation router must be registered the same way.
- **Coordinate chain** — `pointFromPixel()` then `viewportToImageCoordinates()` for screen→image; `imageToViewportCoordinates()` then `pixelFromPoint()` for image→screen. Never skip the intermediate step.
- **Named OSD handler pattern** — `viewer.addHandler('event', function named() { viewer.removeHandler('event', named); ... })` prevents handler accumulation (established in Plan 06).

### Integration Points
- `viewer-pane viewer-pane--left` in `index.html` — Phase 2 inserts a matching `viewer-pane--right` div when entering comparison mode; CSS already expects this class.
- Phase 2 adds annotation routes to FastAPI: `GET/POST/PUT/DELETE /api/series/{id}/annotations`.
- `project.json` schema extended: `vocabulary` and `annotation_fields` arrays added on first annotation.
- BroadcastChannel `"annotations-update"` channel — main window → popup window for sidebar detach sync.

</code_context>

<specifics>
## Specific Ideas

- **Dual-monitor workflow**: curators regularly work with a second monitor. The pop-out sidebar directly addresses this — full-width tile viewer on main screen, annotation list on secondary screen. BroadcastChannel keeps them in sync without polling.
- **Linked annotation default**: defaulting to linked in comparison mode removes the cognitive overhead of choosing every time. The "toggle to independent" escape hatch handles the minority of cases where a mark exists on only one state.
- **Vocabulary in project.json**: vocabulary is per-project so different Constable/Lucas series can have their own tailored change-type terms. The vocabulary editor screen lets curators set up terms before beginning annotation work.
- **Field extensibility**: annotation_fields array in project.json means the researcher can add a "certainty" field or "inventory reference" field later without touching code. Phase 2 ships title + note + tags; future fields drop in.
- **Freehand dropped**: saves considerable complexity — no simplification tolerance tuning, no Annotorious freehand plugin, no custom SVG overlay fallback needed. Rectangle captures the same scholarly region annotation need with less implementation risk.

</specifics>

<deferred>
## Deferred Ideas

- **ANNOT-03 (freehand annotations)** — explicitly dropped for Phase 2 by researcher. Not needed for current workflow. Could be revisited post-v1 if annotation practice evolves.
- **Certainty / confidence field** — came up as a candidate Phase 2 field (Confirmed, Probable, Uncertain). Researcher opted not to include at launch. Easy to add later via project.json `annotation_fields`.
- **Drag-out docking panel** — considered as an alternative to pop-out. Rejected in favor of simpler new-window approach. Could be revisited if the pop-out UX proves awkward.
- **Additional PDF grouping options** — already deferred from Phase 1; carry forward to Phase 3.

</deferred>

---

*Phase: 2-Annotation and Comparison*
*Context gathered: 2026-05-06*

# Architecture Research — v2 Integration

**Domain:** Browser-based local image annotation tool (DeepZoom, side-by-side comparison, JSON persistence)
**Researched:** 2026-05-21
**Confidence:** HIGH — based on full read of all server and frontend source files, plus Annotorious 3.x docs

---

## Overview of Existing Architecture (v1 Baseline)

### File Map

```
server/
  main.py                          # FastAPI app; routers registered before StaticFiles mounts
  config.py                        # get_settings() → Settings(image_root, port); lru_cache
  models.py                        # SeriesInfo, StateInfo, ProjectJson (Pydantic)
  routes/
    series.py                      # GET /api/series, GET /api/series/{id}/states,
                                   # GET /api/thumbnail/{series_id}/{state_id}
    annotations.py                 # GET/POST/PUT/DELETE /api/series/{id}/annotations[/{id}]
    project.py                     # GET/PUT /api/project-json
    export.py                      # GET /api/series/{id}/export/csv|zip

frontend/src/
  main.js                          # App entry; wires all modules; comparison mode state machine
  viewer/
    single.js                      # OSD viewer init, loadState, viewport helpers
    sync.js                        # Flag-guard viewport sync between two OSD instances
  annotations/
    overlay.js                     # Annotorious init, setStyle, shape CRUD, tool activation
    store.js                       # In-memory annotation cache; BroadcastChannel
    form.js                        # New/edit annotation panel; vocab editor
    sidebar.js                     # Sidebar list rendering (single + comparison)
    undo.js                        # Undo stack (clearStack only used on series switch)
  series/
    browser.js                     # Series dropdown
    filmstrip.js                   # Filmstrip rendering + lazy thumbnails
    reorder.js                     # Drag-and-drop state reorder modal
  api/
    client.js                      # fetch wrappers for all API endpoints
  export.js                        # Export panel scope toggle + download trigger

IMAGE_ROOT/
  project.json                     # {series_order, vocabulary, annotation_fields, ...}
  {series_id}/
    annotations.json               # Flat array of annotation records
    {state_id}/
      *.dzi
      *_files/
```

### Key Data Structures

**annotations.json record (per-item in flat array):**
```json
{
  "id": "<uuid4>",
  "type": "rectangle",
  "state_id": "state-03",
  "series_id": "constable-mezzotint",
  "coords": { "x": 1200, "y": 800, "w": 400, "h": 300 },
  "fields": { "title": "LA001", "note": "...", "tags": ["burnishing"] },
  "linked_annotation_id": "<uuid4-or-null>",
  "created": "2026-05-11T10:00:00+00:00",
  "modified": "2026-05-11T10:05:00+00:00"
}
```

**project.json:**
```json
{
  "series_order": { "constable-mezzotint": ["state-01", "state-02"] },
  "vocabulary": ["burnishing", "reworking", "degradation"],
  "annotation_fields": [
    { "key": "title", "label": "Title", "type": "text" },
    { "key": "note",  "label": "Note",  "type": "text" },
    { "key": "tags",  "label": "Change type", "type": "tags" }
  ]
}
```

---

## Feature Area 1 — Annotation ID Bug Fix

### Problem

`_next_auto_number()` in `server/routes/annotations.py` counts unique title values matching the prefix pattern. The bug: when creating a linked pair, the RIGHT record is posted with the same title as the left (e.g., `LA001`), so `_next_auto_number` sees that title already exists and assigns `LA002` to the next pair. This means consecutive linked pairs get LA001/LA002 on the left and LA002/LA003 on the right — IDs duplicate or skip.

The root cause: the server counts existing titles to determine the next number, but POST calls for a linked pair happen in rapid sequence and can both see the same pre-save state.

**Existing duplicate IDs on disk:** On save of a fixed create call, any existing annotations.json files with duplicate LA titles are unaffected — the fix only affects new annotations going forward. No migration is needed unless the roadmap explicitly calls for a backfill repair pass.

### Integration Point

`server/routes/annotations.py` — `_next_auto_number()` function and `create_annotation()` route.

The fix must ensure that when the right record of a linked pair is posted (it arrives with a non-empty title already set), `_next_auto_number` is NOT called again. The right record's title is set by the frontend to match the left (`savedLeft.fields.title`), so the server skips auto-numbering when `fields.title` is already non-empty — which is the existing logic (`if not record.get("fields", {}).get("title", "").strip()`). The actual bug is that the right record is posted with an EMPTY title, relying on the server to also assign `LA001`. This means two consecutive POSTs both see 0 existing LA titles and both get assigned `LA001`.

Looking at `main.js _createLinkedAnnotationPair`: the right record is posted with `fields: { title: savedLeft.fields?.title || "", ... }`. If `savedLeft.fields.title` is empty string (it will be, since the server hasn't returned yet when the right POST is built), this collapses to `""`, triggering auto-numbering again. The server-returned `savedLeft` does include the assigned title, so the right POST correctly sends a non-empty title — but only if the caller awaits `savedLeft` before building `rightRecord`. It does await (`const savedLeft = await postAnnotation(...)`). So the right record should carry the assigned title.

The actual bug is more subtle: `_next_auto_number` scans ALL annotations already in the file. But the LEFT annotation was just saved synchronously before this scan. So when the right POST arrives, the left's `LA001` title is already in the file, and `_next_auto_number` returns `LA002` for the right. The right record arrives with `fields.title = "LA001"` (non-empty), so auto-numbering is skipped — unless `savedLeft.fields.title` comes back empty.

**Conclusion:** The bug most likely manifests when `savedLeft` returns with an unexpectedly empty title (possibly a race in a previous broken state), or when `auto_number_prefix` is stripped before the title assignment guard runs. The fix requires a code-level trace during the phase, not a schema change.

### New Files

None.

### Modified Files

- `server/routes/annotations.py` — `_next_auto_number()` and/or `create_annotation()`: tighten the counter logic; add a test assertion verifying consecutive linked pair POSTs produce LA001/LA001 not LA001/LA002.

### Data Flow Change

No data model change. The annotations.json schema is unchanged. On-disk duplicates from before the fix remain; they are not auto-repaired.

---

## Feature Area 2 — Annotation Settings Panel (Opacity, Colour, Visibility)

### How Annotorious 3.x Accepts Runtime Style Changes

`anno.setStyle(fn)` accepts a function `(annotation, state) => StyleProperties`. `StyleProperties` supports: `fill`, `fillOpacity`, `stroke`, `strokeOpacity`, `strokeWidth`. The function receives the Annotorious `ImageAnnotation` object — NOT the app's internal record. The connection between the Annotorious annotation and the app's record is by `annotation.id`, which is the app's UUID.

**The style function is called per annotation per render pass.** Calling `anno.setStyle(newFn)` replaces the function and triggers a re-render of all shapes. This is the correct pattern for live style updates.

Annotorious does NOT support CSS variables or class injection on individual shapes — all styling must go through `setStyle`. SVG class injection is not an officially supported API in Annotorious 3.x.

**Current implementation in `overlay.js`:** `_styleFunction` reads from `_linkedIds` Set and returns two hard-coded style objects (linked: blue `#5b9bd5`, independent: amber `#c89a3a`). To support per-annotation style overrides, the style function must be extended to consult a settings store.

### Where Style Settings Live

Style settings are user preferences, not scholarly data — they should NOT go in `annotations.json`. They belong in `project.json` because:
- `project.json` is already the home for user-configurable view settings (vocabulary, annotation_fields).
- Settings should persist across sessions without being part of the annotation record.
- Style settings are series-scoped (different series might have different colour conventions).

**Proposed project.json extension:**
```json
{
  "annotation_style": {
    "fillOpacity": 0.12,
    "strokeWidth": 2,
    "linked_color": "#5b9bd5",
    "independent_color": "#c89a3a",
    "visibility": {
      "linked": true,
      "independent": true
    },
    "outline_only": false
  }
}
```

Colour groups (by change type): if the roadmap includes colouring by tag, add:
```json
{
  "tag_colors": {
    "burnishing": "#ff6600",
    "reworking": "#00aaff"
  }
}
```

The style function in `overlay.js` reads the settings from a module-level object. `main.js` loads them from `project.json` on startup (already fetched in `form.js _ensureProjectJsonDefaults`), then passes them to a new `setAnnotationStyle(settings)` export in `overlay.js`. When the settings panel saves changes via `PUT /api/project-json`, it calls `setAnnotationStyle(newSettings)` which updates the module-level object and calls `anno.setStyle(_styleFunction)` to re-render.

The visibility toggle ("filter to current state") filters the `_annotations` array passed to `setOverlayAnnotations()` — it does not need style system changes.

### Integration Points

- `overlay.js` — extend `_styleFunction` to read from a module-level settings object; add `setAnnotationStyle(settings)` export.
- `main.js` — on startup, fetch project.json and call `setAnnotationStyle`; wire settings panel save to call `setAnnotationStyle` and `PUT /api/project-json`.
- `project.py` — `GET /api/project-json` already returns the full object; no route changes needed.
- For the right-viewer Annotorious instance (`annoRight` in `main.js`): `annoRight.setStyle()` must also be called when settings change. The right viewer's style function is a separate closure in `main.js`; the same settings object must be accessible there.

### New Files

- `frontend/src/annotations/settings.js` — Settings panel UI component (opacity slider, colour pickers, visibility checkboxes, outline-only toggle). Exports `initSettingsPanel(settings, onSave)`.
- `frontend/src/styles/settings.css` — Panel styles.

### Modified Files

- `frontend/src/annotations/overlay.js` — `_styleFunction` extended; `setAnnotationStyle(settings)` added; `initOverlay()` accepts optional initial settings.
- `frontend/src/main.js` — load annotation_style from project.json on init; wire settings panel; propagate style changes to `annoRight`.
- `IMAGE_ROOT/project.json` — `annotation_style` field added on first save (backward compatible: defaults applied if field absent).

### Data Flow Change

```
User adjusts opacity slider in Settings panel
    ↓
settings.js calls onSave(newSettings)
    ↓
main.js: PUT /api/project-json (updated annotation_style)
    ↓
main.js: setAnnotationStyle(newSettings) [overlay.js]
    ↓
overlay.js: updates _styleSettings; calls anno.setStyle(_styleFunction) + (if annoRight) annoRight.setStyle(...)
    ↓
Annotorious re-renders all shapes with new style
```

---

## Feature Area 3 — State and Series Notes

### Where Notes Fields Live

Notes belong in `project.json`, not in `annotations.json`. Notes are metadata about the state/series itself — not about any individual annotation. Extending `annotations.json` with state-level notes would require the notes to be attached to an annotation record, which is semantically wrong.

**Proposed project.json extension:**
```json
{
  "series_notes": {
    "constable-mezzotint": {
      "paper": "Laid paper, watermarked 1823",
      "condition": "Good, minor foxing",
      "shirley_ref": "R.374",
      "notes": "Free text about the series..."
    }
  },
  "state_notes": {
    "constable-mezzotint": {
      "state-01": {
        "inking": "Heavy inking, aquatint ground visible",
        "condition": "Fine",
        "notes": "Free text about this state..."
      }
    }
  }
}
```

The structured fields (paper, condition, inking, Shirley catalogue ref) are fixed keys. Free-text is a single `notes` string. This is a pure extension to the existing `project.json` blob — no schema migration, backward compatible (absent key = empty state).

### Integration Points

- `project.py` — `GET /api/project-json` and `PUT /api/project-json` already handle arbitrary JSON; no route changes needed.
- `main.js` — wire Notes panel open/close on state load and series change.
- Export route — `export.py` must read `project.json` alongside `annotations.json` to include notes in CSV headers and ZIP metadata.

### New Files

- `frontend/src/series/notes.js` — Notes panel UI (series-level + state-level tabs; structured fields + free-text textarea). Exports `initNotesPanel(seriesId, stateId, projectJson, onSave)`.
- `frontend/src/styles/notes.css`

### Modified Files

- `frontend/src/main.js` — open notes panel on state load; call `notesPanel.update(stateId)` when state switches.
- `server/routes/export.py` — `_build_csv()` optionally prepends state notes as comment rows or adds columns; `_build_readme()` includes series and state notes; ZIP adds `metadata/series_notes.txt` and `metadata/state_notes.txt`.
- `IMAGE_ROOT/project.json` — `series_notes` and `state_notes` keys added on first save.

### Data Flow Change

```
User opens Notes panel for current state
    ↓
notes.js reads state_notes[seriesId][stateId] from already-loaded project.json
    ↓
User edits fields; onSave fires
    ↓
main.js: PUT /api/project-json (updated state_notes entry)
    ↓
project.py: atomic write to project.json
```

On export:
```
export.py: loads project.json alongside annotations.json
    ↓
_build_readme() includes series_notes[series_id] block
ZIP: adds metadata/state_{state_id}_notes.txt for each state with notes
```

---

## Feature Area 4 — Per-Annotation Crops in Export

### Current Export Pipeline

`export.py` `_build_thumbnail()` already implements per-annotation DZI tile stitching:
1. Parses `.dzi` XML for full image dimensions, tile size, overlap, format.
2. Applies 20% padding to the annotation `coords` bbox.
3. Selects the DZI zoom level where the padded crop >= `target_w` (400px).
4. Calculates tile grid coverage for that level.
5. Builds a Pillow canvas; pastes tiles (with overlap correction for interior tiles).
6. Crops canvas to the annotation region.
7. Resizes to target dimensions; returns JPEG bytes.

This function is already correct for the v2 crop pipeline. The key v2 changes are:

1. **Per-annotation crops for linked pairs**: currently, `_merge_linked_pairs` collapses a linked pair to ONE row using the primary record only, so ONE thumbnail is generated per linked pair. v2 requires TWO crops — one per state in the pair. The `_thumbnail_filename` function and ZIP structure must change.

2. **Quality/resolution setting**: `_build_thumbnail` has hard-coded `target_w=400`, `target_h=300`, `quality=85`. v2 needs to accept a quality parameter from the export request.

3. **ZIP folder hierarchy**: currently the ZIP is flat (`thumbnails/*.jpg`). v2 restructures to `/csv`, `/crops`, `/metadata`, `README`.

### Integration Points

`server/routes/export.py`:
- `_merge_linked_pairs()` must be modified to emit TWO rows for linked pairs (one per state), or `_build_zip` must iterate the original annotation list for crops while still using merged rows for CSV.
- `_build_thumbnail()` gains a `quality: int = 85` parameter.
- `export_zip()` route gains `quality: int = 85` query param.
- ZIP structure changes: `annotations.csv` → `csv/annotations.csv`; `thumbnails/*.jpg` → `crops/*.jpg`; `README.txt` → `README.txt` (root); new `metadata/` folder for notes files.

`frontend/src/export.js`:
- Export panel gains a quality dropdown (low/medium/high → 60/85/95 JPEG quality).
- ZIP download URL appended with `&quality=85`.

### Linked Pair Two-Crop Strategy

For a linked pair (LA001 on state-02 and LA001 on state-05):
- Crop 1: `crops/LA001_state-02.jpg` — stitched from state-02's DZI at the annotation bbox
- Crop 2: `crops/LA001_state-05.jpg` — stitched from state-05's DZI at the SAME coords

The existing `_build_thumbnail(image_root, series_id, state_id, coords)` signature already accepts `state_id`, so calling it twice with different state IDs and the same coords is straightforward. No tile stitching logic changes required.

The `_merge_linked_pairs` function currently returns one row per logical annotation. For crops, we need to iterate differently — the simplest approach is to keep `_merge_linked_pairs` for CSV (unchanged), and add a separate `_crop_rows(annotations)` generator that emits one entry per (annotation, state) pair.

### New Files

None (export is entirely server-side).

### Modified Files

- `server/routes/export.py`:
  - `_build_thumbnail()` gains `quality: int = 85` param.
  - New `_crop_rows(annotations)` function — yields `(state_id, coords, filename_base)` for each crop to generate (two per linked pair, one per independent).
  - `export_zip()` route gains `quality` query param; ZIP structure updated to `/csv/`, `/crops/`, `/metadata/`, `README.txt`.
  - `_build_readme()` updated for new folder hierarchy description.
- `frontend/src/export.js` — quality control UI + URL parameter.
- `frontend/src/styles/export.css` — quality selector styles.

### Data Flow Change

```
GET /api/series/{id}/export/zip?scope=series&quality=85
    ↓
export_zip(): loads annotations.json + project.json
    ↓
_build_csv(annotations) → csv/annotations.csv
    ↓
_crop_rows(annotations) → for each (state_id, coords, fname):
    _build_thumbnail(image_root, series_id, state_id, coords, quality=quality) → JPEG bytes
    zf.writestr(f"crops/{fname}.jpg", jpeg_bytes)
    ↓
_build_readme() includes state/series notes if present → README.txt
metadata/series_notes.txt (if series notes exist)
metadata/state_{id}_notes.txt (if state notes exist)
```

---

## Feature Area 5 — Linked Annotation Resize Reliability + Visual Feedback

### Integration Point

This is a pure frontend fix in `main.js`. The existing `onAnnotationUpdate` handler in `main.js` (for the left viewer) and `_rightUpdateHandler` (for the right viewer) already sync coords to the partner. The reliability issue is a race: if the partner PUT fails silently, the shapes diverge. Visual feedback while the partner box updates is a UX-only change.

### Modified Files

- `frontend/src/main.js` — error handling in `onAnnotationUpdate` and `_rightUpdateHandler`; visual feedback (e.g., temporary CSS class on the sidebar item) while partner sync is in flight.

---

## Feature Area 6 — State Reordering and Adding Prints Verification

### Integration Point

State reordering is implemented in `series/reorder.js` (modal UI) and `series.py` `GET /api/series/{id}/states` (reads `series_order` from project.json). Adding a new state to an existing series requires placing the `.dzi` and `_files/` directory under the series directory — the server auto-discovers state dirs on every `GET /api/series/{id}/states` call via `glob("*.dzi")`. No route changes are needed if discovery is working.

The verification task (not a new feature, but a bug-check) requires:
1. Testing that reorder persists correctly via `PUT /api/project-json` from `reorder.js`.
2. Testing that a newly added state directory appears in the filmstrip on the next series load.

### Modified Files

- Potentially `server/routes/series.py` if bugs are found.
- Potentially `frontend/src/series/reorder.js` if reorder callback has bugs.

---

## Backward Compatibility of annotations.json

**No schema changes to annotations.json are required for any v2 feature.** All new data (style settings, state notes, series notes) goes into `project.json` which already handles arbitrary JSON via `GET/PUT /api/project-json`.

The annotation ID bug fix changes server-side counter logic only — it does not add fields to annotation records or change the record format. Existing on-disk records with duplicate IDs remain valid JSON and will be loaded correctly; the duplicates may cause incorrect sidebar rendering until the affected series is re-annotated with correct IDs.

**project.json backward compatibility:** All new keys (`annotation_style`, `series_notes`, `state_notes`) are optional. Absent keys fall back to hardcoded defaults in the consuming code, exactly as `vocabulary` and `annotation_fields` already do in `form.js`.

---

## Suggested Build Order

The build order respects existing dependencies and minimises risk of integration regressions.

**Step 1 — Annotation ID Bug Fix**
Build first because it is a server-only change with no frontend dependencies, it unblocks correct data for all subsequent testing, and it is low risk (touches one function, one route). Fix `_next_auto_number` / `create_annotation` in `annotations.py`. Verify with a series that has existing duplicate IDs — confirm new pairs no longer duplicate.

**Step 2 — Annotation Settings Panel**
Build second because it is self-contained on the frontend, touches `overlay.js` (the style system) before the export pipeline, and the style function extension is a prerequisite for the "filter to current state" visibility toggle which also affects what gets displayed in the sidebar. Requires: `settings.js` (new), `overlay.js` (modified), `main.js` (wired), `project.json` write path (already working).

**Step 3 — State and Series Notes**
Build third because it is a pure data addition (new project.json fields + UI panel), has no dependency on the style system or export restructure, and the notes data must be present before the export pipeline can include it. Requires: `notes.js` (new), `main.js` (wired on state switch), `project.py` (no route change, just schema extension).

**Step 4 — Export Restructure (crops + quality + folder hierarchy)**
Build fourth. Depends on state notes being present in project.json (so the export can include them). The crop pipeline already works for single crops; the extension to two crops per linked pair is additive. Quality parameter is a minor addition. ZIP folder restructure is the highest-risk change (breaks existing export filenames), so it comes after the lower-risk items are stable. Requires: `export.py` (modified), `export.js` (quality UI), `export.css`.

**Step 5 — Linked Annotation Resize Reliability + Visual Feedback**
Build fifth. Self-contained in `main.js`. No data model changes. Requires stable annotation data (Step 1) and stable style rendering (Step 2).

**Step 6 — State Reordering Verification**
Build last. Verification/bug-fix pass only. No new features. If bugs are found, they are isolated to `reorder.js` or `series.py`.

---

## Component Boundaries Summary (v2)

| Component | v2 Change | Files |
|-----------|-----------|-------|
| `annotations.py` | Bug fix: ID counter logic | `server/routes/annotations.py` |
| `overlay.js` | Style function extended; `setAnnotationStyle()` export added | `frontend/src/annotations/overlay.js` |
| `settings.js` | NEW — Settings panel UI | `frontend/src/annotations/settings.js` |
| `notes.js` | NEW — Notes panel UI | `frontend/src/series/notes.js` |
| `export.py` | Two-crop per linked pair; quality param; ZIP folder restructure; notes in metadata | `server/routes/export.py` |
| `export.js` | Quality control UI + URL param | `frontend/src/export.js` |
| `main.js` | Wire settings + notes panels; propagate style to annoRight; improve resize error handling | `frontend/src/main.js` |
| `project.json` | New keys: `annotation_style`, `series_notes`, `state_notes` (all optional, backward compatible) | On-disk data |
| `annotations.json` | No change | — |

---

## Sources

- Annotorious 3.x `setStyle` API: https://annotorious.dev/api-reference/drawing-style
- Annotorious 3.x `AnnotationState` (dynamic styling): https://annotorious.dev/api-reference/annotation-state
- `server/routes/annotations.py` — full read, 2026-05-21
- `server/routes/export.py` — full read, 2026-05-21
- `server/routes/project.py` — full read, 2026-05-21
- `server/routes/series.py` — full read, 2026-05-21
- `frontend/src/annotations/overlay.js` — full read, 2026-05-21
- `frontend/src/annotations/store.js` — full read, 2026-05-21
- `frontend/src/annotations/form.js` — full read, 2026-05-21
- `frontend/src/main.js` — full read, 2026-05-21
- `frontend/src/export.js` — full read, 2026-05-21

---

*v2 integration architecture for: Constable State Scribe*
*Researched: 2026-05-21*

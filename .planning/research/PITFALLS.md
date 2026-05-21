# Pitfalls Research

**Domain:** Browser-based local DeepZoom annotation tool (HIROX mezzotint prints, museum research)
**Researched:** 2026-05-05, updated 2026-05-21 (v2 milestone: specific integration pitfalls)
**Confidence:** HIGH (OSD coordinate system, viewport sync); MEDIUM (PDF export edge cases); HIGH (v2 additions — derived from actual codebase read)

---

## Critical Pitfalls (v1 — original)

### P1 — CRITICAL: Annotation Coordinates Stored in Wrong Space

**Warning signs:** Annotations appear in the right place immediately after creation but shift position after resizing the window, changing zoom level, or reloading.

**Root cause:** Storing coordinates in screen/viewport pixel space (the pixel position on the current browser window) rather than image pixel space. Screen coordinates are ephemeral — they change with window size, zoom level, and device pixel ratio.

**Prevention:**
- At annotation capture time: `viewer.viewport.viewerElementToImageCoordinates(screenPoint)` → store the image-space result
- At annotation display time: `viewer.viewport.imageToViewerElementCoordinates(imagePoint)` → project back to screen
- Test immediately: resize the browser window after placing an annotation; the shape must stay on the same image region

**Phase to address:** Phase 1 (viewer + tile serving). Get this transform right before any annotation overlay work begins.

---

### P2 — CRITICAL: Viewport Sync Feedback Loop

**Warning signs:** When panning one viewer in comparison mode, the viewport oscillates, shakes, or pans exponentially — or both viewers freeze.

**Root cause:** Each OSD viewer's `animation` event triggers the other viewer to move, which triggers its own `animation` event, which triggers the first viewer, creating infinite mutual recursion.

**Prevention:** Use the flag-guard pattern. Two boolean flags (`v1Leading`, `v2Leading`) prevent re-entry:

```javascript
let v1Leading = false, v2Leading = false;

viewer1.addHandler('animation', () => {
  if (v2Leading) return;
  v1Leading = true;
  viewer2.viewport.zoomTo(viewer1.viewport.getZoom(), null, true);
  viewer2.viewport.panTo(viewer1.viewport.getCenter(), true);
  v1Leading = false;
});
// Mirror for viewer2
```

The `immediately: true` parameter on `zoomTo`/`panTo` suppresses OSD's animation easing on the follower — without it, the follower's own animation event fires and loops.

**Phase to address:** Phase 2 (comparison viewer). Must be validated before linked annotation work begins.

---

### P3 — HIGH: .dzi Tile URLs Break if IMAGE_ROOT Changes

**Warning signs:** OpenSeadragon shows a blank grey canvas; browser console shows 404 errors for `.dzi` or tile files; annotations load but images don't.

**Root cause:** The local server serves tiles at a URL derived from `IMAGE_ROOT`. If the researcher moves their image data to a different path, all tile URLs break. If IMAGE_ROOT is hardcoded rather than configured, the tool breaks on any machine that isn't the original developer's machine.

**Prevention:**
- At startup, require `IMAGE_ROOT` to be configured via a config file (`config.json` or `config.toml`) or environment variable, not hardcoded
- On startup, validate that `IMAGE_ROOT` exists and is readable; fail fast with a clear error message
- Document the startup configuration in the README

**Phase to address:** Phase 1 (server setup). Build config loading before hardcoding paths.

---

### P4 — HIGH: JSON File Corruption on Process Crash Mid-Write

**Warning signs:** On next launch, annotations fail to load; JSON parse error; all annotations for a series lost.

**Root cause:** Writing directly to `annotations.json` — if the process crashes between truncating the file and completing the write, the file is left partially written and corrupt.

**Prevention:** Atomic write pattern:
```python
import os, json, pathlib

def save_annotations(path: pathlib.Path, data: dict):
    tmp = path.with_suffix('.tmp')
    tmp.write_text(json.dumps(data, indent=2))
    os.replace(tmp, path)  # Atomic on POSIX; O(1); safe
```

`os.replace()` is guaranteed atomic on POSIX filesystems (Linux, macOS). The old file is never destroyed until the new one is complete.

**Phase to address:** Phase 1 (annotation persistence). Use this pattern from the first write.

---

### P5 — MEDIUM: OSD Coordinate Transform Differs Between Single and Comparison Viewers

**Warning signs:** Annotations appear at the correct position in single-viewer mode but shift when the same annotation is displayed in comparison view (or vice versa).

**Root cause:** In comparison mode, each OSD viewer instance has its own viewport. The viewer element's bounding box (used for screen-to-image coordinate transform) changes when the viewer is placed in a split-layout container vs. a full-width container.

**Prevention:**
- Always use `viewer.viewport.viewerElementToImageCoordinates()` (not `viewer.viewport.viewportToImageCoordinates()`). The former accounts for the viewer element's actual position in the DOM; the latter does not.
- After entering or exiting comparison mode, force-redraw annotation overlays

**Phase to address:** Phase 2 (comparison viewer). Test annotation display in both modes before linking annotation placement to comparison view.

---

### P6 — MEDIUM: DZI Tile Size Mismatch Between Files in a Series

**Warning signs:** Some states load and pan smoothly; others produce jagged tiles, visible seams, or incorrect scale at high zoom.

**Root cause:** HIROX scans from different sessions may produce DZI pyramids with different tile sizes (256px vs 512px) or different overlap values. OpenSeadragon reads these from each `.dzi` descriptor and handles them independently — but if the code assumes all states share the same tile dimensions (e.g., for computing "equivalent zoom level" across two viewers), the comparison will be wrong.

**Prevention:**
- Parse the `TileSize` and `Overlap` values from each `.dzi` XML at series load time; store per-state
- Never assume a shared tile configuration across states
- When syncing viewport zoom between two viewers showing different states, sync by fractional zoom (relative to the image's full extent), not by absolute tile level

**Phase to address:** Phase 1 (tile serving + viewer). Read and store `.dzi` metadata per state during series enumeration.

---

### P7 — MEDIUM: PDF Generation OOM with High-Resolution Image Crops

**Warning signs:** Browser tab freezes or crashes when exporting a large annotation report; particularly when many annotations are present or when the "crop" of an annotated region is large.

**Root cause:** pdfmake encodes images as base64 in the document definition object, which sits in browser memory. Fetching a high-resolution tile crop for each annotation (especially large area annotations at high zoom) can exhaust browser memory for a large report.

**Prevention:**
- For PDF thumbnails, always fetch from a low zoom level of the tile pyramid (e.g., level 8-10, not the max level)
- Compute a sensible thumbnail tile URL from the annotation's image-space bounding box and the `.dzi` tile structure — do not try to fetch and composite individual tiles
- Cap thumbnail dimensions (e.g., 400×300px max) in the pdfmake document definition
- Consider generating PDF in chunks (section by section) if reports become very large

**Phase to address:** Phase 3 (export). Design thumbnail fetching strategy before implementing the full PDF report.

---

### P8 — LOW: Freehand Annotation SVG Paths Accumulate Excessive Points

**Warning signs:** After drawing a freehand path, the annotation overlay lags during subsequent pan/zoom operations; browser performance degrades with many freehand annotations.

**Root cause:** A naive freehand capture records every `mousemove` event as a path point. At typical screen resolution and mouse speed, this generates thousands of points per stroke. Storing and replaying thousands of SVG path points per annotation is expensive.

**Prevention:**
- Apply the Ramer–Douglas–Peucker algorithm to simplify freehand paths before storing (Annotorious applies this automatically if configured; set `simplification` tolerance appropriately for art annotation precision)
- Verify that Annotorious's built-in simplification is enabled and tuned

**Phase to address:** Phase 2 (annotation overlay). Configure simplification at annotation tool setup, not after.

---

### P9 — LOW: Linked Annotation Placement Depends on Viewport Sync Being Exact

**Warning signs:** A linked annotation placed in comparison mode appears at slightly different image coordinates on the two states; the visual marker doesn't align to the same physical area of the print.

**Root cause:** The linked annotation is created by reading the image coordinate from Viewer A and assuming Viewer B shows the same coordinate. This is only true if the sync is pixel-exact. If the sync uses `panTo` with animation (not `immediately: true`), the follower viewer is still animating when the user clicks — the recorded coordinate is stale.

**Prevention:**
- Always use `immediately: true` on sync `panTo`/`zoomTo` calls (already in the flag-guard pattern)
- Before allowing linked annotation placement, add a brief `viewer.addOnceHandler('animation-finish', ...)` wait to confirm sync is settled
- Display a visual indicator ("viewports synced ✓") before the annotation tool is active in comparison mode

**Phase to address:** Phase 2 (comparison + linked annotations).

---

## v2 Integration Pitfalls

The following pitfalls apply specifically to the five v2 feature areas: ID counter repair, resize sync delay, DZI crop zoom level, Annotorious runtime style overrides, and project.json metadata fields. Each entry is grounded in the actual v1 codebase.

---

### P10 — CRITICAL: ID Deduplication Migration Corrupts Linked Pairs

**Warning signs:** After running a migration to renumber duplicate IDs, `linked_annotation_id` values on some records still reference the OLD title (e.g., both records have `"title": "LA005"` after migration but the `linked_annotation_id` UUID field is intact). The symptom is subtle: the duplicate title is cosmetic; the real danger is a migration script that also rewrites UUIDs (the `id` field) as a deduplication key — which breaks every `linked_annotation_id` back-reference in the file.

**Root cause:** The v1 bug was `_next_auto_number` using `len(annotations) + 1`, which re-issued the same number after an edit+create cycle. This creates **title** duplicates (e.g., two records with `fields.title == "LA005"`), NOT `id` duplicates (UUIDs are always unique). A migration that conflates "deduplicate titles" with "deduplicate IDs" will try to change the `id` field, breaking every `linked_annotation_id` cross-reference and every undo-stack reference stored client-side.

**Prevention:**
- The migration must ONLY renumber the `fields.title` string; never touch the `id` (UUID) field.
- Fix strategy: scan `annotations.json` for duplicate titles within the same prefix group; reassign titles sequentially from the highest existing number. Apply the same renumbering to partner records that share the same title (linked pairs share one title by design).
- Before writing, verify: for every record where `linked_annotation_id` is set, the partner UUID still exists in the file.
- Run the migration as a one-shot Python script against a backup copy first; diff the output to confirm no `id` fields changed.
- The `_next_auto_number` fix itself (using a `set` of existing titles rather than `len()`) is already implemented in v1 `annotations.py` line 90–92. The migration only needs to repair existing JSON on disk.

**Phase:** v2 Phase 1 (ID counter fix). Address before any feature that generates new annotations.

---

### P11 — HIGH: Resize Sync Fires updateAnnotation Before Partner PUT Returns

**Warning signs:** After a user resizes a linked annotation shape, the partner shape on the opposite viewer briefly snaps back to its old size, then jumps to the new size (1-2 second delay), or — worse — the resize is lost entirely if the user immediately switches state before the partner PUT completes.

**Root cause:** The current `onAnnotationUpdate` handler in `main.js` (lines 601–633) does two sequential `putAnnotation` calls: first the primary, then the partner. The right-viewer `removeAnnotation` / `addAnnotation` refresh happens synchronously after `await putAnnotation(partner)` returns, so the UI update is blocked by two network round-trips. On a loopback server this is ~2 ms, but any filesystem contention or concurrent export doubles it. The second risk is that `annoRight.removeAnnotation` / `addAnnotation` are called during the async gap — if the user has already switched the right viewer to a different state in that window, `annoRight` is showing the wrong state and the shape is added to the wrong view.

**Prevention:**
- Apply the optimistic UI pattern: update the Annotorious overlay (both left and right) immediately with the new coords from the `updateAnnotation` event geometry, before either PUT returns. Revert on PUT failure.
- Guard the partner refresh with `if (currentRightStateId === partner.state_id)` to confirm the right viewer is still showing the partner's state before calling `annoRight.addAnnotation`.
- Store a `pendingSync` Set of annotation IDs being synced; skip duplicate `updateAnnotation` events for an ID already in flight (prevents the 1-2x re-fire pattern where OSD fires `updateAnnotation` once for the mouse-up and once for the programmatic `addAnnotation` that follows).

**Phase:** v2 Phase 1 (resize sync fix). The optimistic UI guard is the critical change; the state-mismatch guard prevents a subtle data integrity bug.

---

### P12 — HIGH: DZI Zoom Level Selection Ignores Tile Overlap in Pixel Accounting

**Warning signs:** Per-annotation crop thumbnails look correct for small annotations but have a 1-2 pixel misaligned seam at the right or bottom edge for annotations that span multiple tiles. The seam is only visible when the crop region straddles a tile boundary and the chosen DZI level has `Overlap > 0`.

**Root cause:** `_build_thumbnail` in `export.py` (lines 219–231) crops overlap from tile leading edges (`col > 0` / `row > 0`), but it does NOT add the overlap size back when computing the pixel-accurate canvas paste offset. The `paste_x` computation on line 229 uses `(col - col_start) * tile_size`, which is the nominal grid origin — but interior tiles start `overlap` pixels earlier (the overlap strip is part of the tile file). The correct paste position for an interior tile is `(col - col_start) * tile_size - overlap`, because `tile_size` tiles after overlap removal are narrower by `overlap` pixels on their left edge.

**Prevention:**
- When computing `paste_x` / `paste_y` for interior tiles, subtract the overlap:
  ```python
  paste_x = (col - col_start) * tile_size - (overlap if col > col_start else 0)
  paste_y = (row - row_start) * tile_size - (overlap if row > row_start else 0)
  ```
- This bug is latent in v1 because the full-state thumbnail uses only `0_0.{fmt}` (no multi-tile stitching). It only manifests in per-annotation crops that span more than one tile at the chosen level — which is the common case for medium/large annotations at high DZI levels.
- After the fix, verify with a test annotation whose bounding box crosses a tile boundary at the chosen level. The seam between two tiles should be invisible in the output JPEG.

**Phase:** v2 Phase that replaces full-state thumbnails with per-annotation crops. Fix the paste stride before shipping crop exports; do not defer to a post-ship hotfix because the visual defect is directly visible to researchers.

---

### P13 — HIGH: Wrong `max_level` Formula Causes Off-by-One in Level Selection

**Warning signs:** Thumbnails for very large HIROX images (e.g., 40,000 × 30,000 px) are generated from a level that is one step too coarse — the crop appears blurry even when a sharper level is available. Conversely, very small annotations trigger full-resolution tile fetching, producing oversized intermediate canvases.

**Root cause:** `max_level` is computed as `math.ceil(math.log2(max(full_w, full_h)))` (export.py line 166). The DZI specification defines `max_level` as the level at which the image fits in a single `TileSize × TileSize` tile at 1:1 scale — which equals `ceil(log2(max(w, h)))`. This matches the standard, so the formula is correct. However, the loop in lines 187–191 checks `if (crop_w / scale) >= target_w` and breaks at the first level where the crop is wide enough — but `scale = 2^(max_level - lvl)` uses integer exponentiation. If `full_w` is exactly a power of 2 (common with HIROX outputs), `max_level` and `ceil(log2(full_w))` coincide, but the loop can choose `chosen_level = max_level` (full resolution) for even moderate-size crops, making the canvas allocation very large.

**Prevention:**
- Add an explicit cap: never choose a level that would produce an intermediate canvas larger than `4 × target_w * target_h` pixels. This bounds peak memory even for very large annotations.
- The existing fallback `chosen_level = max_level` is safe but can be slow for large images. Prefer stopping the loop one level earlier when `(crop_w / scale) >= 2 * target_w` to avoid allocating an unnecessarily large canvas.
- Test with the actual HIROX image dimensions (recorded in the `.dzi` XML) before finalising the level selection heuristic.

**Phase:** Same phase as P12 (per-annotation crop export). Validate on real HIROX files.

---

### P14 — HIGH: setStyle Replaces the Function Reference — Both Annotorious Instances Must Be Updated

**Warning signs:** After adding the Annotation Settings panel, style changes (e.g., changing the linked annotation stroke colour) apply to the left viewer's annotations but not the right viewer's annotations in comparison mode, or vice versa.

**Root cause:** The system maintains two Annotorious instances: `_anno` (managed by `overlay.js`, module-level) and `annoRight` (managed by `main.js`, created inside `_enterComparisonMode`). The `setStyle` call in `overlay.js` only reaches `_anno`. `annoRight.setStyle(_annotoriousStyleFn)` is called once at creation time (main.js line 275) and once after each annotation load (line 137). If the Settings panel adds a new call to `anno.setStyle(newStyleFn)`, it will reach `_anno` through `overlay.js` exports but not `annoRight`, which holds a stale reference to `_annotoriousStyleFn`.

**Root cause (second form):** `_styleFunction` in `overlay.js` is a closure that reads module-level `_linkedIds`. If the Settings panel calls `_anno.setStyle(newStyleFn)` with a completely new function (not the closure), the `_linkedIds` set is no longer consulted and linked annotations lose their visual distinction from independent ones.

**Prevention:**
- Define the canonical style function once and store it in a module-level variable that both `overlay.js` exports and `main.js` can import. When the Settings panel changes style parameters (e.g., linked stroke colour), update the shared parameters and call `setStyle` on both `_anno` and `annoRight`.
- Do NOT replace the style function reference with a new closure — mutate the shared parameters object that the existing closure reads, then call `setStyle(existingClosure)` again to force a redraw.
- Confirm behaviour: after `setStyle(fn)` is called, Annotorious re-applies the function to every currently-loaded annotation on the next render cycle. No `setAnnotations` re-load is needed.
- Verified by Annotorious docs (annotorious.dev): `setStyle` accepts a function `(annotation, state) => StyleProperties`; calling it again with the same or updated function replaces the stored style expression and triggers a redraw.

**Phase:** v2 phase adding the Settings panel. The two-instance problem must be part of the Settings panel design from the start, not retrofitted.

---

### P15 — MEDIUM: setStyle Does Not Persist — Settings Panel Must Write to project.json

**Warning signs:** The researcher adjusts annotation colours in the Settings panel. After a page reload, all annotations revert to the v1 default colours.

**Root cause:** `anno.setStyle()` is a runtime-only call. Annotorious holds no persistent state. If the Settings panel calls `setStyle` and does nothing else, the style preference is lost on reload.

**Prevention:**
- Store style preferences in `project.json` under a dedicated key (e.g., `annotation_style`). On page load, read `project.json` and call `setStyle` with the stored preferences before loading annotations.
- Use the existing atomic `PUT /api/project-json` endpoint and `putProjectJson()` client function to save changes — no new endpoints needed.
- Guard the load path: if `annotation_style` is absent from `project.json`, fall back to the v1 default style. This preserves backward compatibility with existing `project.json` files that have no such key.

**Phase:** Same phase as P14 (Settings panel). Persistence must be part of the initial implementation.

---

### P16 — MEDIUM: project.json Schema Extension Breaks Existing Reads If Server Validates Strictly

**Warning signs:** After adding `series_notes`, `state_metadata`, or other new top-level fields to `project.json`, the server returns HTTP 422 (Unprocessable Entity) for GET or PUT calls because the Pydantic model in `models.py` does not include the new fields.

**Root cause:** `project.py` currently uses `payload: dict` (an untyped dict) for the PUT endpoint, which accepts any JSON — no strict validation. The GET endpoint returns the raw JSON from disk without schema validation. However, `models.py` defines a `ProjectJson` Pydantic model (`image_root`, `series_order`, `metadata`) that is NOT currently used in the route handlers. If a future refactor wires the Pydantic model to the PUT endpoint (a natural improvement), new fields added by the Settings/metadata feature will be silently stripped by Pydantic's default behaviour unless `model_config = ConfigDict(extra="allow")` is set.

**Root cause (second form):** `form.js` calls `getProjectJson()` and reads `projectJson.annotation_fields`, `projectJson.vocabulary`, etc. If a new metadata write path mutates the `projectJson` object in memory and then calls `putProjectJson(projectJson)`, all existing fields are preserved only if the in-memory object was loaded fresh from the server in the same call. Stale in-memory `projectJson` objects (loaded at form open time, used at form save time) will overwrite concurrent changes from another browser tab or the Settings panel.

**Prevention:**
- Always read the current `project.json` from the server immediately before writing — never use a cached in-memory copy for the write payload. The pattern is `const pj = await getProjectJson(); pj.newField = value; await putProjectJson(pj);`.
- Add new top-level keys alongside existing ones; never replace the whole object with a partial schema.
- If the Pydantic model is tightened, add `model_config = ConfigDict(extra="allow")` to `ProjectJson` in `models.py` so unknown fields are passed through, not rejected.
- Do not add required fields with no default to `ProjectJson` — existing `project.json` files on disk will fail validation on first read.

**Phase:** v2 phase adding state metadata / series notes fields. The read-before-write pattern is the critical discipline.

---

### P17 — MEDIUM: State Metadata Storage Location Creates Series/State Ownership Ambiguity

**Warning signs:** The researcher adds a "date" field to a state, but the server has no canonical location for per-state metadata — it is unclear whether it lives in `project.json` (series-level), a per-state `state.json` file, or inside `annotations.json`.

**Root cause:** `project.json` already stores `series_order` (a per-series dict). Adding per-state metadata here is natural but makes the file grow linearly with the number of states. The `series.py` `list_states` endpoint already reads `project.json` to recover ordering; adding per-state metadata there means a single file is now the authoritative source for ordering, metadata, and annotation style. Concurrent writes from separate browser tabs (one saving metadata, another reordering) create a last-write-wins race on the same file.

**Prevention:**
- Store per-state metadata (date, title, provenance) in `project.json` under a `state_metadata` key that mirrors the `series_order` structure: `{"series_id": {"state_id": {"date": "...", "title": "..."}}}`. This keeps one file as the authoritative source and is consistent with the existing pattern.
- The race condition is acceptable for a single-user local tool. Mitigate with the read-before-write pattern (P16 above) so concurrent saves merge rather than overwrite.
- Do NOT store metadata inside `annotations.json` — that file belongs to annotation data, not image provenance. Mixing them makes the export schema ambiguous.
- Do NOT create a per-state `state.json` file — it requires a new API endpoint, new directory scan logic, and new atomic-write plumbing for negligible benefit in a single-user tool.

**Phase:** v2 phase adding state metadata. Decide storage location before writing any code; changing it later requires a data migration.

---

### P18 — LOW: Annotorious setStyle With a New Function Clears the AnnotationState.selected Highlight

**Warning signs:** After the Settings panel calls `anno.setStyle(newFn)`, clicking an annotation no longer shows the selection highlight (the handle squares disappear or the selected-state visual feedback breaks).

**Root cause:** Annotorious passes an `AnnotationState` object as the second argument to a style function. The object includes `state.selected` (boolean). If the Settings panel provides a style function that ignores the second argument (only uses `annotation`), selected-state styling is silently dropped, making it hard for the researcher to tell which annotation is selected.

**Prevention:**
- The Settings panel style function must accept both arguments: `(annotation, state) => { ... }`.
- Preserve selected-state feedback: `if (state.selected) return { ...baseStyle, fillOpacity: 0.4, strokeWidth: 3 };`.
- Verified from Annotorious docs: `AnnotationState` includes `selected` (boolean) and `hovered` (boolean).

**Phase:** Same phase as P14/P15 (Settings panel).

---

### P19 — LOW: Linked Annotation ID Fix Must Handle Both Title and linked_annotation_id Consistency

**Warning signs:** After the title deduplication migration, some linked pairs have mismatched titles (left record has "LA005", right record still has the old duplicate "LA005" that was renumbered to "LA006") because the migration updated only the primary record's title and not its partner's title.

**Root cause:** Linked annotation pairs are designed to share one title (both records carry `fields.title == "LA005"` by design). The migration must propagate every title renaming to the partner record. The partner is identified by `linked_annotation_id` (a UUID), which is stable across the migration.

**Prevention:**
- After resolving the new title for a record, immediately look up its partner via `linked_annotation_id` and apply the same new title to the partner.
- Verify: after migration, for every UUID pair `(a.id, b.id)` where `a.linked_annotation_id == b.id` and `b.linked_annotation_id == a.id`, confirm `a.fields.title == b.fields.title`.
- The migration is a one-shot script; add an assertion at the end that exits non-zero if any linked pair has mismatched titles.

**Phase:** v2 Phase 1 (ID counter fix). Part of the same migration script as P10.

---

## Pitfall Risk Matrix

### v1 Pitfalls

| Pitfall | Severity | Likelihood | Phase |
|---------|----------|------------|-------|
| P1 — Wrong coordinate space | CRITICAL | HIGH | Phase 1 |
| P2 — Viewport sync loop | CRITICAL | HIGH | Phase 2 |
| P3 — IMAGE_ROOT not configurable | HIGH | HIGH | Phase 1 |
| P4 — JSON corruption | HIGH | MEDIUM | Phase 1 |
| P5 — Coord transform in comparison mode | MEDIUM | MEDIUM | Phase 2 |
| P6 — DZI tile size mismatch | MEDIUM | MEDIUM | Phase 1 |
| P7 — PDF OOM with large crops | MEDIUM | LOW | Phase 3 |
| P8 — Freehand path point accumulation | LOW | MEDIUM | Phase 2 |
| P9 — Linked annotation sync precision | LOW | MEDIUM | Phase 2 |

### v2 Pitfalls

| Pitfall | Severity | Likelihood | Feature Area | v2 Phase |
|---------|----------|------------|--------------|----------|
| P10 — ID migration corrupts linked pairs | CRITICAL | HIGH | ID counter fix | Phase 1 |
| P11 — Resize sync fires before partner PUT returns | HIGH | HIGH | Resize sync | Phase 1 |
| P12 — Tile overlap ignored in paste stride | HIGH | HIGH | Per-annotation crops | Phase 2 |
| P13 — Off-by-one in level selection | HIGH | MEDIUM | Per-annotation crops | Phase 2 |
| P14 — setStyle only reaches one Annotorious instance | HIGH | HIGH | Settings panel | Phase 3 |
| P15 — setStyle not persisted to project.json | MEDIUM | HIGH | Settings panel | Phase 3 |
| P16 — project.json schema extension breaks existing reads | MEDIUM | MEDIUM | Metadata fields | Phase 3 |
| P17 — State metadata storage location ambiguity | MEDIUM | MEDIUM | Metadata fields | Phase 3 |
| P18 — setStyle clears selection highlight | LOW | MEDIUM | Settings panel | Phase 3 |
| P19 — Linked pair title mismatch after migration | LOW | HIGH | ID counter fix | Phase 1 |

---

*Pitfalls research for: Constable State Scribe — browser-based local DeepZoom annotation tool*
*Original: 2026-05-05 | Updated for v2 milestone: 2026-05-21*

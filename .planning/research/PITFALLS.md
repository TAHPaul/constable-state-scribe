# Pitfalls Research

**Domain:** Browser-based local DeepZoom annotation tool (HIROX mezzotint prints, museum research)
**Researched:** 2026-05-05
**Confidence:** HIGH (OSD coordinate system, viewport sync); MEDIUM (PDF export edge cases)

---

## Critical Pitfalls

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

## Pitfall Risk Matrix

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

---

*Pitfalls research for: Constable State Scribe — browser-based local DeepZoom annotation tool*
*Researched: 2026-05-05*

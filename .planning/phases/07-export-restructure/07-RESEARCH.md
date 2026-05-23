# Phase 7: Export Restructure - Research

**Researched:** 2026-05-23
**Domain:** Python ZIP/file I/O, tile-stitching correction, SHA-256 manifest, CSV generation, frontend quality toggle
**Confidence:** HIGH — all findings verified by direct code inspection of the existing codebase

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions
- **D-01:** Linked pair crops named `{annotation_id}_{state_id}.jpg` — one file per state, own bbox coords.
- **D-02:** Independent crops retain `{state_id}_{title}.jpg` (Pitfall 8 mitigation preserved).
- **D-03:** CSV gains `crop_filename` column (last column). Linked pairs: two filenames `"; "` separated. Independent: single filename. Missing crops still listed in CSV.
- **D-04:** `_merge_linked_pairs` refactored to produce two rows per linked pair to support two-crop generation. ZIP loop iterates these rows.
- **D-05:** `/metadata/states.csv` — one row per state. Column order: `state_id`, then fields from `project.json.state_metadata_fields` in key order, then `notes`. Absent states still appear with blank values.
- **D-06:** `metadata/series_notes.txt` — always present, may be empty.
- **D-07:** No separate state-notes text file — `notes` is a column in `states.csv`.
- **D-08:** Three quality preset buttons: Low (75), Medium (85, default active), High (95). Reuse `.export-scope-btn` / `.is-active` pattern.
- **D-09:** Quality as `?quality=75` query param on existing endpoint; server default = 85 (backward-compatible).
- **D-10:** WR-01 tile overlap fix is a hard requirement — interior tile `paste_x`/`paste_y` must subtract accumulated overlap.
- **D-11:** ZIP structure: `/csv/annotations.csv`, `/crops/`, `/metadata/states.csv`, `/metadata/series_notes.txt`, `README.txt`, `manifest.txt`.
- **D-12:** `manifest.txt` format: `{sha256}  {filename}` (two spaces, GNU `sha256sum`-compatible). Every file except `manifest.txt` itself is listed.

### Claude's Discretion
None noted in CONTEXT.md.

### Deferred Ideas (OUT OF SCOPE)
None — discussion stayed within phase scope.
</user_constraints>

---

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| EXPORT-03 | ZIP organised into `/csv`, `/metadata`, `/crops`, `README.txt`, `manifest.txt` | D-11 ZIP structure; `zipfile.writestr("csv/...")` works natively — verified |
| EXPORT-04 | Each annotation has a JPEG crop at correct DZI zoom level | `_build_thumbnail` tile-stitching + WR-01 fix; quality param threading |
| EXPORT-05 | Each linked pair exports two crops — one per state | D-04 `_merge_linked_pairs` refactoring produces two rows; ZIP loop iterates |
| EXPORT-06 | User can select Low/Medium/High quality before downloading | D-08/D-09 toggle-button + `?quality=` query param pattern verified |
| EXPORT-07 | Manifest lists all files with SHA-256 checksums | `hashlib.sha256` (stdlib); accumulator dict pattern verified |
| EXPORT-08 | State metadata and series notes included in `/metadata/` | `_read_annotations_file` + project.json `state_metadata_fields` access verified |
| EXPORT-09 | CSV and crop filenames cross-reference by annotation ID | `crop_filename` column; `_sanitize_zip_component` reused |
</phase_requirements>

---

## Summary

Phase 7 restructures an existing, working ZIP export into a scholarly archive. The core tile-stitching logic (`_build_thumbnail`) is sound and reusable; changes are additive: a new folder hierarchy, two crops per linked-annotation pair, quality control, metadata files, and a SHA-256 manifest. One critical bug (WR-01 — interior tile `paste_x`/`paste_y` off-by-one) must be fixed as a hard requirement.

The data model changes from Phase 6 are already in place: `_read_annotations_file()` returns the full keyed-object with `state_notes` and `series_notes`. `project.json` already carries `state_metadata_fields` (or falls back to `_DEFAULT_STATE_METADATA_FIELDS`). The Phase 7 export functions need to call `_read_annotations_file` instead of (or in addition to) `_load_annotations` to access the notes and metadata for the archive.

The frontend change is minimal: add a quality toggle group (three buttons: Low/Medium/High) to the existing export panel in `index.html`, wire them in `export.js` using the same `.export-scope-btn`/`.is-active` pattern already proven for the scope toggle, and append `&quality={value}` to the download URL.

**Primary recommendation:** Keep `_merge_linked_pairs` focused on the ZIP/crop use case (two rows per linked pair) and update `_build_csv` to re-merge pairs into one CSV row with two filenames in `crop_filename`. Add a `_get_series_states` helper for ordered state enumeration, and use a manifest-entry accumulator dict to build `manifest.txt` without a second ZIP pass.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| ZIP archive construction | API / Backend | — | Pillow tile-stitching is CPU-bound; ZIP built in-memory server-side (existing pattern) |
| SHA-256 manifest | API / Backend | — | Must hash final byte content; computed server-side before client receives ZIP |
| Quality selection UI | Browser / Client | — | Three preset buttons wired to download URL; no server state involved |
| State metadata for export | API / Backend | — | Reads `annotations.json` and `project.json`; no client involvement in export path |
| Folder hierarchy | API / Backend | — | `zipfile.writestr("csv/...")` path prefix; transparent to client |

---

## Standard Stack

### Core (all already in requirements.txt — no new installs)
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| `zipfile` | stdlib | ZIP archive construction | Already used in export.py; subfolder paths work natively [VERIFIED: tested in session] |
| `hashlib` | stdlib | SHA-256 digest for manifest | `sha256` in `hashlib.algorithms_available` on Python 3.14 [VERIFIED: tested in session] |
| `csv` | stdlib | CSV generation (states.csv, annotations.csv) | Already used in `_build_csv`; pattern identical [VERIFIED: export.py line 1] |
| `Pillow` | 12.1.0 | Image stitching and JPEG encoding with quality | Already used in `_build_thumbnail`; `quality=` param to `.save()` [VERIFIED: requirements.txt] |
| `io.BytesIO` / `io.StringIO` | stdlib | In-memory buffers for ZIP and CSV | Already the pattern in export.py; no disk writes needed [VERIFIED: export.py lines 353-365] |

**No new dependencies required for Phase 7.** [VERIFIED: requirements.txt, direct Pillow/hashlib/zipfile tests]

---

## Architecture Patterns

### System Architecture Diagram

```
Client (browser)
  └─ clicks Export ZIP button (with scope + quality state)
       └─ triggerDownload(url + ?scope=... + ?quality=...)
            └─ GET /api/series/{id}/export/zip
                 │
                 ├─ _read_annotations_file(series_id)
                 │    └─ returns {annotations, state_notes, series_notes}
                 │
                 ├─ GET project.json → state_metadata_fields
                 │
                 ├─ _get_series_states(series_id) → ordered [state_id, ...]
                 │
                 ├─ _merge_linked_pairs(annotations) → rows (2 per pair, 1 per IA)
                 │    ├─ row with own state_id + coords → _build_crop(..., quality)
                 │    └─ row with partner state_id + coords → _build_crop(..., quality)
                 │
                 ├─ _build_csv(annotations) → annotations.csv text (with crop_filename col)
                 │
                 ├─ _build_states_csv(states, state_notes, state_metadata_fields) → states.csv
                 │
                 ├─ ZipFile (in-memory)
                 │    ├─ csv/annotations.csv
                 │    ├─ crops/{annotation_id}_{state_id}.jpg  (one per expanded row)
                 │    ├─ metadata/states.csv
                 │    ├─ metadata/series_notes.txt
                 │    ├─ README.txt
                 │    └─ manifest.txt  ← SHA-256 of all preceding entries
                 │
                 └─ StreamingResponse(zip bytes, application/zip)
```

### Recommended Project Structure (no changes to directory layout)
```
server/routes/
├── export.py          # all changes in this file
frontend/src/
├── export.js          # add quality toggle wiring
frontend/src/styles/
├── export.css         # add export-quality-btn style (reuse scope-btn vars)
frontend/
├── index.html         # add quality toggle group HTML
```

### Pattern 1: Manifest Accumulator
**What:** Compute SHA-256 of each file's bytes *before* adding to the ZIP, collect in a dict, then build manifest text and add last.
**When to use:** Building `manifest.txt` that covers all other entries without a second ZIP pass.
**Example:**
```python
# Source: verified in session via Python 3.14 + hashlib + zipfile
import hashlib, io, zipfile

manifest_entries: dict[str, str] = {}  # path → hex digest

def _zf_add(zf: zipfile.ZipFile, path: str, content: bytes | str) -> None:
    """Add content to ZIP and record its SHA-256 in manifest_entries."""
    b = content.encode("utf-8") if isinstance(content, str) else content
    manifest_entries[path] = hashlib.sha256(b).hexdigest()
    zf.writestr(path, content)

# ... add all entries via _zf_add ...

# After all entries, build manifest (manifest.txt itself is NOT in the manifest)
manifest_lines = [f"{h}  {p}" for p, h in sorted(manifest_entries.items())]
zf.writestr("manifest.txt", "\n".join(manifest_lines) + "\n")
```
Note: `manifest_entries` must be a closure variable or parameter — not a module-level global, to remain thread-safe per request.

### Pattern 2: Expanded Crop Rows (D-04 Refactoring)
**What:** `_merge_linked_pairs` returns two rows per linked pair (one per state), each carrying that annotation's own `state_id` and `coords`. Independent annotations produce one row as before.
**When to use:** ZIP crop loop; each row drives one `_build_crop()` call.

Each row dict (for both linked and independent) must carry:
- `annotation_id` — shared title (e.g. `"LA001"`)
- `state_id` — the specific state this row's crop comes from
- `coords` — this annotation's own bounding box
- `type` — `"LA"` or `"IA"`
- `_is_linked` — boolean (True for LA rows)
- `crop_filename` — computed from D-01/D-02 naming rules

For linked pair row 1 (state-01): `crop_filename = "LA001_state-01.jpg"`
For linked pair row 2 (state-02): `crop_filename = "LA001_state-02.jpg"`
For independent (state-03): `crop_filename = "state-03_IA001.jpg"`

**CSV impact:** `_build_csv` must produce ONE row per logical annotation. It re-merges linked-pair rows by grouping on `annotation_id` — collect both `crop_filename` values into a `"; "`-separated string for the `crop_filename` column. Independent rows pass through unchanged.

### Pattern 3: Quality Parameter Threading
**What:** Add `quality: int = 85` to `export_zip` endpoint; pass through to `_build_crop`.
**When to use:** Every `_build_crop` call in the ZIP loop.
**Example:**
```python
# Server endpoint
@router.get("/series/{series_id}/export/zip")
async def export_zip(
    series_id: str,
    scope: str = "series",
    state_id: str = "",
    quality: int = 85,        # NEW — D-09
):
    ...

# _build_thumbnail signature extension
def _build_thumbnail(
    image_root: Path,
    series_id: str,
    state_id: str,
    coords: dict,
    padding: float = 0.2,
    target_w: int = 400,
    target_h: int = 300,
    quality: int = 85,        # NEW — thread through to cropped.save()
) -> bytes | None:
    ...
    cropped.save(out, format="JPEG", quality=quality)  # was hardcoded 85 at line 249
```

### Pattern 4: States CSV Generation
**What:** Enumerate all states in series-order, join with `state_notes`, emit one row per state.
**When to use:** Building `/metadata/states.csv` in `export_zip`.
**Example:**
```python
# Source: verified via Python csv module + _read_annotations_file data model
def _build_states_csv(
    states: list[str],
    state_notes: dict,
    state_metadata_fields: list[dict],
) -> str:
    buf = io.StringIO()
    writer = csv.writer(buf)
    field_keys = [f["key"] for f in state_metadata_fields]
    writer.writerow(["state_id"] + field_keys + ["notes"])
    for state_id in states:
        entry = state_notes.get(state_id, {})
        field_vals = [entry.get("fields", {}).get(k, "") for k in field_keys]
        writer.writerow([state_id] + field_vals + [entry.get("notes", "")])
    return buf.getvalue()
```

### Pattern 5: State Discovery for Export
**What:** Enumerate ordered states for a series from disk, respecting `project.json.series_order`.
**When to use:** `_get_series_states(series_id)` helper — needed so `states.csv` rows are in natural order.
**Example:**
```python
def _get_series_states(settings, series_id: str) -> list[str]:
    """Return ordered state_ids for a series (mirrors series.py list_states logic)."""
    series_dir = safe_path(settings.image_root, series_id)
    # Read saved order from project.json (same as series.py lines 43-51)
    pj_path = settings.image_root / "project.json"
    saved_order = None
    if pj_path.exists():
        try:
            data = json.loads(pj_path.read_text(encoding="utf-8"))
            saved_order = data.get("series_order", {}).get(series_id)
        except (json.JSONDecodeError, OSError):
            pass
    state_dirs = [d.name for d in sorted(series_dir.iterdir())
                  if d.is_dir() and list(d.glob("*.dzi"))]
    if saved_order:
        ordered = [s for s in saved_order if s in state_dirs]
        ordered += [s for s in state_dirs if s not in ordered]
        return ordered
    return state_dirs
```

### Pattern 6: project.json Read in Export Context
**What:** Read `state_metadata_fields` directly from `project.json`, falling back to defaults.
**When to use:** Inside `export_zip` before building `states.csv`.
**Example:**
```python
# Import from project.py (same module already in server/routes/)
from server.routes.project import _DEFAULT_STATE_METADATA_FIELDS

def _get_state_metadata_fields(settings) -> list[dict]:
    pj_path = settings.image_root / "project.json"
    if pj_path.exists():
        try:
            data = json.loads(pj_path.read_text(encoding="utf-8"))
            return data.get("state_metadata_fields", _DEFAULT_STATE_METADATA_FIELDS)
        except (json.JSONDecodeError, OSError):
            pass
    return _DEFAULT_STATE_METADATA_FIELDS
```

### Pattern 7: Frontend Quality Toggle
**What:** Three buttons in `#export-panel` using `.export-scope-btn`/`.is-active` CSS. Module-level `_quality` state in `initExportPanel`. Appended to download URL as `&quality={_quality}`.
**When to use:** `export.js` — identical wiring to existing scope toggle.
**Example:**
```javascript
// Source: mirrors existing scope toggle pattern in export.js lines 30-37
let _quality = 85;  // default matches server default (D-08)

document.querySelectorAll(".export-quality-btn").forEach(btn => {
    btn.addEventListener("click", () => {
        _quality = parseInt(btn.dataset.quality, 10);
        document.querySelectorAll(".export-quality-btn").forEach(b =>
            b.classList.toggle("is-active", b === btn)
        );
    });
});

// In ZIP download handler:
const url = `/api/series/${encodeURIComponent(seriesId)}/export/zip`
    + `?scope=${_scope}&state_id=${encodeURIComponent(stateId)}&quality=${_quality}`;
```

HTML addition to `index.html` (inside `#export-panel`, after scope row, before actions):
```html
<div class="export-scope-row">
    <span class="export-scope-label">Image quality:</span>
    <div class="export-scope-toggle" role="group" aria-label="Export image quality">
        <button class="export-quality-btn export-scope-btn" data-quality="75">Low</button>
        <button class="export-quality-btn export-scope-btn is-active" data-quality="85">Medium</button>
        <button class="export-quality-btn export-scope-btn" data-quality="95">High</button>
    </div>
</div>
```
No new CSS required — `.export-scope-btn` and `.is-active` styles already cover the visual.

### Anti-Patterns to Avoid
- **Re-opening the ZIP to compute manifest:** Avoid reading back all ZIP entries for hashing. Computing hashes *before* `zf.writestr()` (accumulator pattern) is simpler and avoids a second in-memory pass. [VERIFIED: Strategy A tested in session]
- **Module-level `manifest_entries` dict:** Makes the handler non-thread-safe. Always use a local variable within the request function. [ASSUMED — standard Python concurrency hygiene]
- **Calling `_load_annotations` for metadata:** `_load_annotations` returns only the annotations list. For Phase 7, call `_read_annotations_file` to get `state_notes` and `series_notes` in one read. [VERIFIED: annotations.py lines 59-97]
- **Skipping `_sanitize_zip_component` on new filenames:** All annotation_id and state_id values written into ZIP paths must be sanitised. [VERIFIED: `_sanitize_zip_component` at export.py line 262]
- **Writing `manifest.txt` before other entries:** Manifest must be last (covers all other entries). [VERIFIED: logic requirement]

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| ZIP archive | Custom tar/file writer | `zipfile.ZipFile` (stdlib) | Already proven in existing export; subfolder paths work via string prefix [VERIFIED] |
| SHA-256 hash | Custom hash | `hashlib.sha256()` (stdlib) | Single call, correct format; `sha256sum -c manifest.txt` compatibility guaranteed [VERIFIED] |
| Image resize/encode | Custom JPEG encoder | `Pillow` `Image.thumbnail()` + `.save(format="JPEG", quality=N)` | Already in `_build_thumbnail`; quality param is a single argument [VERIFIED] |
| CSV generation | String formatting | `csv.writer` (stdlib) | Handles quoting, escaping; already used in `_build_csv` [VERIFIED] |

---

## WR-01 Bug Fix: Tile Overlap paste_x/paste_y

**This is a hard requirement (D-10). The current code has a latent pixel-misalignment bug.**

### Root Cause (Verified)

`export.py` lines 219-231 correctly **crops** the overlap pixels from interior tiles:
```python
tile_crop_left = overlap if col > 0 else 0   # line 221
tile_crop_top  = overlap if row > 0 else 0   # line 222
tile_cropped = tile_img.crop((tile_crop_left, tile_crop_top, tile_img.width, tile_img.height))
```

But the paste position does **not** account for the resulting narrower/shorter tiles:
```python
paste_x = (col - col_start) * tile_size   # line 229 — BUG
paste_y = (row - row_start) * tile_size   # line 230 — BUG
```

After cropping, tile col=1 is `tile_size - overlap` pixels wide (not `tile_size`). Pasting it at `1 * tile_size` leaves a 1-pixel gap. Pasting col=2 at `2 * tile_size` accumulates the error to 2 pixels. For HIROX tiles with `overlap=1`, the misalignment is 1 pixel per interior tile boundary — visually subtle but technically incorrect. [VERIFIED: manual simulation in session]

### Fix

```python
# Replace lines 229-230 in export.py
n_col = col - col_start
n_row = row - row_start
paste_x = n_col * tile_size - max(0, n_col - 1) * overlap
paste_y = n_row * tile_size - max(0, n_row - 1) * overlap
canvas.paste(tile_cropped, (paste_x, paste_y))
```

**Derivation:**
- col=col_start (n=0): `paste_x = 0` — unchanged
- col=col_start+1 (n=1): `paste_x = tile_size` — unchanged (first tile contributed full `tile_size`)
- col=col_start+2 (n=2): `paste_x = 2*tile_size - 1*overlap` — corrected (accounts for 1 cropped tile)
- col=col_start+n: `paste_x = n*tile_size - (n-1)*overlap` for n≥1

### Canvas Sizing

`canvas_w = (col_end - col_start) * tile_size` is `2*overlap` pixels wider than required for a 3-tile grid with `overlap=1`. This is harmless — the canvas is cropped to the annotation region in step 8 (`canvas_crop_x0/x1`). The canvas crop formulas (lines 234-237) are **unchanged** because with the fixed `paste_x`, the canvas now faithfully maps to level-pixel coordinates. [VERIFIED: simulation in session]

### canvas_crop Formulas Remain Correct

```python
# Lines 234-237 — NO CHANGES NEEDED
canvas_crop_x0 = lx0 - col_start * tile_size
canvas_crop_y0 = ly0 - row_start * tile_size
canvas_crop_x1 = canvas_crop_x0 + (lx1 - lx0)
canvas_crop_y1 = canvas_crop_y0 + (ly1 - ly0)
```

---

## Common Pitfalls

### Pitfall 1: WR-01 — paste_x/paste_y off-by-overlap for interior tiles
**What goes wrong:** Tile boundaries show 1-pixel gaps or overlaps; crops misrepresent the annotation region.
**Why it happens:** Interior tiles are cropped by `overlap` pixels, making them narrower, but `paste_x` assumes all tiles are full `tile_size` wide.
**How to avoid:** Apply the fix above (see WR-01 section). Always verify fix with a multi-tile annotation (annotation bbox spanning at least 3 tile columns).
**Warning signs:** Faint vertical/horizontal seam lines visible in exported crops.

### Pitfall 2: P13 — Level selection off-by-one
**What goes wrong:** Level chosen is one too coarse; crop resolution is lower than expected.
**Why it happens:** `max_level = math.ceil(math.log2(max(full_w, full_h)))` — the ceiling function can produce a level that doesn't exist in the DZI pyramid (HIROX pyramids may differ from the canonical DeepZoom spec on edge cases).
**How to avoid:** The current loop (lines 186-191) starts at level 1 and uses `chosen_level = max_level` as the fallback, so it never goes below level 1. The `_build_thumbnail` function returns `None` on `OSError`, so missing tiles at a chosen level will fall back gracefully. Validate against a real HIROX file in smoke testing.
**Warning signs:** Crop resolution looks blurry even when a higher-resolution level exists in the tile directory.

### Pitfall 3: _read_annotations_file import scope
**What goes wrong:** `export.py` currently imports only `_load_annotations`. Calling `_load_annotations` instead of `_read_annotations_file` means `state_notes` and `series_notes` are never read.
**Why it happens:** Phase 3 only needed the annotations list; Phase 7 needs the full dict.
**How to avoid:** Update the import at the top of `export.py`: `from server.routes.annotations import _load_annotations, _read_annotations_file`
**Warning signs:** `states.csv` has blank notes columns for all states even when notes exist.

### Pitfall 4: _merge_linked_pairs double-call in export_zip
**What goes wrong:** Calling `_merge_linked_pairs` once for CSV and once for the ZIP loop, with the function returning different row counts after the D-04 refactor, can produce inconsistent annotation counts in README or manifest.
**Why it happens:** After refactoring to two rows per linked pair, callers must be aware of what they receive.
**How to avoid:** Call `_read_annotations_file` once, pass `data["annotations"]` to both the CSV builder and the crop expander. The CSV builder must re-merge linked-pair rows.

### Pitfall 5: Orphaned linked annotation in two-row expansion
**What goes wrong:** An annotation with `linked_annotation_id` set but whose partner is not in the annotations list (orphan) currently appears as a single row in `_merge_linked_pairs`. After D-04 refactoring, it must still produce only ONE row (the orphan's own data) — not two.
**Why it happens:** Partner lookup `partner_id in by_id` fails for orphans; the existing code handles this correctly. The refactored code must preserve this path.
**How to avoid:** Keep the orphan branch (lines 70-84) unchanged — one row, type=LA, `linked_to_id` set.

### Pitfall 6: ZIP path collision between linked and independent crops
**What goes wrong:** A linked annotation `LA001` on `state-01` gets filename `LA001_state-01.jpg`; an independent annotation titled `LA001` also on `state-01` gets filename `state-01_LA001.jpg`. No collision. BUT if an independent annotation's `state_id` + `title` collides with a linked annotation's `annotation_id` + `state_id`, the ZIP would silently overwrite.
**Why it happens:** The naming conventions (D-01 vs D-02) use different field orderings. Collision is theoretically possible only if a state_id matches an annotation_id — unlikely in practice (prefix + number vs state directory name).
**How to avoid:** `_sanitize_zip_component` already strips dangerous characters. The naming asymmetry (`{ann_id}_{state_id}` for LA vs `{state_id}_{title}` for IA) provides structural separation.

### Pitfall 7: manifest.txt entry path format
**What goes wrong:** Paths in `manifest.txt` don't match actual ZIP entry names; `sha256sum -c manifest.txt` fails with "no properly formatted SHA256 checksum lines".
**Why it happens:** Inconsistent path separators, leading slashes, or mismatched case between manifest entry paths and `zf.namelist()` entries.
**How to avoid:** Use the exact same `path` string passed to `zf.writestr()` as the manifest key. Never normalise with `os.path` (which would use OS-specific separators). [VERIFIED: accumulator dict uses the writestr path directly]

---

## Code Examples

### Full _merge_linked_pairs refactor skeleton (D-04)

```python
# Source: derived from export.py lines 20-87, extended for D-04
def _merge_linked_pairs(annotations: list) -> list:
    """Return rows for crop generation (ZIP loop) — two rows per linked pair.

    Linked pairs: two rows, each with own state_id, coords, crop_filename.
    Independent/orphaned: one row, crop_filename from D-02 naming.
    _primary_state_id retained for backward compatibility with existing callers.
    """
    by_id = {a["id"]: a for a in annotations}
    emitted = set()
    rows = []

    for ann in annotations:
        if ann["id"] in emitted:
            continue
        partner_id = ann.get("linked_annotation_id")
        if partner_id and partner_id in by_id:
            partner = by_id[partner_id]
            if ann["created"] <= partner["created"]:
                primary, secondary = ann, partner
            else:
                primary, secondary = partner, ann
            if primary["id"] in emitted:
                continue
            ann_id = primary["fields"].get("title", primary["id"])
            safe_ann = _sanitize_zip_component(ann_id)
            # Row 1: primary annotation
            rows.append({
                "annotation_id": ann_id,
                "type": "LA",
                "state_ids": f"{primary['state_id']}, {secondary['state_id']}",
                "linked_to_id": "",
                "x": primary["coords"]["x"],
                "y": primary["coords"]["y"],
                "coords": primary["coords"],
                "tags": "; ".join(primary["fields"].get("tags", [])),
                "note": primary["fields"].get("note", ""),
                "created": primary["created"],
                "modified": max(primary["modified"], secondary["modified"]),
                "_primary_state_id": primary["state_id"],
                "_is_linked": True,
                "crop_filename": f"{safe_ann}_{_sanitize_zip_component(primary['state_id'])}.jpg",
            })
            # Row 2: secondary annotation (own coords, own state)
            rows.append({
                "annotation_id": ann_id,
                "type": "LA",
                "state_ids": f"{primary['state_id']}, {secondary['state_id']}",
                "linked_to_id": "",
                "x": secondary["coords"]["x"],
                "y": secondary["coords"]["y"],
                "coords": secondary["coords"],
                "tags": "; ".join(primary["fields"].get("tags", [])),
                "note": primary["fields"].get("note", ""),
                "created": primary["created"],
                "modified": max(primary["modified"], secondary["modified"]),
                "_primary_state_id": secondary["state_id"],
                "_is_linked": True,
                "crop_filename": f"{safe_ann}_{_sanitize_zip_component(secondary['state_id'])}.jpg",
            })
            emitted.add(primary["id"])
            emitted.add(secondary["id"])
        else:
            is_linked = bool(partner_id)
            safe_state = _sanitize_zip_component(str(ann["state_id"]))
            safe_title = _sanitize_zip_component(ann["fields"].get("title", ann["id"]))
            rows.append({
                "annotation_id": ann["fields"].get("title", ann["id"]),
                "type": "LA" if is_linked else "IA",
                "state_ids": ann["state_id"],
                "linked_to_id": partner_id or "",
                "x": ann["coords"]["x"],
                "y": ann["coords"]["y"],
                "coords": ann["coords"],
                "tags": "; ".join(ann["fields"].get("tags", [])),
                "note": ann["fields"].get("note", ""),
                "created": ann["created"],
                "modified": ann["modified"],
                "_primary_state_id": ann["state_id"],
                "_is_linked": False,
                "crop_filename": f"{safe_state}_{safe_title}.jpg",
            })
            emitted.add(ann["id"])

    return rows
```

### Updated _build_csv skeleton (with crop_filename, re-merging pairs)

```python
# Source: extends export.py _build_csv lines 90-118
def _build_csv(annotations: list) -> str:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([
        "annotation_id", "type", "state_ids", "linked_to_id",
        "x", "y", "width", "height", "tags", "note", "created", "modified",
        "crop_filename",   # NEW — D-03
    ])
    # _merge_linked_pairs now returns 2 rows per linked pair.
    # Collapse linked-pair rows back to 1 CSV row (D-03: two filenames joined by "; ").
    seen_csv: dict = {}   # annotation_id → first row
    for row in _merge_linked_pairs(annotations):
        ann_id = row["annotation_id"]
        if row["_is_linked"]:
            if ann_id not in seen_csv:
                seen_csv[ann_id] = dict(row)
                seen_csv[ann_id]["_crop_filenames"] = [row["crop_filename"]]
            else:
                seen_csv[ann_id]["_crop_filenames"].append(row["crop_filename"])
        else:
            # Independent: emit immediately
            writer.writerow([
                row["annotation_id"], row["type"], row["state_ids"], row["linked_to_id"],
                row["x"], row["y"], row["coords"].get("w", ""), row["coords"].get("h", ""),
                row["tags"], row["note"], row["created"], row["modified"],
                row["crop_filename"],
            ])
    # Emit collected linked-pair rows (one per annotation_id, filenames joined)
    for ann_id, r in seen_csv.items():
        writer.writerow([
            r["annotation_id"], r["type"], r["state_ids"], r["linked_to_id"],
            r["x"], r["y"], r["coords"].get("w", ""), r["coords"].get("h", ""),
            r["tags"], r["note"], r["created"], r["modified"],
            "; ".join(r["_crop_filenames"]),
        ])
    return buf.getvalue()
```

### export_zip endpoint skeleton (Phase 7)

```python
# Source: extends export.py lines 326-373
@router.get("/series/{series_id}/export/zip")
async def export_zip(
    series_id: str,
    scope: str = "series",
    state_id: str = "",
    quality: int = 85,          # NEW — D-09
):
    settings = get_settings()
    safe_path(settings.image_root, series_id)
    if scope == "state" and not state_id:
        raise HTTPException(status_code=400, detail="state_id required when scope=state")

    # Read full data dict (annotations + state_notes + series_notes)
    full_data = _read_annotations_file(series_id)  # import: add to existing import line
    annotations = full_data["annotations"]
    state_notes = full_data["state_notes"]
    series_notes = full_data["series_notes"]

    if scope == "state":
        annotations = [a for a in annotations if a.get("state_id") == state_id]

    state_metadata_fields = _get_state_metadata_fields(settings)
    all_states = _get_series_states(settings, series_id)

    csv_text = _build_csv(annotations)
    expanded_rows = _merge_linked_pairs(annotations)  # 2 rows per pair
    states_csv_text = _build_states_csv(all_states, state_notes, state_metadata_fields)
    readme_text = _build_readme(series_id, annotations, state_metadata_fields)

    manifest_entries: dict[str, str] = {}

    def _zf_add(zf, path: str, content):
        b = content.encode("utf-8") if isinstance(content, str) else content
        manifest_entries[path] = hashlib.sha256(b).hexdigest()
        zf.writestr(path, content)

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
        _zf_add(zf, "csv/annotations.csv", csv_text)
        for row in expanded_rows:
            jpeg_bytes = _build_thumbnail(
                settings.image_root, series_id, row["_primary_state_id"],
                row["coords"], quality=quality,
            )
            if jpeg_bytes:
                _zf_add(zf, f"crops/{row['crop_filename']}", jpeg_bytes)
        _zf_add(zf, "metadata/states.csv", states_csv_text)
        _zf_add(zf, "metadata/series_notes.txt", series_notes or "")
        _zf_add(zf, "README.txt", readme_text)
        # manifest.txt last — not included in its own entries
        manifest_lines = [f"{h}  {p}" for p, h in sorted(manifest_entries.items())]
        zf.writestr("manifest.txt", "\n".join(manifest_lines) + "\n")

    buf.seek(0)
    date_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    filename = f"{series_id}_{date_str}.zip"
    return StreamingResponse(
        content=iter([buf.read()]),
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
```

---

## Data Model Reference

### annotations.json (v2 keyed object — Phase 6 schema)
```json
{
  "annotations": [
    {
      "id": "uuid",
      "type": "rectangle",
      "state_id": "state-01",
      "series_id": "series-name",
      "coords": {"x": 100, "y": 200, "w": 300, "h": 150},
      "fields": {"title": "LA001", "tags": ["addition"], "note": "..."},
      "linked_annotation_id": "other-uuid",
      "created": "2026-05-10T12:00:00+00:00",
      "modified": "2026-05-10T12:00:00+00:00"
    }
  ],
  "state_notes": {
    "state-01": {
      "fields": {"shirley_ref": "S.123", "paper_type": "laid", "condition": "", "inking": "", "watermark": "", "edition_proof": ""},
      "notes": "Free text observations..."
    }
  },
  "series_notes": "Overall series note text"
}
```
[VERIFIED: annotations.py `_read_annotations_file` lines 59-83 + Phase 6 CONTEXT.md D-07]

### project.json state_metadata_fields
```json
{
  "state_metadata_fields": [
    {"label": "Shirley catalogue ref", "key": "shirley_ref", "type": "text"},
    {"label": "Paper type", "key": "paper_type", "type": "text"},
    {"label": "Condition", "key": "condition", "type": "text"},
    {"label": "Inking", "key": "inking", "type": "text"},
    {"label": "Watermark", "key": "watermark", "type": "text"},
    {"label": "Edition / proof designation", "key": "edition_proof", "type": "text"}
  ],
  "series_order": {"series-name": ["state-01", "state-02", "state-03"]}
}
```
[VERIFIED: project.py `_DEFAULT_STATE_METADATA_FIELDS` lines 12-19 + `GET /api/project-json` lines 22-35]

---

## Exact Line Numbers: What Changes in export.py

| Lines | Current Content | Phase 7 Action |
|-------|-----------------|----------------|
| 15 | `from server.routes.annotations import _load_annotations` | Add `_read_annotations_file` to import |
| 16 (new) | — | Add `import hashlib` to stdlib imports (line 1-8 block) |
| 20-87 | `_merge_linked_pairs` | Refactor: return 2 rows per linked pair; add `_is_linked`, `crop_filename` fields |
| 90-118 | `_build_csv` | Update: add `crop_filename` column; re-merge linked pairs for CSV |
| 121-256 | `_build_thumbnail` | Add `quality: int = 85` param; fix WR-01 (lines 229-231); update `.save()` call (line 249) |
| 249 | `cropped.save(out, format="JPEG", quality=85)` | Change to `cropped.save(out, format="JPEG", quality=quality)` |
| 229-230 | `paste_x = (col - col_start) * tile_size` / same for `paste_y` | Apply WR-01 fix formula |
| 267-281 | `_thumbnail_filename` | Remove (superseded by `crop_filename` in row dict) OR keep for backward compat |
| 284-297 | `_build_readme` | Update for new folder structure, mention metadata files |
| 327 | `async def export_zip(...)` | Add `quality: int = 85` param |
| 341-373 | ZIP builder body | Full restructure: new folder paths, metadata files, manifest |
| (new) | — | Add `_build_states_csv`, `_get_series_states`, `_get_state_metadata_fields` helpers |

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Flat ZIP root: `annotations.csv`, `thumbnails/`, `README.txt` | Hierarchical: `csv/`, `crops/`, `metadata/`, `README.txt`, `manifest.txt` | Phase 7 | Phase 7 is a breaking change to ZIP structure; existing downloaded archives are unaffected |
| One crop per linked pair (primary state only) | Two crops per linked pair (one per state) | Phase 7 | Researchers can compare both crops side-by-side outside the tool |
| Hardcoded JPEG quality 85 | Configurable Low/Medium/High (75/85/95) | Phase 7 | No API change; `?quality=` param is backward-compatible |
| No metadata export | `metadata/states.csv` + `metadata/series_notes.txt` | Phase 7 | Completes the scholarly record |
| No integrity verification | `manifest.txt` SHA-256 per file | Phase 7 | Downstream `sha256sum -c manifest.txt` works without this software |

---

## Environment Availability

| Dependency | Required By | Available | Version | Fallback |
|------------|------------|-----------|---------|----------|
| Python `hashlib` | manifest.txt SHA-256 | ✓ | stdlib (sha256 confirmed) | — |
| Python `zipfile` | ZIP construction + subfolder paths | ✓ | stdlib (subfolder support confirmed) | — |
| Python `csv` | states.csv, annotations.csv | ✓ | stdlib | — |
| Pillow | JPEG crop generation + quality param | ✓ | 12.1.0 | — |
| Python 3.11+ | Type hints `bytes | None`, `dict | None` | ✓ | 3.14.3 detected |

No missing dependencies. [VERIFIED: requirements.txt + runtime probes in session]

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `manifest.txt` should NOT include itself in its own entries (standard GNU sha256sum convention) | Pattern 1 / D-12 | If wrong, manifest is unverifiable (circular); GNU convention is to exclude the manifest file itself |
| A2 | `_thumbnail_filename` function (lines 267-281) can be removed without breaking callers — only called from `export_zip` | Exact Line Numbers table | If called elsewhere (e.g. `export_csv`), removing it breaks that caller; grep confirms it is only called at line 361 in `export_zip` [VERIFIED: grep output confirms single call site] |

---

## Open Questions (RESOLVED)

1. **CSV row ordering for linked pairs after D-04 refactor**
   - What we know: `_merge_linked_pairs` currently emits pairs in annotation list order
   - What's unclear: should linked pairs appear in the CSV grouped (primary then secondary) or interleaved with their original order?
   - Recommendation: emit CSV rows grouped by annotation (primary first, secondary omitted from CSV — pair collapses to one row). This matches D-03 and the existing researcher expectation.
   - RESOLVED: Linked pairs are grouped into one CSV row per logical annotation (D-03). `_build_csv` re-merges the two expanded rows using `annotation_id` as the group key, joining both `crop_filename` values with `"; "`. Plan 01 Task 1 step 8 implements this.

2. **`scope=state` behaviour for states.csv (D-05)**
   - What we know: when `scope=state`, annotations are filtered to a single state; crops will only cover that state's annotations
   - What's unclear: should `states.csv` still list ALL states (per D-05: "absent states still appear") or only the scoped state?
   - Recommendation: when `scope=state`, only emit the scoped state's row in `states.csv` — the export is a per-state record, not a series record.
   - RESOLVED: When `scope=state`, `states_for_csv = [state_id]` — only the scoped state's row is emitted. Plan 01 Task 2 step 5 implements this.

3. **README.txt content for Phase 7**
   - What we know: `_build_readme` currently describes the old `thumbnails/` structure
   - What's unclear: exact new content (column schema note, mention of manifest.txt, metadata files)
   - Recommendation: planner writes the README template; it is descriptive prose with no logic complexity.
   - RESOLVED: `_build_readme` is updated to describe the new folder hierarchy (`csv/`, `crops/`, `metadata/`, `README.txt`, `manifest.txt`), mention that `manifest.txt` can be verified with `sha256sum -c manifest.txt`, and note that `metadata/states.csv` columns match the project's `state_metadata_fields`. Plan 01 Task 2 step 4 implements this.

---

## Sources

### Primary (HIGH confidence)
- `server/routes/export.py` — full file read and line-by-line analysis [VERIFIED: session read]
- `server/routes/annotations.py` — `_read_annotations_file`, `_load_annotations`, data model [VERIFIED: session read]
- `server/routes/project.py` — `_DEFAULT_STATE_METADATA_FIELDS`, project.json read/write [VERIFIED: session read]
- `server/routes/series.py` — `list_states`, `safe_path`, state discovery pattern [VERIFIED: session read]
- `frontend/src/export.js` — scope toggle pattern, `triggerDownload` [VERIFIED: session read]
- `frontend/index.html` — export panel HTML structure [VERIFIED: session read]
- `frontend/src/styles/export.css` — `.export-scope-btn`, `.is-active` CSS [VERIFIED: session read]
- Python stdlib `hashlib`, `zipfile`, `csv` — verified via runtime probe (Python 3.14.3) [VERIFIED: in-session bash]
- Pillow 12.1.0 — quality param to `Image.save()` [VERIFIED: requirements.txt + runtime]
- `.planning/phases/06-state-and-series-notes/06-CONTEXT.md` — Phase 6 data model D-04, D-07 [VERIFIED: session read]

### Secondary (MEDIUM confidence)
- SHA-256 manifest format: `{hash}  {path}` (two spaces) — GNU `sha256sum` convention; `-c` flag verifies files [CITED: standard GNU coreutils sha256sum behaviour, consistent with D-12]

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — all libraries already in use; runtime-verified
- Architecture: HIGH — derived from direct code inspection, not inferred
- WR-01 fix: HIGH — mathematically derived and verified by simulation
- D-04 refactoring strategy: HIGH — derived from D-03/D-04 requirements and existing code structure
- Pitfalls: HIGH — derived from existing code review and Phase 3/6 decisions

**Research date:** 2026-05-23
**Valid until:** This research is codebase-specific — valid until export.py or annotations.py are changed. No external library version concerns (all stdlib or already-pinned Pillow).

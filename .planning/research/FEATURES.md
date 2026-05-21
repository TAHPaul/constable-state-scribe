# Feature Research — v2 Scholarly Refinement

**Domain:** Museum image annotation tool — ultra-high-resolution mezzotint print comparison
**Researched:** 2026-05-21
**Milestone:** v2.0 — four new feature categories
**Downstream consumer:** Requirements writer scoping per-category table stakes vs differentiators vs out-of-scope

---

## How to Read This Document

Each section covers one v2 feature category. Within each section:

- **Table stakes** — behaviours a researcher will expect as standard; missing any feels broken
- **Differentiators** — things that make this specific tool more useful than a general alternative
- **Anti-features** — commonly requested, often over-engineered; explicit argument for excluding them
- **Notes** — dependency on existing features, confidence levels, implementation implications

---

## 1. Annotation Settings Panel

**Scope:** Opacity slider, colour picker per annotation or group, visibility toggles (by type: linked vs independent; by state), outline-only rendering mode.

**Context on Annotorious 3.x:** The `style` prop accepts either a `DrawingStyle` object `{ fill, fillOpacity, stroke, strokeOpacity }` or a function `(annotation, state) => DrawingStyle`. The `setFilter()` method accepts a predicate `(annotation) => boolean` to show/hide individual annotations. `setVisible()` toggles the entire annotation layer. Fill colour, fill opacity, stroke colour, and stroke opacity are all supported natively. [HIGH confidence — verified against annotorious.dev API docs.]

### Table Stakes

| Behaviour | Why Expected | Complexity | Notes |
|-----------|--------------|------------|-------|
| Global opacity slider for all annotations | Every tool that overlays shapes on images (QuPath, CVAT, Dataloop, Supervisely) provides a single opacity control so the image underneath stays legible | LOW | Drives `fillOpacity` on all annotations via a style function |
| Toggle visibility of all annotations on/off | Standard "hide overlays" button; researchers need to see the bare image without deleting anything | LOW | `setVisible(false/true)` on the Annotorious OSD annotator |
| Per-type visibility toggle: linked vs independent | The tool has two annotation types (LA, IA) that serve different research purposes — comparing them visually is the primary use case | LOW | `setFilter()` on annotation type field already in data model |
| Per-state visibility filter (in comparison mode) | When viewing two states side-by-side, the researcher may want to see only the annotations from one state | LOW | Already have state reference per annotation; filter predicate reads it |
| Outline-only (stroke-only, no fill) rendering mode | With many dense annotations on a detailed image, filled rectangles obscure the image content; outline-only is the standard "I want to see where things are without losing the image" mode | LOW | Set `fillOpacity: 0` while keeping `stroke` and `strokeOpacity: 1` |
| Colour coding by type (linked = one colour, independent = another) | Makes the two annotation categories immediately distinguishable on screen; standard in all annotation tools that have multiple annotation classes (QuPath, Label Studio, CVAT) | LOW | Style function reads annotation type from body/purpose field |

### Differentiators

| Behaviour | Value | Complexity | Notes |
|-----------|-------|------------|-------|
| Colour picker per annotation or per group (change type) | Fitzwilliam researchers use change-type tags (reworking, burnishing, deterioration, etc.); colouring by change type turns the image into a visual map of change categories — genuinely useful for publication figures | MEDIUM | Persist per-tag colour in a settings object in localStorage; style function reads tag from annotation body |
| "Highlight selected" mode — dim all others when one is active | Useful when navigating annotations from the sidebar: the selected annotation stays vivid, everything else fades to 20% opacity | LOW | Style function checks `state.selected`; Annotorious provides selection state |
| Remember settings across sessions | Settings panel state should survive page reload | LOW | localStorage; tiny JSON blob |

### Anti-Features

| Behaviour | Why Tempting | Why to Exclude | Alternative |
|-----------|-------------|----------------|-------------|
| Per-annotation individual colour override | Seems like maximum flexibility | Creates an unmanageable rainbow; researchers don't benefit from 40 individually-coloured annotations; this is a CV training labelling tool pattern, not a scholarly annotation pattern | Group-level colour (by type or by change tag) is sufficient and more legible |
| Opacity animation / transition effects | "Polished" feeling | Zero research value; adds CSS complexity | Static opacity changes are instant and sufficient |
| Full theme / skin selector | Some tools offer dark mode, colour themes | No researcher need established; scope creep | Dark mode for the page wrapper is an OS-level concern; annotation colours are configurable separately |
| Named "layers" with separate layer panels | GIS and Photoshop pattern — feels powerful | Mezzotint annotation is not a layered workflow; the existing type distinction (LA/IA) is the only grouping researchers use; a layers panel adds UI surface area with no marginal benefit | Type-based and tag-based visibility toggles cover all legitimate grouping needs |

### Notes

- All core behaviours are achievable via the existing Annotorious `style` function + `setFilter()` — no library upgrade or custom renderer required. HIGH confidence.
- Settings panel is UI-only: no data model changes needed, no backend changes needed.
- Dependency: the change-type tag field already exists in v1 annotations; colour-by-tag reads it directly.
- The "outline-only" mode is particularly important during export crop generation (see Feature 2) — researchers may want to review crops without fill obscuring the mezzotint texture.

---

## 2. Per-Annotation Image Crops in Export

**Scope:** Exporting a tight crop of each annotation's bounding box from the DZI tile pyramid, at the right pixel resolution for the annotation's physical size. Two crops per linked pair, one per independent annotation.

**Technical context:** DZI pyramids have discrete zoom levels. For a bounding box of pixel dimensions W × H in image space, the correct level to read from is the highest level where the region fits comfortably without excessive upscaling. The algorithm: `level = ceil(log2(max(W, H) / tile_size))`, then fetch all tiles that intersect the bounding box at that level, stitch with PIL, crop to exact bounds, save as JPEG. This is a server-side Python operation — the browser cannot access the tile files directly. [MEDIUM confidence on level-selection formula — standard DZI geometry, but exact approach needs validation against the HIROX tile sizes in use.]

### Table Stakes

| Behaviour | Why Expected | Complexity | Notes |
|-----------|--------------|------------|-------|
| One crop file per annotation, named by annotation ID | Researchers referring to annotations in publications need to cite specific figures; `IA001_state-03.jpg` is citable; `image_0047.jpg` is not | LOW | Filename convention: `{annotation_id}_{series}_{state_label}.jpg` |
| Crops sourced from the DZI tile pyramid, not a pre-made thumbnail | The HIROX scans contain detail invisible at thumbnail resolution; a crop from a downsized JPEG defeats the entire purpose of the tool | HIGH | Server-side: read tiles from DZI at appropriate level, stitch, crop with PIL |
| Resolution appropriate to annotation size | A 50×50 pixel annotation region on a 100,000×80,000 px image should produce a crop at native DZI resolution, not a 50×50 pixel postage stamp | MEDIUM | Level selection: use the DZI level whose tile resolution gives at least 300px on the longer side, up to full native resolution |
| Tight crop with a small padding margin | Crops with zero padding clip the annotation border rectangle itself; a ~10% padding on each side provides context | LOW | Configurable constant; default 10% padding, minimum 20px absolute |
| Two crops per linked pair (one per state) | Linked annotations document the same region across two states — both images are needed for comparison; providing only one defeats the research purpose | LOW | Apply crop logic to each state in the pair independently |
| Crops included in ZIP export alongside CSV | Researchers expect the export to be a self-contained record; images and data in separate packages is friction | LOW | Existing ZIP export extended with a `/crops/` subfolder |
| Crop filename referenced in CSV | The CSV row must link to its crop file(s) so the archive is navigable without software | LOW | Add `crop_file` (and `linked_crop_file` for LA rows) columns to the existing CSV format |

### Differentiators

| Behaviour | Value | Complexity | Notes |
|-----------|-------|------------|-------|
| Configurable output resolution (e.g. 150 dpi / 300 dpi / native) | Publication figures have different resolution requirements; "native" is for archival, "300 dpi at 5cm" is for print figures | MEDIUM | Compute target pixel dimensions from dpi + physical size of region; resample with PIL high-quality filter. Useful but not blocking. |
| JPEG quality setting | Crops are the primary deliverable for publication; researchers will want control over compression | LOW | Single slider or dropdown (high/max); JPEG quality 85–95; default 90 |
| Side-by-side combined crop for linked pairs (single image, two columns) | Some workflows prefer a single image file showing both states for a linked pair | MEDIUM | PIL paste into a composite; useful for slide decks but not for archival use |

### Anti-Features

| Behaviour | Why Tempting | Why to Exclude | Alternative |
|-----------|-------------|----------------|-------------|
| Client-side crop in the browser using canvas | Avoids server round-trip | The browser does not have access to the raw DZI tile files; it can only render them through OpenSeadragon. A canvas screenshot of the OSD viewport captures only screen resolution, which may be 2–5× lower than the tile resolution. This would undermine the core value proposition. | Server-side tile stitching via Python/PIL is the only correct approach. |
| Arbitrary rotation or perspective correction on crops | "Align the crop to the annotation angle" | Annotations in this tool are axis-aligned rectangles; rotation adds complexity with no established researcher need | Axis-aligned crops are sufficient |
| Pre-compute crops at annotation save time | Feels like a performance win | DZI tile stitching is slow (potentially several seconds per annotation for large regions); doing it on every save would freeze the UI and is wasteful if crops are never exported | Compute on demand at export time; show a progress indicator |
| Crop with full-state context image inset | Some conservation reports embed a small full-state image with the annotation location marked | Nice but complex: requires compositing two images; adds significant implementation overhead for marginal archival value | Full-state JPEG is already exported in the ZIP; the README or CSV cross-reference provides the context |

### Notes

- The existing ZIP export already stitches full-state JPEGs from DZI tiles (Phase 3, v1). The per-annotation crop is the same tile-stitching mechanism applied to a sub-region. Code reuse is high.
- The DZI `.dzi` manifest file contains `Width`, `Height`, `TileSize`, and `Overlap` — all values needed to compute correct tile coordinates for any bounding box.
- For very small annotations (e.g. < 100px annotation on a 100k×80k image), the highest DZI level may only have a handful of tiles covering the region — the stitching cost is negligible.
- Dependency: annotation bounding boxes are already stored in image pixel space (v1 constraint). No coordinate transformation needed.
- The "appropriate resolution" logic is the only genuinely tricky part. A safe default: use the full-resolution DZI level (level = max_level), which always gives native pixel quality. An optimisation (use a lower level for large annotations) can be added later.

---

## 3. State and Series Metadata

**Scope:** Notes fields per state (paper, condition, inking, Shirley catalogue ref, free text) and per series. Standard fields in print cataloguing and scholarly digital humanities.

**Research finding:** Standard print cataloguing (CCO, Wellcome Collection, STAIR Galleries, catalogue raisonnée practice) distinguishes between fields about the printing matrix/state sequence and fields about individual impressions. For this tool, each "state" record corresponds to one impression of one state — so impression-level fields (condition, paper, inking) and state-level fields (Shirley reference, state number) both belong on the state record. [MEDIUM confidence — validated against Wellcome Collection metadata docs, STAIR Galleries cataloguing guide, and print cataloguing literature; Shirley catalogue field is domain-specific and not in general standards.]

### Table Stakes

| Field | Why Standard | Notes |
|-------|--------------|-------|
| State label / sequence number | Every print catalogue identifies states by number within a series; "State 3 of 7" or "Shirley 4b" is how states are cited in literature | Plain text; not auto-derived from position (sequence is drag-and-drop, not necessarily = catalogue state number) |
| Shirley catalogue reference | The Shirley catalogue is the standard reference for Constable/Lucas mezzotints specifically; every state in the research corpus maps to a Shirley number | Short text field; `S.123b` format; specific to this domain |
| Free-text notes per state | Researchers need to record observations that don't fit structured fields; all scholarly cataloguing tools provide an open notes area | Textarea; no character limit; markdown optional but not required |
| Free-text notes per series | Series-level context (e.g. "English Landscape series, published 1830–32") belongs at the series level, not repeated on every state | Textarea on the series record |
| Metadata included in CSV export | Structured fields are only useful if they appear in the export alongside annotations; a CSV with annotations but no state metadata is incomplete as a scholarly record | Add state metadata columns to CSV; or include a separate `states.csv` in the ZIP |
| Metadata included in ZIP README / manifest | The export must be self-documenting; state metadata provides the narrative context that makes the annotation data legible to a future reader | Auto-generated README section |

### Differentiators

| Field | Value | Complexity | Notes |
|-------|-------|------------|-------|
| Paper type (laid / wove / handmade / Chine / Japan) | Paper type is a standard cataloguing field (CCO, STAIR, Wellcome Collection) that affects both the visual character of the impression and its date/provenance; researchers routinely record this | LOW | Dropdown with common values + free text fallback; values: `laid`, `wove`, `handmade`, `Chine`, `Japan`, `unknown`, `other (specify)` |
| Condition / impression quality assessment | The quality of mezzotint impressions varies significantly across states due to plate wear; "early impression" vs "worn" is a standard scholarly distinction | LOW | Dropdown: `excellent / good / fair / worn / heavily worn / unique / unknown` + free text |
| Inking notes | Mezzotint printing practice involves deliberate variations in ink application (e.g. "retroussage", "heavy plate tone", "clean wipe"); these are documented in catalogue raisonnée entries | LOW | Short text field; no controlled vocabulary needed (too variable) |
| Watermark notes | Watermarks identify paper maker and often help date impressions; noted in every serious print catalogue | LOW | Short text field; format: `[watermark description] / [identified manufacturer if known]` |
| Edition / proof designation | Artist's proof (AP), bon à tirer, printer's proof, hors commerce, numbered edition — these are standard print catalogue fields | LOW | Dropdown: `Working proof / Artist's proof / Printer's proof / Bon à tirer / Edition impression / Unknown` |

### Anti-Features

| Field / Behaviour | Why Tempting | Why to Exclude | Alternative |
|-------------------|-------------|----------------|-------------|
| Full provenance chain (ownership history oldest-to-newest) | Standard in auction catalogues and collection databases | Ownership history is the domain of the museum's collection management system (TMS, MuseumPlus); duplicating it here creates a maintenance problem and is not needed for annotation research | Single "provenance notes" free-text field is sufficient for research purposes |
| Controlled vocabulary enforcement on all fields | "Consistent data quality" | The Fitzwilliam researchers are experts; heavy validation creates friction for a 1–3 person tool. Free text with optional dropdowns is the correct balance. | Provide suggestions / autocomplete on fields where vocabulary exists (condition, paper type), but don't validate or reject input |
| Full Dublin Core / VRA Core metadata form | Standards compliance feels professional | A 30-field metadata form for 3 researchers annotating 25 states is over-engineered. The fields above cover everything a researcher would actually use for this corpus. | The structured fields above + free text covers the scholarly needs |
| Per-impression collector marks / inkstamps (Lugt reference) | Genuinely used in print cataloguing | This is provenance/collection management territory; the Fitzwilliam already records this in TMS. The tool should not duplicate the collection management layer. | Free-text notes field can accommodate this if needed |
| Date of impression creation | Standard in general art cataloguing | Mezzotint states in the Constable/Lucas corpus are dated by catalogue reference (Shirley), not by independent impression dates. Adding a date field invites confusion with the Shirley date. | Shirley ref implicitly dates the state; additional dating can go in free text |

### Notes

- Metadata storage: state records already exist as JSON (the series/state data model from v1). Add metadata fields to each state object in the existing JSON structure. No schema migration needed — JSON is additive.
- Per-series metadata: a `notes` field on the series object. Series objects already exist in the data model.
- The Shirley catalogue field is unique to this project and absent from general print cataloguing standards — this is correct and appropriate to include as a first-class field.
- MEDIUM confidence on field set: verified against Wellcome Collection docs and STAIR Galleries cataloguing guide. The Shirley field is domain-specific to the Fitzwilliam Constable/Lucas corpus; no external validation possible.

---

## 4. Export Folder Structure and Durable Scholarly Records

**Scope:** Best practices for ZIP archives functioning as durable scholarly records. Cross-reference between CSV data and image files, manifests/READMEs.

**Research finding:** The scholarly archive literature (BagIt, Research Object Bundles, social science replication packages, IIIF manifests) consistently converges on the same principles: hierarchical folders by content type, a human-readable README at root, a machine-readable manifest listing all files with checksums, and stable cross-referencing between data files and image files. BagIt (RFC 8493, used by Library of Congress) is the most widely adopted standard for digital preservation archives. [MEDIUM confidence — general principles are well-established; the specific folder layout is a design decision within those principles.]

### Table Stakes

| Behaviour | Why Expected | Complexity | Notes |
|-----------|--------------|------------|-------|
| Human-readable README.txt at archive root | Every archival package standard (BagIt, Research Object Bundle, IIIF manifest) includes a root-level README; it is the first thing a future reader opens | LOW | Plain text (not markdown); includes: what this archive is, when it was created, what series/states are included, what the files are, how to read the CSV |
| Flat CSV with annotation data | Already exists in v1; table stakes that it is present in every export | LOW | Already implemented |
| `/crops/` subfolder containing annotation crop JPEGs | Once crops exist (Feature 2), they belong in a dedicated subfolder so the archive root is not cluttered with hundreds of image files | LOW | Naming: `crops/{annotation_id}_{state_label}.jpg` |
| Filename consistency between CSV and image files | The CSV `crop_file` column must contain exactly the filename as it appears in `/crops/`; any mismatch makes the archive unreliable as a cross-reference | LOW | Generate filenames from the same function used to write the files; never derive filename independently |
| Export timestamp in README and in folder name | Researchers produce multiple exports over time; the archive must be self-identifying | LOW | ZIP filename: `{series_slug}_{YYYY-MM-DD}.zip`; timestamp in README header |
| State metadata CSV or JSON | Once state metadata exists (Feature 3), it must be in the export; annotations.csv alone without context is insufficient | LOW | Either extra columns in annotations.csv or a separate `states.csv`; separate file is cleaner |

### Differentiators

| Behaviour | Value | Complexity | Notes |
|-----------|-------|------------|-------|
| `/metadata/` subfolder with states.csv | Separates annotation data from contextual metadata; a reader can open states.csv independently to understand the series before looking at annotations | LOW | `metadata/states.csv` with: series_id, state_id, state_label, shirley_ref, paper_type, condition, inking, notes |
| File manifest (manifest.txt) listing every file with SHA-256 checksum | Enables integrity verification: future readers can confirm the archive was not corrupted or altered. BagIt mandates this; it is the single most important durable-archive feature | LOW | Python `hashlib.sha256`; write as `filename,sha256` CSV or BagIt-format text file |
| README describes column schema for each CSV | A researcher in 20 years should be able to read the CSV without this software; column names alone are not always self-explanatory | LOW | Inline in README: table of column names and meanings for annotations.csv and states.csv |
| Scope parameter honoured in folder structure | The existing v1 export has a "series / state" scope toggle. When exporting a single state, the archive should make this clear in the README and folder structure, not silently omit data | LOW | README states scope; folder structure is the same regardless of scope |
| Separate `/full_images/` subfolder for state JPEGs (already in v1) | Already exists; keep it as a named subfolder rather than flat at root | LOW | Already implemented in v1 as flat structure; minor restructure to `/full_images/` |

### Anti-Features

| Behaviour | Why Tempting | Why to Exclude | Alternative |
|-----------|-------------|----------------|-------------|
| Full BagIt compliant package (bagit.txt, tag files, payload manifests) | BagIt is the Library of Congress standard; "we should be standards-compliant" | BagIt is designed for institution-to-institution digital preservation transfer with formal ingest pipelines. For a local ZIP that 1–3 researchers use to archive their own work, BagIt's required tag files and directory structure constraints add overhead with no operational benefit. | Include a SHA-256 manifest file (the key BagIt benefit) without the full BagIt structure. If the Fitzwilliam's digital preservation team later needs BagIt compliance, the manifest is the hard part — the wrapper is trivial to add. |
| IIIF manifest (manifest.json) in the ZIP | IIIF is the museum interoperability standard | The HIROX .dzi files are not IIIF image servers; there is no institution that would ingest these manifests; generating a manifest.json that references localhost tile paths is actively misleading as an interoperability artefact | The README + CSV provide full provenance without false IIIF promises. If the museum moves images to an IIIF server later, manifests can be generated from the CSV data. |
| Nested ZIP within ZIP (one ZIP per state) | "Organisation" | Nested ZIPs require nested extraction; most users never look inside the inner ZIPs; it breaks the single-archive-as-record model | Flat folder structure with state-prefixed filenames; any folder reader can navigate it |
| HTML index file for in-browser browsing of the archive | "User-friendly" | Adds a browser-dependency to what should be a purely static file archive; the HTML will rot as browsers change; it is complexity for no archival value | README.txt + consistent naming conventions; researchers can open the CSV in Excel |
| Automatic upload to institutional repository on export | "One-click archiving" | No institutional repository context has been established; adds network dependency; the export is explicitly local-first | Produce the ZIP; document how to submit it to institutional repository manually |
| Per-annotation subfolders (one folder per annotation with its crop and metadata) | "Everything for annotation X in one place" | Creates hundreds of subfolders in a 25-state series with 20 annotations each = 500 folders; impossible to navigate in a file browser | `/crops/` flat folder with ID-prefixed filenames is navigable and searchable |

### Recommended ZIP Structure

```
{series_slug}_{YYYY-MM-DD}.zip
├── README.txt                        # Human-readable: what this is, column schemas, how to use
├── manifest.txt                      # SHA-256 checksums for every file (integrity verification)
├── annotations.csv                   # All annotations with crop_file cross-references
├── metadata/
│   └── states.csv                    # State-level metadata (label, Shirley ref, paper, condition...)
├── crops/
│   ├── IA001_series-slug_state-03.jpg
│   ├── LA001_series-slug_state-03.jpg
│   ├── LA001_series-slug_state-07.jpg
│   └── ...
└── full_images/
    ├── state-01_{state_label}.jpg
    ├── state-02_{state_label}.jpg
    └── ...
```

**Rationale for this structure:**
- Root-level README and manifest are immediately visible
- CSV at root is immediately openable in Excel / LibreOffice
- `/metadata/` and `/crops/` are separate by content type — a researcher looking only at the visual record opens `/crops/`; a researcher building a database imports `/annotations.csv` and `/metadata/states.csv`
- `/full_images/` already exists in v1; renaming from flat to subfolder is a minor change
- No subfolders within `/crops/` — flat file lookup is faster and simpler

### Notes

- The manifest.txt (SHA-256) is the single highest-value addition beyond what v1 already produces. It costs ~10 lines of Python and provides long-term integrity verification.
- The README should be auto-generated (not hand-written per export) from the series/state data; the template can be code, but it must be plain text output.
- Dependency: Feature 3 (state metadata) and Feature 2 (crops) must exist before the full folder structure can be populated; the folder structure itself can be defined as a v2 target before both are implemented.
- Column schema documentation in README is LOW complexity but HIGH archival value — it is what makes the export "software-independent" in practice.

---

## Feature Dependencies (v2)

```
Annotation Settings Panel
    reads──> change-type tags on annotations (v1 data model, already present)
    reads──> annotation type (LA/IA) (v1 data model, already present)
    writes──> localStorage settings (no backend change)
    uses──> Annotorious style function + setFilter() (v1 Annotorious integration)

Per-Annotation Crops
    requires──> annotation bounding boxes in image pixel space (v1 — already stored correctly)
    requires──> DZI tile server access (v1 — already running)
    extends──> existing ZIP export tile-stitching code (v1 Phase 3)
    produces──> crop files referenced in annotations.csv

State/Series Metadata
    extends──> existing state/series JSON data model (v1)
    consumed by──> Export (crops need state label in filename; CSV needs metadata columns)
    consumed by──> ZIP README (context for archive)

Export Folder Structure
    requires──> Per-Annotation Crops (to populate /crops/)
    requires──> State/Series Metadata (to populate metadata/states.csv)
    extends──> existing ZIP export (v1 Phase 3)
```

---

## Cross-Cutting Notes for Requirements Writer

1. **No new library dependencies are needed for the Settings Panel.** Annotorious 3.x already provides the full styling API. The UI is vanilla JS dropdowns, sliders, and colour inputs — consistent with v1's no-build-step constraint.

2. **The crops feature is backend work.** It is the only feature in this batch that requires non-trivial Python computation (tile stitching). It also has the most risk (see: resolution level selection, large DZI files). This should be scoped carefully and given a research flag in the roadmap.

3. **State metadata is pure data model extension.** JSON is additive; adding fields to state objects does not break any existing functionality. The UI is a form. The main work is defining the field set (done above) and wiring it to the export.

4. **Export folder structure is partly a rename.** `/full_images/` replaces what is currently a flat structure in the ZIP. The `manifest.txt` is new. The README becomes richer. This is low-risk incremental work once Features 2 and 3 are complete.

5. **Recommended sequencing:** Settings Panel (no dependencies, fast) → State Metadata (no dependencies, fast) → Export structure + metadata in export (depends on metadata) → Per-annotation crops (depends on export structure, has the most technical risk).

---

## Sources

- [Annotorious OpenSeadragon Annotator API](https://annotorious.dev/api-reference/openseadragon-annotator/) — `setFilter()`, `setVisible()`, `style` function, `DrawingStyle` type
- [Annotorious style/formatter pattern](https://annotorious.dev/react/openseadragon-iiif/) — per-annotation style functions, `fillOpacity`, `stroke`, `strokeOpacity`
- [QuPath OverlayOptions](https://qupath.github.io/javadoc/docs/qupath/lib/gui/viewer/OverlayOptions.html) — global opacity slider pattern in scholarly image tool
- [Supervisely annotation toolbox](https://supervisely.com/blog/releasing-new-image-annotation-tool/) — colour grouping by class, visibility toggles by class
- [Wellcome Collection Visual and Material Culture — State element](https://docs.wellcomecollection.org/visual-and-material-culture-cataloguing/metadata-framework/metadata-elements/state) — state metadata fields, proof designations
- [STAIR Galleries — Cataloguing Fine Art, Works on Paper](https://www.stairgalleries.com/discover-news/discover/cataloguing-fine-art-part-two-works-on-paper/) — paper type, watermark, edition, provenance, collector marks fields
- [CCO — Cataloging Cultural Objects (VRA)](https://www.vraweb.org/cco) — print metadata standards
- [OpenSlide Python DeepZoom tile API](https://openslide.org/api/python/) — `get_tile_coordinates()`, level selection logic
- [Pillow Image.crop()](https://pillow.readthedocs.io/en/stable/reference/Image.html) — PIL crop from pixel coordinates
- [IIIF Cookbook — Addressing a Spatial Region](https://iiif.io/api/cookbook/recipe/0299-region/) — bounding box coordinate conventions, `x,y,w,h` format
- [BagIt Research Objects](https://www.researchobject.org/news/2015/07/17/bagit-for-transferring-and-archiving-research-objects/) — SHA-256 manifests, preservation principles
- [Social Science Data Editors — Template README](https://social-science-data-editors.github.io/template_README/template-README.html) — README structure for scholarly replication packages
- [Label Studio export documentation](https://labelstud.io/guide/export) — per-annotation export conventions

---

*v2 feature research for: Constable State Scribe, Fitzwilliam Museum*
*Researched: 2026-05-21*

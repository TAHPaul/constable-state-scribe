# Feature Research

**Domain:** Museum research image annotation and print state comparison tool
**Researched:** 2026-05-05
**Confidence:** HIGH (IIIF/annotation conventions), MEDIUM (print-state-specific workflows), HIGH (DeepZoom viewer patterns)

---

## Feature Landscape

### Table Stakes (Users Expect These)

Features that every researcher reaching for this tool will assume exist. Missing any of these makes the tool feel broken or unfinished.

| Feature | Why Expected | Complexity | Notes |
|---------|--------------|------------|-------|
| DeepZoom tile-based viewer | Images are HIROX resolution — standard img tags fail entirely; this is the reason the tool exists | HIGH | OpenSeadragon is the de-facto standard; non-negotiable |
| Pan and zoom with mouse/trackpad | Every image viewer since 2005 supports this | LOW | Scroll-to-zoom, click-drag pan; OpenSeadragon provides out of the box |
| Annotation placement on image (point, rectangle, polygon) | All scholarly image annotation tools (Recogito, Mirador, Annotorious, VIA) offer at minimum rectangle + polygon | MEDIUM | Annotorious-OSD provides rectangle + polygon by default; freehand is a plugin |
| Text note on each annotation | The whole point of annotation — without text it is just a shape | LOW | Free-text textarea; standard across all annotation tools |
| Tag / classification on each annotation | Recogito, Mirador, and every conservation tool tag annotations; required for filtering/grouping in export | LOW | Predefined vocabulary + custom entry; hybrid is standard practice |
| Edit and delete annotations | Researchers make mistakes; immutable annotations are unusable | LOW | Standard undo/redo (Cmd+Z) expected alongside explicit edit/delete |
| Annotation list / sidebar panel | All mature annotation tools (PDF Annotator, Mirador, Annotorious) show a scrollable list so you can navigate without hunting on the image | MEDIUM | Click annotation in list → jump to position on image; filterable by tag |
| Browse multiple images / series | Researchers manage 20–25 states; a flat single-image view with no navigation is a dead end | MEDIUM | Series list, state list within series, ordered sequence |
| State ordering / sequencing | Print states have a defined sequence; arbitrary ordering destroys research utility | MEDIUM | Ordered list display; drag-and-drop reorder for unsequenced imports |
| Export annotations as CSV/Excel | Every scholarly annotation workflow exports structured data for further analysis; Recogito, Weava, and domain tools all do this | LOW | Columns: annotation id, state, type, text, coordinates, date, author |
| Export annotations as PDF report | Permanent archival record expectation; conservation tools (TMS Studio) produce image-annotated reports; researchers submit these alongside publications | HIGH | Must embed image crops/thumbnails + annotation text; grouped by state or change type |
| Keyboard shortcuts for common actions | All professional annotation tools (Roboflow, Dataloop, LabelImg++) use keyboard shortcuts; switching tools by mouse is too slow | LOW | E to edit, D to delete, Esc to cancel, Cmd+Z undo, arrow keys to navigate annotations |

### Differentiators (Competitive Advantage)

Features specific to this tool's domain that standard annotation tools do not offer. These are where Constable State Scribe earns its existence over repurposing Mirador or Recogito.

| Feature | Value Proposition | Complexity | Notes |
|---------|-------------------|------------|-------|
| Linked annotations across two states (comparison mode) | No existing tool links annotations between two specific states with automatic viewport synchronisation — researchers currently do this manually with separate notes | HIGH | Core to documenting Constable/Lucas iterative process; annotation placed in side-by-side view, paired by shared viewport position and explicit link |
| Independent (state-specific) annotations | Degradation marks, paper defects, and impression-specific observations exist on one state only — conflating these with cross-state comparisons loses research precision | LOW | Annotation scoped to a single state; clearly distinguished in UI and export from linked annotations |
| Side-by-side synced comparison with viewport lock | Butterfly Viewer and Curtain Viewer exist for general image comparison but neither combine DeepZoom tile-based rendering with per-annotation linkage; this is the primary research workflow | HIGH | Two OpenSeadragon instances with shared viewport state; pixel-accurate sync at HIROX resolution |
| Predefined change-type vocabulary | Mezzotint state change research has a finite set of change categories (reworking, burnishing, deterioration, added marks, impression quality); a structured vocabulary makes the dataset useful across researchers and publications | MEDIUM | Seeded controlled vocabulary; user-extensible; vocabulary displayed as tag picker not free text |
| Print series management with state sequence | No general annotation tool models the concept of an ordered state sequence within a named series; this makes the corpus navigable as a research object not just a file list | MEDIUM | Series → states (ordered); breadcrumb navigation; state metadata (number, title, date if known) |
| Annotation report grouped by change type | Scholarly publication requires groupings like "all reworking changes across states 3–7"; current export tools produce only flat lists | MEDIUM | PDF report with configurable grouping: by state, by tag/change type, or by linked pair |
| Permanent software-independent archival export | Museums require records that survive tool obsolescence; JSON on disk + PDF/CSV means the data is readable in 20 years without this software | LOW | JSON alongside image pyramids; PDF self-contained; CSV with human-readable column headers |

### Anti-Features (Commonly Requested, Often Problematic)

| Feature | Why Requested | Why Problematic | Alternative |
|---------|---------------|-----------------|-------------|
| Real-time multi-user collaboration | 1–3 researchers might naturally want to annotate simultaneously | Adds websocket infrastructure, conflict resolution, presence indicators, operational transforms — weeks of complexity for a tool used by 3 people in the same building | Single-user session model (explicitly out of scope); researchers take turns; JSON files are git-committable as a manual merge strategy |
| User accounts and authentication | Curator attribution on annotations feels professional | Adds auth layer, session management, password storage — all overhead for a local app where the OS provides security | Record annotator name as a simple plain-text field at first launch; stored in local config |
| Cloud image storage / remote hosting | "Access from anywhere" appeal | Images are HIROX files, often gigabytes each; cloud ingestion pipeline is a separate engineering project; runtime network dependency breaks the offline-first constraint | Local filesystem with documented path conventions; network share mounts work transparently |
| Automated change detection (AI/ML) | "Let the computer find the differences" sounds like a time-saver | Computer vision for mezzotint state differences requires training data that doesn't exist; false positives mislead research; the scholarly value is the human interpretation, not the detection | Provide good manual annotation UX so human comparison is fast and precise |
| Full IIIF manifest compliance | IIIF is the museum interoperability standard; "shouldn't we use it?" | IIIF mandates a server, manifest structure, and annotation server; for a local-first tool with 3 users and proprietary .dzi files, it adds protocol complexity with zero interoperability benefit (no institution will consume these manifests) | Store annotations as W3C Web Annotation-flavoured JSON directly on disk; structurally compatible with IIIF if needed later, without the server requirement |
| Opacity blend / butterfly overlay mode | Powerful for aligned images to see differences as a composite | Requires image registration (aligning pixel coordinates across states which may differ in paper size or scan alignment); Butterfly Registrator shows this is non-trivial; misaligned blends mislead research | Side-by-side synced pan/zoom is safer and more honest for non-registered images; mark overlay as v2 after registration problem is addressed |
| Annotation versioning / history | "What did we think before we changed this?" | Full history trails require event sourcing or a versioning store; adds query complexity and storage; small team doesn't need this | JSON files on disk are naturally version-controllable with git; document this workflow instead of building it |

---

## Feature Dependencies

```
DeepZoom Viewer (OpenSeadragon)
    └──required by──> Annotation Placement (Annotorious-OSD overlay)
                          └──required by──> Linked Annotations (comparison mode annotations)
                          └──required by──> Independent State Annotations
                          └──required by──> Annotation List Panel (needs annotations to exist)

State Sequence Management
    └──required by──> Series Browser (needs ordered states to display)
    └──required by──> Side-by-Side Comparison (needs two selectable states)
                          └──required by──> Linked Annotations (only makes sense in comparison context)
                          └──required by──> Viewport Sync (two viewer instances coordinated)

Annotation Data Model (type, text, state ref, coordinates, linked-state ref)
    └──required by──> All Exports (CSV, PDF)
    └──required by──> Annotation List Panel (filter, group)
    └──required by──> Annotation Report grouping (by change type, by state)

Tag / Change-Type Vocabulary
    └──enhances──> Annotation List Panel (filter by tag)
    └──enhances──> PDF Report (group by change type)
    └──enhances──> CSV Export (tag column enables pivot tables)

Side-by-Side Synced Viewer
    └──enhances──> Linked Annotations (natural placement context)
    └──conflicts with──> Opacity Blend Overlay (different paradigms; blend requires registration)

Keyboard Shortcuts
    └──enhances──> Annotation Placement (tool switching speed)
    └──enhances──> Annotation List Panel (navigate between annotations)
```

### Dependency Notes

- **Annotation Placement requires DeepZoom Viewer:** Annotorious-OSD renders as an SVG overlay on the OpenSeadragon canvas; it cannot function without OSD underneath.
- **Linked Annotations requires Side-by-Side Comparison:** A linked annotation is defined as "the same physical area viewed across two states"; this concept only exists when two viewers are showing two states simultaneously. Linked annotations placed outside comparison mode are meaningless.
- **PDF Report requires Annotation Data Model to be stable:** The report layout (grouped by change type or state) depends on tag and state fields being present on all annotations. Define the data model before implementing the export.
- **Side-by-Side Comparison conflicts with Opacity Blend:** These are competing comparison paradigms. Blend requires registered (pixel-aligned) images. Side-by-side works on unregistered images. Don't build both simultaneously — they imply different image pre-processing assumptions.
- **Vocabulary requires Annotation Data Model:** Tags must be stored as structured fields (not embedded in free text) for export grouping to work. If tags are free text, the CSV and PDF grouping features cannot function reliably.

---

## MVP Definition

### Launch With (v1)

The minimum needed for researchers to begin real annotation work and produce an archival record.

- [ ] DeepZoom viewer with OpenSeadragon — without this nothing else works; the tool's reason for existing
- [ ] Series browser + ordered state list — researchers must navigate the corpus before annotating
- [ ] State sequence management (pre-ordered display + drag-and-drop reorder) — unusable without sequence
- [ ] Annotation placement: point, rectangle, freehand — core annotation shapes for mezzotint detail work
- [ ] Text note on annotation — the scholarly content of each annotation
- [ ] Tag with predefined vocabulary + custom entry — required for export grouping
- [ ] Annotation list panel with filter by tag — needed to review and navigate annotations without hunting the image
- [ ] Edit and delete annotations — researchers make mistakes; Cmd+Z + explicit edit
- [ ] Side-by-side comparison with synced viewport — primary research workflow
- [ ] Linked annotations (comparison mode) — the unique capability that justifies building this tool
- [ ] Independent state-specific annotations — degradation and impression marks must be separate
- [ ] CSV/Excel export — structured data for further analysis and archiving
- [ ] PDF annotation report — permanent publication-ready record grouped by state or change type

### Add After Validation (v1.x)

Features to add once the core annotation loop is validated with the Fitzwilliam researchers.

- [ ] Annotation summary statistics (count by tag, by state) — helpful once a large corpus of annotations exists; low value before researchers have annotated extensively
- [ ] Keyboard shortcut reference panel — add once shortcuts are defined and stable
- [ ] Multiple grouping options in PDF report (by state vs by change type) — start with one grouping; add toggle once format is validated
- [ ] State metadata fields (date, title, provenance notes) — useful for richer exports; not blocking initial research

### Future Consideration (v2+)

Features deferred until v1 is validated and core patterns are stable.

- [ ] Opacity blend / overlay comparison mode — requires image registration problem to be solved first; don't build on unregistered images
- [ ] Annotator attribution (named annotator per session) — desirable for multi-researcher provenance; low priority for 1–3 known users
- [ ] Annotation export as W3C Web Annotation JSON (IIIF-adjacent) — useful if the Fitzwilliam wants to publish these annotations via IIIF in future; not needed for internal research
- [ ] Image registration / alignment tool — prerequisite for overlay mode; separate engineering effort
- [ ] Print quality / impression condition fields on state — structured conservation-style condition reporting; valuable but out of scope for annotation-first v1

---

## Feature Prioritization Matrix

| Feature | User Value | Implementation Cost | Priority |
|---------|------------|---------------------|----------|
| DeepZoom viewer (OSD) | HIGH | MEDIUM | P1 |
| Pan / zoom / keyboard nav | HIGH | LOW | P1 |
| Series + state browser | HIGH | MEDIUM | P1 |
| State sequence ordering | HIGH | MEDIUM | P1 |
| Annotation placement (point, rect, freehand) | HIGH | MEDIUM | P1 |
| Text note + tag on annotation | HIGH | LOW | P1 |
| Annotation list panel + filter | HIGH | MEDIUM | P1 |
| Edit / delete annotations + undo | HIGH | LOW | P1 |
| Side-by-side synced comparison | HIGH | HIGH | P1 |
| Linked annotations (cross-state) | HIGH | HIGH | P1 |
| Independent state-specific annotations | HIGH | LOW | P1 |
| CSV / Excel export | HIGH | LOW | P1 |
| PDF annotation report | HIGH | HIGH | P1 |
| Keyboard shortcuts | MEDIUM | LOW | P2 |
| Multiple PDF grouping options | MEDIUM | LOW | P2 |
| State metadata fields | MEDIUM | LOW | P2 |
| Annotation count statistics | LOW | LOW | P2 |
| Opacity blend overlay | MEDIUM | HIGH | P3 |
| Annotator attribution | LOW | LOW | P3 |
| W3C Web Annotation JSON export | LOW | MEDIUM | P3 |
| Image registration tool | MEDIUM | HIGH | P3 |

**Priority key:**
- P1: Must have for v1 launch — blocks real research work if missing
- P2: Should have — add in v1.x once core is validated
- P3: Nice to have — future milestone consideration

---

## Competitor Feature Analysis

| Feature | Mirador (IIIF) | Recogito | Annotorious + OSD | Our Approach |
|---------|----------------|----------|-------------------|--------------|
| DeepZoom / high-res tiles | Via IIIF image server | Zoomable but no DZI support | Full OSD DeepZoom support | DZI natively via OSD — matches our image format |
| Annotation shapes | Rectangle, polygon | Point, rectangle, tilted box | Rectangle, polygon; freehand via plugin | Rectangle, point, freehand — covers mezzotint use cases |
| Cross-image annotation linking | No — per-canvas annotations only | No | No | Yes — core differentiator; no existing tool does this |
| Side-by-side synced comparison | Yes (multi-window workspace) | No | No | Yes, with viewport lock — Mirador does this but without annotation linkage |
| Print state sequence management | No — flat manifest items | No | No | Yes — named series + ordered state sequence is unique |
| Controlled vocabulary tags | Basic tagging | No structured vocabulary | No | Yes — predefined change-type vocabulary + custom |
| Local-first, no server required | No (IIIF needs server) | No (hosted service) | Partly (OSD is client-side but storage needs backend) | Yes — JSON on disk, local server, no external deps |
| PDF annotation report | No | CSV/RDF export only | No | Yes — publication-ready report with thumbnails |
| CSV export | No built-in | Yes | No | Yes |

### What the User's Feature List Is Missing (Gaps vs Similar Tools)

The following features appear consistently in comparable scholarly annotation tools and are not yet explicitly listed in the v1 requirements. They are not blockers, but their absence should be a conscious decision rather than an oversight.

1. **Undo / redo (Cmd+Z)** — Every annotation tool has this. Annotorious supports it. Not mentioned in PROJECT.md but will feel broken without it. LOW complexity to include from the start.

2. **Keyboard shortcuts for tool switching** — Switching between point / rectangle / freehand by keyboard is standard in all professional annotation tools (Roboflow, VIA, LabelImg). Significantly affects annotation speed.

3. **Annotation list / sidebar panel** — Not explicitly called out in PROJECT.md but implied by "browse annotations". All mature tools (Mirador, PDF Annotator, Annotorious) provide a scrollable sidebar where clicking an annotation jumps the viewer to its location. Without this, finding a specific annotation in a large session requires hunting the image.

4. **Jump-to-annotation from list** — Clicking an annotation in the sidebar should center and zoom the viewer to that annotation. Standard in every tool (Mirador, Annotorious, PDF Annotator). Missing this makes the sidebar useless.

5. **Annotation count / progress indicator** — Simple count of annotations per state ("12 annotations on State 4") helps researchers track coverage. Present in LabelImg++, Supervisely. Very low complexity.

6. **State thumbnail strip** — A horizontal strip of state thumbnails (like a filmstrip) for quick visual navigation across 20–25 states. Faster than a dropdown list. Common in lightbox and conservation tools.

7. **"Created / modified" timestamp on annotations** — Recogito tracks provenance; TMS Studio records treatment dates. A timestamp on each annotation becomes important when research spans months and multiple sessions. LOW complexity if included in the data model from the start; HIGH complexity to retrofit later.

8. **Annotation export including image crops** — The PDF report is specified but not the detail: export typically includes a cropped thumbnail of the annotated region alongside the text note. This is the standard format for conservation reports and publication figure captions. Should be explicitly designed into the PDF layout.

---

## Sources

- [Annotorious OpenSeadragon API reference](https://annotorious.dev/api-reference/openseadragon-annotator/) — shape support, W3C data model
- [Annotorious plugins and extensions](https://annotorious.github.io/plugins/) — freehand and additional tools
- [IIIF awesome list](https://github.com/IIIF/awesome-iiif) — annotation clients, comparison tools survey
- [Mirador project](https://projectmirador.org/) — multi-up workspace, side-by-side comparison
- [Butterfly Viewer README](https://github.com/olive-groves/butterfly_viewer/blob/main/README.md) — synchronized pan/zoom modes, art research use cases
- [Recogito annotation tool](https://recogito.pelagios.org/) — point/rectangle/tilted box, CSV/RDF export, version history
- [W3C Web Annotation Data Model](https://w3c.github.io/web-annotation/model/wd/) — body/target/motivation data model
- [IIIF Tagging recipe](https://iiif.io/api/cookbook/recipe/0021-tagging/) — motivation:tagging in annotation bodies
- [TMS Conservation Studio — Gallery Systems](https://www.gallerysystems.com/tms-conservation-studio/) — image markup, conservation documentation features
- [Victoria and Albert Museum deepzoom-images](https://github.com/vanda/deepzoom-images) — annotation overlay on DZI, coordinate model
- [PDF Annotator — Annotations Sidebar](https://www.pdfannotator.com/en/help/annsidebar) — annotation list panel UX patterns
- [LabelImg++ Gallery Mode](https://github.com/abhiksark/labelImg-plus-plus) — thumbnail gallery, status indicators
- [Open Annotation Data Model overview (SWIB17)](https://swib.org/swib17/slides/appleby_open-annotation-data-model.pdf) — body/target, motivation values

---

*Feature research for: Museum image annotation and print state comparison (Constable State Scribe)*
*Researched: 2026-05-05*

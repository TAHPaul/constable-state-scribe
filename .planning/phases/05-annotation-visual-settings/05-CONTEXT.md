# Phase 5: Annotation Visual Settings — Context

**Gathered:** 2026-05-21
**Status:** Ready for planning

<domain>
## Phase Boundary

Deliver a Visual Settings panel (icon button in topbar → dropdown) that lets researchers control how annotation shapes appear on both viewers — opacity, outline-only mode, colour by annotation type or by change-type tag — and independently hide categories of annotations. Settings persist per-project in localStorage and are restored on reload.

This phase does NOT cover state/series metadata (Phase 6), export changes (Phase 7), or image registration.

</domain>

<decisions>
## Implementation Decisions

### D-01: Panel placement
An icon button (⚙ or paint palette icon) in the `#topbar`, positioned to the right of the existing controls. Clicking opens a dropdown panel below the topbar. Clicking outside or pressing Escape closes it. Style consistent with the Compare button (dark surface, same border/radius).

### D-02: Controls in the panel — shared across both view modes
All five of the following controls are present and apply to both single and comparison mode:
- Opacity slider (VIS-01): range 0–100%, updates annotation fill and stroke opacity in real time on both viewers
- Outline-only toggle (VIS-02): checkbox/toggle; removes fill, shows stroke only
- Colour mode selector: "by annotation type" (default) or "by tag"
- Colour pickers — annotation-type mode: one swatch for linked, one for independent (defaults: #5b9bd5 and #c89a3a from existing tokens)
- Colour pickers — tag mode: one swatch per vocabulary entry in `project.json.vocabulary`; swatch click opens native `<input type="color">` picker

### D-03: Default colour mode
"By annotation type" (linked=blue, independent=amber) is the default. The linked and independent colours are user-adjustable (not hardcoded). The researcher can switch to "by tag" in the panel.

### D-04: Multi-tag colour rule
In tag-colour mode, an annotation with multiple tags takes the colour of its **first** tag. Annotations with no tags get a neutral fallback colour (researcher can configure this fallback swatch too, or default to the existing independent amber).

### D-05: Visibility toggles — mode-adaptive
The visibility section adapts based on current view mode:

**Single view (2 toggles):**
- Show independent annotations (default: on)
- Show linked annotations (default: on)

**Comparison mode (3 toggles):**
- Show independent annotations (default: on)
- Show linked annotations — both partners on screen (default: on)
- Show linked annotations — partner not on screen (default: on; turning this OFF is the primary use case when comparing two states cleanly)

The third toggle appears only when comparison mode is active. Toggling between single and comparison mode re-renders the visibility section without losing stored settings.

### D-06: VIS-05 satisfied by D-05
VIS-05 ("filter to current state") is fully covered by the third comparison-mode visibility toggle. No additional per-state filter control is needed.

### D-07: Persistence — localStorage, per-project key
- Storage: `localStorage`
- Key: `vis-settings:{series_id}` (per-project/series; settings are series-scoped)
- Write trigger: on every change (slider move, toggle, colour pick) — no Save button
- On load: read key, apply defaults for any missing keys (absent key = v1 defaults; no migration needed)
- Schema: `{ opacity, outlineOnly, colorMode, typeColors: { linked, independent }, tagColors: { [tag]: color }, showIndependent, showLinked, showLinkedPartnerOffScreen }`

### D-08: Architecture — setStyle shared params object (P14)
Do NOT replace the `_styleFunction` / `_annotoriousStyleFn` closures. Instead, maintain a shared mutable params object (e.g. `_styleParams`) that both closures read from. When settings change:
1. Mutate `_styleParams` (opacity, colours, mode, etc.)
2. Call `_anno.setStyle(_styleFunction)` (overlay.js) AND `annoRight.setStyle(_annotoriousStyleFn)` (main.js)
Both calls use the same closure reference — the closure reads from the shared params object.

This is the P14 pitfall guard from Phase 4 planning. Never call `setStyle` with a new arrow function literal that captures a snapshot — always mutate the params object and re-call setStyle with the same named function.

### D-09: Visibility filtering mechanism
Visibility toggles are NOT implemented as Annotorious style `opacity: 0`. They filter the set of annotations passed to `setOverlayAnnotations`. When a toggle changes:
1. Re-compute the filtered set from the in-memory store applying all active visibility rules
2. Call `setOverlayAnnotations(filtered)` on both viewers
This avoids Annotorious needing to know about visibility state.

Exception: opacity (D-02) IS a style property — passed through the shared `_styleParams` object.

### D-10: "Linked — partner not on screen" definition
An annotation is "linked with partner not on screen" when:
- `annotation.linked_annotation_id` is set (it is a linked annotation), AND
- The partner's `state_id` is neither `currentLeftStateId` nor `currentRightStateId`

This check runs at filter-time in the visibility step.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Architecture and requirements
- `.planning/ROADMAP.md` §Phase 5 — goal, success criteria, requirements list (VIS-01 through VIS-06)
- `.planning/REQUIREMENTS.md` §Annotation Visual Settings — VIS-01 through VIS-06 definitions
- `.planning/STATE.md` §Accumulated Context / Decisions — P14 pitfall guard (setStyle shared params), prior phase architecture decisions

### Existing style implementation
- `frontend/src/annotations/overlay.js` lines 7–40 — `_styleFunction`, `_linkedIds`, `setLinkedIds()`; the style closure to extend
- `frontend/src/main.js` lines 34–53 — `_linkedAnnotationIds`, `_annotoriousStyleFn`; the right-viewer style duplicate to unify with overlay.js
- `frontend/src/styles/tokens.css` — existing annotation colour tokens (`--color-annot-linked` #5b9bd5, `--color-annot-rect` #c89a3a); new settings CSS should consume these tokens or set new ones

### Tag vocabulary
- `frontend/src/annotations/form.js` lines 109–140 — tag field rendering; `project.json.vocabulary` array is the source of truth for tag names
- Defaults: `["burnishing", "reworking", "degradation"]`; user-extensible at annotation time

### HTML structure
- `frontend/index.html` lines 29–42 — `#topbar` with existing controls (series-select, state-label, .annot-tools, #compare-btn, #reorder-btn); new icon button and dropdown panel attach here

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `_styleFunction` (overlay.js:28) — extend by reading from a shared params object rather than hardcoded literals; setStyle pattern already established
- `setOverlayAnnotations(records)` (overlay.js:43) — already replaces all shapes; call with a pre-filtered array for visibility toggles
- `getAnnotationsForState(stateId)` (store.js:28) — base filter; visibility filtering wraps this
- CSS tokens in tokens.css — `--color-annot-linked`, `--color-annot-rect`, `--color-annot-linked-tint` are the starting palette; new settings may add `--vis-*` tokens or mutate CSS custom properties on `:root` for real-time opacity

### Established Patterns
- Panel/dropdown pattern: export panel in `#sidebar` (`frontend/src/export.js` + `styles/export.css`) — same open/close toggle pattern applies for the topbar dropdown
- Module encapsulation: all panel init via `init*()` functions returning nothing; module-private state
- CSS transitions: `annotation.css` uses `transform:translateX` for slide-in panels — use same pattern for dropdown show/hide
- Named-function handler for viewer.addHandler events (Plan 06 decision) — same cleanup pattern applies if any OSD events need wiring in this phase

### Integration Points
- `main.js` — entry point wires everything; new `initVisSettings()` module call added here; must call both `_anno.setStyle(...)` AND `annoRight.setStyle(...)` when settings change (D-08)
- `overlay.js` — export new `setStyleParams(params)` or accept a shared params ref; `setStyle` must be re-called on every params mutation
- Comparison mode enter/exit — `_enterComparisonMode()` and `_exitComparisonMode()` in main.js need to trigger visibility panel re-render (single→comparison toggle adapts the toggle section per D-05)
- localStorage read happens at series load time (when `currentSeriesId` changes); write on every settings change

</code_context>

<specifics>
## Specific Notes

- The icon button should use a ⚙ (gear) or paint palette icon, consistent with the existing toolbar button style (.annot-tool-btn)
- No separate "Save" or "Apply" button — all changes are live and auto-persisted
- The opacity slider affects `fillOpacity` and can optionally scale `strokeWidth` (or leave stroke at full opacity) — this is an implementation decision for the planner to resolve
- Tag colour defaults should auto-assign from a distinguishable palette (e.g. a fixed set of 8 accessible colours cycling through the vocabulary list) — exact palette is a planner/researcher decision
- "Outline-only" removes fill entirely (fillOpacity: 0, or equivalent) but keeps stroke visible
- The neutral fallback colour for untagged annotations in tag-colour mode can default to the existing independent amber (#c89a3a)

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 05-annotation-visual-settings*
*Context gathered: 2026-05-21*

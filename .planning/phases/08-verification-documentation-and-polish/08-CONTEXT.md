# Phase 8: Verification, Documentation, and Polish - Context

**Gathered:** 2026-05-26
**Status:** Ready for planning

<domain>
## Phase Boundary

Confirm that state reordering and series-add workflows are correct by code audit, update `USER_GUIDE.md` to cover all v2 features with a restructured table of contents, and close out any outstanding UAT items. Fix any bugs found during the audit inline (scoped to reorder/series-add paths only).

This phase does NOT cover new annotation features, export changes, image registration, or any capability not present in v1 or v2.0.

</domain>

<decisions>
## Implementation Decisions

### Verification Approach (VER-01, VER-02)

- **D-01:** Verification is by **code audit only** — trace through `server/routes/series.py` and `frontend/src/series/reorder.js` to prove annotations are keyed by `state_id` (folder name), never by sequence position. Reordering only updates `project.json.series_order`; `annotations.json` is never touched by the reorder path.
- **D-02:** Code proof is sufficient for sign-off on VER-01 and VER-02. No live UAT with real HIROX data is required. If a production issue surfaces later, it will be tracked as a new GitHub issue.
- **D-03:** Phase 7 human UAT items (quality button rendering, ZIP integrity via `sha256sum`, quality param file size difference, D-11 hierarchy) have already been confirmed as **all passed** by the researcher. No action needed.

### User Guide Scope (VER-03)

- **D-04:** **Restructure with table of contents** — reorganise `USER_GUIDE.md` into logical sections with a ToC at the top. Target sections: Starting the App, Choosing a Series, Viewing States, Adding Annotations, Editing / Deleting Annotations, Reordering States, Comparing Two States, Annotation Visual Settings, State and Series Notes, Exporting Annotations, Troubleshooting.
- **D-05:** **Same terse action-table depth throughout** — all features (v1 and v2) use the same "Action → How" table format as the existing guide. No long prose walkthroughs.
- **D-06:** Add a reassurance note in the **Reordering States** section: annotations remain attached to their original state image regardless of display order. This fulfils the documentation requirement of VER-01/VER-02.
- **D-07:** VER-03 requires coverage of these specific v2 topics:
  - Linked annotation IDs (LA/IA auto-numbering, no duplicates)
  - Resize behaviour for linked annotations (partner box updates automatically)
  - Annotation Visual Settings panel (opacity, outline-only, colour by type/tag, visibility toggles)
  - State and Series Notes panel (structured metadata fields, free-text notes per state, series note)
  - Export folder structure (`/csv`, `/crops`, `/metadata`, `README.txt`, `manifest.txt`)
  - Annotation crops (two per linked pair, one per independent; cross-referenced in CSV)
  - Quality selector (Low/Medium/High preset buttons in export panel)

### Polish

- **D-08:** "and Polish" in the phase name is a **buffer label only** — no specific polish list. Phase 8 work = verification + documentation. If the audit reveals genuine rough edges, they may be addressed opportunistically but are not planned deliverables.

### Fixes-if-Broken Scope

- **D-09:** If the code audit finds a real bug in VER-01 or VER-02, **fix it inline in Phase 8** as an additional plan. Do not open a separate phase.
- **D-10:** Fix scope is **reorder/series-add paths only** — `series.py` reorder logic and `project.json` series_order writes. Do not touch `export.py` or annotation CRUD routes as part of any fix.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Requirements and goal
- `.planning/ROADMAP.md` §Phase 8 — goal, success criteria, requirements (VER-01, VER-02, VER-03)
- `.planning/REQUIREMENTS.md` §Verification and Documentation — VER-01, VER-02, VER-03 full definitions

### Code audit targets (VER-01, VER-02)
- `server/routes/series.py` — `list_states` (lines 41–71): state discovery + reorder logic (`series_order` from project.json, D-15 fallback); audit target to prove state_id is always folder name, never position
- `frontend/src/series/reorder.js` — `_saveOrder` function: writes new order to `project.json.series_order` via PUT; never writes to `annotations.json`; audit target for VER-01

### Documentation to restructure
- `USER_GUIDE.md` — existing guide to restructure and extend; root of repository; current sections cover v1 only

### Prior phase context (for v2 feature documentation)
- `.planning/phases/05-annotation-visual-settings/05-CONTEXT.md` — VIS-01 through VIS-06 decisions (opacity slider, outline-only toggle, colour-by-type/tag, visibility toggles, persistence)
- `.planning/phases/06-state-and-series-notes/06-CONTEXT.md` — META-01/02/03 decisions (Notes panel, state metadata fields, save behaviour, D-02 panel auto-follows state)
- `.planning/phases/07-export-restructure/07-CONTEXT.md` — EXPORT-03 through EXPORT-09 decisions (D-11 ZIP hierarchy, D-01/D-02 crop naming, D-08/D-09 quality selector, D-12 manifest format)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `server/routes/series.py:list_states` — reorder logic at lines 42–64: `series_order` key in project.json is the state display sequence; state discovery via filesystem glob (`*.dzi`); new states automatically appended to end (D-15 pattern)
- `USER_GUIDE.md` — root-level Markdown file; existing structure and style to preserve; terse action-table format per section

### Established Patterns
- Annotations keyed by `series_id` + `state_id` (folder name) throughout `server/routes/annotations.py` — position/sequence never appears in annotation data
- `project.json.series_order[series_id]` is the only place state sequence is stored — entirely separate from `annotations.json`
- Guide sections: heading + optional one-sentence intro + `| Action | How |` table — match this pattern for all v2 additions

### Integration Points
- `USER_GUIDE.md` — restructure existing file in place; do not create a separate docs/ folder
- No server or frontend code changes required for documentation; code audit may produce a fix plan if a bug is found

</code_context>

<specifics>
## Specific Ideas

- The ToC at the top of `USER_GUIDE.md` should use anchor links so researchers can jump directly to a feature section.
- The "Annotation Visual Settings" section needs to explain the colour-by-type vs. colour-by-tag modes in the action table rows (not prose) — e.g., `| Set colour by change type | Click the ⚙ button → Colour mode → By tag → click a tag swatch |`.
- The "Exporting Annotations" section should include a simple file-tree block showing the ZIP structure so researchers know where to find their crops.
- The reassurance note under "Reordering States" should be plain and short: "Annotations always stay linked to their original image — reordering only changes the display sequence."

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 8-Verification-Documentation-and-Polish*
*Context gathered: 2026-05-26*

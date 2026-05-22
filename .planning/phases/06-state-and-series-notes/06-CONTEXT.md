# Phase 6: State and Series Notes — Context

**Gathered:** 2026-05-22
**Status:** Ready for planning

<domain>
## Phase Boundary

Deliver a Notes panel (topbar icon button → dropdown) that lets researchers record structured cataloguing metadata (META-01) and a free-text observations note (META-02) per state, plus a free-text note at the series level (META-03). Data persists in annotations.json as a keyed object (already decided in Phase 4 planning). The panel is tabbed: "State" tab for per-state content, "Series" tab for the series-level note.

This phase does NOT cover export of notes (Phase 7), image registration, or any new annotation visual features.

</domain>

<decisions>
## Implementation Decisions

### D-01: Notes panel placement
A notepad icon button in `#topbar`, positioned rightmost (after the ⚙ vis-settings button). Clicking opens a dropdown panel below the topbar — same open/close pattern as `#vis-settings-panel`. Clicking outside or pressing Escape closes it. Consistent dark-surface styling with the Compare and vis-settings buttons.

### D-02: Panel auto-follows the current state
The State tab content auto-reloads whenever the researcher switches states in the filmstrip (same model as the annotation sidebar auto-updating on state switch). The State tab header shows the current state name — e.g. "State Notes — state-03" — so the researcher always knows which state they are editing.

### D-03: State vs Series organisation — tabs
The panel contains two tabs: **State** and **Series**.
- **State tab**: structured metadata fields (META-01) + free-text notes textarea (META-02) for the current left/primary state
- **Series tab**: single free-text textarea (META-03) for the series
- In comparison mode, the State tab always refers to the **left/primary state** (consistent with how the annotation form always targets the left state)

### D-04: META-01 field schema — configurable from project.json
Structured fields are defined in `project.json` as a `state_metadata_fields` array. Each field entry:
```json
{ "label": "Shirley catalogue ref", "key": "shirley_ref", "type": "text" }
{ "label": "Paper type", "key": "paper_type", "type": "select", "options": ["laid", "wove", "unknown"] }
```
Supported types: `"text"` (renders `<input type="text">`) and `"select"` (renders `<select>` from `options` array).

**Pre-seeded defaults:** When project.json is first written (or when `state_metadata_fields` is absent), the server seeds the six standard Shirley/Lucas fields:
1. `{ label: "Shirley catalogue ref", key: "shirley_ref", type: "text" }`
2. `{ label: "Paper type", key: "paper_type", type: "text" }`
3. `{ label: "Condition", key: "condition", type: "text" }`
4. `{ label: "Inking", key: "inking", type: "text" }`
5. `{ label: "Watermark", key: "watermark", type: "text" }`
6. `{ label: "Edition / proof designation", key: "edition_proof", type: "text" }`

Researchers can extend or replace these by editing project.json manually. No UI for field config in this phase.

### D-05: Save trigger — explicit Save button per tab
A **Save** button at the bottom of each tab (State tab and Series tab separately). Notes are scholarly content — deliberate-save model matching the annotation form. No auto-save. The Save button is disabled when there are no unsaved changes (tracks dirty state per tab).

### D-06: Unsaved changes guard on state switch
If the researcher has unsaved changes in the State tab and then clicks a different state in the filmstrip, show a confirmation dialog: "You have unsaved state notes. Discard changes and switch state?" with "Discard" and "Cancel" options. If they discard, switch state and reload notes. If they cancel, the state switch does not happen.

### D-07: Data storage — annotations.json keyed object (already decided, Phase 4)
From STATE.md: per-state and series metadata stored in annotations.json as a keyed object wrapping the existing flat array. v1 flat-list files auto-migrated on first save.

```json
{
  "annotations": [...],
  "state_notes": {
    "state-01": { "fields": { "shirley_ref": "...", "paper_type": "..." }, "notes": "..." }
  },
  "series_notes": "..."
}
```

`state_notes` is keyed by state_id; absent keys mean no notes saved yet for that state (empty defaults on load). `series_notes` is a single string for the series.

### D-08: New API routes for notes persistence
The server needs routes to read and write notes separately from the annotation list, to keep payloads small:
- `GET /api/series/{series_id}/notes` — returns `{ state_notes: {...}, series_notes: "..." }` from annotations.json
- `PUT /api/series/{series_id}/notes` — writes the notes sections back (atomic os.replace()); does NOT touch the `annotations` array

Implementation detail for planner: the existing `_load_annotations` / `_save_annotations` helpers in `annotations.py` load and save the entire file; Phase 6 routes can share `_annotations_path()` but should read/write the keyed object format directly (or call new helpers that are notes-aware).

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Requirements and goal
- `.planning/ROADMAP.md` §Phase 6 — goal, success criteria, requirements list (META-01, META-02, META-03)
- `.planning/REQUIREMENTS.md` §State and Series Notes — META-01, META-02, META-03 full definitions

### Data storage decisions
- `.planning/STATE.md` §Accumulated Context / Decisions — `v2.0 metadata storage` line (annotations.json keyed object, auto-migration, backward compatibility)

### Server integration points
- `server/routes/annotations.py` — `_annotations_path()`, `_load_annotations()`, `_save_annotations()`; new notes routes should share `_annotations_path()` and use the keyed-object format
- `server/routes/project.py` — project.json read/write pattern; extend `update_project_json` (or add a startup seeding step) to pre-seed `state_metadata_fields` when absent

### Frontend integration points
- `frontend/src/vis-settings.js` — topbar button + dropdown panel open/close pattern to replicate for the notes panel button/panel
- `frontend/src/styles/vis-settings.css` — CSS pattern for `.vis-settings-panel`, `.is-open`, `[hidden].is-open` override; clone for notes panel CSS
- `frontend/index.html` lines 36–42 — `#topbar` structure; new button inserts after `#vis-settings-btn`
- `frontend/src/main.js` lines 1–50 (module-level state) — integration point; `loadSeries()` and state-switch logic must trigger notes panel state-tab reload

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `#vis-settings-panel` pattern (vis-settings.js + vis-settings.css) — same button/dropdown/hidden/is-open toggle; replicate for notes panel
- `_annotations_path(series_id)` (annotations.py:34) — shared helper for resolving notes file path; no duplication needed
- Atomic write pattern: `tmp.write_text(...); os.replace(tmp, path)` (annotations.py:68-72, project.py:22-26)

### Established Patterns
- `init*()` module functions: `initVisSettings()`, `initExportPanel()` — notes panel follows same encapsulation; `initNotesPanel(getProjectJson, getSeriesId, getStateId)` with injected context
- `_escapeHtml()` (main.js:47) — must be used when interpolating state_id into panel header innerHTML to prevent XSS
- Panel state tracking: `_activeTab` (string), `_isDirty` (boolean per tab) — module-private; same isolation pattern as vis-settings

### Integration Points
- `loadSeries()` in main.js — called on series select change; must call `notesPanel.onSeriesChange(seriesId)` to load series notes and reset state tab
- State switch in filmstrip handler — must call `notesPanel.onStateChange(stateId)` which checks `_isDirty` before switching (D-06 dirty guard)
- `GET /api/project-json` response — `state_metadata_fields` array read by notes panel at init to build field inputs
- `#topbar` DOM — new button `id="notes-btn"` inserts as last child after `#vis-settings-btn`

</code_context>

<specifics>
## Specific Notes

- The notepad icon: use `&#x1F5D2;` (🗒) or a Unicode notepad/note glyph consistent with topbar button style; exact icon is planner/implementer discretion
- Unsaved-changes guard (D-06) applies only when the State tab has dirty fields. The Series tab is separate — switching states does not affect series notes, so no guard needed there
- `state_metadata_fields` absent from project.json → server seeds defaults on first `PUT /api/project-json` (or on first `GET /api/series/{series_id}/notes`); exact seeding trigger is planner decision
- The "Save" button should give feedback on success (e.g. brief "Saved ✓" label change for 1.5s) — same UX quality as vis-settings auto-save implicit feedback

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 06-state-and-series-notes*
*Context gathered: 2026-05-22*

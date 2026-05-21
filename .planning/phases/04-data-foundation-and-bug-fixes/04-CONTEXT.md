# Phase 4: Data Foundation and Bug Fixes - Context

**Gathered:** 2026-05-21
**Status:** Ready for planning

<domain>
## Phase Boundary

Fix four discrete, self-contained issues before building any new features: (1) linked annotation ID numbering so new pairs share a label rather than consuming two slots, (2) silent repair of existing annotations.json files with the old mismatched-label pattern, (3) resize sync so a researcher dragging a box in comparison mode sees both shapes move reliably with no stale shape or console error, and (4) OSD tile-load tuning for the slow network drive.

No new UI surfaces, no new data models, no schema changes beyond the in-place title repair.

</domain>

<decisions>
## Implementation Decisions

### BUG-01: Linked annotation ID server guard
- **D-01:** Add a server-side guard in `create_annotation`: when `linked_annotation_id` is present in the payload and `fields.title` is empty, load the existing annotations list, find the record whose `id` matches `linked_annotation_id`, and copy that record's `fields.title` to the new record. This runs before the normal auto-number path.
- **D-02:** If the partner record is not found in the list (not yet persisted — possible in a race), fall through to normal `_next_auto_number(annotations, "LA")`. Non-blocking; consistent with the existing three-step creation sequence (POST left → POST right → PUT left).

### BUG-02: Existing-file repair
- **D-03:** Repair runs inside `_load_annotations()` — lazy, on-demand, per series, on every GET /annotations call. The repair logic executes on the in-memory list before returning it; a write is issued only if at least one title was changed (idempotent by design — re-scan is O(n), cheap for this collection size, no marker needed).
- **D-04:** When a linked pair has mismatched titles (e.g. LA001/LA002), the lower number wins: parse the numeric suffix from both titles, keep the smaller one, update both records to that value. This preserves the earliest-assigned label, which researchers may have already referenced in notes.
- **D-05:** Constraint (P10): repair MUST only touch `fields.title`. Never modify `id` (UUID) or `linked_annotation_id` back-references. The repair function should assert/guard that it never writes these fields.

### BUG-03: Resize sync
- **D-06:** Optimistic shape update: Annotorious already moves the shape on drag-end. The handler should update the in-memory store immediately (`updateAnnotation(updated)`) and fire both PUTs async (no `await` blocking the shape update). On PUT failure: `console.error` only, no revert. Researcher sees shape in new position regardless of network outcome.
- **D-07:** After the partner PUT resolves, update the partner shape directly on the right viewer: `annoRight.removeAnnotation(partnerSaved.id)` then `annoRight.addAnnotation(shape)`. No full `_refreshRightAnnotations` call. Guard: only execute if `currentRightStateId === partner.state_id` (P11 constraint).
- **D-08:** Apply the same fix symmetrically to both `onAnnotationUpdate` (left viewer) and `_rightUpdateHandler` (right viewer). In comparison mode the researcher can resize from either pane.

### PERF-01: OSD tile-load tuning
- **D-09:** Hardcode good defaults for slow network drives directly in `createViewer()` in `frontend/src/viewer/single.js`. No new `/api/config` endpoint. Documented with a comment noting the target scenario (SMB/network drive).
- **D-10:** Parameter selection delegated to researcher/planner (user chose "you decide"). Likely candidates: `imageLoaderLimit` (fewer concurrent tile requests), `maxImageCacheCount` (more tiles cached in memory), `immediateRender: true` (show coarser tile immediately while fine tiles load), `blendTime: 0` (no fade-in delay). Planner should verify against OSD 6.x docs.
- **D-11:** Params apply to both viewer instances — `createViewer()` is the single factory used for both left and right viewers, so changes there apply automatically to both.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Project and requirements
- `.planning/ROADMAP.md` §"Phase 4" — goal, success criteria, requirement IDs (BUG-01, BUG-02, BUG-03, PERF-01)
- `.planning/REQUIREMENTS.md` §"Bug Fixes" and §"Performance" — full requirement definitions
- `.planning/STATE.md` §"Decisions" — accumulated pitfall guards (P10, P11 are directly relevant)

### Source files to modify
- `server/routes/annotations.py` — `_load_annotations()`, `create_annotation()`, `_next_auto_number()`
- `frontend/src/main.js` — `onAnnotationUpdate()` (lines 601–633), `_rightUpdateHandler` (lines 288–318)
- `frontend/src/viewer/single.js` — `createViewer()` OSD constructor options

### Architecture constraints
- `CLAUDE.md` §"Critical Constraints" — atomic writes, coordinate space, tile serving rules (unchanged in this phase)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `_load_annotations(series_id)` in `annotations.py`: already the single read path for all annotation GETs — correct place to inject the BUG-02 repair without touching any route handler
- `_next_auto_number(annotations, prefix)` in `annotations.py`: already uses a unique-titles set so paired records sharing a label count as one slot — correct foundation, just needs the D-01 server guard layered on top
- `updateAnnotation(saved)` in `store.js`: already used post-PUT to keep the in-memory store current — use for optimistic store update in BUG-03 fix
- `buildAnnotoriousShape()` and `addAnnotoriousShape()` / `annoRight.addAnnotation()`: already in use for shape management — use directly in the direct-shape-update path (D-07)

### Established Patterns
- Atomic writes via `os.replace()`: any BUG-02 repair that requires a file write MUST follow the `tmp → os.replace()` pattern already in `_save_annotations()`
- Named `addHandler` / `removeHandler` pattern: both `onAnnotationUpdate` (overlay.js) and `_rightUpdateHandler` are already registered correctly — change only the async/await structure inside them
- `console.error` for non-fatal async failures: established pattern throughout main.js for PUT failures, partner sync failures — maintain this for BUG-03 failure path

### Integration Points
- BUG-01 server guard sits inside `create_annotation()` in `annotations.py` between the auto-number prefix extraction and the auto-number assignment
- BUG-02 repair sits inside `_load_annotations()` in `annotations.py` as a pass over the list before return — write back only if any titles changed
- BUG-03 fix replaces the `await putAnnotation` → `updateAnnotation` sequencing in both `onAnnotationUpdate` and `_rightUpdateHandler` in `main.js`
- PERF-01 adds params to the `OpenSeadragon({...})` constructor call in `createViewer()` in `viewer/single.js`

</code_context>

<specifics>
## Specific Ideas

No specific requirements — open to standard approaches. Planner should consult OSD 6.x documentation for PERF-01 param values optimal for network-mounted tile sources.

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope.

</deferred>

---

*Phase: 4-data-foundation-and-bug-fixes*
*Context gathered: 2026-05-21*

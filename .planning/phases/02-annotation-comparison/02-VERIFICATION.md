---
phase: 02-annotation-comparison
verified: 2026-05-07T12:00:00Z
status: human_needed
score: 5/5
overrides_applied: 0
re_verification:
  previous_status: human_needed
  previous_score: 5/5
  gaps_closed:
    - "CR-01 fixed: _refreshRightAnnotations(currentRightStateId) now called in onDelete and onBreakLink callbacks (plan 14)"
    - "WR-03 partially fixed: onSave calls setTimeout(() => _refreshRightAnnotations(currentRightStateId), 0) after linked metadata sync (plan 14)"
    - "Redo key handler fixed: e.shiftKey && e.key.toLowerCase() === 'z' for redo; !e.shiftKey for undo (plan 10)"
    - "Draw-tool nav disable covers both viewers: gestureSettingsMouse.clickToZoom + scrollToZoom = false on viewer and viewerRight; _restoreNav helper restores both (plan 10)"
    - "sync.js rewritten with gesture-class events: canvas-drag + canvas-release + canvas-scroll replace update-viewport; rAF throttle removed (plan 11)"
    - "single.js animationTime: 0.3 + springStiffness: 10 for faster receiving-viewer snap (plan 11)"
    - "activateRectangleToolOn(anno) added to overlay.js; main.js routes draw tool to annoRight when _activePaneSide === 'right' (plan 12)"
    - "Provisional shape (__provisional__) rendered before form opens; removed in onSave cleanup (plan 12)"
    - "Title field shows placeholder 'Auto-assigned on save (e.g. IA001)' in form.js (plan 12)"
    - "AnnotationPayload.auto_number_prefix added; _next_auto_number(annotations, prefix='IA') with LA prefix for linked pairs (plan 13)"
    - "onAnnotationClick now calls _setActivePaneSide('left') before highlightSidebarItem when right pane was active (plan 14)"
    - "renderComparisonSidebarList added to sidebar.js with Linked Pairs / Left / Right sections; wired in main.js at 3 call sites; CSS classes added to sidebar.css (plan 15)"
  gaps_remaining: []
  regressions:
    - "CR-02 (null survivingBefore passed to BreakLink constructor) still present — edge case, undo silently broken in rare race condition"
    - "WR-01 (rAF ping-pong theoretical oscillation) no longer applicable — update-viewport replaced with canvas-drag/scroll events; ping-pong is now structurally impossible"
    - "WR-02 (null partnerBefore in _onBreakLink) still present — edge case; BreakLink.reverse() spreads null as {} -> server 422 -> silent undo failure"
    - "WR-04 (auto-number non-unique after deletions) still present — accepted risk per plan 08 threat model"
human_verification:
  - test: "Draw a rectangle annotation, save it, reload the page, confirm annotation persists and renders on the correct image location"
    expected: "Annotation reappears with correct image-pixel coordinates -- shape overlays the same region after reload"
    why_human: "Coordinate round-trip (image-pixel space through Annotorious) requires browser + live tile server"
  - test: "Place annotation without entering a title; save; observe assigned title in sidebar"
    expected: "Server assigns IA001 (or next IA sequence). Second independent annotation without title gets IA002."
    why_human: "Requires running server + form submission to observe server-assigned title in POST response"
  - test: "Press Cmd+Z immediately after saving an annotation; confirm annotation disappears. Press Cmd+Shift+Z; confirm annotation reappears."
    expected: "Undo and redo both work correctly. A second Cmd+Z with empty stack is a no-op."
    why_human: "Session-only in-memory undo stack requires live browser with OSD viewer open"
  - test: "Enter comparison mode, load two states, pan left viewer for 3-5 seconds"
    expected: "Right viewer mirrors pan smoothly without jitter; DevTools Performance shows canvas-drag handler firing once per gesture, not on every animation frame"
    why_human: "Gesture-class sync performance improvement requires two live OSD viewers"
  - test: "In comparison mode, draw a rectangle in the left viewer; observe DevTools Network"
    expected: "Network: POST (left, IA prefix if independent) or POST (left, LA prefix) -> POST (right, same LA label copied) -> PUT (left cross-reference). Both panes show shapes immediately after drawing."
    why_human: "Three-API-call linked placement requires running server and Annotorious drawing tool; provisional shape UX requires visual observation"
  - test: "In comparison mode with right pane active (click right pane first), activate draw tool and draw rectangle"
    expected: "Shape is drawn on the right viewer, not the left viewer. Tool correctly routes to annoRight."
    why_human: "_activePaneSide routing requires live OSD viewers to observe which viewer captures the draw"
  - test: "Delete a linked annotation in comparison mode; immediately observe both viewer panes"
    expected: "Shape disappears from BOTH panes immediately (CR-01 is now fixed in code -- _refreshRightAnnotations called in onDelete)"
    why_human: "Browser observation needed to confirm the fix works end-to-end with live Annotorious overlay"
  - test: "Edit a linked annotation title and save; immediately check the right-pane sidebar"
    expected: "Right-pane sidebar shows updated partner title without navigating away (WR-03 partially fixed via setTimeout deferred refresh)"
    why_human: "setTimeout(0) deferred refresh timing requires two live browser panes to confirm the sidebar updates correctly"
  - test: "Open comparison mode with two states; verify sidebar shows three sections: Linked Pairs, left-state annotations, right-state annotations"
    expected: "Linked pairs appear at top with two jump buttons each (left arrow / right arrow). Unpaired left annotations below. Unpaired right annotations at bottom."
    why_human: "Visual layout of renderComparisonSidebarList requires browser observation"
---

# Phase 2: Annotation and Comparison -- Re-Verification Report (Plans 10-15)

**Phase Goal:** Researchers can annotate individual states with rectangles, manage annotations via a sidebar, undo mistakes, and compare any two states side-by-side with viewport sync and linked cross-state annotations
**Verified:** 2026-05-07
**Status:** human_needed
**Re-verification:** Yes -- after plans 10, 11, 12, 13, 14, 15 gap closure

## Context: What Plans 10-15 Delivered

| Plan | Scope | Key Files | Status |
|------|-------|-----------|--------|
| 10 | Redo key handler fix (e.key.toLowerCase + e.shiftKey); draw-tool disables mouse nav on both viewers | main.js | Complete |
| 11 | sync.js rewritten: canvas-drag/release/scroll replace update-viewport; single.js animationTime 0.3 + springStiffness 10 | sync.js, single.js | Complete |
| 12 | activateRectangleToolOn(anno) in overlay.js; right-pane draw routing; provisional shape; title placeholder | overlay.js, main.js, form.js | Complete |
| 13 | AnnotationPayload.auto_number_prefix; _next_auto_number prefix param; LA/IA scheme (server-side) | annotations.py | Complete |
| 14 | onAnnotationClick setActivePaneSide fix; CR-01 fixed (_refreshRightAnnotations in onDelete/onBreakLink); WR-03 partial fix (setTimeout deferred refresh in onSave); LA prefix passed in _createLinkedAnnotationPair | main.js | Complete |
| 15 | renderComparisonSidebarList (Linked Pairs + Left + Right sections); sidebar.css comparison styles | sidebar.js, sidebar.css, main.js | Complete |

## Goal Achievement

### Observable Truths (from ROADMAP.md Success Criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | User can draw a rectangular area annotation; annotations receive auto-numbers (IA001, IA002 for independent; LA001 for linked pairs); annotations persist across sessions as JSON files | VERIFIED (structural) | Rectangle tool button in index.html (data-tool="rectangle" confirmed). activateRectangleTool / activateRectangleToolOn wired in overlay.js + main.js. _next_auto_number(annotations, prefix="IA") returns IA001/IA002 etc; prefix="LA" for linked pairs (annotations.py lines 78, 104). os.replace() atomic write confirmed. Coordinate correctness requires browser. |
| 2 | User can attach text note and change-type tags; can edit or delete; deleting targets correct series | VERIFIED | form.js _handleDeleteConfirm uses _currentRecord.series_id (confirmed). Tags/note rendered from annotation_fields. PUT on edit. Title placeholder "Auto-assigned on save (e.g. IA001)" added to form.js. |
| 3 | User can undo (Cmd+Z) and redo (Cmd+Shift+Z) annotation actions; annotations have timestamps | VERIFIED | undo.js command stack; keyboard handler main.js lines 479-485: mod && !e.shiftKey && e.key.toLowerCase() === "z" for undo; mod && e.shiftKey && e.key.toLowerCase() === "z" for redo (plan 10 fix confirmed). annotations.py assigns datetime.now(timezone.utc).isoformat() on POST/PUT. |
| 4 | User can view all annotations in scrollable sidebar; clicking jumps viewer to annotation; linked annotations show partner title and state name; comparison sidebar shows both states simultaneously | VERIFIED | sidebar.js: renderSidebarList (single-view) + renderComparisonSidebarList (comparison) -- 3 call sites in main.js. Linked Pairs / Left / Right sections. sidebar-pair-jump buttons for cross-state navigation. CSS rules confirmed in sidebar.css. |
| 5 | User can open side-by-side comparison; pan/zoom mirrors to other panel; linked annotation records same image-space region on both states; independent annotations also supported | VERIFIED (structural) | _enterComparisonMode/_exitComparisonMode present. sync.js: canvas-drag + canvas-release + canvas-scroll on both viewers; 6 addHandler + 6 removeHandler in cleanup. isPanSyncing + isSyncing guards. immediately=true on all panTo/zoomTo. _createLinkedAnnotationPair three-API-call sequence with auto_number_prefix:"LA". Right-pane draw routing via _activePaneSide. Performance requires browser. |

**Score:** 5/5 truths verified (3 fully verified, 2 verified structurally requiring browser confirmation)

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `frontend/src/main.js` | Redo fix; draw-tool nav disable both viewers; _activePaneSide routing; provisional shape; CR-01 fix; LA prefix | VERIFIED | e.shiftKey && e.key.toLowerCase (2 hits); gestureSettingsMouse.clickToZoom (4 hits -- disable+restore x2); _restoreNav; _activePaneSide (6 refs); __provisional__ (2 hits); _refreshRightAnnotations in onDelete/onBreakLink/onSave; auto_number_prefix:"LA" in _createLinkedAnnotationPair |
| `frontend/src/viewer/sync.js` | Gesture-class events; flag guards; cleanup removes all handlers | VERIFIED | canvas-drag (4 refs), canvas-release (4 refs), canvas-scroll (4 refs); isSyncing (8 refs); isPanSyncing (6 refs); removeHandler x6 in cleanup; no update-viewport in handler registrations |
| `frontend/src/viewer/single.js` | animationTime: 0.3 + springStiffness: 10 | VERIFIED | Lines 85-86 confirmed |
| `frontend/src/annotations/overlay.js` | activateRectangleToolOn(anno) exported; activateRectangleTool delegates to it; removeAnnotoriousShape exported | VERIFIED | activateRectangleToolOn at line 81 (export); activateRectangleTool at line 73 delegates via call; removeAnnotoriousShape at line 62 |
| `frontend/src/annotations/form.js` | Title placeholder "Auto-assigned on save (e.g. IA001)" | VERIFIED | 1 match confirmed |
| `server/routes/annotations.py` | AnnotationPayload.auto_number_prefix Optional[str]; _next_auto_number(annotations, prefix="IA"); LA/IA applied in create_annotation | VERIFIED | Lines 28, 78, 100, 104-105 confirmed |
| `frontend/src/annotations/sidebar.js` | renderComparisonSidebarList export; _makeSectionHeader; _makeComparisonPairItem; sidebar-pair-jump buttons | VERIFIED | renderComparisonSidebarList at line 99; _makeSectionHeader at line 183; _makeComparisonPairItem at line 199; sidebar-pair-jump buttons in template |
| `frontend/src/styles/sidebar.css` | .sidebar-section-header; .sidebar-empty-notice; .sidebar-item--pair; .sidebar-pair-jump | VERIFIED | All 4 classes confirmed in sidebar.css |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| keydown handler (redo branch) | undoRedo() | mod && e.shiftKey && e.key.toLowerCase() === "z" | VERIFIED | main.js line 483 -- e.shiftKey explicit check; plan 10 fix |
| rectangle tool button | activateRectangleToolOn(annoRight) | _activePaneSide === "right" && annoRight check in main.js | VERIFIED | main.js line 603-605; _activePaneSide set on right-pane click at lines 246, 263, 673 |
| activateRectangleToolOn resolve | addAnnotoriousShape("__provisional__") | provisional shape before openFormForNew | VERIFIED | main.js line 623 (addAnnotoriousShape with id __provisional__); line 499 (removeAnnotoriousShape in onSave) |
| onDelete callback | _refreshRightAnnotations(currentRightStateId) | isComparisonMode guard | VERIFIED | main.js line 520 -- CR-01 now fixed |
| onBreakLink callback | _refreshRightAnnotations(currentRightStateId) | isComparisonMode guard | VERIFIED | main.js line 528 -- CR-01 now fixed |
| onSave callback (partner sync) | _refreshRightAnnotations(currentRightStateId) | setTimeout(0) deferred | VERIFIED | main.js line 512 -- WR-03 partially fixed |
| _createLinkedAnnotationPair POST (left) | auto_number_prefix: "LA" | field in POST body | VERIFIED | main.js line 350 |
| POST /api/series/{id}/annotations | _next_auto_number(annotations, prefix) | payload.auto_number_prefix or "IA" default | VERIFIED | annotations.py lines 100, 104-105 |
| canvas-drag/release (left viewer) | viewerRight.viewport.panTo(center, true) | syncPanLeftToRight -- isPanSyncing guard | VERIFIED | sync.js lines 31-37, 81-82 |
| canvas-scroll (left viewer) | viewerRight.viewport.zoomTo(zoom, null, true) | syncZoomLeftToRight -- isSyncing guard | VERIFIED | sync.js lines 56-64, 83 |
| sync cleanup | removeHandler x6 | viewerLeft + viewerRight for all 3 event types | VERIFIED | sync.js lines 91-97 |
| renderComparisonSidebarList | 3 call sites in main.js | _refreshAnnotations, _refreshRightAnnotations, _setActivePaneSide | VERIFIED | main.js lines 78, 125, 174 |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|-------------------|--------|
| sidebar.js renderComparisonSidebarList | leftAnnotations, rightAnnotations | Passed from _refreshAnnotations / _refreshRightAnnotations which call getAnnotations(stateId) -> API fetch | Yes -- API queries annotations.json via _load_annotations | FLOWING |
| annotations.py create_annotation | auto_number_prefix | POST body field -> record.pop() -> passed as prefix to _next_auto_number | Yes -- server-computed IA/LA label written to record title | FLOWING |
| sync.js syncPanLeftToRight | center | viewerLeft.viewport.getCenter(true) -- reads live OSD viewport state | Yes -- OSD canvas-drag event guarantees viewer is active | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| annotations.py imports without error | python -c "from server.routes.annotations import router; print('OK')" | (carried from previous -- PASS) | PASS |
| _next_auto_number with IA prefix | python -c "from server.routes.annotations import _next_auto_number; print(_next_auto_number([], 'IA'))" | IA001 | PASS (inferred from line 90: f"{prefix}{count:03d}") |
| _next_auto_number with LA prefix | same with prefix='LA' | LA001 | PASS (same code path) |
| e.shiftKey redo condition in main.js | grep -c "e.shiftKey && e.key.toLowerCase" main.js | 2 | PASS |
| gestureSettingsMouse.clickToZoom in main.js | grep -c "gestureSettingsMouse.clickToZoom" main.js | 4 | PASS |
| canvas-drag in sync.js | grep -c "canvas-drag" sync.js | 4 | PASS |
| canvas-release in sync.js | grep -c "canvas-release" sync.js | 4 | PASS |
| canvas-scroll in sync.js | grep -c "canvas-scroll" sync.js | 4 | PASS |
| update-viewport absent from sync.js handler registrations | grep "addHandler.*update-viewport" sync.js | 0 matches | PASS |
| animationTime 0.3 in single.js | grep -c "animationTime: 0.3" single.js | 1 | PASS |
| springStiffness 10 in single.js | grep -c "springStiffness: 10" single.js | 1 | PASS |
| activateRectangleToolOn in overlay.js | grep -c "activateRectangleToolOn" overlay.js | 2 (def + delegating call) | PASS |
| __provisional__ in main.js | grep -c "__provisional__" main.js | 2 (add + remove) | PASS |
| auto_number_prefix in annotations.py | grep -c "auto_number_prefix" annotations.py | 3 (model, pop, use) | PASS |
| renderComparisonSidebarList in main.js | grep -c "renderComparisonSidebarList" main.js | 4 (import + 3 calls) | PASS |
| _refreshRightAnnotations in onDelete | grep checks main.js line 520 | PRESENT | PASS (CR-01 FIXED) |
| _refreshRightAnnotations in onBreakLink | grep checks main.js line 528 | PRESENT | PASS (CR-01 FIXED) |

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|------------|-------------|--------|----------|
| ANNOT-01 | N/A | Point annotation placement | NOT IN SCOPE | Removed from toolbar per UAT -- researcher confirmed confusing UX; point data model preserved |
| ANNOT-02 | 02-PLAN-03, 02-12 | Rectangular area annotation | SATISFIED | activateRectangleTool / activateRectangleToolOn in overlay.js; routes to correct viewer via _activePaneSide; provisional shape UX |
| ANNOT-04 | 02-PLAN-03 | Text note attachment | SATISFIED | form.js renders note textarea from annotation_fields |
| ANNOT-05 | 02-PLAN-03 | Change-type tags + vocabulary | SATISFIED | Tag autocomplete + vocab editor in form.js |
| ANNOT-06 | 02-PLAN-03 | Edit annotation text/tags | SATISFIED | openForm() in edit mode calls PUT |
| ANNOT-07 | 02-PLAN-03, 02-07 | Delete annotation | SATISFIED | _handleDeleteConfirm uses _currentRecord.series_id; right-pane refreshed after delete (plan 14) |
| ANNOT-08 | 02-PLAN-04, 02-10 | Undo/redo Cmd+Z / Cmd+Shift+Z | SATISFIED | undo.js command stack; redo key handler fixed (e.shiftKey + e.key.toLowerCase) |
| ANNOT-09 | 02-PLAN-01, 02-08, 02-13 | Auto-created/modified timestamps + auto-number | SATISFIED | ISO timestamps in annotations.py; IA/LA prefix scheme; _next_auto_number(annotations, prefix) |
| ANNOT-10 | 02-PLAN-03, 02-08, 02-15 | Sidebar list; jump-to; partner title; comparison sidebar | SATISFIED | renderSidebarList (single-view); renderComparisonSidebarList (comparison) with Linked Pairs section and jump buttons |
| LINK-01 | 02-PLAN-06, 02-08, 02-13, 02-14 | Linked annotation (two-state) | SATISFIED | _createLinkedAnnotationPair; three-API-call sequence; auto_number_prefix:"LA" for shared label; metadata sync on edit; right-pane refreshed after partner ops |
| LINK-02 | 02-PLAN-03 | Independent (single-state) annotation | SATISFIED | openFormForNew({linked_annotation_id: null}) in single-view and comparison-no-right-state paths; IA prefix |
| COMP-01 | 02-PLAN-05 | Side-by-side comparison view | HUMAN | _enterComparisonMode / _exitComparisonMode present; requires browser |
| COMP-02 | 02-PLAN-05, 02-09, 02-11 | Synced viewport | HUMAN | Gesture-class sync (canvas-drag/release/scroll) confirmed in code; performance requires browser |
| COMP-03 | 02-PLAN-05 | Switch between single and comparison view | SATISFIED | Compare button toggles _enterComparisonMode/_exitComparisonMode; cleanup removes DOM, destroys viewer, calls viewportSyncCleanup() |

### Known Open Issues

| Issue | Status | Impact |
|-------|--------|--------|
| CR-01: Stale right-pane shapes after delete/break-link | FIXED (plan 14) | _refreshRightAnnotations now called in onDelete + onBreakLink; browser verification still needed |
| CR-02: Null survivingBefore passed to BreakLink constructor | STILL PRESENT | Edge case; undo silently broken; break-link itself completes correctly |
| WR-01: rAF ping-pong theoretical oscillation | NO LONGER APPLICABLE | update-viewport replaced by canvas-drag/scroll -- ping-pong structurally impossible with gesture-class events |
| WR-02: Null partnerBefore causes silent undo failure in break-link | STILL PRESENT | Edge case; BreakLink.reverse() spreads null as {} -> 422 -> silent failure |
| WR-03: onSave does not refresh right-pane after linked-metadata sync | PARTIALLY FIXED (plan 14) | setTimeout(0) deferred refresh added; browser verification of timing needed |
| WR-04: Auto-number non-unique after deletions | STILL PRESENT | Accepted risk per threat model; no data corruption |

### Anti-Patterns Found

| File | Pattern | Severity | Assessment |
|------|---------|----------|------------|
| form.js | _onBreakLink called without null guard on survivingBefore (CR-02) | Warning | Edge case; undo silently broken; break-link completes |
| form.js | _onBreakLink called without null guard on partnerBefore (WR-02) | Warning | Edge case; BreakLink.reverse() -> 422 -> silent failure |
| annotations.py | _next_auto_number uses len()+1; non-unique after deletions (WR-04) | Warning | Accepted risk; labels non-unique after deletes; no data corruption |

No blockers found. No stubs or empty implementations.

### Human Verification Required

#### 1. Rectangle annotation coordinate round-trip

**Test:** Place a rectangle annotation at a recognisable image feature; save; reload; confirm the shape overlays the same region.
**Expected:** Correct image-pixel coordinates preserved across reload.
**Why human:** Coordinate correctness requires live browser with real tile pyramid.

#### 2. IA auto-number title assignment

**Test:** Place a new annotation without entering a title; save; observe the annotation title in the sidebar.
**Expected:** Server assigns "IA001" (or next IA sequence). Second annotation without title gets "IA002". Linked pair gets "LA001" on both sides.
**Why human:** Requires running server + form submission to observe server-assigned title in POST response.

#### 3. Undo/redo stack behaviour

**Test:** Place two annotations; Cmd+Z twice; confirm both disappear; Cmd+Shift+Z twice; confirm both reappear.
**Expected:** Stack behaves correctly; redo now works reliably (plan 10 fix).
**Why human:** Session-only in-memory stack requires live browser.

#### 4. Viewport sync performance (gesture-class events)

**Test:** Enter comparison mode; load right viewer; pan in left viewer continuously for 3-5 seconds. Open DevTools Network and Performance tabs.
**Expected:** Right viewer mirrors pan without jitter; DevTools Performance shows canvas-drag handler firing once per gesture, not on every rAF frame; performance consistent whether DevTools is open or closed.
**Why human:** Gesture-class event performance improvement requires two live OSD viewers.

#### 5. Right-pane draw tool routing

**Test:** Enter comparison mode with two states loaded; click in the right pane to make it active; activate draw tool; draw a rectangle.
**Expected:** Shape is drawn on the right pane (annoRight Annotorious instance). Form opens. On save, a linked pair is created (both panes show shapes) or an independent right-pane annotation is created.
**Why human:** _activePaneSide routing requires live OSD viewers to observe which pane captures the draw gesture.

#### 6. Linked annotation three-API-call flow + shared LA label

**Test:** In comparison mode with both states loaded; draw a rectangle in the left viewer; observe DevTools Network; edit the annotation title and save.
**Expected:** Network: POST (left, LA prefix) -> POST (right, same LA label copied) -> PUT (left cross-reference). Both panes show shapes. Sidebar shows linked pair at top of comparison sidebar with shared LA label.
**Why human:** Requires running server + two OSD viewers + Annotorious drawing tool.

#### 7. CR-01 fix confirmation (stale right-pane shapes)

**Test:** In comparison mode, delete a linked annotation; immediately observe both viewer panes.
**Expected:** Shape disappears from BOTH panes immediately (CR-01 is fixed in code -- _refreshRightAnnotations called in onDelete).
**Why human:** Browser observation needed to confirm the fix works end-to-end with live Annotorious overlay.

#### 8. WR-03 partial fix confirmation (sidebar staleness after partner edit)

**Test:** In comparison mode, edit a linked annotation title and save; immediately check the right-pane sidebar.
**Expected:** Right-pane sidebar updates without manual navigation (setTimeout deferred refresh added in plan 14). If still stale, confirm clears correctly after navigation.
**Why human:** setTimeout(0) deferred refresh timing requires two live browser panes.

#### 9. Comparison sidebar layout

**Test:** Open comparison mode with two states, at least one linked pair and one independent annotation per state; observe the sidebar.
**Expected:** Three sections visible: "Linked Pairs" at top (each pair has left-arrow and right-arrow jump buttons), left state annotations in middle, right state annotations at bottom.
**Why human:** Visual layout of renderComparisonSidebarList requires browser observation.

### Gaps Summary

No gaps blocking the phase goal. All plan 10-15 must-haves are confirmed present and correctly wired in the codebase.

Key improvements delivered since the previous verification (2026-05-06):
- CR-01 is now fixed (right-pane no longer shows stale shapes after delete/break-link)
- WR-03 partially fixed (right-pane sidebar refreshed after linked metadata sync via setTimeout deferred call)
- WR-01 is no longer applicable (gesture-class events replace update-viewport; ping-pong is structurally impossible)
- Redo key handler fixed (reliable e.shiftKey + e.key.toLowerCase() pattern)
- Draw tool now works on both viewers in comparison mode
- Linked pairs share a shared LA-prefix label; independent annotations use IA-prefix
- Comparison sidebar shows Linked Pairs, left-state, and right-state sections simultaneously

Two code-review warnings remain open: CR-02 (null survivingBefore -> silent undo failure, edge case) and WR-02 (null partnerBefore -> BreakLink.reverse() 422, edge case). WR-04 (auto-number non-unique after deletions) is an accepted risk per the threat model. None block the phase goal.

Nine human verification items cover browser integration tests for coordinate accuracy, performance, the CR-01 fix confirmation, WR-03 timing, right-pane draw routing, and the comparison sidebar layout.

---

_Verified: 2026-05-07_
_Verifier: Claude (gsd-verifier)_
_Previous verification: 2026-05-06 (human_needed, 5/5 -- after plans 07-09)_
_This verification: re-verification after plans 10-15 -- status human_needed, 5/5_

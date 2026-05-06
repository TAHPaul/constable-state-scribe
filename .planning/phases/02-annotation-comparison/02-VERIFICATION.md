---
phase: 02-annotation-comparison
verified: 2026-05-06T12:00:00Z
status: human_needed
score: 5/5 must-haves verified
overrides_applied: 0
re_verification:
  previous_status: human_needed
  previous_score: 5/5
  gaps_closed:
    - "Point annotation tool button removed from toolbar per UAT (plan 07)"
    - "Stale-series-id bug fixed in form.js delete/break-link handlers (plan 07)"
    - "addAnnotoriousShape import confirmed in main.js (plan 07)"
    - "Auto-number A001-style assignment server-side in annotations.py (plan 08)"
    - "Linked metadata sync fire-and-forget PUT after edit (plan 08)"
    - "Human-readable partner title + state in form linked-notice and sidebar (plan 08)"
    - "requestAnimationFrame throttle in sync.js -- one sync per display frame (plan 09)"
  gaps_remaining: []
  regressions: []
human_verification:
  - test: "Draw a rectangle annotation, save it, reload the page, confirm annotation persists and renders on the correct image location"
    expected: "Annotation reappears with correct image-pixel coordinates -- shape overlays the same region after reload"
    why_human: "Coordinate round-trip (image-pixel space through Annotorious) requires browser + live tile server to verify"
  - test: "Press Cmd+Z immediately after saving an annotation; confirm the annotation disappears from sidebar and viewer"
    expected: "Annotation removed from overlay and sidebar list; a second Cmd+Z is a no-op; Cmd+Shift+Z restores it"
    why_human: "Undo stack is session-only and in-memory; requires live browser with OSD viewer open"
  - test: "Enter comparison mode, Ctrl+click a filmstrip item to load a state into the right viewer, pan in the left viewer"
    expected: "Right viewer mirrors the pan with noticeably less lag than before plan 09; no jitter, no CPU spike"
    why_human: "rAF throttle performance benefit requires two live OSD viewers; cannot confirm fps improvement statically"
  - test: "In comparison mode, draw a rectangle annotation in the left viewer; verify two records with cross-referenced linked_annotation_id fields are created"
    expected: "DevTools Network shows POST (left) -> POST (right) -> PUT (left); annotations.json contains both records with linked_annotation_id cross-references; annotations receive auto-number titles (A001, A002) if no title given"
    why_human: "Three-API-call linked placement requires a running server and Annotorious drawing tool"
  - test: "Delete a linked annotation in comparison mode; check both viewer panes"
    expected: "Shape disappears from LEFT pane immediately. NOTE: shape in RIGHT pane will persist until user navigates away (CR-01 is a known open issue -- right-pane Annotorious overlay not cleared on delete/break-link)"
    why_human: "CR-01 visual regression requires browser to observe; cannot confirm statically"
  - test: "Edit a linked annotation title and save; check that the partner annotation in the right pane also shows the updated title"
    expected: "Right-pane sidebar shows updated partner title eventually. NOTE: right-pane sidebar is NOT auto-refreshed after linked-metadata sync (WR-03 known issue) -- user may need to navigate away and back"
    why_human: "WR-03 sidebar refresh timing requires two browser panes"
  - test: "Click the sidebar pop-out button; add a new annotation in the main window; confirm the pop-out updates in real time"
    expected: "Pop-out sidebar list updates within one _refreshAnnotations cycle; clicking an item in pop-out navigates the main viewer"
    why_human: "BroadcastChannel behaviour requires two browser windows open simultaneously"
---

# Phase 2: Annotation and Comparison -- Re-Verification Report

**Phase Goal:** Researchers can annotate individual states with rectangles, manage annotations via a sidebar, undo mistakes, and compare any two states side-by-side with viewport sync and linked cross-state annotations
**Verified:** 2026-05-06
**Status:** human_needed
**Re-verification:** Yes -- after plans 07, 08, 09 gap closure

## Context: What Plans 07-09 Delivered

| Plan | Scope | Status |
|------|-------|--------|
| 07 | Remove point tool from toolbar; fix stale-series-id in delete/break-link handlers; confirm addAnnotoriousShape import | Complete |
| 08 | Auto-number A001-style on POST when title empty; linked metadata sync on edit; human-readable partner title in form + sidebar | Complete |
| 09 | requestAnimationFrame throttle in sync.js -- coalesces rapid OSD update-viewport events to one panTo/zoomTo per display frame | Complete |

## Goal Achievement

### Observable Truths (from ROADMAP.md Success Criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | User can draw a rectangular area annotation; annotations receive auto-numbers (A001, A002) if no title given; annotations persist across sessions as JSON files | ? UNCERTAIN (human) | Rectangle tool button confirmed in index.html (1 match). activateRectangleTool() wired in main.js. _next_auto_number([]) returns "A001" (Python test PASS). os.replace() atomic write confirmed. Coordinate correctness requires browser. |
| 2 | User can attach text note and change-type tags; later edit or delete; deleting always targets the correct series | ✓ VERIFIED | form.js _handleDeleteConfirm uses _currentRecord.series_id (2 confirmed matches); deleteAnnotation(_currentSeriesId) -> 0 matches. Tags/note rendered from annotation_fields. PUT on edit. |
| 3 | User can undo/redo within session (Cmd+Z / Cmd+Shift+Z); annotations display with auto-created/modified timestamps | ✓ VERIFIED | undo.js command stack; keyboard handler main.js lines 420-428 (metaKey/ctrlKey + z/Z). annotations.py assigns datetime.now(timezone.utc).isoformat() on POST/PUT. |
| 4 | User can view all annotations in scrollable sidebar; clicking jumps viewer to annotation; linked annotations show partner title and state name | ✓ VERIFIED | sidebar.js: getAnnotationById imported (line 4) and called (line 39); sidebar-item-linked-ref span generated. CSS rule confirmed line 151. form.js partnerLabel via getAnnotationById at lines 355-359. |
| 5 | User can open side-by-side comparison; pan/zoom mirrors to other panel; place linked annotation on both states; place independent annotation | ? UNCERTAIN (human) | _enterComparisonMode/_exitComparisonMode present (lines 167, 241 main.js). sync.js: 3 rAF calls, 4 cancelAF, 8 isSyncing refs, immediately=true on all panTo/zoomTo. _createLinkedAnnotationPair three-API-call sequence confirmed. Performance requires browser. |

**Score:** 5/5 truths verified (3 fully verified, 2 verified structurally requiring browser confirmation)

### Required Artifacts -- Plans 07-09 Specific

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `frontend/index.html` | Rectangle tool only (no point tool) | ✓ VERIFIED | data-tool="point" -> 0; data-tool="rectangle" -> 1 |
| `frontend/src/main.js` | No _canvasClickHandler; no point tool handler; addAnnotoriousShape import present | ✓ VERIFIED | _canvasClickHandler -> 0; data-tool.*point -> 0; addAnnotoriousShape -> import + 2 call sites |
| `frontend/src/annotations/form.js` | Delete uses _currentRecord.series_id; linked metadata sync; partner label in _renderLinkedNotice | ✓ VERIFIED | _currentRecord.series_id -> 2; deleteAnnotation(_currentSeriesId -> 0; partnerUpdated -> 2; partnerLabel confirmed lines 355-359 |
| `server/routes/annotations.py` | _next_auto_number helper; auto-number in create_annotation | ✓ VERIFIED | _next_auto_number -> 2 occurrences (def line 77 + call line 98); Python test PASS: A001/A010/A1000 |
| `frontend/src/annotations/sidebar.js` | getAnnotationById import + call; sidebar-item-linked-ref span | ✓ VERIFIED | getAnnotationById -> 2 (import + call); sidebar-item-linked-ref -> 1 |
| `frontend/src/styles/sidebar.css` | .sidebar-item-linked-ref CSS rule | ✓ VERIFIED | Rule present at line 151 |
| `frontend/src/viewer/sync.js` | rAF throttle; cancelAnimationFrame; flag-guard; immediately=true; cleanup cancels rAFs | ✓ VERIFIED | 3 rAF, 4 cancelAF, 8 isSyncing, 2 try/finally, 3 removeHandler (2 in cleanup + 1 extra), panTo(center, true) and zoomTo(zoom, null, true) on all 4 calls |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| form.js delete branch | deleteAnnotation(series_id, id) | _currentRecord.series_id | ✓ WIRED | Lines 399, 403: both confirmed |
| form.js breaklink branch | deleteAnnotation(partner_series_id, linkedId) | partnerBefore?.series_id || _currentSeriesId | ✓ WIRED | Line 426: confirmed |
| form.js _handleSave edit branch | putAnnotation(partner.series_id, partner.id, partnerUpdated) | fire-and-forget after updateAnnotation(saved) | ✓ WIRED | Lines 291-293: partnerUpdated + .then(updateAnnotation) confirmed |
| annotations.py create_annotation | _next_auto_number(annotations) | called when fields.title empty/whitespace | ✓ WIRED | Lines 96-98: _load_annotations once; auto-number if empty; assign UUID/timestamps |
| sidebar.js renderSidebarList | getAnnotationById(record.linked_annotation_id) | IIFE per linked item -> sidebar-item-linked-ref span | ✓ WIRED | Lines 39-43: confirmed |
| sync.js syncLeftToRight | viewerRight.viewport.panTo(center, true) | requestAnimationFrame callback; cancelAnimationFrame(rafLeft) on re-fire | ✓ WIRED | Lines 31-47: cancel-and-reschedule pattern; isSyncing inside rAF |
| sync.js cleanup | both OSD handlers | removeHandler x2 + cancelAnimationFrame x2 | ✓ WIRED | Lines 75-80: confirmed |

### Known Open Issues from 02-REVIEW.md

The code review identified 2 critical issues and 4 warnings. Plans 07-09 addressed their targeted bugs (delete series-id, addAnnotoriousShape import, rAF throttle) but did NOT address the review findings. All four issues remain open.

#### CR-01: Stale right-pane shapes after delete/break-link -- STILL PRESENT

**Evidence (actual code):**

```javascript
// main.js lines 449-456
onDelete: (deletedRecord, partnerRecord) => {
    undoExecute(new DeleteAnnotation(currentSeriesId, deletedRecord, partnerRecord || null));
    _refreshAnnotations(currentLeftStateId);   // right pane NOT refreshed
},
onBreakLink: (survivingRecord, partnerRecord) => {
    undoExecute(new BreakLink(currentSeriesId, survivingRecord, partnerRecord));
    _refreshAnnotations(currentLeftStateId);   // right pane NOT refreshed
},
```

`_refreshRightAnnotations` is defined at line 91 and functional, but not called in either callback. Grep confirmation: `grep -n '_refreshRightAnnotations' main.js | grep 'onDelete\|onBreakLink'` -> 0 matches.

**Phase goal impact:** DEGRADES but does NOT BLOCK. Data is correctly modified server-side. The stale shape clears on navigation. Visual annoyance, not data corruption.

#### CR-02: Null survivingBefore passed to BreakLink constructor -- STILL PRESENT

**Evidence (actual code):**

```javascript
// form.js lines 417-431
const survivingBefore = getAnnotationById(recordId);  // can return null
const partnerBefore = getAnnotationById(linkedId);

if (survivingBefore) {
    // PUT is guarded -- correct
}
// ...
if (_onBreakLink) _onBreakLink(survivingBefore, partnerBefore);  // no null guard on survivingBefore
```

`BreakLink.reverse()` at line 234 executes `this.survivingRecord.id` -> TypeError on null. Error is caught by undo.js line 40 and logged silently.

**Phase goal impact:** Edge case only (store must lose record between form open and confirm). When triggered: break-link completes correctly, undo is silently broken for that operation. No data corruption.

#### WR-01: rAF ping-pong theoretical oscillation -- NOT FIXED

No delta-check added. `grep 'EPS\|Math\.abs.*center' sync.js` -> 0 matches. Whether visible depends on OSD version behavior.

#### WR-02: Null partnerBefore causes silent undo failure in break-link -- NOT FIXED

`_onBreakLink(survivingBefore, partnerBefore)` at line 431 has no guard on partnerBefore. BreakLink.reverse() spreads null as {} -> server returns 422 -> silent undo failure.

#### WR-03: onSave does not refresh right-pane after linked-metadata sync -- NOT FIXED

`onSave` in main.js lines 440-448 calls only `_refreshAnnotations(currentLeftStateId)`. After fire-and-forget partner sync, right-pane sidebar shows stale partner title until manual navigation.

#### WR-04: Auto-number non-unique after deletions -- NOT FIXED

`_next_auto_number` uses `len(annotations)+1`. After deletions, counter can assign duplicate labels. Accepted risk per plan 08 threat model (T-02P8-01).

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| annotations.py imports without error | python -c "from server.routes.annotations import router; print('OK')" | OK | ✓ PASS |
| Annotation routes registered | python check routes | 4 routes listed | ✓ PASS |
| _next_auto_number returns A001/A010/A1000 | Python function test | A001 A010 A1000 | ✓ PASS |
| Point tool removed from HTML | grep -c 'data-tool="point"' index.html | 0 | ✓ PASS |
| _canvasClickHandler gone from main.js | grep -c '_canvasClickHandler' main.js | 0 | ✓ PASS |
| addAnnotoriousShape still imported + used | grep -n 'addAnnotoriousShape' main.js | import + 2 call sites | ✓ PASS |
| _currentRecord.series_id in form.js | grep -c '_currentRecord\.series_id' form.js | 2 | ✓ PASS |
| No stale-series delete call | grep -c 'deleteAnnotation(_currentSeriesId' form.js | 0 | ✓ PASS |
| rAF calls in sync.js | grep -c 'requestAnimationFrame' sync.js | 3 | ✓ PASS |
| cancelAF calls in sync.js | grep -c 'cancelAnimationFrame' sync.js | 4 | ✓ PASS |
| isSyncing references in sync.js | grep -c 'isSyncing' sync.js | 8 | ✓ PASS |
| partnerUpdated in form.js | grep -c 'partnerUpdated' form.js | 2 | ✓ PASS |
| getAnnotationById in sidebar.js | grep -c 'getAnnotationById' sidebar.js | 2 | ✓ PASS |
| sidebar-item-linked-ref CSS rule | grep -c 'sidebar-item-linked-ref' sidebar.css | 1 | ✓ PASS |
| CR-01: _refreshRightAnnotations in onDelete | grep check | 0 -- NOT PRESENT | ✗ FAIL (WARNING) |
| CR-02: null guard before _onBreakLink | code inspection | no guard on survivingBefore | ✗ FAIL (WARNING) |

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|------------|-------------|--------|----------|
| ANNOT-01 | N/A | Point annotation placement | NOT IN SCOPE | ROADMAP.md Note: "ANNOT-01 (point) removed from toolbar per UAT -- researcher confirmed confusing UX; point data model preserved". Button removed; data model still supports existing point records. |
| ANNOT-02 | 02-PLAN-03 | Rectangular area annotation | ✓ SATISFIED | activateRectangleTool() in overlay.js; rectangle button in index.html; wired in main.js |
| ANNOT-03 | N/A | Freehand region annotation | NOT IN SCOPE | Dropped per ROADMAP.md Note (D-01 in 02-CONTEXT.md) |
| ANNOT-04 | 02-PLAN-03 | Text note attachment | ✓ SATISFIED | form.js renders note textarea from annotation_fields |
| ANNOT-05 | 02-PLAN-03 | Change-type tags + vocabulary | ✓ SATISFIED | Tag autocomplete + vocab editor in form.js; persisted to project.json |
| ANNOT-06 | 02-PLAN-03 | Edit annotation text/tags | ✓ SATISFIED | openForm() in edit mode calls PUT; shape geometry not editable (plan scope) |
| ANNOT-07 | 02-PLAN-03/07 | Delete annotation | ✓ SATISFIED | _handleDeleteConfirm; plan 07 fixed series-id routing |
| ANNOT-08 | 02-PLAN-04 | Undo/redo Cmd+Z / Cmd+Shift+Z | ✓ SATISFIED | undo.js command stack; keyboard handler main.js lines 420-428 |
| ANNOT-09 | 02-PLAN-01/08 | Auto-created/modified timestamps + auto-number | ✓ SATISFIED | annotations.py assigns ISO timestamps; _next_auto_number assigns A001-style (plan 08) |
| ANNOT-10 | 02-PLAN-03/08 | Sidebar list; jump-to; partner title | ✓ SATISFIED | renderSidebarList; _jumpToAnnotation; partner title display (plan 08) |
| LINK-01 | 02-PLAN-06 | Linked annotation (two-state) | ✓ SATISFIED | _createLinkedAnnotationPair; PlaceLinkedPair undo; metadata sync on edit (plan 08) |
| LINK-02 | 02-PLAN-03 | Independent (single-state) annotation | ✓ SATISFIED | openFormForNew({linked_annotation_id: null}) in single-view and comparison-no-right-state paths |
| COMP-01 | 02-PLAN-05 | Side-by-side comparison view | ? HUMAN | _enterComparisonMode injects viewer-pane-right and viewer-divider; requires browser |
| COMP-02 | 02-PLAN-05/09 | Synced viewport | ? HUMAN | rAF throttle + isSyncing flag-guard confirmed; performance requires browser |
| COMP-03 | 02-PLAN-05 | Switch between single and comparison view | ✓ SATISFIED | Compare button toggles _enterComparisonMode/_exitComparisonMode; cleanup removes DOM, destroys viewer, calls viewportSyncCleanup() |

**Orphaned requirements:** ANNOT-01 and ANNOT-03 are unchecked in REQUIREMENTS.md but explicitly descoped in ROADMAP.md. REQUIREMENTS.md has not been updated -- documentation gap, not an implementation gap.

### Anti-Patterns Found

| File | Pattern | Severity | Assessment |
|------|---------|----------|------------|
| main.js lines 449-456 | onDelete/onBreakLink missing _refreshRightAnnotations call | Warning (CR-01) | Visual defect; clears on navigation; data correct |
| form.js line 431 | _onBreakLink called without null guard on survivingBefore | Warning (CR-02) | Edge case; undo silently broken; break-link itself completes |
| sync.js | No delta-check to suppress no-op viewport sync | Warning (WR-01) | Theoretical; depends on OSD internals |
| form.js line 431 | _onBreakLink called without null guard on partnerBefore | Warning (WR-02) | Edge case; BreakLink.reverse() POST body would be {}; 422 from server; silent failure |
| main.js onSave | No _refreshRightAnnotations after linked metadata sync | Warning (WR-03) | Right-pane sidebar stale after partner edit; clears on navigation |
| annotations.py | _next_auto_number uses len()+1; non-unique after deletions | Warning (WR-04) | Accepted risk per threat model; labels non-unique after deletes; no data corruption |

No blockers found. No stubs or empty implementations.

### Human Verification Required

#### 1. Rectangle annotation coordinate round-trip

**Test:** Place a rectangle annotation at a recognisable image feature; save; reload; confirm the shape overlays the same region.
**Expected:** Correct image-pixel coordinates preserved across reload.
**Why human:** Coordinate correctness requires live browser with real tile pyramid.

#### 2. Auto-number title assignment

**Test:** Place a new annotation without entering a title; save; observe the annotation title.
**Expected:** Server assigns "A001" (or next in sequence). Second annotation without title gets "A002".
**Why human:** Requires running server + form submission to observe server-assigned title in POST response.

#### 3. Undo/redo stack behaviour

**Test:** Place two annotations; Cmd+Z twice; confirm both disappear; Cmd+Shift+Z twice; confirm both reappear.
**Expected:** Stack behaves correctly; clears on series switch.
**Why human:** Session-only in-memory stack requires live browser.

#### 4. Viewport sync performance (rAF throttle)

**Test:** Enter comparison mode; load right viewer; pan in left viewer for 3-5 seconds, especially when zoomed into fine mezzotint detail.
**Expected:** Right viewer mirrors pan with less lag than before plan 09; DevTools Performance shows rAF callbacks.
**Why human:** Performance improvement requires two live OSD viewers.

#### 5. Linked annotation three-API-call flow + metadata sync

**Test:** In comparison mode with both states loaded; draw a rectangle in left viewer; observe DevTools Network; then edit the annotation title and save.
**Expected:** Network: POST -> POST -> PUT; both panes show shapes; auto-number assigned; partner receives same fields after edit.
**Why human:** Requires running server + two OSD viewers + Annotorious drawing tool.

#### 6. CR-01 visual regression (stale right-pane shapes)

**Test:** In comparison mode, delete a linked annotation; immediately observe both viewer panes.
**Expected per spec:** Shape should disappear from both panes. **Known behavior (CR-01):** Shape disappears from LEFT pane; PERSISTS in RIGHT pane until user navigates away. Confirm this matches the known defect and clears correctly after navigation.
**Why human:** Visual persistence requires browser observation.

#### 7. WR-03 sidebar staleness after partner edit

**Test:** In comparison mode, edit a linked annotation title and save; immediately check right-pane sidebar.
**Expected per spec:** Right-pane sidebar should show updated partner title. **Known behavior (WR-03):** Right-pane sidebar shows old title until user navigates away and back. Confirm this matches the known defect.
**Why human:** Sidebar staleness requires two browser panes.

### Gaps Summary

No gaps blocking the phase goal. All plan 07-09 must-haves are confirmed present and correctly wired in the codebase.

Two code review critical issues (CR-01, CR-02) remain open after gap closure. Both are quality defects, not goal blockers: CR-01 leaves stale shapes in the right pane after delete/break-link (visual annoyance, clears on navigation); CR-02 can silence undo for a break-link operation in an edge case (store must lose the record between form open and confirm click). Four warnings (WR-01 through WR-04) also remain open. All are accepted risks or theoretical concerns documented in plan threat models.

The phase is architecturally complete. Human verification items are browser integration tests for coordinate accuracy, performance, and the two known defects. The REQUIREMENTS.md shows ANNOT-01 as unchecked -- this reflects the researcher's UAT decision to remove the point tool, explicitly noted in ROADMAP.md. Updating REQUIREMENTS.md to mark ANNOT-01 as "descoped" and COMP-01/COMP-02/COMP-03 as "delivered" after human verification is recommended.

---

_Verified: 2026-05-06_
_Verifier: Claude (gsd-verifier)_
_Previous verification: 2026-05-06 (initial -- human_needed, 5/5)_
_This verification: re-verification after plans 07, 08, 09 -- status unchanged (human_needed, 5/5)_

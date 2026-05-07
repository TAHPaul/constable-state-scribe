---
phase: 02-annotation-comparison
verified: 2026-05-07T16:00:00Z
status: human_needed
score: 5/5
overrides_applied: 0
re_verification:
  previous_status: human_needed
  previous_score: 5/5
  gaps_closed:
    - "Gap 16 (plan 02-21): canvas-scroll zoom handlers removed from wireViewportSync; zoom sync via animation-finish only — no canvas-scroll references remain in sync.js"
    - "Gap 17 (plan 02-22): Promise.race dual-viewer draw tool in comparison mode; useRightPane lock removed; loser cancelled via cancelRectangleToolOn (WeakMap-based, CR-01)"
    - "Gap 18 (plan 02-23): _next_auto_number counts unique titles per prefix via regex (re.compile pattern match, not startswith — CR-03); CR-02 auto_number_prefix popped in PUT handler; len(annotations)+1 removed"
    - "Gap 19 (plan 02-24): _broadcastAnnotations sends comparison-mode payload (isComparisonMode:true, rightAnnotations, leftStateId, rightStateId); _initSidebarPopout onmessage branches on event.data.isComparisonMode to call renderComparisonSidebarList"
  gaps_remaining: []
  regressions:
    - "canvas-scroll now has 0 matches in sync.js — this is the intended Gap 16 fix, not a regression. Previous VERIFICATION recorded canvas-scroll (4 refs) as PASS for the pre-fix implementation."
    - "CR-02 (null survivingBefore passed to BreakLink constructor) still present in form.js — carried from prior verification; edge case, undo silently broken in rare race condition"
    - "WR-02 (null partnerBefore in _onBreakLink) still present in form.js — carried from prior verification; edge case"
    - "WR-04 (auto-number non-unique after deletions) still present — accepted risk per plan 08 threat model; _next_auto_number now counts unique titles, so the risk surface is slightly reduced but not eliminated"
human_verification:
  - test: "Draw a rectangle annotation, save it, reload the page, confirm annotation persists and renders on the correct image location"
    expected: "Annotation reappears with correct image-pixel coordinates — shape overlays the same region after reload"
    why_human: "Coordinate round-trip (image-pixel space through Annotorious) requires browser + live tile server"
  - test: "Place annotation without entering a title; save; observe assigned title in sidebar"
    expected: "Server assigns IA001 (or next IA sequence). Second independent annotation without title gets IA002."
    why_human: "Requires running server + form submission to observe server-assigned title in POST response"
  - test: "Enter comparison mode, load two states, scroll rapidly (5+ wheel ticks in quick succession) on the left viewer"
    expected: "Right viewer moves smoothly to the final zoom level once — no stutter or jumpy catch-up through intermediate values (Gap 16 fix). Single-step scroll still syncs within ~0.3s."
    why_human: "Multi-step scroll jitter fix requires two live OSD viewers to observe visual smoothness"
  - test: "In comparison mode, click the draw tool button while LEFT pane is active; then draw a rectangle in the RIGHT viewer"
    expected: "Rectangle is drawn on the right viewer (not the left). No panning occurs during the drag. Linked annotation pair is created. Draw mode deactivates on both viewers after one draw."
    why_human: "Promise.race dual-viewer draw requires live OSD viewers with two active Annotorious instances to observe which pane captures the gesture"
  - test: "In comparison mode, click the draw tool button while RIGHT pane is active; then draw a rectangle in the LEFT viewer"
    expected: "Rectangle is drawn on the left viewer. Same result as above — no panning, linked pair created, draw deactivates."
    why_human: "Same as above — requires live viewers"
  - test: "Create three linked annotation pairs in one series. Observe titles in annotations.json or sidebar."
    expected: "Six records exist with titles LA001, LA001, LA002, LA002, LA003, LA003 — each pair shares one title, consecutive numbering with no skips."
    why_human: "Requires running server + three sequential linked-pair POST sequences to verify counter behaviour end-to-end"
  - test: "Open comparison mode with two states and several annotations; click the sidebar pop-out button; observe the pop-out window"
    expected: "Pop-out shows three sections: Linked Pairs, left-state header with left annotations, right-state header with right annotations — matching the main sidebar layout"
    why_human: "BroadcastChannel pop-out rendering requires two live browser windows"
  - test: "With pop-out sidebar open in comparison mode, add a new annotation in the main window"
    expected: "Pop-out sidebar updates in real time without interaction"
    why_human: "BroadcastChannel push requires live browser with two open windows"
  - test: "Delete a linked annotation in comparison mode; immediately observe both viewer panes"
    expected: "Shape disappears from BOTH panes immediately (CR-01 fixed — _refreshRightAnnotations called in onDelete)"
    why_human: "Browser observation needed to confirm end-to-end with live Annotorious overlay"
  - test: "Edit a linked annotation title and save; immediately check the right-pane sidebar"
    expected: "Right-pane sidebar shows updated partner title without navigating away (setTimeout deferred refresh)"
    why_human: "setTimeout(0) deferred refresh timing requires two live browser panes to confirm the sidebar updates correctly"
  - test: "Open comparison mode with two states; verify sidebar shows three sections: Linked Pairs, left-state annotations, right-state annotations"
    expected: "Linked pairs appear at top with two jump buttons each. Unpaired left annotations below. Unpaired right annotations at bottom."
    why_human: "Visual layout of renderComparisonSidebarList requires browser observation"
---

# Phase 2: Annotation and Comparison — Re-Verification Report (Plans 21–24, Gap Closure 16–19)

**Phase Goal:** Researchers can annotate individual states with rectangles, manage annotations via a sidebar, undo mistakes, and compare any two states side-by-side with viewport sync and linked cross-state annotations — all gap closure complete
**Verified:** 2026-05-07T16:00:00Z
**Status:** human_needed
**Re-verification:** Yes — after plans 02-21, 02-22, 02-23, 02-24 gap closure (Gaps 16–19)

## Context: What Plans 21–24 Delivered

| Plan | Gap | Scope | Files | Status |
|------|-----|-------|-------|--------|
| 02-21 | 16 | Remove canvas-scroll zoom handlers from wireViewportSync; zoom via animation-finish only | sync.js | Complete |
| 02-22 | 17 | Promise.race dual-viewer draw tool; cancelRectangleToolOn loser (CR-01 WeakMap fix in overlay.js) | main.js, overlay.js | Complete |
| 02-23 | 18 | _next_auto_number unique-title regex count; CR-02 auto_number_prefix popped in PUT; CR-03 regex over startswith | annotations.py | Complete |
| 02-24 | 19 | _broadcastAnnotations comparison payload; _initSidebarPopout branches on isComparisonMode | main.js | Complete |

## Goal Achievement

### Observable Truths (from ROADMAP.md Success Criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | User can draw a rectangular area annotation; annotations receive auto-numbers (IA001/IA002 for independent; LA001 for linked pairs consecutively); annotations persist across sessions as JSON files | VERIFIED | activateRectangleTool / activateRectangleToolOn wired; _next_auto_number counts unique titles (regex pattern per prefix) so LA pairs get consecutive numbers; os.replace() atomic write confirmed. Coordinate correctness requires browser. |
| 2 | User can attach text note and change-type tags; can edit or delete; deleting targets correct series | VERIFIED | form.js _handleDeleteConfirm uses _currentRecord.series_id. PUT on edit. Title placeholder confirmed. |
| 3 | User can view all annotations in scrollable sidebar; clicking jumps viewer to annotation; linked annotations show partner title and state name; comparison sidebar shows both states simultaneously | VERIFIED | renderSidebarList (single-view) + renderComparisonSidebarList (comparison) — 5 occurrences in main.js (import + 3 existing call sites + 1 new in _initSidebarPopout). Linked Pairs / Left / Right sections. sidebar-pair-jump buttons wired. |
| 4 | User can open side-by-side comparison; pan/zoom mirrors to other panel; linked annotation records same image-space region on both states; independent annotations also supported | VERIFIED (structural) | _enterComparisonMode/_exitComparisonMode present. sync.js: canvas-drag×2, canvas-release×2, animation-finish×2 — exactly 6 addHandler + 6 removeHandler in cleanup (zero canvas-scroll). isSyncing + isPanSyncing guards. _createLinkedAnnotationPair three-API-call sequence. Promise.race dual-viewer draw. Performance requires browser. |
| 5 | User can switch between single-image view and comparison view at any time | VERIFIED | Compare button toggles _enterComparisonMode/_exitComparisonMode; cleanup removes DOM, destroys viewer, calls viewportSyncCleanup(). loadSeries() exits comparison mode on series switch. |

**Score:** 5/5 truths verified (3 fully verified, 2 verified structurally requiring browser confirmation)

### Gap-Closure Must-Haves (Plans 21–24)

#### Gap 16 — canvas-scroll zoom jitter (Plan 02-21)

| Truth | Status | Evidence |
|-------|--------|----------|
| Multi-step rapid scroll zoom no longer causes jumpy catch-up in receiving viewer | VERIFIED (structural) | canvas-scroll count in sync.js = 0; zoom sync path is animation-finish only |
| After any scroll sequence, both viewers settle at the same final zoom level | VERIFIED (structural) | onLeftAnimFinish/onRightAnimFinish call syncZoomLeftToRight/Right; 50ms cooldown guard prevents ping-pong; correctness requires browser |
| Pan sync via canvas-drag and canvas-release is unaffected | VERIFIED | canvas-drag (2 addHandler, 2 removeHandler), canvas-release (2 addHandler, 2 removeHandler) all present |
| Cleanup function removes exactly the handlers registered | VERIFIED | 6 addHandler lines + 6 removeHandler lines in cleanup — canvas-drag×2, canvas-release×2, animation-finish×2 for each pair |

#### Gap 17 — draw tool locked to activation-time viewer (Plan 02-22)

| Truth | Status | Evidence |
|-------|--------|----------|
| Draw tool creates annotation on whichever viewer the user draws on | VERIFIED (structural) | Promise.race([activateRectangleTool(), activateRectangleToolOn(annoRight)]) at main.js line 678; requires browser to confirm |
| Drawing on left viewer resolves with left coords; right with right coords | VERIFIED (structural) | Each activateRectangleToolOn resolves from its own anno instance's createAnnotation event |
| Single-view mode draw behaviour unchanged | VERIFIED | else branch at main.js line 686: drawPromise = activateRectangleTool() |
| After one annotation drawn, drawing mode fully disabled on both viewers | VERIFIED | cancelRectangleToolOn(getAnno()) + cancelRectangleToolOn(annoRight) called in .then() callback (lines 681-682); uses WeakMap to remove pending listener and setDrawingEnabled(false) |

Note: Plan 02-22 specified using `setDrawingEnabled(false)` defensively; the actual implementation uses `cancelRectangleToolOn` (the CR-01 WeakMap-based function). This is a superior implementation — it also removes the pending createAnnotation listener, preventing orphaned listeners on the losing instance.

#### Gap 18 — linked pair auto-number skips numbers (Plan 02-23)

| Truth | Status | Evidence |
|-------|--------|----------|
| First linked pair receives LA001 on both records | VERIFIED (structural) | _next_auto_number([], "LA") → count=1 → "LA001"; right record copies left title (main.js line 402) |
| Second linked pair receives LA002 on both (not LA003) | VERIFIED | Set comprehension with regex pattern collects unique titles matching "^LA\d+$"; two LA001 records → existing={LA001} → count=2 → "LA002" |
| Third linked pair receives LA003 (not LA005) | VERIFIED | Same logic: existing={LA001,LA002} → count=3 → "LA003" |
| Independent annotations receive IA001, IA002, IA003 sequentially | VERIFIED | Separate prefix "IA" scopes its own regex pattern; LA titles do not contaminate IA count |
| Mixed series (IAs and LAs) do not pollute each other's counters | VERIFIED | re.compile(r"^" + re.escape(prefix) + r"\d+$") — prefix scopes the match precisely |

Note: Plan 02-23 frontmatter specified `startswith(prefix)` and a comment "unique titles". The actual implementation uses `re.compile` regex (`^{prefix}\d+$`) which is the CR-03 fix — stricter than startswith (avoids false positives like "LA001-extra"). The HUMAN-UAT.md Gap 18 description confirms regex was the intended fix. The plan prose description said "count unique title values that start with the prefix" — the regex achieves exactly that behaviour, more precisely. This deviation does not reduce correctness.

CR-02 verified: `auto_number_prefix` is popped in both the POST handler (line 107) and the PUT handler (line 130) — the field is stripped before persistence in both paths.

#### Gap 19 — pop-out sidebar flat in comparison mode (Plan 02-24)

| Truth | Status | Evidence |
|-------|--------|----------|
| Pop-out sidebar shows three-section layout in comparison mode | VERIFIED (structural) | _initSidebarPopout bc.onmessage calls renderComparisonSidebarList when event.data.isComparisonMode is true (main.js lines 450-463); requires browser |
| Single-view mode pop-out shows flat single-state list | VERIFIED | else branch calls renderSidebarList (main.js line 465) |
| Clicking item in pop-out navigates correct viewer via BroadcastChannel | VERIFIED | onLeftItemClick and onRightItemClick both call bc.postMessage({ type: "jump-to-annotation", annotationId: record.id }) |
| Adding annotation in main window refreshes pop-out in real time | VERIFIED | _broadcastAnnotations() called at end of _refreshAnnotations(); includes comparison payload when isComparisonMode && currentRightStateId |

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `frontend/src/viewer/sync.js` | animation-finish only; no canvas-scroll; 6 handlers; cleanup removes all | VERIFIED | canvas-scroll=0; animation-finish=10 (addHandler×2, removeHandler×2, defs×2, comments×4); addHandler=6; removeHandler=6 in cleanup |
| `frontend/src/main.js` | Promise.race draw; cancelRectangleToolOn; _broadcastAnnotations comparison payload; _initSidebarPopout branches | VERIFIED | Promise.race=2 (comment+call); cancelRectangleToolOn=3 (import+2 calls); isComparisonMode:true=1; event.data.isComparisonMode=1; renderComparisonSidebarList=5 |
| `frontend/src/annotations/overlay.js` | WeakMap _pendingDrawListeners; cancelRectangleToolOn export | VERIFIED | WeakMap=1; _pendingDrawListeners=7 occurrences (declare+set+get+delete paths); cancelRectangleToolOn defined and exported |
| `server/routes/annotations.py` | _next_auto_number with unique-title regex count; auto_number_prefix popped in PUT | VERIFIED | len(existing)+1=1; re.compile regex=1; auto_number_prefix pop in POST (line 107) and PUT (line 130); len(annotations)+1=0 |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| wireViewportSync (sync.js) | onLeftAnimFinish / onRightAnimFinish | animation-finish addHandler — sole zoom sync path | VERIFIED | Lines 106, 110: addHandler("animation-finish", onLeftAnimFinish/Right); canvas-scroll absent |
| cleanup closure (sync.js) | removeHandler×6 | canvas-drag×2, canvas-release×2, animation-finish×2 | VERIFIED | Lines 114-120: exactly 6 removeHandler calls mirror 6 addHandler calls |
| draw tool button handler (main.js) | activateRectangleTool() + activateRectangleToolOn(annoRight) | Promise.race — comparison mode only | VERIFIED | Lines 676-677: both promises created; line 678: Promise.race; lines 681-682: cancelRectangleToolOn on both |
| cancelRectangleToolOn (overlay.js) | anno.off("createAnnotation", listener) + setDrawingEnabled(false) | WeakMap lookup by anno instance | VERIFIED | Lines 119-124: get listener from WeakMap, call off(), delete from map, setDrawingEnabled(false) |
| activateRectangleToolOn (overlay.js) | _pendingDrawListeners.set(anno, onCreateAnnotation) | WeakMap tracks pending listener per instance | VERIFIED | Line 107: set before on(); line 97-98: off() + delete on resolve; stale listener cancelled at entry (line 88-89) |
| _broadcastAnnotations (main.js) | postMessage with isComparisonMode:true + rightAnnotations + leftStateId + rightStateId | isComparisonMode && currentRightStateId guard | VERIFIED | Lines 55-65: comparison branch with 6-field payload; else branch with single-state payload |
| _initSidebarPopout bc.onmessage (main.js) | renderComparisonSidebarList | event.data.isComparisonMode branch | VERIFIED | Lines 450-471: if branch calls renderComparisonSidebarList with left/right annotations and jump callbacks; else calls renderSidebarList |
| _next_auto_number (annotations.py) | regex pattern set comprehension for unique titles | re.compile(r"^{prefix}\d+$") | VERIFIED | Lines 89-94: pattern compiled, set comprehension filters by pattern.match; count=len(existing)+1 |
| create_annotation POST handler | auto_number_prefix stripped | record.pop("auto_number_prefix", None) | VERIFIED | Line 107 |
| update_annotation PUT handler | auto_number_prefix stripped | record.pop("auto_number_prefix", None) | VERIFIED | Line 130 |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|-------------------|--------|
| _initSidebarPopout bc.onmessage | event.data.annotations / rightAnnotations | _broadcastAnnotations postMessage sourced from getAnnotationsForState() which reads in-memory store loaded from API | Yes — data flows from server JSON through store through BroadcastChannel | FLOWING |
| renderComparisonSidebarList in popout | leftAnnotations, rightAnnotations, leftStateId, rightStateId | BroadcastChannel event.data fields populated by _broadcastAnnotations | Yes — all four fields present in comparison branch payload | FLOWING |
| _next_auto_number | annotations list | _load_annotations(series_id) reads annotations.json from disk | Yes — file read at request time; set comprehension over all existing records | FLOWING |
| sync.js onLeftAnimFinish / onRightAnimFinish | zoom value | viewerLeft/Right.viewport.getZoom(true) — reads live OSD viewport state at animation-finish time | Yes — fires once per completed spring animation; getZoom(true) gives accurate final value | FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| canvas-scroll absent from sync.js | grep -c "canvas-scroll" sync.js | 0 | PASS |
| animation-finish present in sync.js | grep -c "animation-finish" sync.js | 10 | PASS |
| syncZoomLeftToRight present (still called by animation-finish handler) | grep -c "syncZoomLeftToRight" sync.js | 2 | PASS |
| useRightPane absent from main.js | grep -c "useRightPane" main.js | 0 | PASS |
| Promise.race present in main.js | grep -c "Promise.race" main.js | 2 (comment + call) | PASS |
| cancelRectangleToolOn in main.js | grep -c "cancelRectangleToolOn" main.js | 3 (import + 2 calls) | PASS |
| WeakMap in overlay.js | grep -c "WeakMap" overlay.js | 1 | PASS |
| cancelRectangleToolOn defined in overlay.js | grep -c "cancelRectangleToolOn" overlay.js | 2 (def + body) | PASS |
| len(annotations) + 1 absent from annotations.py | grep -c "len(annotations) + 1" annotations.py | 0 | PASS |
| len(existing) + 1 present in annotations.py | grep -c "len(existing) + 1" annotations.py | 1 | PASS |
| re.compile regex pattern in _next_auto_number | grep -c "re.compile" annotations.py | 1 | PASS |
| auto_number_prefix popped in POST handler | grep -n "record.pop" annotations.py | line 107 | PASS |
| auto_number_prefix popped in PUT handler | grep -n "record.pop" annotations.py | line 130 | PASS |
| isComparisonMode: true in _broadcastAnnotations | grep -c "isComparisonMode: true" main.js | 1 | PASS |
| event.data.isComparisonMode in _initSidebarPopout | grep -c "event.data.isComparisonMode" main.js | 1 | PASS |
| renderComparisonSidebarList in _initSidebarPopout onmessage | grep -c "renderComparisonSidebarList" main.js | 5 (import + 3 existing + 1 popout) | PASS |
| onRightItemClick in popout handler | grep -c "onRightItemClick" main.js | 4 | PASS |

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|------------|-------------|--------|----------|
| COMP-02 | 02-21 | Synced viewport — pan/zoom mirrors to other panel | SATISFIED (structural) | sync.js zoom via animation-finish only (Gap 16 fix); pan via canvas-drag/release; zero canvas-scroll; performance requires browser |
| ANNOT-03 | 02-22 | Freehand region annotation — in this project implemented as rectangle tool on either viewer | SATISFIED (structural) | Promise.race dual-viewer draw; researcher can draw on either pane in comparison mode; single-view unchanged |
| COMP-01 | 02-22 | Side-by-side comparison view | SATISFIED (structural) | _enterComparisonMode present; draw tool now works on both viewers simultaneously; requires browser |
| ANNOT-05 | 02-23 | Change-type tags + auto-number consecutive labelling | SATISFIED | _next_auto_number unique-title regex count gives LA001, LA002, LA003 consecutively; IA prefix separate; PUT handler strips auto_number_prefix |
| EXPORT-01 | 02-24 | Pop-out sidebar mirrors comparison layout (prerequisite for export feature) | SATISFIED (structural) | _broadcastAnnotations sends comparison payload; _initSidebarPopout renders three-section layout via renderComparisonSidebarList; requires browser |
| COMP-03 | 02-24 | Switch between single and comparison view | SATISFIED | _exitComparisonMode called on series switch + compare button toggle; pop-out sidebar reverts to flat list when isComparisonMode flag absent from payload |

Note on REQUIREMENTS.md status: COMP-01, COMP-02, COMP-03 are listed as unchecked in REQUIREMENTS.md (Phase 2 goal items requiring browser validation). ANNOT-03 is listed as unchecked — in this project freehand drawing was implemented as rectangle-only per researcher decision. EXPORT-01 is listed as Phase 3 in the traceability table; the pop-out sidebar fix (Gap 19) is a prerequisite UI improvement, not the CSV export itself.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Assessment |
|------|------|---------|----------|------------|
| overlay.js | 88-89 | Stale listener cancelled at entry of activateRectangleToolOn | Info | This is the correct CR-01 guard pattern, not a smell — prevents double-listener accumulation |
| form.js (carried) | — | _onBreakLink called without null guard on survivingBefore (CR-02) | Warning | Edge case; undo silently broken; break-link itself completes correctly |
| form.js (carried) | — | _onBreakLink called without null guard on partnerBefore (WR-02) | Warning | Edge case; BreakLink.reverse() spreads null as {} -> 422 -> silent failure |

No blockers found. No stubs or empty implementations in the four modified files.

### Human Verification Required

#### 1. Rectangle annotation coordinate round-trip (carried)

**Test:** Place a rectangle annotation at a recognisable image feature; save; reload; confirm the shape overlays the same region.
**Expected:** Correct image-pixel coordinates preserved across reload.
**Why human:** Coordinate correctness requires live browser with real tile pyramid.

#### 2. IA auto-number title assignment (carried)

**Test:** Place a new annotation without entering a title; save; observe the annotation title in the sidebar.
**Expected:** Server assigns "IA001". Second annotation without title gets "IA002". Linked pair gets "LA001" on both sides.
**Why human:** Requires running server + form submission to observe server-assigned title in POST response.

#### 3. Gap 16 fix — smooth rapid scroll zoom in comparison mode (NEW)

**Test:** Enter comparison mode with two states. Scroll rapidly (five or more wheel ticks in quick succession) on the left viewer.
**Expected:** Right viewer moves smoothly to the final zoom level once — no stutter, no catch-up jumps through intermediate values. Single-step scroll still syncs within approximately 0.3 s. Pan via click+drag still syncs in real time.
**Why human:** Multi-step scroll jitter requires two live OSD viewers to observe visual smoothness. The code change is verified (canvas-scroll removed) but the subjective smoothness requires browser observation.

#### 4. Gap 17 fix — draw tool works on either viewer regardless of active pane (NEW)

**Test:** Enter comparison mode with two states loaded. Click the draw tool button while the LEFT pane is active. Then click+hold+drag in the RIGHT viewer.
**Expected:** Rectangle is drawn on the right viewer (no panning). Linked annotation pair is created. Draw mode is fully deactivated on both viewers after one draw.
**Why human:** Promise.race dual-viewer draw requires two live Annotorious instances in a browser to confirm which pane captures the gesture and that the losing instance does not retain drawing mode.

#### 5. Gap 17 fix — draw tool works in reverse (NEW)

**Test:** In comparison mode, click the draw tool button while RIGHT pane is active. Draw a rectangle in the LEFT viewer.
**Expected:** Same result — rectangle drawn on left viewer, no panning, linked pair created, draw deactivates.
**Why human:** Same as item 4.

#### 6. Gap 18 fix — linked pairs numbered consecutively (NEW)

**Test:** Create three linked annotation pairs in one series. Check the sidebar or annotations.json.
**Expected:** Six records with titles LA001, LA001, LA002, LA002, LA003, LA003 — each pair shares one title, with no gaps.
**Why human:** Requires running server + three sequential POST sequences to verify the regex-based unique-title counter end-to-end.

#### 7. Gap 19 fix — pop-out sidebar mirrors comparison layout (NEW)

**Test:** Enter comparison mode with two states and several annotations. Open the pop-out sidebar. Observe its layout. Add a new annotation. Observe the pop-out updates in real time.
**Expected:** Pop-out shows three sections (Linked Pairs, left-state, right-state) matching the main sidebar. New annotation appears in pop-out without interaction.
**Why human:** BroadcastChannel pop-out rendering requires two live browser windows.

#### 8. CR-01 fix confirmation — stale right-pane shapes after delete (carried)

**Test:** In comparison mode, delete a linked annotation; immediately observe both viewer panes.
**Expected:** Shape disappears from BOTH panes immediately.
**Why human:** Browser observation needed to confirm the fix works end-to-end with live Annotorious overlay.

#### 9. WR-03 partial fix confirmation — sidebar staleness after partner edit (carried)

**Test:** In comparison mode, edit a linked annotation title and save; immediately check the right-pane sidebar.
**Expected:** Right-pane sidebar updates without manual navigation.
**Why human:** setTimeout(0) deferred refresh timing requires two live browser panes.

#### 10. Comparison sidebar layout (carried)

**Test:** Open comparison mode with two states, at least one linked pair and one independent annotation per state; observe the sidebar.
**Expected:** Three sections: "Linked Pairs" at top with left-arrow and right-arrow jump buttons, left state annotations in middle, right state annotations at bottom.
**Why human:** Visual layout of renderComparisonSidebarList requires browser observation.

#### 11. Pop-out jump-to-annotation (carried)

**Test:** With pop-out open, click a linked pair item. Confirm the main window navigates to that annotation in the correct viewer.
**Expected:** Main viewer navigates; correct annotation is highlighted in the sidebar.
**Why human:** BroadcastChannel round-trip requires two live browser windows.

### Gaps Summary

No gaps blocking the phase goal. All four Gap 16–19 plan must-haves are confirmed present and correctly wired in the codebase.

Key improvements delivered by plans 02-21 through 02-24:
- Gap 16 (sync.js): canvas-scroll zoom sync removed; zoom via animation-finish only. The receiving viewer will no longer receive a burst of intermediate zoomTo() calls on rapid multi-step scroll.
- Gap 17 (main.js + overlay.js): Promise.race dual-viewer draw tool eliminates the activation-time pane lock. cancelRectangleToolOn (WeakMap-based, CR-01) safely cancels the losing instance without orphaned listeners.
- Gap 18 (annotations.py): _next_auto_number uses a compiled regex to count unique titles per prefix — stricter than the plan's startswith specification (CR-03). Both POST and PUT handlers pop auto_number_prefix before persistence (CR-02). Linked pairs now number LA001, LA002, LA003 consecutively.
- Gap 19 (main.js): _broadcastAnnotations sends the full comparison payload including isComparisonMode flag, rightAnnotations, leftStateId, rightStateId. _initSidebarPopout branches on event.data.isComparisonMode to call renderComparisonSidebarList — the pop-out now mirrors the main sidebar's three-section layout in comparison mode.

Two code-review warnings carried from prior verification: CR-02 (null survivingBefore -> silent undo failure on break-link, edge case) and WR-02 (null partnerBefore -> BreakLink.reverse() 422, edge case). WR-04 (auto-number non-unique after deletions) remains an accepted risk per the threat model — the regex fix slightly reduces the surface (only title-formatted values count) but does not eliminate the risk. None block the phase goal.

Eleven human verification items cover browser integration tests: coordinate accuracy (1), auto-number server response (1), the four new Gap 16–19 visual/interactive fixes (6), CR-01 delete fix (1), WR-03 timing fix (1), and comparison sidebar layout with pop-out navigation (2). The nine items carried from the previous verification have been expanded to eleven to include the Gap 16 smooth-scroll test and the Gap 17 dual-pane draw test.

---

_Verified: 2026-05-07_
_Verifier: Claude (gsd-verifier)_
_Previous verification: 2026-05-07 (human_needed, 5/5 — after plans 10-15 and plans 16-20)_
_This verification: re-verification after plans 02-21, 02-22, 02-23, 02-24 (gap closure 16–19) — status human_needed, 5/5_

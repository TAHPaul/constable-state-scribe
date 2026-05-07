---
status: resolved
phase: 02-annotation-comparison
source: [02-VERIFICATION.md]
started: 2026-05-06T00:00:00Z
updated: 2026-05-07T14:00:00Z
re_verification: true
gaps_closed:
  - "Point annotation tool button removed from toolbar (plan 07)"
  - "Stale-series-id delete bug fixed in form.js (plan 07)"
  - "addAnnotoriousShape import confirmed in main.js (plan 07)"
  - "Auto-number A001-style server-side (plan 08)"
  - "Linked metadata sync fire-and-forget PUT on edit (plan 08)"
  - "Human-readable partner title + state in form and sidebar (plan 08)"
  - "requestAnimationFrame throttle in sync.js (plan 09)"
  - "Redo (Cmd+Shift+Z) key handler fixed (plan 10)"
  - "Navigation (zoom + drag) disabled on both viewers during draw (plan 10)"
  - "Viewport sync rewritten to gesture-class events; animationTime 0.3 (plan 11)"
  - "Draw tool routes to correct viewer based on active pane (plan 12)"
  - "Provisional shape shown immediately after drawing, before form save (plan 12)"
  - "Title field shows auto-number placeholder before save (plan 12)"
  - "LA/IA prefix scheme added server-side (plan 13)"
  - "Left-viewer annotation click always switches sidebar to left pane (plan 14)"
  - "Delete/break-link now refreshes right-pane shapes immediately (plan 14)"
  - "Right-pane sidebar refreshes after save via setTimeout(0) (plan 14)"
  - "Linked pair both receive same LA-prefixed label (plans 13 + 14)"
  - "Comparison sidebar shows both states simultaneously in three sections (plan 15)"
  - "Series switch exits comparison mode (Gap 12 — plan 16)"
  - "updateFormContext called on series/state switch — annotations save to correct series (Gap 14 — plan 16)"
  - "Annotation move/resize persisted to server via updateAnnotation event (Gap 13 — plan 17)"
  - "Undo/redo keyboard shortcuts removed per researcher request (Test 3 — plan 18)"
  - "Click+drag during draw now draws rectangle, not pans — pointer-events fix (Test 4 — plan 18)"
  - "Zoom lag fixed: animation-finish event added to viewport sync (Test 2 — plan 19)"
  - "Linked annotation move/resize syncs partner coords to server; form save uses fresh store record (Gap 15 — plan 20)"
---

## Current Test

[testing complete]

## Previous Issues Now Resolved

| Previous Issue | Plan | Resolution |
|----------------|------|------------|
| Point annotation placement broken/confusing | 07 | Point tool removed; rectangle only |
| Delete hitting wrong series (Hampstead_Heath 404) | 07 | form.js uses `_currentRecord.series_id` |
| `addAnnotoriousShape is not defined` on linked creation | 07 | Import confirmed present in main.js |
| Annotations lack auto-numbering | 08 | Server assigns A001-style title on POST if title empty |
| Linked annotation metadata not shared between partners | 08 | Fire-and-forget PUT to partner on every save |
| "Linked to" shows raw UUID | 08 | Form and sidebar show partner title + state name |
| Viewport sync too slow (rAF throttle partial fix) | 09 | rAF replaced by gesture-class events in plan 11 |
| Redo (Cmd+Shift+Z) broken | 10 | `e.key.toLowerCase()` + `e.shiftKey` check |
| Clicking zooms during annotation draw | 10 | `gestureSettingsMouse.clickToZoom/scrollToZoom = false` on both viewers |
| Draw tool only works on left viewer | 12 | Routes to `annoRight` when right pane is active |
| Shape not visible until after form save | 12 | Provisional `__provisional__` shape shown immediately |
| No auto-number placeholder in form | 12 | `placeholder="Auto-assigned on save (e.g. IA001)"` added |
| Both LA/IA labels same prefix | 13+14 | `auto_number_prefix: "LA"` for linked; right record copies left title |
| Sidebar doesn't update on left-viewer click | 14 | `_setActivePaneSide("left")` called in `onAnnotationClick` |
| Partner shape persists after delete/break-link | 14 | `_refreshRightAnnotations` called in onDelete/onBreakLink |
| Right-pane sidebar not updated after linked edit | 14 | `setTimeout(() => _refreshRightAnnotations(...), 0)` in onSave |
| Sidebar shows only active pane's annotations in compare mode | 15 | `renderComparisonSidebarList` — three sections with jump buttons |
| Switching series doesn't exit comparison mode (Gap 12) | 16 | `_exitComparisonMode()` called at start of `loadSeries()` |
| Annotation saved to wrong series after series switch (Gap 14) | 16 | `updateFormContext()` called in filmstrip callback + firstState branch |
| Annotation move/resize reverts on reload (Gap 13) | 17 | `onAnnotationUpdate` event wired — PUT to server on drag/resize |
| Undo/redo shortcuts unwanted (Test 3) | 18 | Cmd+Z / Cmd+Shift+Z handlers removed per researcher request |
| Click+drag pans instead of draws during annotation draw (Test 4) | 18 | `pointer-events: none` on OSD canvas while draw tool active |
| Zoom sync 1-stage lag in comparison mode (Test 2) | 19 | `animation-finish` event added to `wireViewportSync` with ping-pong guard |

## Tests

### 1. Rectangle annotation — draw, save, reload
expected: Draw a rectangle annotation on a state image. Save it. Reload the page. The annotation overlay must appear at the same image location (same pixel position). Coordinates stored in image pixel space survive any zoom/pan changes between saves.
result: pass

### 2. Viewport sync — zoom accuracy
expected: Enter comparison mode. Zoom via scroll in the left viewer (action 1) — the right viewer should mirror that zoom level fully after the scroll animation settles (~0.3s), with no 1-stage lag. Zoom out (action 2) — right viewer follows correctly. Pan should still mirror smoothly. No oscillation between the two viewers.
result: pass
reported: "Works partially. It does now track the movement and zoom level properly, however, in comparison mode the zoom is quite jumpy and laggy if you zoom in many steps in one time (so a big scroll). A single scroll works fine with the 0.3s delay for the other side. If there is any way to link the two up seamlessly that would be nice, but not entirely necessary. The laggy/jumpiness of the big zoom should be solved, however."
severity: minor

### 3. Undo/redo removed
expected: Cmd+Z and Cmd+Shift+Z do nothing — undo/redo has been removed per your request. Annotations can be deleted individually via the form.
result: pass

### 4. Navigation disabled during annotation draw
expected: Select the rectangle draw tool. Single click — no zoom. Click+hold+drag — draws a rectangle (no panning). Scroll — no zoom. Navigation (pan + zoom) restores fully after draw completes or is cancelled. Works in both left and right viewers.
result: pass
reported: "This works partially. The rectangle tool still only works on one of the two viewers, whichever of the two is active/last clicked when the tool is activated. It should work on either side whenever it is activated. In those cases: single click works (no zoom, starts the corner of the annotation area); click+hold+drag does not work and instead pans; scrolling does not zoom (correct)."
severity: major

### 5. Draw tool works on right viewer + provisional shape
expected: In comparison mode, click the right viewer pane to make it active. Select the rectangle draw tool. Draw a rectangle — it should activate on the right viewer. After drawing (before saving), the rectangle outline appears immediately in the right viewer. In single-view mode, the provisional shape appears in the left viewer. Cancel form — provisional shape disappears cleanly.
result: pass

### 6. IA/LA auto-number labels
expected: New independent annotations (single-view or right-viewer-only) receive IA001, IA002... labels. New linked pairs both show the same LA001 label in the sidebar — left and right entries share the same string. Titles can still be overridden manually. Existing A001-style records are unaffected.
result: pass
reported: "This works. It only now jumps two numbers between new annotations, this should just be one. (So annotation 1 is LA001 on both states, the next is LA002 instead of LA003)"
severity: minor

### 7. Sidebar updates on annotation selection
expected: In comparison mode, click an annotation shape in the left viewer. The sidebar switches to show left-pane annotations and highlights the selected item, even if the right pane was last active.
result: pass

Context: The new sidebar shows all annotations at all times. 

### 8. Delete / break-link clears right-pane shape immediately
expected: In comparison mode, delete a linked annotation. Partner shape disappears from the right viewer immediately — no navigate-away needed. Same for break-link. Data is correctly deleted server-side.
result: pass

### 9. Linked metadata sync — right-pane sidebar updates after save
expected: In comparison mode, edit a linked annotation's title/note and save. The right-pane sidebar shows the updated title within ~50ms without navigating away. The form's linked-to reference also updates.
result: pass

### 10. Comparison sidebar shows both states
expected: In comparison mode with two states loaded, the sidebar shows three sections: "Linked Pairs" at the top (each pair has ← stateId and → stateId jump buttons), a left-state section below, and a right-state section at the bottom. Clicking a jump button navigates the correct viewer to that annotation. In single-view mode, the sidebar is unchanged (one flat list, no sections).
result: pass

### 11. Sidebar pop-out BroadcastChannel
expected: Click the sidebar pop-out button. Add a new annotation in the main window. Pop-out sidebar list updates in real time without interaction. Clicking an item in the pop-out navigates the main viewer.
result: issue
reported: "This works, although the layout is slightly different from the sidebar when in comparison mode. It only shows the annotations of the current selected print instead of the three sections (shared and the independent ones)."
severity: minor

## Summary

total: 11
passed: 7
issues: 4
pending: 0
skipped: 0
blocked: 0

## Gaps

### Gap 1 — Redo (Cmd+Shift+Z) broken
status: resolved
description: Cmd+Z removed annotations correctly; Cmd+Shift+Z did nothing.
source: Test 3
resolved_by: plan 02-10 — `e.key.toLowerCase()` + `e.shiftKey` check

### Gap 2 — Viewport sync still too slow (jitter + drag lag)
status: resolved
description: Zooming was jittery; drag was slow in normal mode but faster with DevTools open (rAF timing difference). rAF throttle in plan 09 improved but didn't fix the root cause.
source: Test 2
resolved_by: plan 02-11 — replaced update-viewport with canvas-drag/release/scroll gesture events; animationTime 0.3 + springStiffness 10

### Gap 3 — Rectangle draw tool only works in left viewer
status: resolved
description: In comparison mode, the draw tool always activated on the left viewer's Annotorious instance.
source: Test 5
resolved_by: plan 02-12 — `activateRectangleToolOn(annoRight)` when `_activePaneSide === "right"`

### Gap 4 — Sidebar does not update on annotation selection change
status: resolved
description: When a second annotation was clicked, the corner dots moved in the viewer but the sidebar panel did not update to show the newly selected annotation.
source: Test 7
resolved_by: plan 02-14 — `_setActivePaneSide("left")` called in `onAnnotationClick` before `highlightSidebarItem`

### Gap 5 — Right-pane shape does not disappear after delete/break-link
status: resolved
description: After deleting or breaking a linked annotation, the partner shape in the right viewer persisted until user navigated away.
source: Test 8
resolved_by: plan 02-14 — `_refreshRightAnnotations(currentRightStateId)` added to onDelete and onBreakLink callbacks

### Gap 6 — Linked metadata sync not instant (WR-03)
status: resolved
description: After editing a linked annotation, the partner's title/note/tags did not update in the right-pane sidebar until navigate-away.
source: Test 9
resolved_by: plan 02-14 — `setTimeout(() => _refreshRightAnnotations(...), 0)` in onSave

### Gap 7 — Independent annotation not visualized until saved
status: resolved
description: When drawing a rectangle in single-state mode, the shape was invisible until the save button was clicked.
source: Test 5
resolved_by: plan 02-12 — provisional `__provisional__` shape added via `addAnnotoriousShape` immediately after draw

### Gap 8 — Navigation not disabled during annotation draw
status: resolved
description: While the draw tool was active, clicking still triggered zoom. Mouse navigation should be fully suppressed.
source: Test 4
resolved_by: plan 02-10 — `gestureSettingsMouse.clickToZoom = false` + `scrollToZoom = false` on both viewers; restored via `_restoreNav()` helper

### Gap 9 — Compare mode sidebar shows only one state's annotations
status: resolved
description: In comparison mode the sidebar only showed annotations for whichever state the user last clicked.
source: Test 10
resolved_by: plan 02-15 — `renderComparisonSidebarList` with three sections (Linked Pairs, left state, right state) wired in `_refreshAnnotations`, `_refreshRightAnnotations`, `_setActivePaneSide`

### Gap 10 — Linked annotation pair should share one label
status: resolved
description: When a linked pair was created, both records received separate auto-numbers (e.g. A001 and A002).
source: Test 6
resolved_by: plans 02-13 + 02-14 — server accepts `auto_number_prefix: "LA"`; client copies left title to right record so both show identical string

### Gap 11 — Linked annotation sidebar/form reference not instantly updated
status: resolved
description: After linked metadata sync, the linked-to reference in the form and sidebar required navigate-away to reflect the change.
source: Test 9
resolved_by: plan 02-14 — same `setTimeout(0)` fix as Gap 6

### Gap 12 - Switching print series while in comparison mode should reset the second/comparative state
status: resolved
description: When in comparison mode and switching print series, the comparative state is retained (of the old series). This should revert either to single state viewing, or to an empty one
resolved_by: plan 02-16 — `_exitComparisonMode()` called at the very start of `loadSeries()` before any series state changes

### Gap 13 - Resizing / moving annotations does not work
status: resolved
description: resizing / moving an annotation area (after selecting) only works visually, but is not stored anywhere. The linked annotation does not change, nor is the change recorded after refreshing.
resolved_by: plan 02-17 — `onAnnotationUpdate` event wired for both left and right viewers; drag/resize PUTs updated coords to server and updates store

### Gap 14 - independent annotation creation does not work always
status: resolved
description: creating an independent annotation on a different series that I selected does not create it. It creates the area, allows me to fill in the initial metadata, but after clicking save it isn't saved and disappears. console: annotorious-openseadragon.js:1 Attempt to delete missing annotation: f790ed28-9f20-454f-82d3-fedb6ab78718
resolved_by: plan 02-16 — `updateFormContext()` now called in filmstrip callback and firstState branch so `form.js` always knows the current series before POST

### Gap 15 - annotation resize + move does not update linked annotation
status: resolved
description: Gap 13 was resolved partially (plan 02-17). Resizing and moving is possible, but the changes are not copied to the linked annotation. Moreover, if the annotation is moved/resized while also changing metadata or clicking save on the sidebar, it reverts to the old size/position.
resolved_by: plan 02-20 — onAnnotationUpdate syncs partner coords to server and refreshes partner shape in both viewer directions; form.js _handleSave uses freshRecord from store so dragged coords are preserved on save

### Gap 16 — Viewport sync jumpy/laggy on rapid multi-step zoom
status: resolved
resolved_by: plan 02-21 — canvas-scroll zoom handlers removed from wireViewportSync; zoom sync via animation-finish only
description: In comparison mode, a fast multi-step scroll zoom causes the right viewer to queue up steps, resulting in jumpy/laggy catch-up. Single-step scroll works fine (~0.3s delay). Root cause likely: each scroll event fires a sync immediately with animation, causing queued animations to stack.
source: Test 2
severity: minor
root_cause: "sync.js lines 104+111 register canvas-scroll for zoom sync; each event calls zoomTo(zoom, null, true) on the receiving viewer immediately. On rapid multi-step scroll, right viewer receives a rapid series of instant jumps to intermediate spring values — visually jumpy. animation-finish already handles accurate final sync; canvas-scroll is redundant and harmful here."
artifacts:
  - path: "frontend/src/viewer/sync.js"
    issue: "lines 104 and 111 register canvas-scroll for zoom sync"
missing:
  - "Remove viewerLeft canvas-scroll → syncZoomLeftToRight (line 104) and its cleanup (line 118)"
  - "Remove viewerRight canvas-scroll → syncZoomRightToLeft (line 111) and its cleanup (line 123)"

### Gap 17 — Draw tool locked to viewer active at activation time
status: resolved
resolved_by: plan 02-22 — Promise.race over both anno instances; cancelRectangleToolOn on loser (CR-01 also fixed in overlay.js)
description: The rectangle draw tool only activates on whichever viewer was active when the tool button was clicked. On the non-active viewer: single click correctly suppresses zoom (good), but click+hold+drag pans instead of drawing. The tool should dynamically track which viewer the user draws on, not lock to the activation-time active pane.
source: Test 4
severity: major
root_cause: "main.js:641-644 captures _activePaneSide at button-click time and only calls activateRectangleToolOn on one viewer. The non-active viewer's Annotorious is not in drawing mode so drag falls through to OSD pan. Fix: in comparison mode, activate drawing on BOTH anno instances simultaneously; use the first createAnnotation that fires; disable drawing on the other."
artifacts:
  - path: "frontend/src/main.js"
    issue: "lines 641-644: useRightPane check locks tool to one viewer at activation time"
missing:
  - "In comparison mode: enable setDrawingEnabled(true)+setDrawingTool('rectangle') on both anno and annoRight"
  - "Wire createAnnotation on both; first to fire wins, cancel the other with setDrawingEnabled(false)"

### Gap 18 — Linked pair auto-number skips every other number
status: resolved
resolved_by: plan 02-23 — _next_auto_number counts unique titles per prefix via regex; CR-02 (PUT auto_number_prefix leak) and CR-03 (startswith→regex) also fixed
description: Each linked pair (LA) increments the sequence counter twice — once for the left record POST and once for the right record POST — so pairs go LA001, LA003, LA005 instead of LA001, LA002, LA003.
source: Test 6
severity: minor
root_cause: "_next_auto_number (server/routes/annotations.py:88) uses len(annotations)+1 counting all records globally. After pair 1, both LA records exist; pair 2 left gets count=3→LA003. Fix: count UNIQUE titles starting with the prefix so each pair only occupies one slot."
artifacts:
  - path: "server/routes/annotations.py"
    issue: "_next_auto_number uses len(annotations)+1 instead of unique-title count per prefix"
missing:
  - "Replace len(annotations)+1 with len({a['fields']['title'] for a in annotations if a.get('fields',{}).get('title','').startswith(prefix)})+1"

### Gap 19 — Pop-out sidebar doesn't mirror comparison-mode three-section layout
status: resolved
resolved_by: plan 02-24 — _broadcastAnnotations sends comparison-mode payload; _initSidebarPopout branches on isComparisonMode to call renderComparisonSidebarList
description: In comparison mode, the main sidebar renders three sections (Linked Pairs, left-state, right-state). The pop-out window only shows annotations for the currently selected print.
source: Test 11
severity: minor
root_cause: "_broadcastAnnotations() (main.js:52-56) only sends left-state annotations with no comparison flag. Pop-out listener (~line 434) calls renderSidebarList unconditionally. Fix: include isComparisonMode, rightAnnotations, leftStateId, rightStateId in broadcast payload; pop-out listener calls renderComparisonSidebarList when flag is set."
artifacts:
  - path: "frontend/src/main.js"
    issue: "_broadcastAnnotations sends only left-state annotations; pop-out listener renders single-state list unconditionally"
missing:
  - "Add isComparisonMode, rightAnnotations, leftStateId, rightStateId to postMessage payload when in comparison mode"
  - "Pop-out listener: branch on isComparisonMode to call renderComparisonSidebarList with jump callbacks via bc.postMessage"

update: pop-out now shows the comparison mode annotations, but first opens with 'no annotations yet' and only updates when a new annotation is saved. It should be updated from the beginning, and then with every new action, of course (new annotation added, deleted, switch of views). Switch of views, or switch of states also does not change the list etc. 
  
### Gap 20 - listed annotations in comparison mode
status: resolved
description: when examining a state A in comparison to state C, with no shared annotations yet, but state A has shared annotations with other states the annotation sidebar should differentiate clearly those linked annotations (and mark which state they are linked to) from the ones that are linked between the two states currently being compared.
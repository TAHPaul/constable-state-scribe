---
status: partial
phase: 02-annotation-comparison
source: [02-VERIFICATION.md]
started: 2026-05-06T00:00:00Z
updated: 2026-05-07T12:00:00Z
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
---

## Current Test

[awaiting re-test after gap-closure plans 10-15]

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

## Tests

### 1. Rectangle annotation — draw, save, reload
expected: Draw a rectangle annotation on a state image. Save it. Reload the page. The annotation overlay must appear at the same image location (same pixel position). Coordinates stored in image pixel space survive any zoom/pan changes between saves.
result: [passed]

### 2. Viewport sync performance (gesture-class events)
expected: Enter comparison mode. Pan left viewer — right viewer mirrors immediately with no jitter. Zoom via scroll — mirrors smoothly. Performance should be the same whether DevTools is open or closed. No infinite sync loop (moving one viewer should not oscillate between the two).
result: [pending — retesting after plan 11 gesture-event rewrite]

### 3. Undo/redo stack
expected: Place two annotations sequentially. Press Cmd+Z twice — both disappear from viewer and sidebar. Press Cmd+Shift+Z (macOS) / Ctrl+Shift+Z (Windows) twice — both return in correct order.
result: [pending — retesting after plan 10 redo key fix]

### 4. Navigation disabled during annotation draw
expected: Select the rectangle draw tool. Click in any viewer — no zoom occurs. Drag — no pan occurs. Draw a rectangle — completes correctly. Navigation (click-to-zoom, scroll-to-zoom) restores fully after draw completes or is cancelled. Works in both left and right viewers.
result: [pending — retesting after plan 10 gestureSettingsMouse fix]

### 5. Draw tool works on right viewer + provisional shape
expected: In comparison mode, click the right viewer pane to make it active. Select the rectangle draw tool. Draw a rectangle — it should activate on the right viewer. After drawing (before saving), the rectangle outline appears immediately in the right viewer. In single-view mode, the provisional shape appears in the left viewer. Cancel form — provisional shape disappears cleanly.
result: [pending — retesting after plans 12]

### 6. IA/LA auto-number labels
expected: New independent annotations (single-view or right-viewer-only) receive IA001, IA002... labels. New linked pairs both show the same LA001 label in the sidebar — left and right entries share the same string. Titles can still be overridden manually. Existing A001-style records are unaffected.
result: [pending — retesting after plans 13 + 14]

### 7. Sidebar updates on annotation selection
expected: In comparison mode, click an annotation shape in the left viewer. The sidebar switches to show left-pane annotations and highlights the selected item, even if the right pane was last active.
result: [pending — retesting after plan 14 _setActivePaneSide fix]

### 8. Delete / break-link clears right-pane shape immediately
expected: In comparison mode, delete a linked annotation. Partner shape disappears from the right viewer immediately — no navigate-away needed. Same for break-link. Data is correctly deleted server-side.
result: [pending — retesting after plan 14 _refreshRightAnnotations fix]

### 9. Linked metadata sync — right-pane sidebar updates after save
expected: In comparison mode, edit a linked annotation's title/note and save. The right-pane sidebar shows the updated title within ~50ms without navigating away. The form's linked-to reference also updates.
result: [pending — retesting after plan 14 setTimeout(0) fix]

### 10. Comparison sidebar shows both states
expected: In comparison mode with two states loaded, the sidebar shows three sections: "Linked Pairs" at the top (each pair has ← stateId and → stateId jump buttons), a left-state section below, and a right-state section at the bottom. Clicking a jump button navigates the correct viewer to that annotation. In single-view mode, the sidebar is unchanged (one flat list, no sections).
result: [pending — retesting after plan 15]

### 11. Sidebar pop-out BroadcastChannel
expected: Click the sidebar pop-out button. Add a new annotation in the main window. Pop-out sidebar list updates in real time without interaction. Clicking an item in the pop-out navigates the main viewer.
result: [passed]

## Summary

total: 11
passed: 2
issues: 0
pending: 9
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

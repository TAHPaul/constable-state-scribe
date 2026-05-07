---
status: partial
phase: 02-annotation-comparison
source: [02-VERIFICATION.md]
started: 2026-05-06T00:00:00Z
updated: 2026-05-06T20:30:00Z
re_verification: true
gaps_closed:
  - "Point annotation tool button removed from toolbar (plan 07)"
  - "Stale-series-id delete bug fixed in form.js (plan 07)"
  - "addAnnotoriousShape import confirmed in main.js (plan 07)"
  - "Auto-number A001-style server-side (plan 08)"
  - "Linked metadata sync fire-and-forget PUT on edit (plan 08)"
  - "Human-readable partner title + state in form and sidebar (plan 08)"
  - "requestAnimationFrame throttle in sync.js (plan 09)"
known_issues:
  - "CR-01: Right-pane shapes persist after delete/break-link until navigation (visual only, data correct)"
  - "WR-03: Right-pane sidebar not auto-refreshed after linked-metadata sync (navigate away and back to see update)"
---

## Current Test

[awaiting human testing — re-verification after gap closure plans 07-09]

## Previous Issues Now Resolved

| Previous Issue | Plan | Resolution |
|----------------|------|------------|
| Point annotation placement broken/confusing | 07 | Point tool removed entirely; rectangle only |
| Delete hitting wrong series (Hampstead_Heath 404) | 07 | form.js now uses `_currentRecord.series_id` |
| `addAnnotoriousShape is not defined` on linked creation | 07 | Import confirmed present in main.js |
| Viewport sync too slow when zoomed in | 09 | rAF throttle — one sync per display frame |
| Annotations lack auto-numbering | 08 | Server assigns A001-style title on POST if title empty |
| Linked annotation metadata not shared between partners | 08 | Fire-and-forget PUT to partner on every save |
| "Linked to" shows raw UUID | 08 | Form and sidebar now show partner title + state name |

## Tests

### 1. Rectangle annotation — draw, save, reload
expected: Draw a rectangle annotation on a state image. Save it. Reload the page. The annotation overlay must appear at the same image location (same pixel position). Coordinates stored in image pixel space survive any zoom/pan changes between saves.
result: [passed]

### 2. Undo/redo stack
expected: Place two annotations sequentially. Press Cmd+Z twice — both disappear from viewer and sidebar. Press Cmd+Shift+Z twice — both return in correct order. Undo stack clears on page reload.
result: [issue]

Issue: Cmd+Shift+Z does not work; Cmd+Z does remove them. 

### 3. Viewport sync performance (rAF throttle)
expected: Enter comparison mode. Ctrl+click a filmstrip item to load a state into the right viewer. Pan in the left viewer while zoomed in. Sync should be noticeably smoother than before — right viewer mirrors with less lag and no CPU spike in DevTools. No jitter or infinite loop.
result: [issue]

Issue: this is the main issue that really needs solving. The tool is mostly to explore different states of prints, so this comparison mode is the main mode that's used. The navigation across the states should be smooth. At the moment:
- Zooming is very jittery and zoom speed is slow
- movement by clicking and dragging is very slow. Funnily enough, when I have opened 'inspect elements', the movement is faster

### 4. Linked annotation creation + auto-numbering
expected: In comparison mode with two states loaded, draw a rectangle in the left viewer. DevTools Network shows POST (left) → POST (right) → PUT (left). Both annotations.json records contain cross-referenced linked_annotation_id fields. If no title supplied, both receive auto-number titles (A001, A002 etc.).
result: [issue]

Issue: when the annotation area draw tool is selected, I can only draw one on the left state in comparison viewer. It should be possible to draw one on either viewer. 

### 5. Delete linked annotation — right-pane visual defect known
expected: Delete a linked annotation while in comparison mode. Shape disappears from LEFT pane immediately. Data is correctly deleted server-side. **KNOWN ISSUE (CR-01):** shape in RIGHT pane will persist until user navigates away — this is a pre-existing open defect, not introduced by plans 07-09.
result: [issue]

ISSUE: selecting an annotation works a bit buggy. When another annotation is selected already, the viewer shows the selection changing (dots on corners of area), but the annotation sidebar does not change. 
Persisting issue: linked annotation shape should change automatically, too. 

### 6. Linked metadata sync — edit propagates to partner
expected: Edit a linked annotation's title and save. The partner annotation eventually shows the updated title. **KNOWN ISSUE (WR-03):** right-pane sidebar does NOT auto-refresh after linked-metadata sync — navigate away and back to see the update.
result: [pending]

persisting issue: linked annotation should update instantly, too. 

### 7. Sidebar pop-out BroadcastChannel
expected: Click the sidebar pop-out button. Add a new annotation in the main window. Pop-out sidebar list updates in real time without interaction. Clicking an item in the pop-out navigates the main viewer. (Previously verified as working.)
result: [passed]

### 8: NEW ISSUES
    8.1: when an independent annotation is created (when viewing a single state), the area is not visualized until the annotation is saved. Similar to the linked annotation, this should appear instantly, with a standard title already given. Linked annotations should be titled differently than the independent ones (e.g. LA for linked annotations, IA for independent annotations?)
    8.2: when annotating/drawing area, clicking still zooms into the image. This should be disabled entirely. When annotating, all motion (zooming + movement) should be disabled so that all cursor activity is linked to creating the annotation. 
    8.3: when in Compare mode, the annotations sidebar should show at all times annotations of both prints (e.g. show the linked annotations between the two states at the top, and independent/linked to other states in two separate categories (clear horizontal UI split / categories)), not just which ever print the user last clicked on.
    8.4: linked annotations that are created should in all matters be the same. They should be generated with the same title (e.g. LA001) and not with two different numbers, as they point towards the same linked area and information. 

## Summary

total: 11
passed: 2
issues: 8
pending: 1
skipped: 0
blocked: 0

## Gaps

### Gap 1 — Redo (Cmd+Shift+Z) broken
status: failed
description: Cmd+Z removes annotations correctly. Cmd+Shift+Z does nothing.
source: Test 2

### Gap 2 — Viewport sync still too slow (jitter + drag lag)
status: failed
description: Zooming is jittery and slow. Clicking and dragging is slow — notably faster when DevTools is open (suggests requestAnimationFrame behaviour differs in DevTools vs normal tab). The rAF throttle (plan 09) improved things but did not resolve the root issue.
source: Test 3

### Gap 3 — Rectangle draw tool only works in left viewer
status: failed
description: In comparison mode, the rectangle draw tool is activated for the left viewer only. User cannot draw an annotation on the right viewer.
source: Test 4

### Gap 4 — Sidebar does not update on annotation selection change
status: failed
description: When a second annotation is clicked (selection changes visually — corner dots move), the annotation sidebar panel does not update to show the newly selected annotation's data.
source: Test 5

### Gap 5 — Right-pane shape does not update after linked annotation changes (CR-01)
status: failed
description: After deleting or breaking a linked annotation, the partner shape in the right viewer persists until user navigates away. Previously marked as a known issue (CR-01); user confirms this must be fixed.
source: Test 5

### Gap 6 — Linked metadata sync not instant (WR-03)
status: failed
description: After editing a linked annotation and saving, the partner's title/note/tags do not update in the right-pane sidebar until the user navigates away and back.
source: Test 6

### Gap 7 — Independent annotation not visualized until saved (8.1)
status: failed
description: When drawing a rectangle in single-state mode, the annotation shape does not appear in the viewer until after the save button is clicked. Should appear immediately on draw completion. Auto-number title should also be visible in the form as a placeholder before save.

### Gap 8 — Navigation (zoom + drag) not fully disabled during annotation draw (8.2)
status: failed
description: While the rectangle draw tool is active, clicking still triggers zoom into the image. All mouse-driven navigation (zoom + pan/drag) should be fully disabled when the annotation draw tool is selected, so all cursor activity is reserved for defining the annotation bounds.

### Gap 9 — Compare mode sidebar shows only one state's annotations (8.3)
status: failed
description: In comparison mode the sidebar only shows annotations for whichever state the user last interacted with. It should show annotations for both states simultaneously: linked annotations grouped at the top, then independent/other-linked annotations in two separate sections with a clear visual split.

### Gap 10 — Linked annotation pair should share one title (8.4)
status: failed
description: When a linked annotation pair is created, both records receive separate auto-numbers (e.g. A001 and A002). They should share the same label — e.g. LA001 on both sides — because they represent one logical linked observation. Independent annotations should use a different prefix (e.g. IA001).

### Gap 11 — Linked annotation sidebar/form reference not instantly updated (8.5)
status: failed
description: After linked metadata sync (Gap 6 root), the linked-to reference in the form and sidebar should update immediately when the partner changes — no navigate-away required.

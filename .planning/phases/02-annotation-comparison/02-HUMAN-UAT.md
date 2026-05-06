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
result: [pending]

### 2. Undo/redo stack
expected: Place two annotations sequentially. Press Cmd+Z twice — both disappear from viewer and sidebar. Press Cmd+Shift+Z twice — both return in correct order. Undo stack clears on page reload.
result: [pending]

### 3. Viewport sync performance (rAF throttle)
expected: Enter comparison mode. Ctrl+click a filmstrip item to load a state into the right viewer. Pan in the left viewer while zoomed in. Sync should be noticeably smoother than before — right viewer mirrors with less lag and no CPU spike in DevTools. No jitter or infinite loop.
result: [pending]

### 4. Linked annotation creation + auto-numbering
expected: In comparison mode with two states loaded, draw a rectangle in the left viewer. DevTools Network shows POST (left) → POST (right) → PUT (left). Both annotations.json records contain cross-referenced linked_annotation_id fields. If no title supplied, both receive auto-number titles (A001, A002 etc.).
result: [pending]

### 5. Delete linked annotation — right-pane visual defect known
expected: Delete a linked annotation while in comparison mode. Shape disappears from LEFT pane immediately. Data is correctly deleted server-side. **KNOWN ISSUE (CR-01):** shape in RIGHT pane will persist until user navigates away — this is a pre-existing open defect, not introduced by plans 07-09.
result: [pending]

### 6. Linked metadata sync — edit propagates to partner
expected: Edit a linked annotation's title and save. The partner annotation eventually shows the updated title. **KNOWN ISSUE (WR-03):** right-pane sidebar does NOT auto-refresh after linked-metadata sync — navigate away and back to see the update.
result: [pending]

### 7. Sidebar pop-out BroadcastChannel
expected: Click the sidebar pop-out button. Add a new annotation in the main window. Pop-out sidebar list updates in real time without interaction. Clicking an item in the pop-out navigates the main viewer. (Previously verified as working.)
result: [pending]

## Summary

total: 7
passed: 0
issues: 0
pending: 7
skipped: 0
blocked: 0

## Gaps

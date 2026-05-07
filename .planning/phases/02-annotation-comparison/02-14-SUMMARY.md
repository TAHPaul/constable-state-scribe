---
plan: 02-14
phase: 02-annotation-comparison
status: complete
started: "2026-05-07T11:22:00Z"
completed: "2026-05-07T11:30:00Z"
duration_min: 8
---

## Plan 02-14: Sidebar Click Fix + Right-Pane Refresh + LA Prefix (Client)

### What Was Built

Five targeted fixes to `frontend/src/main.js`, all inside existing function/callback bodies:

1. **Left-viewer annotation click (Gap 4):** `onAnnotationClick` callback now calls `_setActivePaneSide("left")` before `highlightSidebarItem` when the right pane was last active. Ensures the sidebar switches to left-pane annotations before trying to highlight the item.

2. **Right-pane shape persists after delete (Gap 5):** `onDelete` callback calls `_refreshRightAnnotations(currentRightStateId)` when in comparison mode. Partner shape disappears from right viewer immediately without navigating away.

3. **Right-pane shape persists after break-link (Gap 5):** Same fix applied to `onBreakLink` callback.

4. **Linked metadata sync not reflected in right pane (Gaps 6 + 11):** `onSave` callback calls `setTimeout(() => _refreshRightAnnotations(currentRightStateId), 0)` when in comparison mode. The `setTimeout(0)` defers the right-pane refresh until after form.js's fire-and-forget PUT applies the partner update to the store.

5. **Linked pair shared LA label (Gap 10):** `_createLinkedAnnotationPair` now passes `auto_number_prefix: "LA"` to the first POST (left record). The second POST (right record) copies `savedLeft.fields?.title` directly so both records carry the exact same label string (e.g. LA001).

### Key Files

- `frontend/src/main.js` — onSave/onDelete/onBreakLink/onAnnotationClick callbacks + _createLinkedAnnotationPair

### Deviations

None.

### Self-Check: PASSED

- `_setActivePaneSide("left")` confirmed in onAnnotationClick handler
- `_refreshRightAnnotations(currentRightStateId)` confirmed in onSave (setTimeout), onDelete, onBreakLink
- `auto_number_prefix.*LA` confirmed in _createLinkedAnnotationPair
- `__provisional__` removal confirmed in onSave callback (added by 02-12)

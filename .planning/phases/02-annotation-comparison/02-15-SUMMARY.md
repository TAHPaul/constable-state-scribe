---
plan: 02-15
phase: 02-annotation-comparison
status: complete
started: "2026-05-07T11:30:00Z"
completed: "2026-05-07T11:40:00Z"
duration_min: 10
---

## Plan 02-15: Comparison Sidebar Shows Both States Simultaneously

### What Was Built

**sidebar.js:** Added `renderComparisonSidebarList` export. Three-section layout:
- **Linked Pairs** (top): pairs detected bidirectionally (left→right and right→left link). Each pair shows shared title, tags, and two jump buttons (← leftStateId / → rightStateId).
- **Left state section**: unpaired left annotations rendered via `_makeSidebarItem`
- **Right state section**: unpaired right annotations rendered via `_makeSidebarItem`

Helper functions added: `_makeSectionHeader`, `_makeEmptyNotice`, `_makeComparisonPairItem`, `_makeSidebarItem`. All user-supplied strings escaped via `_escapeHtml`.

**sidebar.css:** Added comparison sidebar styles: `.sidebar-section-header` (uppercase label, border dividers), `.sidebar-empty-notice`, `.sidebar-item--pair` (light blue tint via `color-mix`), `.sidebar-pair-jump-row` + `.sidebar-pair-jump` (flex row of two nav buttons).

**main.js:** Wired `renderComparisonSidebarList` in three places:
- `_refreshAnnotations`: when `isComparisonMode && currentRightStateId` → dual-state sidebar; otherwise single-state `renderSidebarList`
- `_refreshRightAnnotations`: always renders dual-state sidebar (replaces the `_activePaneSide === "right"` guard)
- `_setActivePaneSide`: early-returns after rendering dual-state sidebar when both states loaded; falls through to `renderSidebarList` in single-view mode

### Key Files

- `frontend/src/annotations/sidebar.js` — renderComparisonSidebarList + helpers
- `frontend/src/styles/sidebar.css` — section, pair, jump-button styles
- `frontend/src/main.js` — import + 3 call sites

### Deviations

None.

### Self-Check: PASSED

- `renderComparisonSidebarList` confirmed: 1 export in sidebar.js, 4 references in main.js (import + 3 call sites)
- `sidebar-section-header` in sidebar.js (class) and sidebar.css (rule)
- `sidebar-pair-jump` in sidebar.js (button class) and sidebar.css (rule)
- Single-view path preserved: `renderSidebarList` still called in `else` branch of `_refreshAnnotations` and in `_setActivePaneSide` fallthrough

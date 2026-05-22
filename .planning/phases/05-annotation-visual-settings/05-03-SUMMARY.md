---
phase: 05-annotation-visual-settings
plan: "03"
subsystem: frontend/main.js + vis-settings wiring
tags: [vis-settings, main.js, comparison-mode, visibility-filter, p14-guard, localStorage, uat-verified]
dependency_graph:
  requires:
    - "05-01 — vis-settings.js infrastructure"
    - "05-02 — settings panel UI"
  provides:
    - "initVisSettings wired in main.js init() with all 9 opts fields"
    - "computeVisibleAnnotations integrated into both _refreshAnnotations and _refreshRightAnnotations"
    - "getStyleFunction() used for all setStyle calls — _annotoriousStyleFn removed (P14)"
    - "loadSeries loads per-series settings before first overlay render"
    - "Comparison-mode listener fires on enter/exit; visibility section rebuilds"
    - "Secondary viewer forced repaint via rAF-throttled update-viewport handlers"
    - "No-tag fallback colour swatch visible and editable in tag colour mode"
key_files:
  modified:
    - frontend/src/main.js
    - frontend/src/vis-settings.js
    - frontend/src/styles/annotation.css
    - frontend/src/annotations/sidebar.js
decisions:
  - "initVisSettings opts use getter closures — no stale captures of module-level state"
  - "computeVisibleAnnotations called with current{Left,Right}StateId on every refresh — sidebar remains unfiltered by design (D-09, T-05P3-05 accepted risk)"
  - "_suppressCrossRefresh flag guards bidirectional refresh calls in comparison mode — prevents infinite loop"
  - "rAF-throttled update-viewport handlers on both viewers force Annotorious SVG repaint when wireViewportSync updates secondary viewer programmatically — fixes non-scaling-stroke not applying without hover"
  - "vector-effect: non-scaling-stroke added to .a9s-annotation SVG shapes — stroke width stays visually constant at all zoom levels"
  - "Sidebar linked pairs: single clickable li (title + Linked badge + tags), no separate state labels — simplified per user feedback"
  - "No-tag swatch appended to tag swatch row — reads/writes _styleParams.noTagFallbackColor; was applied silently before this fix"
  - "rebuildPanel() exported and called in loadSeries after loadSettingsForSeries — ensures panel controls reflect persisted values on series switch"
bugs_fixed:
  - "Opacity slider 100% not fully opaque — removed 0.25 multiplier from fillOpacity"
  - "Hover colour change in comparison mode (linked → independent) — derived isLinked from store record, not shared _linkedIdSet"
  - "Switching print in comparison mode not refreshing both viewers — added bidirectional cross-refresh with _suppressCrossRefresh guard"
  - "Show partner off-screen OFF hiding all linked in single view — added currentRightStateId guard in computeVisibleAnnotations"
  - "Panel showing defaults after reload — rebuildPanel() call added in loadSeries after loadSettingsForSeries"
  - "Secondary viewer not auto-repainting on viewport sync — rAF-throttled update-viewport handlers on both viewers"
  - "No-tag category invisible in tag colour mode — 'No tag' swatch added to tag swatch row"
metrics:
  duration: "~25 min (including bug fix cycles and UAT)"
  completed: "2026-05-22"
  tasks: 2
  files: 4
  uat_passed: 9/9
---

# Phase 5 Plan 03: main.js Integration + Bug Fixes — Summary

**One-liner:** Full vis-settings wiring in main.js, 7 post-execution bugs diagnosed and fixed inline, UAT passing 9/9 with one gap (no-tag swatch) fixed during UAT.

## What Was Built

### Task 1 — `frontend/src/main.js` (wiring)

- Imported all vis-settings exports; added `getProjectJson` to api/client.js import
- Added `_onComparisonModeChange`, `_currentVocabulary`, `_suppressCrossRefresh` module-level variables
- Removed `_annotoriousStyleFn` function entirely (P14 — both viewers now use `getStyleFunction()`)
- `_refreshAnnotations`: filters through `computeVisibleAnnotations`; cross-triggers `_refreshRightAnnotations` with `_suppressCrossRefresh` guard
- `_refreshRightAnnotations`: filters through `computeVisibleAnnotations`; calls `setLinkedIdSet`; uses `getStyleFunction()`; cross-triggers `_refreshAnnotations` with guard
- `_enterComparisonMode` / `_exitComparisonMode`: invoke `_onComparisonModeChange(true/false)`
- `loadSeries`: parallel `Promise.allSettled([getProjectJson(), getStates()])`, extracts vocabulary, calls `loadSettingsForSeries` + `rebuildPanel` + `rebuildPanelForVocabulary` + `applyStyle` before first `_refreshAnnotations`
- `init()`: calls `initVisSettings({...})` with 9 opts fields after `initExportPanel`
- rAF-throttled `update-viewport` handlers on both `viewer` and `viewerRight` forcing `anno.setStyle(getStyleFunction())` — fixes secondary viewer non-scaling-stroke repaint

### Post-execution bug fixes (all inline, no separate plan needed)

1. **Opacity 100% not opaque** — removed `* 0.25` multiplier from `_styleFunction` `fillOpacity`
2. **Hover colour flip in comparison mode** — `isLinked` derived from `getAnnotationById(id)?.linked_annotation_id != null` (store-authoritative), not from `_linkedIdSet`
3. **Cross-viewer refresh on state switch** — bidirectional `_refreshAnnotations` ↔ `_refreshRightAnnotations` with `_suppressCrossRefresh` flag guard
4. **Single-view visibility bug** — `computeVisibleAnnotations` guarded `currentRightStateId &&` before partner-off-screen filter
5. **Panel showing defaults after reload** — `rebuildPanel()` called in `loadSeries` after `loadSettingsForSeries`
6. **Secondary viewer non-scaling-stroke** — `vector-effect: non-scaling-stroke` CSS + rAF-throttled `update-viewport` handler
7. **No-tag swatch missing** — "No tag" swatch appended to tag swatch row in `_renderColorSwatchRow`

### Sidebar linked pairs (sidebar.js)

- `_makeComparisonPairItem` rewritten: single clickable `li`, no separate state-jump buttons, no state name labels — title + badge + tags only
- `onPairClick` callback pans both viewers and opens the form

## UAT Results

| Test | Result |
|------|--------|
| 1. Settings Panel Opens | pass |
| 2. Opacity Slider (VIS-01) | pass |
| 3. Outline Only (VIS-02) | pass |
| 4. Tag Colour Mode (VIS-03) | issue → fixed |
| 5. Linked/Independent Visibility (VIS-04) | pass |
| 6. Comparison Mode Third Toggle (VIS-05) | pass |
| 7. Settings Persistence (VIS-06) | pass |
| 8. Stroke Width Auto-Update (secondary viewer) | pass |
| 9. Sidebar Linked Pairs Layout | pass |

## Verification Results

| Check | Result |
|-------|--------|
| `node --check frontend/src/main.js` | PASS |
| `_annotoriousStyleFn` references in main.js | 0 |
| `getStyleFunction()` calls in main.js | ≥ 4 |
| `computeVisibleAnnotations` calls in main.js | ≥ 2 |
| `_onComparisonModeChange` declarations+calls | ≥ 3 |
| `initVisSettings({` in main.js | PASS |
| `loadSettingsForSeries(seriesId, vocabulary)` | PASS |
| All 6 VIS requirements UAT-verified | PASS |
| P14 guard upheld | PASS |

## Self-Check: PASSED

All Phase 5 success criteria met. Phase ready for transition to Phase 6.

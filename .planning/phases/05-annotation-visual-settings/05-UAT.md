---
status: complete
phase: 05-annotation-visual-settings
source:
  - 05-01-SUMMARY.md
  - 05-02-SUMMARY.md
  - 05-03-PLAN.md
started: 2026-05-22T09:45:53Z
updated: 2026-05-22T09:52:00Z
---

## Current Test

[testing complete]

## Tests

### 1. Settings Panel Opens
expected: Clicking the gear icon (⚙) in the topbar opens a dropdown panel. It contains opacity slider, outline-only toggle, colour-mode selector, type swatches (linked/independent), and visibility toggles. Clicking outside or pressing Escape closes it.
result: pass

### 2. Opacity Slider (VIS-01)
expected: Dragging the opacity slider updates annotation fill opacity in real time on both viewers without releasing the slider. At 0% fills vanish, at 100% fills are fully opaque.
result: pass

### 3. Outline Only (VIS-02)
expected: Toggling Outline Only ON removes all annotation fills — only the 2px stroke border remains. Toggling OFF restores fills at the current opacity level. Works on both viewers.
result: pass

### 4. Tag Colour Mode (VIS-03)
expected: Switching to "By tag" shows one colour swatch per vocabulary tag (e.g. burnishing, reworking, degradation). Changing a swatch recolours all annotations whose first tag matches that vocabulary entry. Untagged annotations use the fallback amber colour.
result: issue
reported: "yes, although there should be a category for those annotations that don't have any tags"
severity: minor

### 5. Linked / Independent Visibility (VIS-04)
expected: Toggle "Show linked" OFF → all linked annotations disappear from the overlay; independent remain. Toggle "Show independent" OFF → only linked annotations remain. Both toggles work independently and can be combined.
result: pass

### 6. Comparison Mode Third Toggle (VIS-05)
expected: In comparison mode (two states loaded), the Visibility section gains a third toggle "Show linked when partner is off-screen". Toggling it OFF hides linked annotations whose partner is NOT currently showing in either viewer. Exiting comparison mode removes the third toggle; the other two toggles keep their state.
result: pass

### 7. Settings Persistence (VIS-06)
expected: With non-default settings active (e.g. opacity 30%, tag mode, "Show linked" OFF), reload the page. Panel controls and the overlay reflect the saved state for the current series. Switching to a different series loads that series' own settings independently.
result: pass

### 8. Stroke Width Auto-Updates on Secondary Viewer
expected: In comparison mode, zoom in/out on one viewer. The secondary viewer (the one not receiving direct interaction) updates its annotation stroke widths immediately — no hover or click on that viewer required. Stroke width should stay visually constant regardless of zoom level on both viewers.
result: pass

### 9. Sidebar Linked Pairs Layout
expected: In comparison mode, linked annotation pairs appear as a single sidebar entry showing the shared title, a "Linked" badge, and tags (if any) — no separate state-name labels or split buttons. Clicking the entry pans both viewers to that annotation and opens the form.
result: pass

## Summary

total: 9
passed: 8
issues: 1
pending: 0
skipped: 0

## Gaps

- truth: "In tag colour mode, untagged annotations use a fallback colour but there is no visible swatch or label in the panel for the 'no tag' category — the researcher cannot see or change it"
  status: fixed
  reason: "User reported: yes, although there should be a category for those annotations that don't have any tags"
  severity: minor
  test: 4
  fix: "Added 'No tag' swatch at end of tag swatch row in _renderColorSwatchRow (vis-settings.js); reads/writes _styleParams.noTagFallbackColor — commit 067835b"
  artifacts: [frontend/src/vis-settings.js]

---
phase: 05-annotation-visual-settings
plan: "02"
subsystem: frontend/vis-settings-ui
tags: [vis-settings, panel-ui, dropdown, accessibility, okabe-ito, comparison-mode]
dependency_graph:
  requires:
    - "05-01 — vis-settings.js _styleParams + applyStyle + persistSettings infrastructure"
  provides:
    - "index.html #vis-settings-btn + #vis-settings-panel shell with three section anchors"
    - "vis-settings.css panel layout + slider/toggle/swatch/colormode class hooks"
    - "vis-settings.js full panel DOM construction + open/close + comparison-mode-aware visibility section"
    - "rebuildPanelForVocabulary() export for Plan 03 post-series-load tag swatch refresh"
  affects:
    - "Plan 05-03 (main.js calls initVisSettings() with opts; wires comparison-mode callbacks)"
tech_stack:
  added:
    - "frontend/src/styles/vis-settings.css — new stylesheet, all tokens from tokens.css, zero raw hex"
  patterns:
    - "Topbar disclosure button (aria-haspopup + aria-expanded) — Pattern 4"
    - "Outside-click + Escape panel close — T-05P2-05 mitigation"
    - "display:none / display:flex toggle (no slide transform) — dropdown drops in place"
    - "document.createElement only for DOM construction — no innerHTML with user content (T-05P2-01)"
    - "Comparison-mode-aware section rebuild via registerComparisonModeListener callback — Pattern 5"
    - "Okabe-Ito 8-colour auto-assign for tag vocabulary (idempotent gap-fill)"
    - "Write-on-every-change: every input handler calls persistSettings() — D-07"
key_files:
  created:
    - frontend/src/styles/vis-settings.css
  modified:
    - frontend/index.html
    - frontend/src/vis-settings.js
decisions:
  - "innerHTML = empty string used to clear section anchors before rebuild — safe (no user content); all content built via createElement (XSS hygiene, T-05P2-01)"
  - "Panel placed as sibling of #topbar inside #app (not inside #topbar) so absolute positioning does not inherit flex constraints"
  - "hidden attribute retained on panel until first button click — allows CSS display:flex override via .vis-open rule, while screen readers do not announce closed panel"
  - "Visibility section reads #app.comparison-mode directly at build time — no internal state flag needed since rebuild always runs fresh"
  - "Fallback vocabulary ['burnishing','reworking','degradation'] used when getVocabulary() returns empty — matches form.js fallback (05-CONTEXT.md canonically)"
metrics:
  duration: "~4 min"
  completed: "2026-05-21"
  tasks: 3
  files: 3
---

# Phase 5 Plan 02: Annotation Visual Settings — Settings Panel UI Summary

**One-liner:** Icon button + dropdown panel in topbar with opacity slider, outline toggle, colour-mode selector, type/tag swatches, and comparison-mode-aware visibility toggles; all wired to _styleParams with write-on-every-change persistence.

## What Was Built

### Task 1 — `frontend/index.html`

Added two changes:

1. **CSS link** — `<link rel="stylesheet" href="/src/styles/vis-settings.css">` inserted after `export.css` and before vendor Annotorious CSS (preserving tokens→layout→components→vendor order).

2. **Topbar button** — `#vis-settings-btn` (class `annot-tool-btn`, `aria-haspopup="true"`, `aria-expanded="false"`, `aria-controls="vis-settings-panel"`, gear glyph &#x2699;) inserted after `#reorder-btn` as the rightmost topbar control.

3. **Panel shell** — `#vis-settings-panel` as a sibling of `#topbar` (inside `#app`, before `#viewer-area`) with `role="dialog"`, `aria-label`, `hidden` attribute, and three empty section anchors: `#vis-settings-opacity-section`, `#vis-settings-color-section`, `#vis-settings-visibility-section`.

### Task 2 — `frontend/src/styles/vis-settings.css` (new)

Complete stylesheet with:

- `.vis-settings-panel` — `position: absolute; top: var(--topbar-height); right: var(--space-md); z-index: 100; display: none;` with box-shadow
- `.vis-settings-panel.is-open` — `display: flex; flex-direction: column;`
- `.vis-settings-panel[hidden].is-open` — override UA hidden default
- `#vis-settings-btn[aria-expanded="true"]` — mirrors `.annot-tool-btn[aria-pressed="true"]` active state
- `.vis-settings-section` + `.vis-settings-section + .vis-settings-section` — flex column with border-top divider between sections
- `.vis-settings-label` — 12px, `color-text-secondary`, weight 500 (matches export-scope-label)
- `.vis-settings-row` — flex row, `justify-content: space-between`
- `.vis-settings-slider` — `accent-color: var(--color-accent)`, height 4px
- `.vis-settings-toggle` — native checkbox with `accent-color`
- `.vis-settings-swatch` — 28x24px native `input[type="color"]`
- `.vis-settings-colormode` + `.vis-settings-colormode-btn` + `.is-active` — segmented control matching export-scope-btn pattern
- `.vis-settings-tag-swatch-row` + `.vis-settings-tag-swatch` + `.vis-settings-tag-swatch-label` — flex-wrap tag swatch grid

All colours use CSS tokens only. Zero raw hex codes.

### Task 3 — `frontend/src/vis-settings.js` (extended)

Replaced `initVisSettings` stub with full implementation; added module-private helpers and new export:

**`initVisSettings(opts)`** — resolves `#vis-settings-btn` and `#vis-settings-panel` from DOM; warns and returns if absent (sidebar popout graceful degrade); calls `_buildOpacitySection`, `_buildColorSection`, `_buildVisibilitySection` to populate sections; wires click toggle, outside-click close (T-05P2-05), and Escape close handlers; registers comparison-mode listener via `_opts.registerComparisonModeListener`.

**`_buildOpacitySection(anchor)`** — opacity range slider (0–100) with live `%` value display; outline-only checkbox. Both mutate `_styleParams` then call `applyStyle` + `persistSettings`.

**`_buildColorSection(anchor)`** — type/tag segmented selector; `_renderColorSwatchRow` container. Mode switch rebuilds swatch row, calls `applyStyle` + `persistSettings`.

**`_renderColorSwatchRow(container)`** — type mode renders linked/independent swatches; tag mode calls `_opts.getVocabulary()`, auto-assigns Okabe-Ito colours for gaps, renders per-tag swatches in `.vis-settings-tag-swatch-row`. Each swatch `input` event writes to `_styleParams`, calls `applyStyle` + `persistSettings`.

**`_buildVisibilitySection(anchor)`** — reads `#app.comparison-mode` CSS class; renders 2 toggles (single view) or 3 toggles (comparison mode adds `showLinkedPartnerOffScreen`). Each toggle change calls `applyVisibility()` + `persistSettings()`.

**`rebuildPanelForVocabulary()`** (new export) — called by Plan 03 after `loadSettingsForSeries` to refresh tag swatches; no-op in type mode.

## Verification Results

| Check | Result |
|-------|--------|
| `node --check frontend/src/vis-settings.js` | PASS |
| index.html contains button + panel + sections | PASS |
| vis-settings.css contains all required class hooks | PASS |
| `_styleParams.` references | 26 (>= 12) |
| `persistSettings()` calls | 8 (>= 4) |
| `applyStyle(...)` calls with getter pattern | 5 (>= 4) |
| Raw hex codes in vis-settings.css | 0 (<= 2) |
| innerHTML only = "" (no user content) | PASS |
| All Plan 01 exports preserved | 9/9 PASS |
| `rebuildPanelForVocabulary` exported | PASS |
| `registerComparisonModeListener` wired | PASS |
| `showLinkedPartnerOffScreen` in visibility section | PASS |

## Deviations from Plan

None — plan executed exactly as written.

## Known Stubs

- `initVisSettings()` is now fully wired but the button has no visible click effect until Plan 03 calls `initVisSettings()` from `main.js init()`. This is intentional per the plan boundary: "standalone the DOM nodes and event wiring exist but the panel button has no click effect until Plan 03 calls initVisSettings".
- `applyVisibility()` calls `_opts?.refreshLeft?.()` / `_opts?.refreshRight?.()` — these getters are not yet wired to the visibility-filtered `_refreshAnnotations` flow. Plan 03 closes the loop.

These stubs are intentional and documented.

## Threat Surface Scan

No new network endpoints, auth paths, file access patterns, or schema changes introduced. All new surface is:
- Client-side DOM (dropdown panel) — T-05P2-01 through T-05P2-05 mitigations applied as specified in plan threat register.
- No innerHTML with user-supplied content (T-05P2-01 mitigated).
- Outside-click handler guards with `.contains()` before closing (T-05P2-05 mitigated).

## Self-Check: PASSED

- `frontend/index.html` — FOUND (modified, commit `89eb5b0`)
- `frontend/src/styles/vis-settings.css` — FOUND (created, commit `bdd8fdd`)
- `frontend/src/vis-settings.js` — FOUND (extended, commit `50f2d32`)
- All three commits present in `git log --oneline`

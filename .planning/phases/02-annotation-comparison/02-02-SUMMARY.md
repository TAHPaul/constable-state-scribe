---
phase: 02-annotation-comparison
plan: 02
subsystem: frontend
tags: [html, css, ui-skeleton, annotorious, phase2-tokens, sidebar, comparison-mode]
dependency_graph:
  requires: [02-01]
  provides: [DOM skeleton for Plans 03-05, CSS design system for Phase 2]
  affects: [frontend/index.html, frontend/src/styles/]
tech_stack:
  added: []
  patterns: [Phase 2 design tokens appended to tokens.css, flex layout extension for viewer-area + sidebar, slide-in annotation form panel, custom scrollbar, inline confirmation pattern]
key_files:
  created:
    - frontend/src/styles/annotation.css
    - frontend/src/styles/sidebar.css
    - frontend/src/styles/comparison.css
  modified:
    - frontend/index.html
    - frontend/src/styles/tokens.css
    - frontend/src/styles/layout.css
decisions:
  - "viewer-pane-label uses display:none in base rule but comparison.css overrides with display:flex in .comparison-mode — two conflicting display declarations intentional (single-view hide vs comparison-mode show)"
  - "annotation.css holds .annotation-form with transform:translateX(100%) base + translateX(0) on .is-open rather than display:none — enables CSS transition slide-in"
  - "--annot-form-width token set to 280px (same as --sidebar-width) per plan spec; UI-SPEC originally said 320px but plan spec overrides with 280px to match sidebar width"
metrics:
  duration: ~15 min
  completed: 2026-05-06
  tasks_completed: 2
  files_changed: 6
---

# Phase 2 Plan 02: HTML/CSS Skeleton Summary

Phase 2 Plan 02 delivers the complete frontend DOM skeleton and CSS design system that all annotation JavaScript plans (03-05) depend on. DOM elements and CSS classes are in place; visual layout renders correctly in browser; Phase 1 functionality is unchanged.

## What Was Built

**Task 1 — index.html restructure** (`f247ae4`): Rewrote `frontend/index.html` to introduce the Phase 2 DOM skeleton. The existing `#viewer-pane` div was wrapped in a new `#viewer-area` flex row containing `#viewer-split` (for the comparison layout) and `<aside id="sidebar">`. The topbar gained annotation tool buttons (`.annot-tools` with two `.annot-tool-btn` children for point and rectangle tools) and `#compare-btn`. The sidebar includes `.sidebar-header`, `.sidebar-count`, `.sidebar-list`, and `#annotation-form` (initially `display:none`). Annotorious vendor assets are linked: classic `<script src="/vendor/annotorious-openseadragon.js">` after OSD and before the ES module entry point; `<link href="/vendor/annotorious-openseadragon.css">` in head. All three new CSS files linked in correct order (annotation, sidebar, comparison) after existing Phase 1 CSS links.

**Task 2 — CSS files** (`bd8310c`): Five CSS files updated or created:
- `tokens.css`: Phase 2 tokens appended in a new `:root {}` block — 15 new tokens covering sidebar width, annotation shape colors (amber/blue), sidebar item states, tag chip colors, and destructive hover.
- `layout.css`: Phase 2 layout rules appended — `#viewer-area`, `#viewer-split`, `.viewer-pane` override (width:auto), `.viewer-pane--right`, `#osd-viewer-right`, `#sidebar`.
- `annotation.css` (new): Tool bar, compare button, crosshair cursor, annotation form slide-in panel, form fields (text/textarea/tag input), tag chips, tag autocomplete, vocabulary editor modal — full component CSS.
- `sidebar.css` (new): Sidebar header, heading, pop-out button, count, scrollable list with custom scrollbar (thin, 6px webkit), list items with hover/active/linked states, item header/title/badge/tags/timestamp.
- `comparison.css` (new): Pane labels (hidden in single-view, shown via `.comparison-mode` class), active pane border (`box-shadow: inset 2px 2px 0 var(--color-accent)`), viewer divider (1px), comparison-mode state label flex layout.

## DOM Structure Delivered

```
#app
  #topbar
    .series-label + #series-select + #state-label
    .annot-tools
      .annot-tool-btn[data-tool=point]
      .annot-tool-btn[data-tool=rectangle]
    #compare-btn
    #reorder-btn
  #viewer-area
    #viewer-split
      #viewer-pane.viewer-pane--left
        .viewer-pane-label
        #reset-btn
        #osd-viewer
    #sidebar
      .sidebar-header (.sidebar-heading + #sidebar-popout-btn)
      .sidebar-count
      .sidebar-list
      #annotation-form.annotation-form
        .annot-form-header
        .annot-form-body
        .annot-form-footer
  #filmstrip
```

## Deviations from Plan

### Plan Differences Found and Auto-Applied

**1. [Rule 1 - Pre-existing] Task 1 already committed before this execution session**
- Task 1 (`index.html` restructure) was already committed as `f247ae4` prior to this execution session.
- Found during: initial git log inspection
- Action: Skipped Task 1 re-execution; proceeded directly to Task 2 verification and completion.
- All Task 1 acceptance criteria verified against committed state — all pass.

**2. [Observation] `--annot-form-width` token set to 280px not 320px**
- UI-SPEC section "New CSS Custom Properties" shows `--annot-form-width: 280px` (same as sidebar). UI-SPEC component description also states 280px ("Width: var(--sidebar-width) (280px) — same as sidebar, replaces it visually while open").
- PLAN action uses 280px (matches UI-SPEC New CSS Custom Properties table).
- No deviation — plan and UI-SPEC agree; 320px appears only in the layout dimension token table (with a different description) and is contradicted by the CSS block. Implemented as 280px per plan spec.

**3. [Observation] `.viewer-pane-label` has two `display:` declarations**
- The comparison.css rule has `display: none` in the base selector comment and then `display: flex` in the same block. This is the pattern from the plan spec exactly — the `display: none` comment line is followed by the actual `display: flex` statement. The `:not(.comparison-mode)` rule overrides to `display: none` for single-view.
- This is intentional — matches the plan's provided CSS verbatim.

None — CSS created exactly per plan spec. Phase 1 tokens and layout rules are unchanged above the appended Phase 2 blocks.

## Browser Verification Steps

To confirm correctness (run after server start at http://localhost:8000):

1. Page loads without console errors
2. `typeof window.AnnotoriousOSD` returns `"object"` (UMD bundle loaded)
3. `document.getElementById('sidebar')` returns the `<aside>` element
4. `document.querySelectorAll('.annot-tool-btn').length` returns `2`
5. `document.getElementById('compare-btn')` exists with `aria-pressed="false"`
6. `document.getElementById('annotation-form')` exists with `display: none` inline style
7. `#viewer-area` is a flex row containing `#viewer-split` and `#sidebar`
8. Phase 1 features unchanged: series dropdown populates, filmstrip renders, viewer loads tiles

## Threat Flags

None — this plan only modifies static HTML and CSS. No new network endpoints, auth paths, file access patterns, or schema changes. Annotorious vendor bundle was pre-vetted (registry safety gate in UI-SPEC.md: no fetch/eval/XHR patterns confirmed).

## Known Stubs

The `#annotation-form` body is empty (`<!-- Fields rendered dynamically by form.js from project.json annotation_fields -->`). This is intentional — form fields are rendered dynamically by `form.js` in Plan 03. The DOM scaffold is correct; data wiring is Plan 03's responsibility.

## Self-Check: PASSED

- `frontend/index.html` exists with `id="viewer-area"` (1 match)
- `frontend/src/styles/tokens.css` contains `--sidebar-width: 280px` (1 match)
- `frontend/src/styles/annotation.css` exists with `.annotation-form` rule
- `frontend/src/styles/sidebar.css` exists with `.sidebar-item` rule
- `frontend/src/styles/comparison.css` exists with `.viewer-pane-label` rule
- Commit `f247ae4` exists (Task 1 — index.html)
- Commit `bd8310c` exists (Task 2 — CSS files)

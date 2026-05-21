# Phase 5: Annotation Visual Settings — Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in 05-CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-05-21
**Phase:** 05-annotation-visual-settings
**Areas discussed:** Panel placement, Persistence, Colour-by-tag UX, Comparison mode visibility (VIS-05)

---

## Panel Placement

| Option | Description | Selected |
|--------|-------------|----------|
| Sidebar section | Collapsible 'Visual Settings' section in the right-side sidebar | |
| Topbar dropdown | Icon button in #topbar; dropdown panel below | ✓ |
| Floating panel / modal | Draggable or fixed overlay panel | |

**User's choice:** Topbar dropdown — icon button (⚙ or paint palette), consistent with Compare button style. Click outside or Escape to close.

| Sub-option | Description | Selected |
|------------|-------------|----------|
| Icon button + dropdown | Small icon button; dropdown positioned right side | ✓ |
| Labelled button + dropdown | Text button 'Style' or 'Appearance' | |
| You decide | Claude picks | |

**Controls selected:** All five (opacity slider, outline-only toggle, colour-per-tag, visibility + state filter).

**User clarification:** Controls fall into two groups:
- Shared across modes: opacity, outline-only, colour mode (annotation type or tag type)
- Mode-adaptive: visibility toggles differ between single view and comparison mode

---

## Visibility Toggles — Key Clarification

The user identified a critical distinction:

**Single view:** 2 categories — independent / linked  
**Comparison mode:** 3 categories — independent / linked (both partners on screen) / linked (partner not on screen)

**User's stated use case:** "It particularly needs to be possible to turn off the visibility of annotations that are linked to a state not in view at the moment. When comparing two states, the main use case is to compare those two alone."

| Option | Description | Selected |
|--------|-------------|----------|
| Collapse into linked toggle | One 'linked' checkbox covers all | |
| Always show, no separate toggle | Always shown when linked is on | |
| Separate toggle, clearly labelled | Three toggles in comparison mode | |
| Adapt: 2 in single, 3 in comparison | Third toggle only appears in comparison mode | ✓ |

**User's choice:** Adapt — the third "linked partner not on screen" toggle surfaces only in comparison mode, exactly when it's useful.

---

## Persistence

| Option | Description | Selected |
|--------|-------------|----------|
| localStorage | Client-side, instant, browser-specific | ✓ |
| project.json (server-side) | Travels with data directory, server round-trip | |

**User's choice:** localStorage. Resolves conflict between VIS-06 (localStorage) and Phase 4 research decision (project.json) — localStorage wins.

| Sub-option | Description | Selected |
|------------|-------------|----------|
| Per-project key `vis-settings:{series_id}` | Settings scoped per series | ✓ |
| Global key `vis-settings` | One set across all series | |

| Sub-option | Description | Selected |
|------------|-------------|----------|
| On every change | Immediate persistence, no Save button | ✓ |
| On panel close | Staged in memory, flushed on close | |

---

## Colour-by-Tag UX (VIS-03)

| Option | Description | Selected |
|--------|-------------|----------|
| Annotation type default (keep current) | Blue/amber as default; user can switch to tag mode | ✓ |
| Tag type default | Tag-based from first load | |
| User decides at first load | One-time setup step | |

**User clarification:** Two colour modes in the panel: "by annotation type" (default; linked and independent colours are adjustable, not hardcoded) and "by tag". User can switch modes in the panel.

**Multi-tag rule:**

| Option | Description | Selected |
|--------|-------------|----------|
| First tag wins | Annotation takes colour of first tag | ✓ |
| Last tag wins | Last tag determines colour | |
| Neutral for multi-tag | Falls back to neutral colour | |

**Colour assignment UX:**

| Option | Description | Selected |
|--------|-------------|----------|
| Swatch click → native colour picker | `<input type="color">` per tag | ✓ |
| Fixed palette chips | Row of preset colour chips per tag | |
| You decide | Claude picks | |

---

## VIS-05 (Filter to Current State)

| Option | Description | Selected |
|--------|-------------|----------|
| Already covered by third visibility toggle | VIS-05 = third comparison-mode toggle | ✓ |
| Adds "show all states" toggle in single view | Reveals cross-state annotations | |
| You decide | If already satisfied, mark done | |

**User's choice:** VIS-05 is fully covered by the "linked — partner not on screen" toggle (D-05 in CONTEXT.md). No additional control needed.

---

## Claude's Discretion

- Exact icon choice (⚙ vs paint palette) — user said "icon button", Claude picks
- Default tag colour palette (auto-assign from distinguishable set when new tags appear)
- Whether opacity slider scales strokeWidth or leaves it fixed
- Neutral fallback colour for untagged annotations in tag-colour mode (defaults to existing amber)

## Deferred Ideas

None — discussion stayed within phase scope.

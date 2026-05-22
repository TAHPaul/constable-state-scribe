# Phase 6: State and Series Notes — Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-05-22
**Phase:** 06-state-and-series-notes
**Areas discussed:** Notes panel placement, State vs series notes UI, META-01 field schema, Save trigger

---

## Notes panel placement

| Option | Description | Selected |
|--------|-------------|----------|
| Sidebar tab/section | Add Notes as a third section or tab in the existing sidebar (alongside Annotations + Export panels). Keeps topbar clean. | |
| Topbar button → dropdown panel | A notepad icon button opens a panel below the topbar, same pattern as vis-settings. Always one click away regardless of sidebar state. | ✓ |
| Filmstrip-level, per state | Right-click/hover filmstrip thumbnail → 'Open notes'. State notes attached to state item. Series notes would need separate home. | |

**User's choice:** Topbar button → dropdown panel

---

| Option | Description | Selected |
|--------|-------------|----------|
| Yes, auto-follows current state | Panel State tab reloads when researcher switches state in filmstrip. Header shows which state is active. | ✓ |
| No, researcher opens panel when needed | Panel shows whatever state was active when opened. Simpler but potentially confusing. | |

**User's choice:** Yes — auto-follows the current state

---

| Option | Description | Selected |
|--------|-------------|----------|
| After ⚙ vis-settings (rightmost) | Keeps left side for navigation, right side for tools/panels. Consistent grouping. | ✓ |
| Between Compare and Reorder States | Near comparison workflow. But Notes is a content panel, not an action button. | |

**User's choice:** After ⚙ vis-settings (rightmost)

---

## State vs series notes UI

| Option | Description | Selected |
|--------|-------------|----------|
| Tabs: 'State' \| 'Series' | Clean tab separation inside the panel. State tab for per-state content, Series tab for series-level note. | ✓ |
| Single scrollable panel with two sections | State notes at top, series notes below divider. Simpler but panel could get long. | |
| Two separate topbar buttons | One button per note type. Always explicit but adds 8th topbar item. | |

**User's choice:** Tabs at top of panel: 'State' | 'Series'

---

| Option | Description | Selected |
|--------|-------------|----------|
| Left state only — always the primary | State tab always shows left/primary state's notes in comparison mode. Consistent with annotation form. | ✓ |
| The last-active pane | Show notes for whichever pane was clicked last. More 'current' but adds tracking complexity. | |

**User's choice:** Left state only — always the primary

---

| Option | Description | Selected |
|--------|-------------|----------|
| Show current state name in State tab header | e.g. "State Notes — state-03". Unmistakable which state notes belong to. | ✓ |
| Just tab labels, no state name | Clean, less verbose. Researcher infers from filmstrip. | |

**User's choice:** Show current state name in the State tab header

---

## META-01 field schema

| Option | Description | Selected |
|--------|-------------|----------|
| Fixed, hardcoded in the app | 6 fields specific to Shirley/Lucas scholarship; simple implementation. | |
| Configurable from project.json (like annotation_fields) | `state_metadata_fields` array in project.json; supports `type: "text"\|"select"` with `options` array. | ✓ |

**User's choice:** Configurable from project.json

---

| Option | Description | Selected |
|--------|-------------|----------|
| Text only — all fields are `<input type="text">` | Simple. Most fields need nuance, dropdowns would double config surface. | |
| Text and select — fields can specify type and options array | Enables controlled vocab for paper type, watermark, edition. More config structure. | ✓ |

**User's choice:** Text and select — fields can specify a type and optional options array

---

| Option | Description | Selected |
|--------|-------------|----------|
| Pre-seeded defaults in project.json | Server seeds 6 standard fields when state_metadata_fields is absent. Researcher gets right fields without config editing. | ✓ |
| Empty by default — researcher adds manually | Consistent with general pattern but requires JSON editing before feature works. | |

**User's choice:** Pre-seeded defaults in project.json

---

## Save trigger

| Option | Description | Selected |
|--------|-------------|----------|
| Auto-save on blur | Each field saves when researcher leaves it. No Save button. Cannot discard a draft. | |
| Explicit Save button per tab | Save button at bottom of State tab and Series tab. Notes are scholarly content — deliberate-save matches annotation form model. | ✓ |
| Auto-save with debounce | Saves 1s after last keystroke. 'Saved'/'Saving…' status badge. Smooth but adds status UI. | |

**User's choice:** Explicit Save button per tab

---

| Option | Description | Selected |
|--------|-------------|----------|
| Discard silently | Switching states clears panel and loads new state notes. Unsaved changes lost. | |
| Warn before switching | Confirmation dialog: "Unsaved state notes. Discard and switch?" | ✓ |

**User's choice:** Warn before switching (confirmation dialog)

---

## Claude's Discretion

- Exact notepad icon character (Unicode glyph choice)
- Precise seeding trigger for `state_metadata_fields` defaults (first GET notes vs first PUT project-json)
- "Saved ✓" success feedback duration and styling on Save button

## Deferred Ideas

None — discussion stayed within phase scope.

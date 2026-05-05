# Phase 1: Foundation - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-05-05
**Phase:** 1-Foundation
**Areas discussed:** Series/state discovery, UI layout, State ordering persistence, Filmstrip thumbnails

---

## Series/State Discovery

| Option | Description | Selected |
|--------|-------------|----------|
| Filesystem convention | IMAGE_ROOT subdirs = series; numbered subdirs = states; auto-discovered | ✓ |
| Central manifest file | series.json declares all series and states explicitly | |
| Hybrid: auto-discover + override | Filesystem default + per-series metadata.json for overrides | |

**User's choice:** Filesystem convention

---

| Option | Description | Selected |
|--------|-------------|----------|
| series-name/ with .dzi files directly | States as .dzi files in the series directory | |
| series-name/ with numbered subdirs | Each state is its own numbered subdirectory | ✓ |
| User describes custom layout | Free-form description | |

**User's choice:** Numbered subdirectories (`01/`, `02/`, etc.)

---

| Option | Description | Selected |
|--------|-------------|----------|
| One .dzi + matching _files/ tile directory | Standard DeepZoom layout per state subdir | ✓ |
| Multiple .dzi per state subdir | Multiple channels/angles per state | |
| Not sure yet | Note as assumption | |

**User's choice:** One .dzi + _files/ per state subdirectory

---

| Option | Description | Selected |
|--------|-------------|----------|
| Directory name as display name | No config, curators name dirs meaningfully | |
| Per-series metadata.json for human names | Falls back to dir names if absent | |
| Directory names as default, editable in tool | Dir names as-is; UI editing added later | ✓ |

**User's choice:** Directory names as defaults, but editable within the tool
**Notes:** User wants curators to be able to edit titles and inventory numbers inside the tool. Flagged as scope creep for Phase 1 — deferred to Phase 2 (v2: State metadata fields). Phase 1 uses directory names; project.json stubs reserve the fields.

---

| Option | Description | Selected |
|--------|-------------|----------|
| Phase 1: IMAGE_ROOT in config only | No project file in Phase 1 | |
| Phase 1: introduce project.json structure | Reserve space but no editing UI | |
| Phase 1: folder picker UI + project.json | Full project-file foundation including UX entry point | ✓ |

**User's choice:** Full project.json foundation with folder picker in Phase 1

---

| Option | Description | Selected |
|--------|-------------|----------|
| Server-side path input (text field) | All browsers, simple | |
| File System Access API (showDirectoryPicker) | Chrome/Edge only, native OS folder dialog | ✓ |
| Server-side filesystem browser | All browsers, requires directory browser endpoint | |

**User's choice:** File System Access API — Chrome/Chromium target confirmed

---

| Option | Description | Selected |
|--------|-------------|----------|
| Path + state ordering only | Minimal; metadata stubs added in Phase 2 | |
| Path + ordering + empty metadata stubs | Reserve title/inv_nr fields now for forward compatibility | ✓ |

**User's choice:** Include empty metadata stubs (title, inv_nr) in Phase 1 project.json

---

## UI Layout

| Option | Description | Selected |
|--------|-------------|----------|
| Left sidebar + viewer + bottom filmstrip | Classic archive tool layout | |
| Top nav bar + left panel + viewer | App-style, state list serves as navigation | |
| Separate library screen + viewer screen | Grid thumbnail launch screen | |

**User's choice:** None of the above (free-form)
**Notes:** User clarified that the primary task is comparing two states side-by-side with linked zoom/pan. The comparison view with two synced panels is the main interface. Single-viewer in Phase 1 is the foundation.

---

| Option | Description | Selected |
|--------|-------------|----------|
| Phase 1 = one panel of future two-panel layout | Seamless Phase 2 expansion | ✓ |
| Phase 1 = standalone viewer, Phase 2 redesigns | More flexibility now, rework later | |

**User's choice:** Phase 1 is the left panel of the future two-panel layout

---

| Option | Description | Selected |
|--------|-------------|----------|
| Left sidebar (collapsible) above viewer panel | Persistent tree navigation | |
| Top bar for series switching + filmstrip for state nav | No sidebar; max viewer area | ✓ |
| Bottom drawer: filmstrip + state list toggle | Single bottom area | |

**User's choice:** Top bar + filmstrip
**Notes:** User emphasised maximum viewer area. Curators spend weeks on one series, switching between states frequently. Filmstrip at bottom is the primary navigation affordance.

---

| Option | Description | Selected |
|--------|-------------|----------|
| Confirmed layout (top bar + full-width viewer + filmstrip) | As described | ✓ |
| Adjust something | Free-form | |

**User's choice:** Layout confirmed

---

## State Ordering Persistence

| Option | Description | Selected |
|--------|-------------|----------|
| Delivered numbered and correct | No curation needed | |
| Delivered numbered, but order may need curation | Scholarly sequence may differ from delivery | ✓ |
| Order entirely unknown on delivery | Full sequencing task | |

**User's choice:** Delivered numbered, but order may need scholarly curation

---

| Option | Description | Selected |
|--------|-------------|----------|
| Auto-save on every drag | Persists immediately, no save button | ✓ |
| Save button to confirm | Explicit save required | |

**User's choice:** Auto-save on every drag

---

| Option | Description | Selected |
|--------|-------------|----------|
| project.json at IMAGE_ROOT root | Per-series ordering arrays in single file | ✓ |
| Per-series order.json in each series folder | More isolated but two files to manage | |

**User's choice:** project.json at IMAGE_ROOT root (confirmed from earlier discussion)

---

| Option | Description | Selected |
|--------|-------------|----------|
| Filmstrip is directly draggable | Reorder interface = navigation interface | |
| Separate reorder mode / panel | Dedicated sortable list, separate from filmstrip | ✓ |

**User's choice:** Separate reorder mode as a sortable list of inventory numbers
**Notes:** Mezzotint states look nearly identical at small thumbnail scale — curators sort by inventory number, not visual thumbnail. Phase 1 shows directory names as placeholders; Phase 2 replaces with inventory numbers.

---

| Option | Description | Selected |
|--------|-------------|----------|
| Edit button / icon in top bar or filmstrip | Opens reorder mode panel | ✓ |
| Right-click context menu on a state | Context menu option | |
| Always-visible list alongside filmstrip | No mode switch | |

**User's choice:** Edit/Reorder button in top bar or filmstrip area

---

## Filmstrip Thumbnails

| Option | Description | Selected |
|--------|-------------|----------|
| Pull from lowest tile level in .dzi pyramid | No pre-generation; always in sync | ✓ |
| Pre-generated thumbnail sidecar images | Faster after first generation, requires generation step | |
| FastAPI thumbnail endpoint (on-demand crop) | More flexible, heavier | |

**User's choice:** Lowest tile level from existing .dzi pyramid

---

| Option | Description | Selected |
|--------|-------------|----------|
| Thumbnail only | No label | |
| Thumbnail + state number label below | Minimal identifier | |
| Thumbnail + number + active highlight | Label + visual position indicator | ✓ |

**User's choice:** Thumbnail + number label + active-state highlight

---

| Option | Description | Selected |
|--------|-------------|----------|
| Horizontally scrollable, all states | Single scrollable row, 20–25 states | ✓ |
| Paginated with prev/next arrows | N tiles at a time | |

**User's choice:** Horizontally scrollable, all states visible

---

## Claude's Discretion

- Coordinate validation mechanism — a debug overlay or browser console test confirming image-pixel round-trip after resize. Exact implementation left to Claude.
- FastAPI thumbnail endpoint implementation details — how the lowest tile level is read and served.

## Deferred Ideas

- **Editable series/state display names (title, inventory number) within the tool** — Phase 2, v2 requirement. project.json stubs reserve the fields.
- **Filmstrip drag-and-drop reordering** — rejected in favour of text-list reorder mode due to visual similarity of mezzotint states at small scale.

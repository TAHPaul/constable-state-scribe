# Phase 2: Annotation and Comparison - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-05-06
**Phase:** 2-Annotation and Comparison
**Areas discussed:** Annotorious integration, Comparison mode layout, Annotation sidebar, Linked vs. independent UX, Annotation metadata fields

---

## Pre-selection note

Before area selection, the researcher volunteered: "Annotation can just be point + square selection, freehand can be dropped as it won't be used for now." This immediately resolved the biggest Annotorious risk (freehand plugin / SVG fallback) and narrowed scope.

---

## Annotorious Integration

| Option | Description | Selected |
|--------|-------------|----------|
| Our own JSON structure | Use Annotorious only for drawing interaction; store custom JSON | ✓ |
| W3C Web Annotation format | Store exactly what Annotorious produces; IIIF-compatible | |

**User's choice:** Our own structure
**Notes:** Annotorious is the drawing layer only — events intercepted, coordinates extracted, stored in project-specific format.

---

| Option | Description | Selected |
|--------|-------------|----------|
| Hardcoded in frontend | Fixed tag vocabulary in JS | |
| Stored in project.json | Curator-editable vocabulary per project | ✓ |

**User's choice:** Stored in project.json
**Notes:** Per-project vocabulary makes sense for different Constable/Lucas series having different change-type terms.

---

| Option | Description | Selected |
|--------|-------------|----------|
| Inline custom tags only | New tags typed in annotation form auto-save to project.json | |
| Vocabulary editor screen | Separate modal for managing the full tag list | ✓ |

**User's choice:** Vocabulary editor screen
**Notes:** Curators want to set up and manage terms deliberately, not just accumulate them ad hoc.

---

| Option | Description | Selected |
|--------|-------------|----------|
| Session-only undo | In-memory stack, cleared on reload | ✓ |
| Persistent across reloads | Disk-snapshotted undo history | |

**User's choice:** Session-only undo

---

## Comparison Mode Layout

| Option | Description | Selected |
|--------|-------------|----------|
| Fixed 50/50 split | Two equal-width panes, filmstrip shared | ✓ |
| Adjustable split handle | Draggable divider | |

**User's choice:** Fixed 50/50 split

---

| Option | Description | Selected |
|--------|-------------|----------|
| Click → left; Ctrl+click → right | Filmstrip controls both panels | ✓ |
| Two dropdowns in top bar | Explicit panel selectors | |
| Modal picker on entry | Pick second state on entering comparison | |

**User's choice:** Click → left; Ctrl+click → right

---

| Option | Description | Selected |
|--------|-------------|----------|
| Toggle button; filmstrip stays | Filmstrip visible in comparison mode | ✓ |
| Toggle button; filmstrip hides | Filmstrip hidden, state switching via dropdowns | |

**User's choice:** Toggle button, filmstrip stays

---

| Option | Description | Selected |
|--------|-------------|----------|
| One shared sidebar | Single sidebar shows active-panel annotations | ✓ |
| Two sidebars | One per viewer panel | |
| No sidebar in comparison | Sidebar only in single-view | |

**User's choice:** One shared sidebar (active-panel context)

---

## Annotation Sidebar

| Option | Description | Selected |
|--------|-------------|----------|
| Always visible, right panel | Persistent sidebar | (see notes) |
| Toggleable sidebar | Hidden by default, button to show | |

**User's choice:** Always visible with pop-out option
**Notes:** Researcher specified: always visible, but with a "detach / pop out" button so the annotation list can be moved to a second monitor. Main screen then shows the full-width tile viewer. This is a real dual-monitor workflow the team uses.

---

| Option | Description | Selected |
|--------|-------------|----------|
| Pan viewer to annotation | Click in sidebar → viewport pans to annotation | ✓ |
| Highlight only | No pan, just visual highlight | |

**User's choice:** Pan viewer to annotation location

---

| Option | Description | Selected |
|--------|-------------|----------|
| "Pop out" button — new window | Opens annotation list in separate browser window | ✓ |
| Drag-out docking panel | Float and drag sidebar anywhere | |
| Defer to later phase | Ship always-visible only now | |

**User's choice:** Pop-out button → new browser window; sync via BroadcastChannel API

---

## Linked vs. Independent UX

| Option | Description | Selected |
|--------|-------------|----------|
| Implicit from context | Comparison mode = linked by default; single view = independent | ✓ |
| Explicit toggle at placement | Choose type every time | |

**User's choice:** Implicit from context
**Notes:** After placing a linked annotation in comparison view, the curator can select it and toggle to independent. Breaking the link removes the annotation from the other state entirely (no copy kept).

---

| Option | Description | Selected |
|--------|-------------|----------|
| Mirror automatically | Shape appears on both panels simultaneously | ✓ |
| Place on each side separately | Curator draws region independently per state | |

**User's choice:** Mirror automatically using synced viewport coordinates

---

| Option | Description | Selected |
|--------|-------------|----------|
| Disappears from other state | Breaking link deletes from other state | ✓ |
| Both states keep a copy | Breaking link creates two independent records | |

**User's choice:** Disappears from other state

---

## Annotation Metadata Fields

**Researcher-initiated clarification:** "Each annotation should have metadata fields that are editable too. So when placing an annotation, the user can input the type, any notes (fields might be added/adjusted at a later point by me)."

| Field | Selected |
|-------|----------|
| Change type tags | ✓ |
| Text note | ✓ |
| Annotation title / short label | ✓ |
| Certainty / confidence | — deferred |

---

| Option | Description | Selected |
|--------|-------------|----------|
| Defined in project.json | `annotation_fields` array; extend without code changes | ✓ |
| Hardcoded in frontend | Fixed in code | |
| Vocabulary editor manages fields | Dual-purpose editor | |

**User's choice:** project.json `annotation_fields` array — fully extensible without code changes.

---

## Claude's Discretion

- Annotation JSON schema field names (id, type, state_id, series_id, coords, linked_annotation_id, fields, created, modified) — researcher confirmed our own structure; exact keys are an implementation detail.
- BroadcastChannel channel name — "annotations-update" chosen as a clean convention.
- Default vocabulary initialization values ("burnishing", "reworking", "degradation") — researcher confirmed these are representative; exact defaults are implementation detail.

## Deferred Ideas

- **ANNOT-03 freehand** — explicitly dropped; not needed for current practice.
- **Certainty/confidence field** — researcher didn't select it; easy to add later via `annotation_fields`.
- **Drag-out docking** — rejected in favor of simpler pop-out window.

# Constable State Scribe

## What This Is

An internal research tool for the Fitzwilliam Museum that enables curators to annotate, sequence, and compare ultra-high-resolution mezzotint print images delivered as DeepZoom image pyramids (HIROX scans). The primary research focus is documenting the iterative collaborative process between John Constable and David Lucas across 20–25 states of mezzotint prints. The tool manages multiple print series, each with its own ordered state sequence, and produces permanent software-independent export records of the annotation work.

## Core Value

Researchers can annotate differences between states at full HIROX resolution and export a permanent, software-independent record of their findings — without any tool handling the image scale.

## Requirements

### Validated

- [x] DeepZoom viewer that handles full HIROX resolution smoothly (.dzi format via OpenSeadragon) — *Validated in Phase 1: Foundation (2026-05-06)*
- [x] Browse and manage multiple print series, each with an ordered sequence of states — *Validated in Phase 1: Foundation (2026-05-06)*
- [x] State sequence management: pre-ordered states display correctly; unordered states can be sequenced via drag-and-drop — *Validated in Phase 1: Foundation (2026-05-06)*

### Validated
- [x] Annotate specific image regions (rectangle tool; IA-prefix independent, LA-prefix linked) — *Validated in Phase 2: Annotation and Comparison (2026-05-07)*
- [x] Linked annotations: same image-space region annotated on two states simultaneously via comparison mode — *Validated in Phase 2: Annotation and Comparison (2026-05-07)*
- [x] Independent (state-specific) annotations for marks existing on only one state — *Validated in Phase 2: Annotation and Comparison (2026-05-07)*
- [x] Attach text notes and change-type tags (predefined vocabulary + custom) to annotations — *Validated in Phase 2: Annotation and Comparison (2026-05-07)*
- [x] Side-by-side comparison with synced zoom/pan; linked pairs; comparison sidebar (three sections); pop-out sidebar — *Validated in Phase 2: Annotation and Comparison (2026-05-07)*
- [x] Annotations persist across sessions (JSON files alongside image pyramids, atomic writes) — *Validated in Phase 2: Annotation and Comparison (2026-05-07)*

### Active
- [ ] Export full annotation report as PDF (thumbnails + annotations grouped by change type or state)
- [ ] Export annotations as CSV/Excel (annotation metadata: text, type, state, date, coordinates)

### Out of Scope

- User authentication / accounts — 1–3 researchers, no auth needed
- Remote/cloud hosting — local machine only
- Real-time collaboration — single-user session model
- Butterfly viewer overlay mode — referenced for future; not v1
- Opacity blend comparison — future enhancement after core comparison works

## Context

- Images are ultra-high-resolution HIROX microscopy scans delivered as DeepZoom image pyramids (.dzi format with associated tile directories)
- Files live on the researcher's local filesystem (no network required at runtime)
- 1–3 Fitzwilliam curators/researchers are the only users — no auth or multi-user conflict handling needed
- The butterfly_viewer project (https://github.com/olive-groves/butterfly_viewer) is an existing OpenSeadragon-based tool worth referencing for future comparison mode work
- The Constable/Lucas collaboration involves 20–25 iterative states per print series; multiple print series will be managed
- Existing tools fail because they cannot handle the image resolution — this is the primary technical constraint the tool must solve
- The export must function as a permanent archival record, independent of this software continuing to exist

## Constraints

- **Resolution**: Must handle HIROX DeepZoom pyramids without degradation — standard image viewers are insufficient; tile-based rendering is required
- **Deployment**: Browser-based local app (local server + browser); no external dependencies at runtime
- **Data portability**: Annotation data stored as JSON files on disk alongside image pyramids — inspectable, backupable, not locked to a database
- **Export permanence**: PDF and CSV/Excel exports must be fully self-contained and readable without this software

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Browser-based local app over native desktop | Faster to build, easier to update, OpenSeadragon is browser-native | — Pending |
| JSON files for annotation storage | Simple, portable, alongside image pyramids, no database setup | — Pending |
| OpenSeadragon for DeepZoom rendering | Industry standard for DeepZoom; handles tile-based rendering; existing ecosystem | — Pending |
| Synced viewport for linked annotations | Researchers place annotations in comparison view — same position links naturally | — Pending |

---
*Last updated: 2026-05-08 — Phase 2 Annotation and Comparison complete*

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

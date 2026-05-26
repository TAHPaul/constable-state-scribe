# Constable State Scribe

## What This Is

An internal research tool for the Fitzwilliam Museum that enables curators to annotate, sequence, and compare ultra-high-resolution mezzotint print images delivered as DeepZoom image pyramids (HIROX scans). The primary research focus is documenting the iterative collaborative process between John Constable and David Lucas across 20–25 states of mezzotint prints. The tool manages multiple print series, each with its own ordered state sequence, and produces permanent software-independent export records of the annotation work.

## Current Milestone: v2.0 Scholarly Refinement

**Goal:** Tighten the annotation workflow and make the export a durable scholarly record, based on beta-tester feedback.

**Target features:**
- Bug fix: linked annotation ID numbering (no repeats, correct auto-increment across a series)
- Linked annotation resize reliability + visual feedback while the partner box updates
- Annotation Settings panel: opacity, colour picker, colour groups (by change type / linked vs independent), visibility toggles, outline-only mode, filter to current states
- State and series notes: structured fields (paper, condition, inking, Shirley catalogue ref) + free-text area; per state and per series; included in export
- State reordering + adding prints to existing series: verify behaviour is correct, fix if broken, document
- Export restructure: per-annotation crops (two per linked pair, one per independent), quality/resolution setting, clean folder hierarchy (/csv, /metadata, /crops, README)
- DeepZoom loading performance: investigate OSD settings for slow network drives
- Documentation update across all new features

## Core Value

Researchers can annotate differences between states at full HIROX resolution and export a permanent, software-independent record of their findings — without any tool handling the image scale.

## Current State (v2.0 complete — all 5 phases verified 2026-05-26)

v1 is complete. All three phases are delivered and verified by researcher UAT:

- **Viewer:** FastAPI tile server + OSD 6.0.2; HIROX .dzi pyramids over HTTP; series/state browser; filmstrip with lazy thumbnails; drag-and-drop state reordering; viewport save/restore on state switch
- **Annotations:** Rectangle tool via Annotorious 3.x; IA/LA auto-numbering; text notes + change-type tags (predefined + custom); edit/delete; atomic JSON persistence
- **Comparison:** 50/50 split viewer; rAF-throttled synced zoom/pan with flag-guard; linked annotations (same image region on two states); independent (single-state) annotations; three-section comparison sidebar; pop-out sidebar via BroadcastChannel
- **Export:** CSV (D-06 column order, linked pair merge); ZIP archive with DZI tile-stitched JPEG thumbnails + README; scope toggle (series / state); archivally safe (ZIP-slip sanitised)

See [v1 archive](.planning/milestones/v1-ROADMAP.md) for full phase details, decisions, and tech debt carried forward.

## Requirements

### Shipped (v1)

- [x] DeepZoom viewer that handles full HIROX resolution smoothly (.dzi format via OpenSeadragon) — *Validated Phase 1 (2026-05-06)*
- [x] Browse and manage multiple print series, each with an ordered sequence of states — *Validated Phase 1 (2026-05-06)*
- [x] State sequence management: drag-and-drop reordering with auto-save and in-place filmstrip refresh — *Validated Phase 1 (2026-05-06)*
- [x] Annotate specific image regions (rectangle tool; IA-prefix independent, LA-prefix linked) — *Validated Phase 2 (2026-05-07)*
- [x] Linked annotations: same image-space region annotated on two states simultaneously via comparison mode — *Validated Phase 2 (2026-05-07)*
- [x] Independent (state-specific) annotations for marks existing on only one state — *Validated Phase 2 (2026-05-07)*
- [x] Attach text notes and change-type tags (predefined vocabulary + custom) to annotations — *Validated Phase 2 (2026-05-07)*
- [x] Side-by-side comparison with synced zoom/pan; pop-out sidebar — *Validated Phase 2 (2026-05-07)*
- [x] Annotations persist across sessions (JSON files alongside image pyramids, atomic writes) — *Validated Phase 2 (2026-05-07)*
- [x] Export annotations as CSV (D-06 column order, linked pair merge) — *Validated Phase 3 (2026-05-11)*
- [x] Export ZIP archive (DZI tile-stitched thumbnails + CSV + README; archivally safe) — *Validated Phase 3 (2026-05-11)*

### Active (v2 candidates)

- [ ] PDF annotation report (thumbnails + annotations grouped by change type or state) — deferred from v1 per D-08/D-12
- [ ] State metadata fields (date, title, provenance per state)
- [ ] Image registration integration (applied mathematics department parallel project — architecture seam reserved)

### Out of Scope

- User authentication / accounts — 1–3 researchers, no auth needed
- Remote/cloud hosting — local machine only
- Real-time collaboration — single-user session model
- Butterfly viewer overlay mode — future; not planned
- Automated change detection (AI/ML) — scholarly value is human interpretation

## Context

- Images are ultra-high-resolution HIROX microscopy scans delivered as DeepZoom image pyramids (.dzi format with associated tile directories)
- Files live on the researcher's local filesystem (no network required at runtime)
- 1–3 Fitzwilliam curators/researchers are the only users — no auth or multi-user conflict handling needed
- The Constable/Lucas collaboration involves 20–25 iterative states per print series; multiple print series will be managed
- Existing tools fail because they cannot handle the image resolution — tile-based rendering (OSD) is the solution
- The export must function as a permanent archival record, independent of this software continuing to exist

## Constraints

- **Resolution**: Must handle HIROX DeepZoom pyramids without degradation — tile-based rendering required
- **Deployment**: Browser-based local app (local server + browser); no external dependencies at runtime
- **Data portability**: Annotation data stored as JSON files on disk alongside image pyramids — inspectable, backupable, not locked to a database
- **Export permanence**: CSV and ZIP exports must be fully self-contained and readable without this software
- **Coordinate space**: Always store annotation coordinates in image pixel space — never screen/viewport space
- **Registration seam**: Do not build image registration; leave a clean integration hook for future collaboration with applied mathematics department

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Browser-based local app over native desktop | Faster to build, easier to update, OpenSeadragon is browser-native | Validated |
| JSON files for annotation storage | Simple, portable, alongside image pyramids, no database setup | Validated |
| OpenSeadragon 6.0.2 for DeepZoom rendering | Industry standard; handles tile-based rendering; existing ecosystem | Validated |
| Annotorious 3.x (OSD plugin) for rectangles | Geometry already in image pixel space; no coordinate conversion needed | Validated |
| Vanilla JS ES Modules, no build step | Research tool; minimal dependency surface; fast iteration | Validated |
| Atomic JSON writes (os.replace) | No truncate-and-write; safe against process interruption | Validated |
| Image pixel space for coordinate storage | Coordinates survive viewport/window resize and OSD version changes | Validated |
| Synced viewport (flag-guard pattern) for comparison | Prevents infinite sync loops between two OSD viewers | Validated |
| ZIP archive replaces PDF for v1 export | PDF rendering complexity (pdfmake integration) deferred; ZIP with DZI tile-stitched thumbnails satisfies archival mission | Validated (researcher-approved) |
| Point annotation removed from UI | Researcher UAT: confusing UX; data model preserved for existing records | Validated (researcher-confirmed) |
| Undo/redo removed | Researcher explicit request; individual deletion satisfies "undo mistakes" goal | Validated (researcher-waived) |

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

---

*v1 shipped: 2026-05-11*
*v2.0 started: 2026-05-21*
*Phase 7 complete: 2026-05-23 — export restructure verified (10/10 must-haves). EXPORT-03 through EXPORT-09 validated.*
*Phase 8 complete: 2026-05-26 — VER-01/02/03 verified. State reorder and series-add stability confirmed by code trace. USER_GUIDE.md restructured with ToC, all 11 sections, full v2 feature coverage. v2.0 milestone complete.*

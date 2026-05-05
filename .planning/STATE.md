# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-05-05)

**Core value:** Researchers can annotate differences between states at full HIROX resolution and export a permanent, software-independent record of their findings — without any tool handling the image scale.
**Current focus:** Phase 1 — Foundation

## Current Position

Phase: 1 of 3 (Foundation)
Plan: 0 of TBD in current phase
Status: Ready to plan
Last activity: 2026-05-05 — Roadmap created; 3 phases defined, all 21 v1 requirements mapped

Progress: [░░░░░░░░░░] 0%

## Performance Metrics

**Velocity:**
- Total plans completed: 0
- Average duration: —
- Total execution time: —

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| - | - | - | - |

**Recent Trend:**
- Last 5 plans: —
- Trend: —

*Updated after each plan completion*

## Accumulated Context

### Decisions

Decisions are logged in PROJECT.md Key Decisions table.
Recent decisions affecting current work:

- Roadmap: 3 coarse phases — Foundation / Annotation and Comparison / Export
- Architecture: "Dumb tile server, smart browser" — FastAPI StaticFiles + OSD + Annotorious + pdfmake
- Coordinates: Image pixel space at capture time; reproject to screen at display time (must be validated in Phase 1 before any annotation work)
- JSON persistence: One annotations.json per series directory; atomic writes via os.replace() from first write
- Registration seam: Image registration integration (applied mathematics department, parallel project) must not be built in any phase; architecture must leave a clean hook for future integration

### Pending Todos

None yet.

### Blockers/Concerns

- Phase 1 must verify image-space coordinate round-trip before Phase 2 begins (critical pitfall: wrong coordinate space)
- Phase 2 must validate Annotorious freehand plugin simplification tolerance against a real HIROX image before committing (fallback: custom SVG overlay)
- Phase 3 must validate pdfmake thumbnail embedding with a minimal test before building full report (medium-confidence component)
- IMAGE_ROOT must be configurable via config.toml or environment variable; validate it exists and fail fast — never hardcode

## Deferred Items

Items acknowledged and carried forward:

| Category | Item | Status | Deferred At |
|----------|------|--------|-------------|
| Scope | Image registration integration | Future milestone — seam reserved | Roadmap |
| Scope | Opacity blend / butterfly overlay comparison | Requires registration; deferred post-v1 | Requirements |
| v2 | Multiple PDF grouping options | v1 ships one grouping | Requirements |
| v2 | State metadata fields (date, title, provenance) | After core validation | Requirements |
| v2 | Annotator attribution / keyboard shortcut panel | Not needed for solo use | Requirements |

## Session Continuity

Last session: 2026-05-05
Stopped at: Phase 1 context gathered — all four gray areas discussed; 01-CONTEXT.md written; ready for Phase 1 planning
Resume file: .planning/phases/01-foundation/01-CONTEXT.md

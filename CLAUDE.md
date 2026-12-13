# Constable State Scribe

Internal research tool for the Fitzwilliam Museum — annotation and comparison of ultra-high-resolution mezzotint print images (HIROX DeepZoom pyramids). Documents the iterative collaborative process between John Constable and David Lucas across 20–25 states per print series.

Map position: tool repo, and public: no data, no collection images and nothing about a client or an unpublished object goes into it. Where things go on Paul's machines is decided by his user-wide map (`~/.claude/CLAUDE.md`), rules 3, 4 and 6; the images this tool shows stay on the research store.

## Project Context

- **Planning docs:** `.planning/PROJECT.md` (project context), `.planning/ROADMAP.md` (phase structure), `.planning/REQUIREMENTS.md` (21 v1 requirements)
- **Research:** `.planning/research/SUMMARY.md` (domain research summary)
- **State:** `.planning/STATE.md` (current progress)

## Stack

- **Backend:** Python 3.11+ + FastAPI + Uvicorn — serves tiles and annotation JSON
- **Frontend:** Vanilla JS ES Modules — no build step for v1
- **Tile rendering:** OpenSeadragon 6.x (vendored 6.0.2) — DeepZoom (.dzi) tile streaming
- **Annotation overlay:** Annotorious 3.x (OpenSeadragon plugin)
- **PDF export:** pdfmake (client-side browser)
- **Data:** JSON files on disk (one `annotations.json` per series), atomic writes via `os.replace()`

## Critical Constraints

1. **Coordinate space:** Always store annotation coordinates in **image pixel space**, not screen/viewport space. Use `viewer.viewport.viewerElementToImageCoordinates()` at capture, `imageToViewerElementCoordinates()` at display.
2. **Tile serving:** Browsers cannot load `.dzi` tiles from `file://` — the FastAPI server must serve all tiles over HTTP via `StaticFiles` mount. Never hardcode `IMAGE_ROOT`.
3. **Atomic JSON writes:** Always write `annotations.json.tmp` then `os.replace(tmp, target)` — never truncate-and-write directly.
4. **Viewport sync (comparison mode):** Use the flag-guard pattern to prevent infinite sync loops between two OSD viewers.
5. **Registration seam:** Leave a clean integration hook for a future image registration algorithm (applied mathematics dept collaboration). Do not build registration in any phase.

## GSD Workflow

This project uses the GSD (Get Shit Done) workflow for planning and execution.

**Current phase:** Not started — run `/gsd-discuss-phase 1` or `/gsd-plan-phase 1` to begin.

**Workflow commands:**
- `/gsd-plan-phase 1` — create a detailed plan for Phase 1
- `/gsd-discuss-phase 1` — gather context before planning Phase 1
- `/gsd-execute-phase 1` — execute the phase plan
- `/gsd-progress` — check current status

**Settings:** Mode: YOLO | Granularity: Coarse | Execution: Sequential | Research: Yes | Plan Check: Yes | Verifier: Yes

**IMPORTANT — Planning workflow:**
- Read `.planning/STATE.md` before every session to understand current position
- Read the current phase section in `.planning/ROADMAP.md` before planning or executing
- Commit planning docs atomically at each stage
- Every v1 requirement must map to a phase (see `.planning/REQUIREMENTS.md` traceability table)

## Build Order (enforced by architecture)

Phase 1 before Phase 2 before Phase 3. Within phases:
1. FastAPI server + StaticFiles tile serving — must work before any OSD code
2. Single OSD viewer + coordinate transform validation — must work before annotation overlay
3. Annotation CRUD + JSON persistence — must work before comparison mode
4. Viewport sync (flag-guard) — must work before linked annotation placement
5. Export — last; read-only over completed annotation data

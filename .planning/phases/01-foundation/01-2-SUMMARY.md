---
phase: 01-foundation
plan: 2
subsystem: api
tags: [fastapi, pydantic, python, rest-api, deepzoom, dzi, atomic-write]

# Dependency graph
requires:
  - phase: 01-foundation plan 1
    provides: FastAPI app with lifespan, CORS, StaticFiles mounts, config.py with get_settings()
provides:
  - GET /api/series — lists series directories from IMAGE_ROOT
  - GET /api/series/{id}/states — ordered state list with dzi_url, project.json ordering with filesystem fallback
  - GET /api/thumbnail/{series_id}/{state_id} — JPEG/PNG tile at computed thumb_level (not level 0)
  - GET /api/project-json — returns project.json content or {} if absent
  - PUT /api/project-json — atomically writes project.json via os.replace()
  - safe_path() traversal guard for all path-param handlers
  - Pydantic models SeriesInfo, StateInfo, ProjectJson
affects:
  - Phase 1 Plan 3 (OSD viewer frontend) — consumes /api/series, /api/series/{id}/states, /api/thumbnail
  - Phase 1 Plan 4 (filmstrip + reorder) — consumes PUT /api/project-json
  - Phase 2 annotation routes — safe_path pattern and project.json schema established here

# Tech tracking
tech-stack:
  added: [xml.etree.ElementTree (stdlib DZI parsing), math.ceil/log2 (thumbnail level formula), os.replace (atomic write)]
  patterns:
    - safe_path(root, *parts) path traversal guard using pathlib.resolve() prefix check
    - Atomic JSON write via .write_text() to .tmp then os.replace(tmp, target)
    - DZI thumbnail level formula: max_level - ceil(log2(max(w,h)/tile_size))
    - APIRouter with prefix="/api" registered before app.mount() calls
    - DZI namespace-aware parsing with namespace-less fallback

key-files:
  created:
    - server/models.py
    - server/routes/__init__.py
    - server/routes/series.py
    - server/routes/project.py
  modified:
    - server/main.py

key-decisions:
  - "safe_path() raises HTTP 400 (not 404) for traversal attempts to avoid leaking path existence"
  - "Thumbnail fallback tries thumb_level+1 (not level 0) to avoid returning a 1x1 pixel tile"
  - "Both routers use prefix=/api; registered before both StaticFiles mounts in main.py"
  - "project.json read uses encoding=utf-8 explicitly; write uses encoding=utf-8 for portability"
  - "list_series skips dotfiles (names starting with .) to avoid .DS_Store and hidden dirs"

patterns-established:
  - "Pattern: safe_path(root, *parts) — resolves and asserts target starts with root.resolve()"
  - "Pattern: atomic write — target.with_suffix(.tmp) → write_text → os.replace(tmp, target)"
  - "Pattern: DZI thumb_level = max(0, max_level - ceil(log2(max_dim / tile_size)))"
  - "Pattern: include_router before app.mount — enforced in main.py ordering"

requirements-completed: [VIEWER-02, VIEWER-03, VIEWER-04]

# Metrics
duration: 15min
completed: 2026-05-06
---

# Phase 1 Plan 2: API Routes — Series, Thumbnail, Project JSON Summary

**Five FastAPI REST endpoints with DZI-aware thumbnail serving, project.json atomic writes, and safe_path() traversal guard on all path parameters**

## Performance

- **Duration:** ~15 min
- **Started:** 2026-05-06T00:00:00Z
- **Completed:** 2026-05-06T00:15:00Z
- **Tasks:** 2
- **Files modified:** 5

## Accomplishments
- All five API endpoints implemented and importable: GET /api/series, GET /api/series/{id}/states, GET /api/thumbnail/{series_id}/{state_id}, GET /api/project-json, PUT /api/project-json
- safe_path() traversal guard applied to every handler that accepts series_id or state_id path parameters
- Thumbnail endpoint computes thumb_level from DZI XML metadata (max_level - ceil formula) — never returns a 1x1 level-0 tile
- PUT /api/project-json uses os.replace() atomic write pattern per CLAUDE.md constraint
- server/main.py updated: both include_router() calls appear before both app.mount() calls

## Task Commits

Each task was committed atomically:

1. **Task 1: Pydantic models and route skeleton** - `f7e7677` (feat)
2. **Task 2: API route handlers and router registration** - `0a338c3` (feat)

**Plan metadata:** (docs commit to follow)

## Files Created/Modified
- `server/models.py` - Pydantic models: SeriesInfo, StateInfo, ProjectJson
- `server/routes/__init__.py` - Empty package init for routes subpackage
- `server/routes/series.py` - GET /api/series, /api/series/{id}/states, /api/thumbnail with safe_path() and DZI parsing
- `server/routes/project.py` - GET/PUT /api/project-json with os.replace() atomic write
- `server/main.py` - Added router imports and include_router() calls before StaticFiles mounts; moved /tiles mount from lifespan to module level

## Decisions Made
- safe_path() returns HTTP 400 (not 404) for traversal attempts — avoids leaking information about path existence
- Thumbnail fallback level is thumb_level+1 (larger image), not level 0 (1x1 pixel tile), per Pitfall 4
- DZI parsing uses namespace-aware find with namespace-less fallback for HIROX file compatibility
- list_states wraps project.json read in try/except so a corrupted file degrades gracefully to filesystem order

## Deviations from Plan

None - plan executed exactly as written. The one structural difference from the plan's sample `main.py` is that `/tiles` was already mounted inside `lifespan` in Plan 01's output. The updated `main.py` moves it to module-level (after `include_router` calls) as specified in the Plan 02 action, which is correct — the lifespan check still validates IMAGE_ROOT exists before serving starts.

## Issues Encountered

None — import test passed on first run. Router ordering verified immediately.

## User Setup Required

None - no external service configuration required.

## Next Phase Readiness

- All five API endpoints importable and syntax-verified
- Router order in main.py confirmed: both include_router lines (31-32) precede both app.mount lines (35-36)
- Endpoints cannot be live-tested until config.toml points to a real IMAGE_ROOT with .dzi files
- Phase 1 Plan 3 (OSD single viewer frontend) can now proceed — it needs /api/series and /api/series/{id}/states

---
*Phase: 01-foundation*
*Completed: 2026-05-06*

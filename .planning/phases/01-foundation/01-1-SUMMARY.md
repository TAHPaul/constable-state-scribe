---
phase: 01-foundation
plan: 1
subsystem: api
tags: [fastapi, uvicorn, python, staticfiles, cors, tomllib, pydantic]

# Dependency graph
requires: []
provides:
  - FastAPI Uvicorn server with ASGI lifespan startup
  - config.toml + get_settings() cached config accessor (tomllib, @lru_cache)
  - CORSMiddleware for localhost-only tool
  - StaticFiles mount for /tiles (IMAGE_ROOT, validated at startup)
  - StaticFiles mount for / (frontend/, html=True)
  - fail-fast RuntimeError if IMAGE_ROOT does not exist
affects: [02-foundation, 03-foundation, 04-foundation, 05-foundation]

# Tech tracking
tech-stack:
  added:
    - fastapi==0.136.1
    - uvicorn[standard]==0.46.0
    - aiofiles==25.1.0
    - pydantic-settings==2.14.0
    - Python stdlib tomllib (3.11+)
  patterns:
    - get_settings() with @lru_cache reads config.toml once per process
    - lifespan validates IMAGE_ROOT.exists() before serving any requests
    - API routers registered before StaticFiles mounts (Pitfall 6 guard)
    - /tiles StaticFiles mount deferred to lifespan to allow clean module import

key-files:
  created:
    - config.toml
    - requirements.txt
    - server/__init__.py
    - server/config.py
    - server/main.py
    - frontend/.gitkeep
  modified: []

key-decisions:
  - "IMAGE_ROOT configured in config.toml only; never hardcoded; validated at startup via lifespan"
  - "tomllib (stdlib) used for TOML loading, not pydantic-settings — plain BaseModel + lru_cache"
  - "/tiles StaticFiles mount moved into lifespan so module import succeeds with placeholder IMAGE_ROOT"
  - "CORSMiddleware allow_origins=[*] accepted — localhost-only tool, no auth, no secrets"

patterns-established:
  - "Pattern: config.py get_settings() with @lru_cache — all route handlers call get_settings().image_root"
  - "Pattern: lifespan validates IMAGE_ROOT.exists(), raises RuntimeError with curator-readable message"
  - "Pattern: include_router calls come before app.mount() calls — StaticFiles at / must be last"

requirements-completed: [VIEWER-01]

# Metrics
duration: 10min
completed: 2026-05-06
---

# Phase 1 Plan 1: FastAPI Server Bootstrap Summary

**FastAPI + Uvicorn server with tomllib config loading, CORSMiddleware, and StaticFiles mounts for HIROX tile serving (/tiles) and frontend (/) — serving IMAGE_ROOT over HTTP so OSD can load .dzi pyramids**

## Performance

- **Duration:** ~10 min
- **Started:** 2026-05-06T11:19:00Z
- **Completed:** 2026-05-06T11:29:48Z
- **Tasks:** 2
- **Files modified:** 6

## Accomplishments
- FastAPI server bootstrapped with ASGI lifespan, CORS, and two StaticFiles mounts
- Settings model with @lru_cache ensures config.toml is read once per process lifetime
- image_root validated at startup — clear RuntimeError message for curator if path is wrong
- Module-level import succeeds cleanly even with placeholder IMAGE_ROOT in config.toml

## Task Commits

Each task was committed atomically:

1. **Task 1: Project scaffold and config layer** - `78f9604` (feat)
2. **Task 2: FastAPI app with lifespan, CORS, and StaticFiles mounts** - `79c3e90` (feat)

**Plan metadata:** (docs commit — to be recorded below)

## Files Created/Modified
- `config.toml` - IMAGE_ROOT placeholder + port = 8000; curator edits once on first setup
- `requirements.txt` - Pinned fastapi, uvicorn, aiofiles, pydantic-settings
- `server/__init__.py` - Empty package marker
- `server/config.py` - Settings BaseModel + @lru_cache get_settings() via tomllib
- `server/main.py` - FastAPI app with lifespan, CORSMiddleware, /tiles and / StaticFiles mounts
- `frontend/.gitkeep` - Empty stub so frontend/ StaticFiles mount does not error on startup

## Decisions Made
- tomllib (Python 3.11+ stdlib) used for config.toml loading instead of pydantic-settings — no external dependency, simpler pattern for a single TOML file
- /tiles StaticFiles mount moved into lifespan (not at module level) — Starlette's StaticFiles constructor checks the directory exists immediately; with a placeholder IMAGE_ROOT path the module import would fail. Lifespan deferral is architecturally cleaner: mount only after validation passes
- CORSMiddleware allow_origins=["*"] accepted per threat model — localhost-only tool with no auth and no network exposure

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Moved /tiles StaticFiles mount from module level into lifespan**
- **Found during:** Task 2 (FastAPI app creation and import test)
- **Issue:** Plan's original pattern placed `app.mount("/tiles", StaticFiles(directory=str(settings.image_root)))` at module level. Starlette's `StaticFiles.__init__` immediately checks `directory` exists and raises `RuntimeError: Directory '...' does not exist`. With the placeholder `/path/to/hirox/images` in config.toml, the module import failed, breaking the acceptance criterion `python3 -c "from server.main import app; print('import OK')"`.
- **Fix:** Moved the `/tiles` StaticFiles mount inside the lifespan context manager, after the `settings.image_root.exists()` validation. The `/` frontend mount remains at module level (frontend/ always exists as a tracked directory). This is architecturally correct: tiles are only mounted once the IMAGE_ROOT is confirmed valid.
- **Files modified:** server/main.py
- **Verification:** `python3 -c "from server.main import app; print('import OK')"` prints `import OK`
- **Committed in:** `79c3e90` (Task 2 commit)

---

**Total deviations:** 1 auto-fixed (1 Rule 1 bug)
**Impact on plan:** Auto-fix necessary for import correctness and is architecturally superior (mount after validate). No scope creep. The lifespan pattern is documented in the plan's own code examples (RESEARCH.md Pattern 1 lifespan).

## Issues Encountered
None beyond the auto-fixed deviation above.

## User Setup Required
None — no external service configuration required. Curator must edit `config.toml` once to set `image_root` to their HIROX images directory before starting the server with `uvicorn server.main:app`.

## Next Phase Readiness
- HTTP foundation is complete: tile serving and frontend serving infrastructure ready
- Plan 2 (series/state enumeration API) can now `from server.config import get_settings` and register routers before the StaticFiles mounts
- .venv created with all pinned dependencies installed
- Blockers: none — IMAGE_ROOT validation is intentionally deferred to curator setup

---
*Phase: 01-foundation*
*Completed: 2026-05-06*

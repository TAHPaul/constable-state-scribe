---
phase: 02-annotation-comparison
plan: "01"
subsystem: api
tags: [fastapi, json, atomic-write, crud, fetch]

# Dependency graph
requires:
  - phase: 01-foundation
    provides: safe_path function, get_settings, project.py atomic write pattern, router registration order
provides:
  - FastAPI annotation CRUD routes (GET/POST/PUT/DELETE /api/series/{id}/annotations)
  - Atomic JSON persistence via os.replace() for annotations.json per series
  - Frontend fetch wrappers: getAnnotations, postAnnotation, putAnnotation, deleteAnnotation
affects:
  - 02-annotation-comparison (plans 02-06 depend on these endpoints)
  - All annotation overlay and comparison mode work builds on these routes

# Tech tracking
tech-stack:
  added: []
  patterns:
    - "Annotation CRUD routes follow atomic write pattern from project.py exactly: write to .tmp then os.replace()"
    - "safe_path() from series.py used in every route via _annotations_path() helper to block traversal"
    - "Server assigns UUID id + ISO timestamps at creation; PUT preserves created, updates modified"
    - "All four client functions use encodeURIComponent and throw on non-2xx; DELETE does not call r.json()"

key-files:
  created:
    - server/routes/annotations.py
  modified:
    - server/main.py
    - frontend/src/api/client.js

key-decisions:
  - "Annotation CRUD: server is authoritative store; client is pure cache — no local id generation"
  - "Router registration: annotation_routes.router added between series/project routers and app.mount calls (line 33 vs lines 41-42)"

patterns-established:
  - "Pattern: _annotations_path() helper centralises safe_path call so every route gets traversal protection for free"
  - "Pattern: _load_annotations() returns [] on missing file — no special-case needed in route handlers"
  - "Pattern: _save_annotations() encapsulates tmp/os.replace() — atomic write not repeated in each handler"

requirements-completed:
  - ANNOT-09

# Metrics
duration: 2min
completed: 2026-05-06
---

# Phase 2 Plan 01: Annotation CRUD Back-End and Client Wrappers Summary

**FastAPI annotation CRUD (GET/POST/PUT/DELETE) with atomic JSON persistence via os.replace() and four matching fetch wrappers in the frontend API client**

## Performance

- **Duration:** ~2 min
- **Started:** 2026-05-06T15:36:29Z
- **Completed:** 2026-05-06T15:38:07Z
- **Tasks:** 2
- **Files modified:** 3 (1 created, 2 modified)

## Accomplishments

- Created `server/routes/annotations.py` with all four CRUD route handlers, server-side UUID/timestamp assignment, and atomic write via `_save_annotations()` matching `project.py` exactly
- Registered `annotation_routes.router` in `server/main.py` before `app.mount` calls (line 33 vs lines 41-42), preserving the required router-before-mount order from Phase 1
- Extended `frontend/src/api/client.js` with four exported async functions matching the existing fetch pattern; `deleteAnnotation` correctly omits `r.json()` for the 204 No Content response

## Task Commits

1. **Task 1: Create server/routes/annotations.py** - `5599c7b` (feat)
2. **Task 2: Register annotation router and extend client.js** - `4b7e1b7` (feat)

**Plan metadata:** (added in final docs commit)

## Files Created/Modified

- `server/routes/annotations.py` - CRUD route handlers with atomic write, traversal protection, and server-assigned timestamps
- `server/main.py` - Added annotation_routes import and `app.include_router(annotation_routes.router)` before app.mount
- `frontend/src/api/client.js` - Added getAnnotations, postAnnotation, putAnnotation, deleteAnnotation

## Decisions Made

- Centralised traversal protection in `_annotations_path()` helper so all four route handlers get HTTP 400 behaviour via `safe_path()` without repeating the call — matches threat register disposition T-02-01
- Used three private helpers (`_annotations_path`, `_load_annotations`, `_save_annotations`) to keep route handlers thin and the atomic write pattern in a single location

## Deviations from Plan

None - plan executed exactly as written.

## Issues Encountered

- `python` not on PATH in this environment; verification used `.venv/bin/python` instead. Immaterial — project-level venv works correctly.

## Threat Model Coverage

All mitigate-disposition threats applied as implemented:
- T-02-01: `safe_path()` applied in `_annotations_path()` — every route protected
- T-02-02: `tmp.write_text()` then `os.replace()` in `_save_annotations()` — atomic write confirmed

## Known Stubs

None - routes are fully implemented. Frontend client functions are real fetch wrappers, not stubs.

## Threat Flags

None - no new trust boundaries introduced beyond those analysed in the plan's threat model.

## Next Phase Readiness

- All annotation persistence endpoints are operational; Plans 02-06 can call these routes immediately
- Frontend `client.js` exports are available as ES module imports for any overlay or comparison UI
- Concern carried forward from STATE.md: Annotorious freehand plugin simplification tolerance should be validated against a real HIROX image before committing in Plan 03

## Self-Check: PASSED

- server/routes/annotations.py: FOUND
- server/main.py: FOUND
- frontend/src/api/client.js: FOUND
- 02-01-SUMMARY.md: FOUND
- Commit 5599c7b: FOUND
- Commit 4b7e1b7: FOUND

---
*Phase: 02-annotation-comparison*
*Completed: 2026-05-06*

---
phase: "03-export"
plan: "02"
subsystem: "frontend/export"
tags: [javascript, css, html, export, download-trigger, scope-toggle, sidebar]
dependency_graph:
  requires:
    - "GET /api/series/{id}/export/csv (Plan 03-01)"
    - "GET /api/series/{id}/export/zip (Plan 03-01)"
    - "frontend/src/main.js (currentSeriesId, currentLeftStateId)"
    - "frontend/src/styles/tokens.css (design tokens)"
  provides:
    - "initExportPanel() — scope toggle + CSV + ZIP button wiring"
    - "triggerDownload() — synthetic anchor file download helper"
    - "Export panel UI at bottom of sidebar"
  affects:
    - "frontend/index.html (CSS link + export panel HTML)"
    - "frontend/src/main.js (import + init call)"
tech_stack:
  added: []
  patterns:
    - "Synthetic anchor click for browser file download (no fetch/blob needed)"
    - "Scope toggle via classList.toggle('is-active', b === btn)"
    - "Closure-based getSeriesId/getStateId for lazy state capture"
    - "Optional chaining on DOM getElementById for safe init"
key_files:
  created:
    - "frontend/src/export.js"
    - "frontend/src/styles/export.css"
  modified:
    - "frontend/index.html"
    - "frontend/src/main.js"
decisions:
  - "initExportPanel placed outside viewer.addHandler('open', ...) — export panel does not depend on OSD viewer; DOM elements are always present in static HTML"
  - "triggerDownload appends/removes anchor synchronously — no timeout needed; browser handles Content-Disposition: attachment"
  - "Scope state (_scope) is module-private to initExportPanel closure — not exposed to main.js; consistent with other Phase 2 module patterns"
metrics:
  duration: "2m 1s"
  completed_date: "2026-05-08"
  tasks_completed: 3
  tasks_total: 3
  files_created: 2
  files_modified: 2
---

# Phase 3 Plan 02: Browser Export Panel Summary

## One-liner

Browser-side export panel wired into the sidebar: scope toggle (Whole series / This state) and synthetic anchor download trigger for CSV and ZIP endpoints from Plan 01.

## What Was Built

All three tasks completed — including the human-verify checkpoint (Task 3, approved by researcher):

**Task 1 — `frontend/src/export.js`:** New ES module with two functions:

- `triggerDownload(url)` — creates a hidden anchor element, appends to body, calls `.click()`, and removes it. No fetch or blob required — server sets `Content-Disposition: attachment` and the browser handles the download without page navigation.
- `initExportPanel({ getSeriesId, getStateId })` — wires three DOM elements from the static HTML skeleton: `.export-scope-btn` elements (querySelectorAll) for scope toggle with `is-active` class toggling, `#export-csv-btn` and `#export-zip-btn` for download triggers. Both download handlers guard against no-series state (`if (!seriesId) return`). URL construction uses `encodeURIComponent` on both `seriesId` and `stateId`. No default export.

**Task 2 — CSS, HTML, main.js wiring:** Three files modified:

- `frontend/src/styles/export.css` — `.export-panel` (border-top separator, flex-shrink:0 to prevent sidebar squeeze), `.export-scope-btn` + `.export-scope-btn.is-active` (design token active state), `.export-btn` (action buttons). Zero hardcoded hex colors — all spacing and color via design token variables.
- `frontend/index.html` — CSS link added after `comparison.css` (line 17); export panel HTML skeleton injected inside `<aside id="sidebar">` after `#annotation-form` closing div, before `</aside>`. Scope toggle with `role="group"` aria, two export buttons. No second `<script>` tag added.
- `frontend/src/main.js` — import added after last existing import (line 19); `initExportPanel({ getSeriesId: () => currentSeriesId, getStateId: () => currentLeftStateId })` call added inside `init()` before series list load.

## Deviations from Plan

None — plan executed exactly as written.

## Known Stubs

None. The export panel is fully wired: buttons call `triggerDownload()` with correct API URLs, scope toggle controls the `scope` query parameter, and the server routes from Plan 01 are already implemented and verified.

## Threat Flags

No new threat surfaces. The export panel constructs same-origin URLs with `encodeURIComponent` on all user-derived values (T-03P2-01 mitigated). Export buttons no-op when no series is loaded (T-03P2-02 accepted — localhost tool).

## Self-Check

### Files exist
- `/Users/paulvanlaar/Documents/GitHub/constable-state-scribe/frontend/src/export.js` — FOUND
- `/Users/paulvanlaar/Documents/GitHub/constable-state-scribe/frontend/src/styles/export.css` — FOUND
- `/Users/paulvanlaar/Documents/GitHub/constable-state-scribe/frontend/index.html` — FOUND (contains export-panel, export-csv-btn, export-zip-btn, export.css link)
- `/Users/paulvanlaar/Documents/GitHub/constable-state-scribe/frontend/src/main.js` — FOUND (contains initExportPanel import + call)

### Commits exist
- Task 1: `15aea16` — feat(03-02): create frontend/src/export.js with scope toggle and download trigger
- Task 2: `3b235a5` — feat(03-02): add export panel CSS, HTML skeleton, and main.js wiring

### Functional verification
- Server import check: `from server.main import app` — OK; export routes `/api/series/{series_id}/export/csv` and `/api/series/{series_id}/export/zip` present
- export.css hex color check: `grep -v '^/\*' export.css | grep -c '#[0-9a-fA-F]'` — returns 0
- index.html order: annotation-form (line 64) → export-panel (line 83) → </aside> (line 96) — correct
- CSS link order: comparison.css (line 16) → export.css (line 17) → annotorious (line 19) — correct
- main.js: 2 occurrences of `initExportPanel` (import + call) — correct

## Self-Check: PASSED

## Checkpoint Status

Task 3 was a `checkpoint:human-verify` gate. All 9 verification steps were approved by the researcher on 2026-05-08. Plan 03-02 is complete.

## Final Verification Results (Post-Checkpoint)

All 5 plan verification checks passed:

1. Server starts cleanly — `from server.main import app` succeeds; export routes `/api/series/{series_id}/export/csv` and `/api/series/{series_id}/export/zip` confirmed present.
2. CSS link order correct: `comparison.css` (line 16) → `export.css` (line 17) → `annotorious-openseadragon.css` (line 19).
3. Export panel position correct: `#annotation-form` (line 64) → `#export-panel` (line 83) → `</aside>` (line 96).
4. `main.js` has 2 occurrences of `initExportPanel`: import (line 19) + call (line 803).
5. No hardcoded hex colors in `export.css` — grep count = 0.

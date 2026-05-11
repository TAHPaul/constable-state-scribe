---
milestone: v1
audited: 2026-05-11T00:00:00Z
status: passed
gap_closure: "2026-05-11 — all 3 blockers fixed in commit b7bbf9d (quick task: export-bugfixes)"
scores:
  requirements: "19/19 active (21 total — 2 researcher-descoped, 1 researcher-waived)"
  phases: "3/3 passed (Phase 1: resolved, Phase 2: passed, Phase 3: gaps closed)"
  integration: "15/15 wired (all cross-phase callbacks complete)"
  flows: "5/5 complete"
gaps: []
tech_debt:
  - phase: "02-annotation-comparison"
    items:
      - "IN-01 (info): sidebar.js lines 37, 256 — 'isLinked && record.linked_annotation_id' is redundant; isLinked IS !!record.linked_annotation_id. No functional impact."
      - "IN-02 (info): request-annotations no-op if pop-out window opens before currentLeftStateId is set (main.js line 488, 796). Recovers automatically when series loads. No data loss."
      - "WR-02 carried (warning): null survivingBefore passed to BreakLink constructor (form.js). Edge case — BreakLink itself completes but reverse() would spread null as {} → 422 silent failure on the undo path. Undo is removed; this is dead code. No user impact."
  - phase: "03-export"
    items:
      - "CR-03 (warning): _build_thumbnail at export.py line 141 constructs state_dir = image_root / series_id / state_id where state_id originates from annotation record. series_id is validated via safe_path; state_id is not separately validated. A crafted annotation with state_id='../other_series/state1' reads from an adjacent series directory (contained within image_root). OSError catch prevents crash."
      - "WR-01 (warning): Tile paste stride uses tile_size instead of (tile_size - overlap) for interior tiles. Thumbnail content is pixel-shifted relative to annotation bounding box when DZI Overlap > 0. Small visual impact; contradicts pixel-accuracy constraint in CLAUDE.md."
      - "WR-02 (info): Content-Disposition filename header injection — series_id containing a double-quote breaks the quoted-string token. Low risk (localhost tool only)."
      - "WR-03 (warning): Missing ValueError/TypeError catch around int(size_el.get('Width')) / int(size_el.get('Height')) in _build_thumbnail. Malformed DZI dimensions propagate unhandled; export_zip returns 500 with Python traceback."
      - "WR-04 (info): Invalid scope query parameter (e.g. scope=all) silently treated as scope=series. No HTTP 400 returned."
  - phase: "cross-phase"
    items:
      - "INT-WARN-01 (warning): initBroadcast imported from store.js at main.js line 14 but never called. store._broadcast() silently no-ops on all annotation mutations. Main broadcast path via _broadcastAnnotations() in main.js is complete and functional. Dead import is misleading."
      - "INT-WARN-02 (warning): state_id from annotation record not validated via safe_path in _build_thumbnail (export.py line 141). Contained within image_root; fails gracefully. Matches CR-03 above."
nyquist:
  compliant_phases: []
  partial_phases: []
  missing_phases: ["01-foundation", "02-annotation-comparison", "03-export"]
  overall: "MISSING — no VALIDATION.md exists for any milestone phase"
---

# v1 Milestone Audit Report

**Project:** Constable State Scribe — Fitzwilliam Museum HIROX annotation tool
**Milestone:** v1 — Complete annotation and comparison tool with archival export
**Audited:** 2026-05-11
**Auditor:** gsd-audit-milestone (orchestrator + gsd-integration-checker)
**Gap closure:** 2026-05-11 — commit b7bbf9d (quick task: export-bugfixes)

---

## Audit Status: PASSED

All three blockers identified in the initial audit have been fixed and verified. The milestone achieves its definition of done.

**Gaps closed (commit b7bbf9d):**
- CR-01: `_merge_linked_pairs` no longer directly accesses `coords["w"]`/`coords["h"]`; rows carry raw `"coords"` dict; `_build_thumbnail` guards missing dimensions and returns `None`.
- CR-02: `_thumbnail_filename` sanitises annotation title and state_id via `_sanitize_zip_component()` (strips `/\:*?"<>|` and `..` sequences) before use as ZIP entry path.
- INT-01: Post-reorder `renderFilmstrip` callback now assigns `currentLeftStateId = state.id`, calls `updateFormContext()`, and calls `_refreshAnnotations()` — matching the original `loadSeries` callback.

---

## Score Summary

| Dimension | Score | Notes |
|-----------|-------|-------|
| Requirements | 19/19 active | 2 researcher-descoped, 1 researcher-waiver — not counted as failures |
| Phases verified | 3/3 passed | P1: resolved, P2: passed, P3: gaps closed |
| Integration wiring | 15/15 | All cross-phase callbacks complete |
| E2E flows | 5/5 | All flows complete |
| Nyquist VALIDATION.md | 0/3 | Missing for all phases (non-blocking) |

---

## Requirements Coverage (3-Source Cross-Reference)

### Phase 1: Foundation

| REQ-ID | Description | VERIFICATION.md | SUMMARY Frontmatter | REQUIREMENTS.md | Final Status |
|--------|-------------|-----------------|---------------------|-----------------|--------------|
| VIEWER-01 | OSD viewer + HTTP tile serving | resolved (UAT complete) | listed (01-1, 01-3) | [x] | **satisfied** |
| VIEWER-02 | Series/state browser UI | resolved (UAT complete) | listed (01-2, 01-4) | [x] | **satisfied** |
| VIEWER-03 | Thumbnail filmstrip | resolved (UAT complete) | listed (01-2, 01-4) | [x] | **satisfied** |
| VIEWER-04 | Drag-and-drop state reordering | resolved (UAT complete) | listed (01-2, 01-5) | [x] | **satisfied** (core reorder) / **integration gap** (post-reorder filmstrip→annotate flow broken — INT-01) |

**Phase 1 note:** Phase 1 VERIFICATION.md status was `human_needed` at last automated re-verification. The 01-HUMAN-UAT.md has `status: complete` — all 7 tests passed or resolved (including the 3 Plan 06 gap closures). Phase 1 is effectively resolved.

### Phase 2: Annotation and Comparison

| REQ-ID | Description | VERIFICATION.md | SUMMARY Frontmatter | REQUIREMENTS.md | Final Status |
|--------|-------------|-----------------|---------------------|-----------------|--------------|
| ANNOT-01 | Point annotation (UI) | not tested (descoped from UI) | not listed | [~] descoped | **descoped** (data model preserved) |
| ANNOT-02 | Rectangular area annotation | SATISFIED | listed (02-16) | [x] | **satisfied** |
| ANNOT-03 | Freehand region annotation | not tested (descoped) | not listed | [~] descoped | **descoped** (researcher confirmed not needed) |
| ANNOT-04 | Text note attachment | SATISFIED | (not in per-plan frontmatter) | [x] | **satisfied** |
| ANNOT-05 | Change-type tags | SATISFIED | (not in per-plan frontmatter) | [x] | **satisfied** |
| ANNOT-06 | Edit annotation | SATISFIED | listed (02-17) | [x] | **satisfied** |
| ANNOT-07 | Delete annotation | SATISFIED | (not in per-plan frontmatter) | [x] | **satisfied** |
| ANNOT-08 | Undo/redo | RESEARCHER WAIVER | listed (02-18) | [~] descoped | **researcher waiver** (explicit request, plan 02-18; delete satisfies "undo mistakes") |
| ANNOT-09 | Auto timestamps | SATISFIED | (not in per-plan frontmatter) | [x] | **satisfied** |
| ANNOT-10 | Sidebar list + jump-to | SATISFIED | (not in per-plan frontmatter) | [x] | **satisfied** |
| LINK-01 | Linked annotation (two-state) | SATISFIED | (not in per-plan frontmatter) | [x] | **satisfied** |
| LINK-02 | Independent annotation | SATISFIED | listed (02-16) | [x] | **satisfied** |
| COMP-01 | Side-by-side comparison view | SATISFIED | listed (02-16) | [x] | **satisfied** |
| COMP-02 | Synced viewport | SATISFIED | listed (02-19) | [x] | **satisfied** |
| COMP-03 | Switch single/comparison view | SATISFIED | listed (02-16) | [x] | **satisfied** |

**Phase 2 note:** Human UAT (02-HUMAN-UAT.md) `status: resolved` — all 11 tests confirmed by researcher. Code review findings CR-01 (XSS), WR-01, WR-02, WR-03 all fixed.

### Phase 3: Export

| REQ-ID | Description | VERIFICATION.md | SUMMARY Frontmatter | REQUIREMENTS.md | Final Status |
|--------|-------------|-----------------|---------------------|-----------------|--------------|
| EXPORT-01 | CSV export (all annotations) | PARTIAL — CR-01 blocker (now fixed) | not listed | [~] partial | **satisfied** — CR-01 fixed in b7bbf9d; CSV route correct for all annotation types |
| EXPORT-02 | ZIP archive with thumbnails, CSV, README | PARTIAL — CR-01 + CR-02 blockers (now fixed) | not listed | [~] partial | **satisfied** — CR-01 + CR-02 fixed in b7bbf9d; ZIP is archivally safe |

### Orphan Detection

No orphaned requirements — all 21 REQ-IDs assigned in REQUIREMENTS.md traceability table are covered by at least one phase VERIFICATION.md.

---

## Critical Gaps (All Closed — commit b7bbf9d)

### Gap 1: EXPORT-01 — Point annotation KeyError crashes CSV export (CR-01) — FIXED

**Was:** `_merge_linked_pairs()` at lines 58-59 and 78-79 accessed `coords['w']`/`coords['h']` unconditionally. Point annotations (`coords = {x, y}`) raised `KeyError('w')`, aborting the entire export.

**Fixed:** Rows now carry a `"coords"` dict instead of separate `"width"`/`"height"` keys. `_build_csv` reads `row["coords"].get("w", "")` and `row["coords"].get("h", "")`. ZIP loop passes `row["coords"]` directly to `_build_thumbnail`. `_build_thumbnail` guards `coords.get("w")` / `coords.get("h")` and returns `None` for annotations without a bounding box.

---

### Gap 2: EXPORT-02 — ZIP-slip via unsanitized annotation title (CR-02) — FIXED

**Was:** `_thumbnail_filename()` returned `row['annotation_id']` directly into `zf.writestr(f"thumbnails/{fname}.jpg", ...)`. A title containing `../` produced a traversal entry in the ZIP central directory.

**Fixed:** `_sanitize_zip_component()` (backed by `_ZIP_UNSAFE = re.compile(r'[/\\:*?"<>|]|\.\.+')`) strips path separators and `..` sequences before either component is used as a ZIP entry name. Both annotation title and state_id are sanitised.

---

### Gap 3 (Integration): Post-reorder filmstrip callback incomplete (INT-01) — FIXED

**Was:** `renderFilmstrip` called from `onReorderSave` (main.js lines 836-840) omitted `currentLeftStateId = state.id`, `updateFormContext()`, and `_refreshAnnotations()`. After a reorder, clicking a filmstrip item loaded correct DZI tiles visually but all annotation operations targeted the pre-reorder state.

**Fixed:** The post-reorder callback now includes all three calls, matching the original `loadSeries` callback at lines 512-519.

---

## Cross-Phase Integration

### Wiring Verified

| Connection | Phase | Status |
|-----------|-------|--------|
| `createViewer` → `main.js` init → `/tiles/` StaticFiles | P1 | WIRED |
| `getSeries` → `/api/series` → `populateSeriesDropdown` | P1 | WIRED |
| `thumbnailUrl` → `/api/thumbnail/{id}/{id}` → `renderFilmstrip` | P1 | WIRED |
| `openReorderModal` → `putProjectJson` → `/api/project-json` | P1→P1 | WIRED (reorder core) |
| `activateRectangleTool` → `openFormForNew` → POST `/api/annotations` → `os.replace()` | P2 | WIRED |
| `_createLinkedAnnotationPair` → 3x API calls → `addAnnotoriousShape` both viewers | P2 | WIRED |
| `wireViewportSync` (sync.js) flag-guard bidirectional handlers | P2 | WIRED |
| `_broadcastAnnotations()` → BroadcastChannel → pop-out sidebar | P2 | WIRED |
| Phase 2 `initAnnotationLayer` on top of Phase 1 `createViewer` (OSD-before-Annotorious) | P1→P2 | WIRED |
| Phase 3 `_load_annotations` imports from Phase 2 `annotations.py` | P2→P3 | WIRED |
| `initExportPanel` → `triggerDownload` → `/api/series/{id}/export/{csv|zip}` | P3 | WIRED |
| `get_settings().image_root` + `safe_path()` consistently used across all routes | all | WIRED |
| `os.replace()` atomic write in `annotations.py` and `project.py` | P1+P2 | WIRED |
| Coordinate space (image pixel) consistent — Phase 1 validation + Phase 2 capture/display | P1→P2 | WIRED |

### Wiring Gap (Closed)

| Connection | Phase | Status |
|-----------|-------|--------|
| Post-reorder filmstrip click → `currentLeftStateId` + `updateFormContext` + `_refreshAnnotations` | P1→P2 | FIXED (INT-01 — b7bbf9d) |

### Integration Warnings

| ID | Description | Impact |
|----|-------------|--------|
| INT-WARN-01 | `initBroadcast` imported from `store.js` at `main.js` line 14 but never called. `store._broadcast()` silently no-ops on all annotation mutations. Main broadcast path via `_broadcastAnnotations()` in `main.js` is functional. | No user impact — dead import is misleading |
| INT-WARN-02 | `state_id` from annotation record not validated via `safe_path` in `_build_thumbnail` (`export.py` line 141). Contained within `image_root`; fails gracefully. | Low risk — requires prior API access to inject crafted annotation |

---

## E2E Flow Verification

| Flow | Status | Break Point |
|------|--------|-------------|
| App open → series nav → state load → OSD tiles render | COMPLETE | — |
| Draw annotation → save → reload → annotation persists | COMPLETE | — |
| Enter comparison mode → draw linked annotation → both states show annotation | COMPLETE | — |
| Export CSV/ZIP → file downloads with correct content | COMPLETE | CR-01 and CR-02 fixed (b7bbf9d) |
| Reorder states → click filmstrip → draw annotation → annotation saves to correct state | COMPLETE | INT-01 fixed (b7bbf9d) |

---

## Tech Debt (Non-Blocking)

### Phase 2: Annotation and Comparison

| ID | File | Description | Severity |
|----|------|-------------|----------|
| IN-01 | sidebar.js lines 37, 256 | `isLinked && record.linked_annotation_id` redundant double-check | Info |
| IN-02 | main.js lines 488, 796 | request-annotations no-op if pop-out opens before series loads | Info |
| WR-02 carried | form.js | Null `survivingBefore` in BreakLink (dead code — undo removed) | Warning |

### Phase 3: Export

| ID | File | Description | Severity |
|----|------|-------------|----------|
| CR-03 | export.py line 141 | `state_id` from annotation data not validated via safe_path in _build_thumbnail | Warning |
| WR-01 | export.py lines 228-230 | Tile paste stride ignores DZI Overlap → thumbnail pixel shift for Overlap > 0 | Warning |
| WR-02 | export.py lines 307-311, 364-368 | series_id in Content-Disposition unquoted → header injection | Info |
| WR-03 | export.py lines 161-162 | ValueError/TypeError from malformed DZI dimensions propagates uncaught | Warning |
| WR-04 | export.py lines 291, 316 | Invalid scope param silently treated as series | Info |

### Cross-Phase

| ID | File | Description | Severity |
|----|------|-------------|----------|
| INT-WARN-01 | main.js line 14 | `initBroadcast` imported but never called | Warning |

**Total tech debt:** 10 items across 3 phases (4 warnings with real-world impact, 6 info items)

---

## Nyquist Compliance

| Phase | VALIDATION.md | Compliant | Action |
|-------|---------------|-----------|--------|
| 01-foundation | Missing | — | `/gsd-validate-phase 1` |
| 02-annotation-comparison | Missing | — | `/gsd-validate-phase 2` |
| 03-export | Missing | — | `/gsd-validate-phase 3` |

No VALIDATION.md exists for any milestone phase. Nyquist coverage is unknown for all three phases. Consider running `/gsd-validate-phase N` retroactively before archiving.

---

_Initial audit: 2026-05-11 — status: gaps_found (3 blockers)_
_Gap closure: 2026-05-11 — commit b7bbf9d — status: passed_
_Auditor: gsd-audit-milestone (orchestrator) + gsd-integration-checker_

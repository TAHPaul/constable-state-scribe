---
phase: 05-annotation-visual-settings
plan: "01"
subsystem: frontend/annotation-style
tags: [vis-settings, annotorious, setStyle, localStorage, p14-guard, d08-architecture]
dependency_graph:
  requires: []
  provides:
    - "vis-settings.js shared _styleParams + _linkedIdSet + named _styleFunction"
    - "overlay.js delegates style to vis-settings; setLinkedIdSet in sync"
  affects:
    - "Plan 05-02 (panel UI mutates getStyleParams() and calls setStyleParams)"
    - "Plan 05-03 (main.js wires computeVisibleAnnotations and unifies right-viewer setStyle)"
tech_stack:
  added:
    - "frontend/src/vis-settings.js — new ES module, no external deps"
  patterns:
    - "Shared mutable _styleParams object + named _styleFunction (D-08 / P14 guard)"
    - "localStorage persistence with deep-merge over DEFAULTS on load (D-07)"
    - "Getter-injection via opts object (matches export.js initExportPanel pattern)"
    - "Okabe-Ito 8-colour auto-assignment for tag vocabulary"
key_files:
  created:
    - frontend/src/vis-settings.js
  modified:
    - frontend/src/annotations/overlay.js
decisions:
  - "D-08 P14 guard implemented: getStyleFunction() returns the identical _styleFunction reference on every call — verified by identity check"
  - "_styleFunction fill-tint multiplier 0.25 preserved from original overlay.js so slider 0–1 maps to 0–0.25 effective fill opacity, matching prior visual range"
  - "setStyleParams(_params) in overlay.js ignores the params argument — mutation goes through vis-settings.getStyleParams(); documented in JSDoc"
  - "setLinkedIdSet called from setLinkedIds, addAnnotoriousShape, AND removeAnnotoriousShape — three sync points guarantee shared set never drifts from local _linkedIds"
metrics:
  duration: "~3 min"
  completed: "2026-05-21"
  tasks: 2
  files: 2
---

# Phase 5 Plan 01: Annotation Visual Settings Infrastructure Summary

**One-liner:** Shared `_styleParams` + named `_styleFunction` (P14 guard) in new vis-settings.js module; overlay.js delegates style logic and syncs shared linked-ID set.

## What Was Built

### Task 1 — `frontend/src/vis-settings.js` (new module)

Created the D-07/D-08/D-09/D-10 architecture infrastructure:

- **`DEFAULTS`** — frozen object matching D-07 schema exactly (opacity 0.5, outlineOnly false, colorMode "type", typeColors {linked: #5b9bd5, independent: #c89a3a}, tagColors {}, noTagFallbackColor #c89a3a, showIndependent true, showLinked true, showLinkedPartnerOffScreen true)
- **`TAG_PALETTE`** — Okabe-Ito 8-colour accessible palette for auto-assignment to vocabulary tags
- **`_styleFunction`** — named module-private function (never replaced); reads from `_styleParams` + `_linkedIdSet`; handles null records (T-05P1-03); multiplies fill opacity by 0.25 to match prior visual range
- **`loadSettingsForSeries(seriesId, vocabulary)`** — localStorage read, deep-merge over DEFAULTS (T-05P1-01), auto-assigns palette colours to unassigned vocabulary tags, persists merged result
- **`persistSettings()`** — try/catch-wrapped setItem (T-05P1-05)
- **`getStyleParams()`** — returns live `_styleParams` reference for Plan 02 panel UI mutation
- **`setLinkedIdSet(ids)`** — replaces `_linkedIdSet` so style function has current linked classification without coupling to overlay.js internals
- **`getStyleFunction()`** — returns the stable `_styleFunction` reference (P14 guard; identity check: `getStyleFunction() === getStyleFunction()`)
- **`applyStyle(anno, annoRight)`** — calls `setStyle(_styleFunction)` on both instances; null-guards for single-view mode (Pitfall 4)
- **`computeVisibleAnnotations(records, leftStateId, rightStateId)`** — D-09+D-10 filter honouring showLinked, showIndependent, showLinkedPartnerOffScreen
- **`initVisSettings(opts)`** — records getter-injection opts; no DOM in Plan 01
- **`applyVisibility()`** — placeholder that triggers refreshLeft/refreshRight via opts (Plan 03 wires these)

### Task 2 — `frontend/src/annotations/overlay.js` (refactored)

- Added import: `{ getStyleFunction, setLinkedIdSet }` from `../vis-settings.js`
- Removed module-scope `_styleFunction` (hardcoded #5b9bd5/#c89a3a literals gone)
- `initOverlay`: `_anno.setStyle(getStyleFunction())` — same named reference (P14)
- `setLinkedIds`: updates local `_linkedIds` AND calls `setLinkedIdSet()` + `_anno.setStyle(getStyleFunction())`
- `addAnnotoriousShape`: calls `setLinkedIdSet([..._linkedIds])` after adding, then `_anno.setStyle(getStyleFunction())`
- `removeAnnotoriousShape`: calls `setLinkedIdSet([..._linkedIds])` after deleting
- Added new export `setStyleParams(_params)` — re-calls `setStyle(getStyleFunction())`; params mutation goes through vis-settings (documented)
- All 13 previous exports preserved — no breaking changes

## Verification Results

| Check | Result |
|-------|--------|
| `node --check frontend/src/vis-settings.js` | PASS |
| `node --check frontend/src/annotations/overlay.js` | PASS |
| `grep -c "export function " vis-settings.js` | 9 (>= 8) |
| `_anno.setStyle(getStyleFunction())` count in overlay.js | 4 (>= 3) |
| No hardcoded #5b9bd5 / #c89a3a in overlay.js | PASS |
| `vis-settings:` localStorage prefix in vis-settings.js | PASS |
| P14 guard: getStyleFunction() returns same reference | PASS |
| All 8 Okabe-Ito hex codes present | PASS |
| DEFAULTS referenced >= 3 times | 9 times |
| setLinkedIdSet called from addAnnotoriousShape + removeAnnotoriousShape | PASS |
| All 13 prior overlay.js exports preserved | PASS |

## Deviations from Plan

None — plan executed exactly as written.

## Known Stubs

- `applyVisibility()` in vis-settings.js is a no-op placeholder — calls `_opts?.refreshLeft?.()` and `_opts?.refreshRight?.()` but these getters are not yet wired. Plan 03 (main.js integration) connects `refreshLeft`/`refreshRight` to route through `computeVisibleAnnotations`.
- `initVisSettings(opts)` records opts only — no DOM. Panel UI construction arrives in Plan 02.

These stubs are intentional and documented. They do not prevent Plan 01's goal (data + style pipeline) from being achieved.

## Threat Surface Scan

No new network endpoints, auth paths, file access patterns, or schema changes. All new surface is client-side localStorage (T-05P1-01 through T-05P1-05 mitigations applied as specified in the plan threat register).

## Self-Check: PASSED

- `frontend/src/vis-settings.js` — FOUND (git hash `10172e8`)
- `frontend/src/annotations/overlay.js` — modified (git hash `e06401d`)
- Both commits exist in `git log --oneline`

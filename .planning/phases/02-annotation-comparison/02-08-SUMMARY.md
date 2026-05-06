---
phase: 02-annotation-comparison
plan: "08"
subsystem: annotations
tags: [auto-number, linked-sync, ux, server, frontend]
dependency_graph:
  requires: [02-07-PLAN]
  provides: [auto-number-titles, linked-metadata-sync, human-readable-linked-refs]
  affects: [server/routes/annotations.py, frontend/src/annotations/form.js, frontend/src/annotations/sidebar.js, frontend/src/styles/sidebar.css]
tech_stack:
  added: []
  patterns: [auto-number server-side assignment, fire-and-forget partner PUT, IIFE in template literal]
key_files:
  created: []
  modified:
    - server/routes/annotations.py
    - frontend/src/annotations/form.js
    - frontend/src/annotations/sidebar.js
    - frontend/src/styles/sidebar.css
decisions:
  - "Auto-number counter uses len(annotations)+1 across the whole series (not per-state) for globally unique labels within a series"
  - "Partner sync in form.js is fire-and-forget (no await) so the form closes immediately; sync failure is console.error only"
  - "_renderLinkedNotice falls back to raw linked_annotation_id if partner not found in store (e.g. partner belongs to right viewer, not yet loaded)"
metrics:
  duration: "~2 min"
  completed: "2026-05-06"
  tasks_completed: 2
  tasks_total: 2
  files_changed: 4
---

# Phase 2 Plan 08: Auto-number, Linked Sync, Human-Readable Linked Refs Summary

**One-liner:** Server-side A001-style auto-numbering + fire-and-forget linked-pair field sync + partner title/state display in form and sidebar.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Auto-number new annotations server-side | b8de38c | server/routes/annotations.py |
| 2 | Linked metadata sync on save + human-readable linked references | 367dc53 | frontend/src/annotations/form.js, frontend/src/annotations/sidebar.js, frontend/src/styles/sidebar.css |

## What Was Built

**Task 1 — Auto-number (server/routes/annotations.py):**
- Added `_next_auto_number(annotations: list) -> str` helper: returns `A001`..`A999`, then `A1000`+ (no upper limit). Counter is based on `len(all_annotations_in_series) + 1` so labels are globally unique within a series regardless of state.
- Refactored `create_annotation` to call `_load_annotations` once (before the auto-number check), then assign auto-number to `fields.title` if empty/whitespace, then assign UUID/timestamps, then append and save. Single load per POST.

**Task 2 — Linked sync and human-readable refs:**
- `form.js _handleSave` edit branch: after `updateAnnotation(saved)` and `_onSave` callback, checks `saved.linked_annotation_id`. If set, looks up partner in store and fires a fire-and-forget `putAnnotation` with the same `fields` (partner's own coords, state_id, type, series_id, linked_annotation_id preserved). Form closes immediately; sync is background.
- `form.js _renderLinkedNotice`: replaced raw UUID display with `getAnnotationById` lookup; shows `"Linked to: [partnerTitle] ([partner.state_id])"`. Falls back to raw UUID if partner not in store.
- `sidebar.js`: added `import { getAnnotationById } from "./store.js"`. Added `linkedRef` IIFE per linked item: looks up partner, returns `<span class="sidebar-item-linked-ref">Linked to: [title] ([state_id])</span>` or empty string. Inserted `${linkedRef}` in `li.innerHTML` between tags div and timestamp span.
- `sidebar.css`: added `.sidebar-item-linked-ref { font-size: 11px; color: var(--color-annot-linked); font-style: italic; }`.

## Verification Results

```
grep -c '_next_auto_number' server/routes/annotations.py  → 2  (definition + call)
python -c "from server.routes.annotations import router; print('OK')"  → OK
_next_auto_number([])  → A001
_next_auto_number([{}]*9)  → A010
_next_auto_number([{}]*999)  → A1000
grep -c 'partnerUpdated' frontend/src/annotations/form.js  → 2  (>= 1 required)
grep -c 'getAnnotationById' frontend/src/annotations/sidebar.js  → 2  (import + call)
grep -c 'sidebar-item-linked-ref' frontend/src/styles/sidebar.css  → 1
```

## Deviations from Plan

None — plan executed exactly as written.

## Known Stubs

None. All data paths are wired: auto-number comes from server response, partner lookup uses live store populated from server load.

## Threat Flags

None. No new network endpoints or auth paths introduced beyond those in the plan's threat model (T-02P8-01, T-02P8-02, T-02P8-03 — all accepted).

## Self-Check: PASSED

- server/routes/annotations.py: modified, committed b8de38c
- frontend/src/annotations/form.js: modified, committed 367dc53
- frontend/src/annotations/sidebar.js: modified, committed 367dc53
- frontend/src/styles/sidebar.css: modified, committed 367dc53
- Both commits verified in git log

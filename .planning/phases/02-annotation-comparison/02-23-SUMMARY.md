---
plan: 02-23
phase: 02-annotation-comparison
status: complete
gap_closure: true
gap_ids: [18]
completed: 2026-05-07
self_check: PASSED
---

# Plan 02-23: Fix Gap 18 — Unique-title counter in _next_auto_number

## What Was Built

Replaced `len(annotations) + 1` with a set comprehension over unique titles matching the prefix in `_next_auto_number` (`server/routes/annotations.py`). Linked annotation pairs now number consecutively — LA001, LA002, LA003 — because both records in a pair share one title string and therefore count as one slot.

## Root Cause Fixed

The old implementation counted all annotation records. After the first LA pair was saved (two records, both titled "LA001"), the next pair's POST saw `len == 2`, returned "LA003", skipping "LA002". The new implementation counts distinct title values starting with the prefix, so the pair occupies exactly one counter slot.

## Key Changes

- `_next_auto_number`: replaced `count = len(annotations) + 1` with a set comprehension `existing = { a.get("fields", {}).get("title", "") for a in annotations if ... .startswith(prefix) }` followed by `count = len(existing) + 1`
- Call site at line 105 unchanged

## Verification

- `grep "len(annotations) + 1" server/routes/annotations.py` → 0 (removed)
- `grep "len(existing) + 1" server/routes/annotations.py` → 1 (present)
- `grep ".startswith(prefix)" server/routes/annotations.py` → 1 (present)

## Self-Check: PASSED

key-files.created:
  - server/routes/annotations.py (modified)
requirements: [ANNOT-05]

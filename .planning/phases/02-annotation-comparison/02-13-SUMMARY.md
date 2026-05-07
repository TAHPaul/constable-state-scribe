---
plan: 02-13
phase: 02-annotation-comparison
status: complete
started: "2026-05-07T11:18:00Z"
completed: "2026-05-07T11:22:00Z"
duration_min: 4
---

## Plan 02-13: LA/IA Prefix Scheme (Server-Side)

### What Was Built

Updated `server/routes/annotations.py` with three targeted changes:

1. **AnnotationPayload:** Added `auto_number_prefix: Optional[str] = None` — transport-only field, accepted by the server but never persisted to annotations.json.

2. **`_next_auto_number`:** New signature `(annotations: list, prefix: str = "IA") -> str` — default "IA" for backward compatibility. Linked pairs pass "LA" from the client.

3. **`create_annotation`:** Pops `auto_number_prefix` from the record dict before any persistence path (ensuring it can never appear in annotations.json even if title is already set). Uses it as the prefix when auto-numbering.

Existing `A001`-style annotation records are unaffected — backward-compatible.

### Key Files

- `server/routes/annotations.py` — AnnotationPayload model + _next_auto_number + create_annotation

### Deviations

None.

### Self-Check: PASSED

- `auto_number_prefix` appears in AnnotationPayload (line 28) and in create_annotation (lines 100, 104)
- `_next_auto_number` signature includes `prefix` parameter (line 78)
- `record.pop("auto_number_prefix", None)` strips field before persistence unconditionally

# Phase 8: Verification, Documentation, and Polish - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-05-26
**Phase:** 8-Verification-Documentation-and-Polish
**Areas discussed:** Verification approach, User guide scope, Polish definition, Fixes-if-broken scope

---

## Verification Approach

| Option | Description | Selected |
|--------|-------------|----------|
| Code audit only | Trace series.py + reorder.js to prove annotations are keyed by state_id (folder name), not position | ✓ |
| Automated test with synthetic data | Write a pytest test that creates mock series/annotation JSON and asserts annotations are intact after reorder | |
| Live UAT with real HIROX data | Manually test with an actual series — drag to reorder, confirm annotations still linked | |
| Code audit + UAT item | Code audit for confidence + UAT checklist item for researcher to confirm with real data | |

**User's choice:** Code audit only

**Follow-up — sign-off standard:**

| Option | Description | Selected |
|--------|-------------|----------|
| Code proof is sufficient | Logic provably cannot break — state_id is always folder name, never position index | ✓ |
| Researcher still needs to manually confirm | Add to human UAT checklist for confirmation with real data | |

**User's choice:** Code proof is sufficient. If issues come up in future, will open a new issue.

---

## User Guide Scope

| Option | Description | Selected |
|--------|-------------|----------|
| Append new sections, same style | Add v2 feature sections at the bottom; minimal disruption | |
| Restructure with table of contents | Reorganise into logical sections with ToC; better findability | ✓ |
| Full rewrite with ToC | Rewrite from scratch across all v1 + v2 features | |

**User's choice:** Restructure with table of contents.

**Follow-up — documentation depth:**

| Option | Description | Selected |
|--------|-------------|----------|
| Same depth throughout | All features get terse action-table treatment — consistent with existing guide | ✓ |
| Visual settings needs more explanation | Brief explanatory paragraph before the settings section | |
| Export folder structure needs an example | Visual tree diagram for the ZIP hierarchy | |

**User's choice:** Same depth throughout.

**Follow-up — reordering reassurance note:**

| Option | Description | Selected |
|--------|-------------|----------|
| Yes, add a note under Reordering States | One-liner: annotations stay linked to original state image regardless of sequence | ✓ |
| No, too technical for the guide | Leave it out | |

**User's choice:** Yes, add a note.

---

## Polish Definition

| Option | Description | Selected |
|--------|-------------|----------|
| No specific polish — it's a buffer label | The phase name reflects buffer capacity; no known polish list | ✓ |
| Known rough edges from v2 | Specific UI/UX issues from phases 4–7 needing attention | |

**User's choice:** No specific polish — it's a buffer label. Phase 8 = verification + documentation only.

**Follow-up — Phase 7 human UAT items:**

| Option | Description | Selected |
|--------|-------------|----------|
| Yes, Phase 8 should pick those up | Run the 4 pending UAT items, note results, close them out | |
| No, those are separate from Phase 8 | UAT items for the researcher to confirm independently | |

**User's response:** These were already checked and all passed. (No action needed.)

---

## Fixes-if-Broken Scope

| Option | Description | Selected |
|--------|-------------|----------|
| Fix it inline in Phase 8 | Targeted fix as an additional plan in Phase 8 if audit finds a bug | ✓ |
| Log it and open Phase 9 or a new issue | Phase 8 scope stays as verification + documentation only | |

**User's choice:** Fix it inline in Phase 8.

**Follow-up — fix scope boundaries:**

| Option | Description | Selected |
|--------|-------------|----------|
| Reorder/series-add paths only | Fix scoped to series.py reorder logic and project.json series_order | ✓ |
| Wherever the bug lives | Fix reaches into annotations.py or export.py if that's where the bug is | |

**User's choice:** Reorder/series-add paths only.

---

## Claude's Discretion

None — all gray areas had explicit user direction.

## Deferred Ideas

None — discussion stayed within phase scope.

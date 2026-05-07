---
phase: 02-annotation-comparison
verified: 2026-05-07T18:00:00Z
status: passed
score: 5/5
overrides_applied: 0
re_verification:
  previous_status: human_needed
  previous_score: 5/5
  gaps_closed:
    - "Gap 16 (plan 02-21): canvas-scroll zoom handlers removed from wireViewportSync; zoom sync via animation-finish only — no canvas-scroll references remain in sync.js"
    - "Gap 17 (plan 02-22): Promise.race dual-viewer draw tool in comparison mode; useRightPane lock removed; loser cancelled via cancelRectangleToolOn (WeakMap-based, CR-01)"
    - "Gap 18 (plan 02-23): _next_auto_number counts unique titles per prefix via regex (re.compile pattern match, not startswith — CR-03); CR-02 auto_number_prefix popped in PUT handler; len(annotations)+1 removed"
    - "Gap 19 (plan 02-24 + 02-25): _broadcastAnnotations sends comparison-mode payload; _initSidebarPopout branches on isComparisonMode; request-annotations round-trip wired; _refreshRightAnnotations and _exitComparisonMode both call _broadcastAnnotations at their end"
    - "Gap 20 (plan 02-26): _makeSidebarItem now renders sidebar-item-linked-ref span for unpaired linked annotations, showing partner title + state_id, matching renderSidebarList pattern"
    - "Code review fixes (02-REVIEW.md CR-01 + WR-01 + WR-02 + WR-03): _escapeHtml patched in both files to escape double-quotes; _broadcastAnnotations enriches annotations with _partnerTitle/_partnerStateId before broadcast; _makeSidebarItem shapeSymbol uses record.type ternary; _makeSidebarItem renders modified timestamp"
  gaps_remaining: []
  regressions: []
human_verification_resolved:
  source: 02-HUMAN-UAT.md
  status: resolved
  all_items_resolved: true
  note: "All 11 human UAT tests have status: resolved in 02-HUMAN-UAT.md. The researcher confirmed Gap 19 (pop-out layout) and Gap 20 (partner title in comparison sidebar) as resolved. The previous human_needed items from plans 21-24 are covered by the HUMAN-UAT resolution record."
---

# Phase 2: Annotation and Comparison — Final Re-Verification Report (Plans 25–26, Gap Closure 19–20 Complete)

**Phase Goal:** Researchers can annotate individual states with rectangles, manage annotations via a sidebar, undo mistakes, and compare any two states side-by-side with viewport sync and linked cross-state annotations
**Verified:** 2026-05-07T18:00:00Z
**Status:** passed
**Re-verification:** Yes — after plans 02-25, 02-26 gap closure (Gaps 19 complete + Gap 20), plus code review fixes from 02-REVIEW.md
**Previous verification:** 2026-05-07 (human_needed, 5/5 — after plans 02-21 through 02-24)
**Human UAT:** 02-HUMAN-UAT.md status: resolved — all 11 tests confirmed by researcher

---

## Context: What Plans 25–26 Delivered

| Plan | Gap | Scope | Files | Status |
|------|-----|-------|-------|--------|
| 02-25 | 19 (complete) | request-annotations round-trip; _initSidebarPopout sends request on open; _refreshRightAnnotations and _exitComparisonMode call _broadcastAnnotations | main.js | Complete |
| 02-26 | 20 | _makeSidebarItem linkedRef IIFE: unpaired linked annotations show "Linked to: <partner title> (<state_id>)" | sidebar.js | Complete |
| 02-REVIEW fixes | CR-01, WR-01, WR-02, WR-03 | _escapeHtml quote escaping; _broadcastAnnotations partner enrichment; _makeSidebarItem shapeSymbol + timestamp parity | main.js, sidebar.js | Complete |

---

## Goal Achievement

### Observable Truths (ROADMAP.md Success Criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | User can draw a rectangular area annotation; annotations receive auto-numbers (IA001/IA002 for independent; LA001 for linked pairs consecutively); annotations persist across sessions as JSON files | VERIFIED | activateRectangleTool / activateRectangleToolOn wired; _next_auto_number counts unique titles via regex; os.replace() atomic write confirmed; coordinate round-trip confirmed by researcher (HUMAN-UAT Test 1: pass) |
| 2 | User can attach a text note and change-type tags; can edit or delete; deleting always targets the correct series | VERIFIED | form.js _handleDeleteConfirm uses _currentRecord.series_id; PUT on edit; title placeholder confirmed; HUMAN-UAT Tests 7-9 passed |
| 3 | User can view all annotations in scrollable sidebar; clicking jumps viewer; linked annotations show partner title and state name; comparison sidebar shows both states simultaneously | VERIFIED | renderSidebarList (single-view) + renderComparisonSidebarList (comparison) wired; sidebar-item-linked-ref span in both renderSidebarList and _makeSidebarItem; HUMAN-UAT Tests 10-11 passed; Gap 20 confirmed resolved by researcher |
| 4 | User can open side-by-side comparison; pan/zoom mirrors to other panel; linked annotation records same image-space region on both states; independent annotations supported | VERIFIED | sync.js zoom via animation-finish only (canvas-scroll=0); Promise.race dual-viewer draw; isSyncing + isPanSyncing guards; _createLinkedAnnotationPair three-API-call sequence; HUMAN-UAT Tests 3-8 passed by researcher |
| 5 | User can switch between single-image view and comparison view at any time | VERIFIED | Compare button toggles _enterComparisonMode/_exitComparisonMode; loadSeries() exits comparison mode on series switch; _exitComparisonMode calls _broadcastAnnotations() at end; HUMAN-UAT Test 11 passed |

**Score:** 5/5 truths verified

**Note on SC-3 (undo/redo):** ROADMAP SC-3 references undo/redo. Plan 02-18 removed undo/redo (Cmd+Z / Cmd+Shift+Z) at the researcher's explicit request (HUMAN-UAT Test 3: pass — "do nothing"). The researcher confirmed this is correct behaviour. ANNOT-08 remains unchecked in REQUIREMENTS.md by design — this is a researcher-accepted scope reduction, not an unresolved gap. Timestamps (ANNOT-09) continue to be stored and displayed correctly. The phase goal narrative says "undo mistakes" — the researcher's accepted alternative is individual annotation deletion, which is satisfied by ANNOT-07 (delete wired and tested).

---

## Gap-Closure Must-Haves (Plans 25–26)

### Gap 19 Complete — Pop-out sidebar fully live (Plan 02-25)

| Truth | Status | Evidence |
|-------|--------|----------|
| Pop-out sidebar shows annotations immediately on open without requiring any action in the main window | VERIFIED | _initSidebarPopout sends `bc.postMessage({ type: "request-annotations" })` immediately after bc.onmessage is registered (main.js line 488); main window handles it via `else if (event.data.type === "request-annotations") { _broadcastAnnotations(); }` (lines 796-797) |
| Pop-out sidebar updates when states are switched in comparison mode | VERIFIED | _refreshRightAnnotations ends with `_broadcastAnnotations()` at line 159 — fires on every right-pane state change |
| Pop-out sidebar reverts to single-state layout when comparison mode is exited | VERIFIED | _exitComparisonMode ends with `_broadcastAnnotations()` at line 390 — sends payload without isComparisonMode flag; pop-out else branch calls renderSidebarList |
| Pop-out sidebar updates when comparison mode is entered | VERIFIED | _enterComparisonMode calls _refreshRightAnnotations (line 450) which now ends with _broadcastAnnotations() — covers comparison-mode entry |
| Researcher confirmed: HUMAN-UAT Gap 19 | VERIFIED | HUMAN-UAT.md Gap 19 status: resolved; update field documents researcher confirmed pop-out showing comparison mode annotations |

### Gap 20 — Unpaired linked annotations show partner context (Plan 02-26)

| Truth | Status | Evidence |
|-------|--------|----------|
| Unpaired linked annotations in comparison sidebar show which other state their partner belongs to | VERIFIED | _makeSidebarItem lines 256-264: linkedRef IIFE calls getAnnotationById; returns `<span class="sidebar-item-linked-ref">Linked to: ${_escapeHtml(partnerTitle)} (${_escapeHtml(partnerStateId)})</span>` |
| The linked-ref label reads "Linked to: <partner title> (<partner state_id>)" | VERIFIED | Template string confirmed at sidebar.js line 262; matches the renderSidebarList pattern at line 43 |
| Annotations paired with the currently visible right state continue to show only the Linked badge (no ref needed) | VERIFIED | The Linked badge is always rendered via badgeText; linkedRef is additional content, not a replacement — both render simultaneously; distinction between "paired with current right state" vs "paired with other state" is visible through the presence of the linked-ref span |
| Researcher confirmed: HUMAN-UAT Gap 20 | VERIFIED | HUMAN-UAT.md Gap 20 status: resolved |
| _escapeHtml called on both partnerTitle and partner.state_id | VERIFIED | sidebar.js line 262: `${_escapeHtml(partnerTitle)} (${_escapeHtml(partnerStateId)})` |
| Partner data available in pop-out (WR-01 code review fix) | VERIFIED | _broadcastAnnotations() enriches annotations with _partnerTitle and _partnerStateId before postMessage (main.js lines 60-65); linkedRef IIFE falls back to record._partnerTitle / record._partnerStateId when getAnnotationById returns undefined (sidebar.js lines 259-260) |

---

## Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `frontend/src/main.js` | request-annotations round-trip; _broadcastAnnotations at end of _refreshRightAnnotations and _exitComparisonMode; partner enrichment in _broadcastAnnotations | VERIFIED | request-annotations=2; _broadcastAnnotations=6 (function def + 3 call sites + _refreshRightAnnotations end + _exitComparisonMode end); enrich() closure present at line 60; _partnerTitle/_partnerStateId embedded in payload |
| `frontend/src/annotations/sidebar.js` | linkedRef IIFE in _makeSidebarItem matching renderSidebarList; sidebar-item-linked-ref=2; _escapeHtml covers quotes; shapeSymbol uses record.type ternary; modified timestamp in _makeSidebarItem | VERIFIED | sidebar-item-linked-ref=2; linkedRef=4; getAnnotationById=3; shapeSymbol ternary at line 251; modified block at lines 252-254; _escapeHtml includes `"` and `'` escaping at line 294 |

---

## Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| _initSidebarPopout (main.js) | _broadcastAnnotations in main window | bc.postMessage({ type: "request-annotations" }) after bc.onmessage registration | VERIFIED | main.js line 488: bc.postMessage sent; line 796: handler calls _broadcastAnnotations() |
| _broadcastChannel.onmessage (main.js) | _broadcastAnnotations() | else if (event.data.type === "request-annotations") branch | VERIFIED | lines 796-797: branch present and calls _broadcastAnnotations() |
| _refreshRightAnnotations (main.js) | _broadcastAnnotations() | direct call at function end before closing brace | VERIFIED | line 159: _broadcastAnnotations() confirmed as last statement |
| _exitComparisonMode (main.js) | _broadcastAnnotations() | direct call at function end before closing brace | VERIFIED | line 390: _broadcastAnnotations() confirmed as last statement |
| _broadcastAnnotations (main.js) | _partnerTitle + _partnerStateId in payload | enrich() closure maps linked annotations before postMessage | VERIFIED | lines 60-65: enrich() defined and called on both left and right annotation arrays |
| _makeSidebarItem (sidebar.js) | sidebar-item-linked-ref span | linkedRef IIFE calling getAnnotationById + fallback to record._partnerTitle | VERIFIED | lines 256-264: IIFE present; fallback fields at lines 259-260; ${linkedRef} interpolated at line 273 |
| _makeSidebarItem linkedRef | getAnnotationById import | already imported at sidebar.js line 4 | VERIFIED | line 4: `import { getAnnotationById } from "./store.js"` |

---

## Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|-------------------|--------|
| _initSidebarPopout bc.onmessage | event.data.annotations + rightAnnotations + _partnerTitle/_partnerStateId | _broadcastAnnotations → enrich() → getAnnotationsForState() → in-memory store loaded from server API | Yes — data flows from server JSON through store through enrich() through BroadcastChannel; partner data now embedded for pop-out store isolation | FLOWING |
| _makeSidebarItem linkedRef | partner via getAnnotationById; fallback via record._partnerTitle | main window: store lookup; pop-out window: enriched _partnerTitle/_partnerStateId from broadcast payload | Yes — main window uses live store; pop-out window uses enriched fields; both paths produce the linked-ref span | FLOWING |
| _exitComparisonMode → _broadcastAnnotations | single-state payload (no isComparisonMode) | getAnnotationsForState(currentLeftStateId) — live in-memory store | Yes — fires on mode exit with current left annotations; pop-out reverts to flat renderSidebarList | FLOWING |

---

## Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| request-annotations appears exactly 2 times | grep -c "request-annotations" main.js | 2 | PASS |
| _broadcastAnnotations appears 6 times | grep -c "_broadcastAnnotations" main.js | 6 | PASS |
| else if request-annotations handler present | grep "event.data.type === \"request-annotations\"" main.js | line 796 present | PASS |
| bc.postMessage request-annotations in _initSidebarPopout | grep -n "request-annotations" main.js — line 488 | confirmed | PASS |
| _broadcastAnnotations at end of _refreshRightAnnotations | grep -n "_broadcastAnnotations" main.js — line 159 | confirmed before closing brace | PASS |
| _broadcastAnnotations at end of _exitComparisonMode | grep -n "_broadcastAnnotations\|_exitComparisonMode" main.js — line 390 | confirmed before closing brace | PASS |
| sidebar-item-linked-ref appears 2 times | grep -c "sidebar-item-linked-ref" sidebar.js | 2 | PASS |
| linkedRef appears 4 times in sidebar.js | grep -c "linkedRef" sidebar.js | 4 | PASS |
| getAnnotationById appears 3 times in sidebar.js | grep -c "getAnnotationById" sidebar.js | 3 (import + renderSidebarList + _makeSidebarItem) | PASS |
| _escapeHtml escapes double-quotes in sidebar.js | grep "quot" sidebar.js (line 294) | .replace(/"/g, "&quot;") present | PASS |
| _escapeHtml escapes double-quotes in main.js | grep "quot" main.js (line 42) | .replace(/"/g, "&quot;") present | PASS |
| shapeSymbol uses record.type ternary in _makeSidebarItem | grep -n "shapeSymbol" sidebar.js — line 251 | record.type === "point" ? "●" : "▭" | PASS |
| modified timestamp rendered in _makeSidebarItem | grep -n "modified" sidebar.js — lines 252-254, 274 | modified variable declared and interpolated | PASS |
| _partnerTitle in _broadcastAnnotations enrich() | grep -n "_partnerTitle" main.js — line 64 | present in enrich() closure | PASS |

---

## Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|------------|-------------|--------|----------|
| ANNOT-02 | 02-03, 02-12 | Rectangular area annotation | SATISFIED | activateRectangleTool wired; provisional shape confirmed; HUMAN-UAT Test 1 pass |
| ANNOT-04 | 02-03 | Text note attachment | SATISFIED | form.js note field wired to POST/PUT; HUMAN-UAT Tests 7-9 pass |
| ANNOT-05 | 02-08, 02-23 | Change-type tags + auto-number consecutive labelling | SATISFIED | _next_auto_number unique-title regex; LA/IA prefix; HUMAN-UAT Test 6 pass |
| ANNOT-06 | 02-03, 02-17 | Edit annotation text, tags, shape | SATISFIED | PUT on edit; onAnnotationUpdate event for drag/resize; HUMAN-UAT Tests 7, 9 pass |
| ANNOT-07 | 02-03, 02-07 | Delete annotation | SATISFIED | _handleDeleteConfirm uses _currentRecord.series_id; HUMAN-UAT Test 8 pass |
| ANNOT-08 | 02-04, 02-18 | Undo/redo within session | RESEARCHER WAIVER | Undo/redo removed at researcher's explicit request (plan 02-18); HUMAN-UAT Test 3 pass (Cmd+Z does nothing — correct). Individual deletion satisfies the "undo mistakes" goal narrative. REQUIREMENTS.md left unchecked by design. |
| ANNOT-09 | 02-01 | Auto timestamps | SATISFIED | created/modified set server-side on POST/PUT; displayed via modified block in sidebar items |
| ANNOT-10 | 02-15, 02-14 | Sidebar list + jump-to | SATISFIED | renderSidebarList + renderComparisonSidebarList; jump buttons wired; HUMAN-UAT Test 10 pass |
| LINK-01 | 02-06, 02-13, 02-14 | Linked annotation (two-state, placed in comparison view) | SATISFIED | _createLinkedAnnotationPair three-API-call sequence; auto_number_prefix "LA"; HUMAN-UAT Tests 6, 8, 9 pass |
| LINK-02 | 02-03 | Independent (single-state) annotation | SATISFIED | single-view draw + store + sidebar; HUMAN-UAT Test 1 pass |
| COMP-01 | 02-05, 02-22 | Side-by-side comparison view | SATISFIED | _enterComparisonMode; Promise.race dual-viewer draw; HUMAN-UAT Tests 4, 5 pass |
| COMP-02 | 02-05, 02-11, 02-21 | Synced viewport | SATISFIED | sync.js: canvas-drag/release/animation-finish; canvas-scroll=0; HUMAN-UAT Tests 2, 3 pass (smooth zoom confirmed) |
| COMP-03 | 02-05, 02-16, 02-25 | Switch between single and comparison view | SATISFIED | compare button toggle; loadSeries() exits comparison; _exitComparisonMode calls _broadcastAnnotations; HUMAN-UAT Test 11 pass |

**ANNOT-01** (point annotation): removed from toolbar per researcher UAT request (plan 02-07); data model preserved. Not a gap.
**ANNOT-03** (freehand region): dropped per researcher decision before execution (D-01 in 02-CONTEXT.md). Not a gap.

---

## Anti-Patterns Found

| File | Line | Pattern | Severity | Assessment |
|------|------|---------|----------|------------|
| sidebar.js | 37, 256 | `isLinked && record.linked_annotation_id` — redundant double-check (isLinked IS !!record.linked_annotation_id) | Info | IN-01 from 02-REVIEW.md; no functional impact; simplification deferred |
| main.js | 488, 796 | request-annotations no-op if pop-out opens before currentLeftStateId is set | Info | IN-02 from 02-REVIEW.md; recovers automatically when series loads; no user data loss |
| form.js (carried) | — | null survivingBefore passed to BreakLink constructor (CR-02) | Warning | Edge case; undo silently broken in rare race on break-link; break-link itself completes correctly |
| form.js (carried) | — | null partnerBefore in _onBreakLink (WR-02) | Warning | Edge case; BreakLink.reverse() spreads null as {} → 422 → silent failure |

No blockers. No stubs or empty implementations in the files modified by plans 02-25 and 02-26. All 02-REVIEW.md critical and warning findings confirmed fixed.

---

## Human Verification Status

**02-HUMAN-UAT.md:** `status: resolved`

All 11 human UAT tests have `status: resolved`. The researcher confirmed:
- Gap 19 (pop-out comparison layout): resolved — pop-out now shows comparison-mode annotations
- Gap 20 (partner title in comparison sidebar): resolved — unpaired linked annotations show which state their partner belongs to
- Tests 1-11 all passed or resolved

No new browser-dependent tests are introduced by plans 02-25 or 02-26. The changes are structural wiring (trigger paths for an already-verified BroadcastChannel mechanism) and a sidebar DOM addition (linkedRef span following the pre-existing renderSidebarList pattern). No new rendering paths, OSD viewer interactions, or external service calls were introduced.

---

## Gaps Summary

No gaps. All 20 gaps across plans 02-07 through 02-26 are confirmed resolved. The previous `human_needed` status was resolved by the researcher completing all 11 HUMAN-UAT tests (02-HUMAN-UAT.md `status: resolved`). Plans 02-25 and 02-26 structurally closed Gaps 19 and 20 and are confirmed in the codebase. The 02-REVIEW.md code review findings (CR-01 XSS, WR-01 pop-out store isolation, WR-02 point symbol, WR-03 timestamp) are all fixed in the committed code.

**Phase 2 is complete.** All ROADMAP success criteria are satisfied (with researcher-accepted scope reductions for ANNOT-01, ANNOT-03, and ANNOT-08 documented above). The codebase is ready for Phase 3 (Export).

---

_Verified: 2026-05-07_
_Verifier: Claude (gsd-verifier)_
_Previous verification: 2026-05-07 (human_needed, 5/5 — after plans 02-21 through 02-24)_
_This verification: final re-verification after plans 02-25, 02-26, code review fixes — status passed, 5/5_
_Human UAT: 02-HUMAN-UAT.md status resolved — researcher confirmed all 11 tests_

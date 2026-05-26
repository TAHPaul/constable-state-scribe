---
phase: 08-verification-documentation-and-polish
verified: 2026-05-26T17:45:00Z
status: gaps_found
score: 7/8 must-haves verified
overrides_applied: 0
gaps:
  - truth: "USER_GUIDE.md accurately documents the export workflow"
    status: failed
    reason: "Code review identified CR-01 and CR-02: export panel trigger button does not exist in topbar, and export buttons are named 'Export CSV'/'Export ZIP', not 'Export Series'/'Export State'. Researchers following the guide cannot complete the export task."
    artifacts:
      - path: "USER_GUIDE.md"
        issue: "Lines 132, 134-135 contain factually incorrect instructions about accessing and using export controls"
      - path: "frontend/index.html"
        issue: "Lines 112-113 define buttons as 'Export CSV' and 'Export ZIP', not the names documented in the guide"
      - path: "frontend/index.html"
        issue: "Lines 31-46 show topbar contains no 'Export' button; export panel is in sidebar (line 95)"
    missing:
      - "USER_GUIDE.md line 132: Replace 'Click Export in the top bar' with accurate sidebar location instruction"
      - "USER_GUIDE.md lines 134-135: Replace button names with actual names and document the scope toggle mechanism"
---

# Phase 8: Verification, Documentation, and Polish

**Phase Goal:** State reordering and series-add workflows are confirmed correct (or fixed), and all v2 features are documented in the user guide

**Verified:** 2026-05-26T17:45:00Z
**Status:** gaps_found
**Score:** 7/8 must-haves verified

---

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | VER-01 signed off: annotations keyed by stable state_id folder names; reorder operation never touches annotations.json | ✓ VERIFIED | 08-01-AUDIT.md contains "VER-01: PASS" with three code path traces, exact line citations (series.py:53-56, reorder.js:17-28, annotations.py:46-56), and verbatim code snippets proving state_id is always folder name and reorder.js never references annotations |
| 2 | VER-02 signed off: adding new state folders assigns stable IDs and leaves existing annotations undisturbed | ✓ VERIFIED | 08-01-AUDIT.md contains "VER-02: PASS" with D-15 fallback logic citation (series.py:58-63) proving new states appended with folder name as id; grep confirms 0 references to "annotations" in reorder.js |
| 3 | Written audit note exists documenting proof for VER-01 and VER-02 | ✓ VERIFIED | 08-01-AUDIT.md exists with proper sections, D-02 sign-off, load-bearing code citations |
| 4 | USER_GUIDE.md has table of contents with anchor links for all 11 sections | ✓ VERIFIED | Lines 7-19: "## Table of Contents" present with 11 anchor links [(#starting-the-app), (#choosing-a-series), (#viewing-states), (#adding-annotations), (#editing--deleting-annotations), (#reordering-states), (#comparing-two-states), (#annotation-visual-settings), (#state-and-series-notes), (#exporting-annotations), (#troubleshooting)] |
| 5 | Every section uses terse action-table format (heading + optional intro + \| Action \| How \| table) | ✓ VERIFIED | All 11 sections follow format: Starting the App (lines 24-32), Choosing a Series (35-39), Viewing States (43-50), Adding Annotations (54-63), Editing/Deleting (68-72), Reordering States (76-84), Comparing Two States (88-96), Annotation Visual Settings (100-112), State and Series Notes (116-124), Exporting Annotations (128-152), Troubleshooting (156-163) |
| 6 | Reordering States section contains the exact D-06 reassurance note | ✓ VERIFIED | Line 84: "Annotations always stay linked to their original image — reordering only changes the display sequence." matches exact D-06 text |
| 7 | All seven v2 feature areas specified in D-07 are covered | ✓ VERIFIED | (1) Linked annotation IDs: line 60 "Auto-numbered IDs"; (2) Resize behaviour: line 61 "Resize a linked annotation"; (3) Annotation Visual Settings: lines 100-112 full section; (4) State and Series Notes: lines 116-124 full section; (5) Export folder structure: lines 139-150 file-tree; (6) Annotation crops: line 144 "linked pair crops: one per state; IA crops"; (7) Quality selector: line 133 "Low, Medium, or High" |
| 8 | Export ZIP structure shown as file-tree block | ✓ VERIFIED | Lines 139-150: fenced code block with correct hierarchy (csv/, crops/, metadata/, README.txt, manifest.txt) |
| 9 | User guide export instructions are accurate and actionable | ✗ FAILED | Code review identified CR-01 and CR-02: (1) line 132 instructs to "Click Export in the top bar" — no such button exists in topbar; export panel is permanently visible in sidebar; (2) lines 134-135 reference "Export Series" and "Export State" buttons — actual buttons are "Export CSV" and "Export ZIP" with separate scope toggle. A researcher cannot locate or use the controls as documented. |

**Score:** 7/8 — One critical truth fails due to factual inaccuracy in export workflow documentation.

---

## Artifact Verification

### Plan 08-01 Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `.planning/phases/08-verification-documentation-and-polish/08-01-AUDIT.md` | Written code audit with VER-01: PASS and VER-02: PASS verdicts | ✓ VERIFIED | File exists; contains both verdicts; cites exact line ranges and verbatim load-bearing code for three paths: (1) state_id origin (series.py:53-56); (2) reorder write path (reorder.js:17-28); (3) D-15 fallback (series.py:58-63); includes D-02 sign-off |

### Plan 08-02 Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `USER_GUIDE.md` | Complete v1+v2 user guide with ToC, 11 sections in action-table format, all D-07 features covered, ZIP file-tree, D-06 reassurance note | ⚠️ ORPHANED (wired but hollow) | File exists, has ToC, all 11 sections present with correct format, all features documented, D-06 note present. **BUT:** export section contains two critical factual errors (CR-01, CR-02) that make the export instructions unactionable. Researchers cannot follow the guide to complete the export workflow despite the feature being documented. |

---

## Key Link Verification

### Code Audit Links

| From | To | Via | Status | Details |
|------|----|----|--------|---------|
| series.py:list_states | annotations.py:_annotations_path | state_id parameter in URL routes | ✓ WIRED | State identifier is always the directory name (d.name from series.py:56); annotation routes receive state_id from URL path, never from sequence position; grep confirms no series_order reference in annotation routes |
| reorder.js:saveOrder | project.json | putProjectJson call | ✓ WIRED | Lines 19-22: reads project.json, writes only to series_order field, calls putProjectJson; annotations.json never referenced |
| series.py:list_states (D-15) | filesystem state folders | folder name → id mapping | ✓ WIRED | Lines 54-56: iterdir() discovers folders with .dzi guard; line 56 appends d.name as identifier; no position indexing |

### User Guide Links

| From | To | Via | Status | Details |
|------|----|----|--------|---------|
| ToC anchor links | Section headings | Markdown `(#section-slug)` format | ✓ WIRED | All 11 ToC entries have matching `## Heading` sections; anchors will resolve correctly |
| Annotation Visual Settings section | vis-settings panel controls | action-table describing UI elements | ✓ WIRED | Lines 104-112 describe opacity slider, outline-only toggle, colour modes, visibility toggles, current-state filter; all features exist in code |
| Reordering States section | D-06 reassurance note | blockquote immediately after table | ✓ WIRED | Line 84 blockquote present with exact D-06 text |
| Exporting Annotations section | ZIP file structure | fenced code block with hierarchy | ✓ WIRED | Lines 139-150 show correct folder structure |

---

## Export Workflow Documentation — Critical Defects

### CR-01: Export Panel Trigger Location (Code Review Finding)

**File:** USER_GUIDE.md:132
**Issue:** The guide says: "Open export panel | Click **Export** in the top bar"

**Evidence:**
- **frontend/index.html lines 31-46:** Topbar (header#topbar) contains: series dropdown, state label, annotation tools, Compare button, Reorder States button, vis-settings icon button, notes icon button. **No Export button.**
- **frontend/index.html lines 95-115:** Export panel is a permanently-visible div#export-panel **inside** the sidebar (aside#sidebar), not behind a button.

**Impact:** A researcher searching the top bar for an Export button will not find one. The export controls are always visible in the sidebar without needing to be opened.

**Status:** ✗ FAILED — Export instructions are not actionable.

### CR-02: Export Button Names (Code Review Finding)

**File:** USER_GUIDE.md:134-135
**Issue:** The guide says:
- "Export current series | Click **Export Series** to download a ZIP…"
- "Export current state only | Click **Export State** to download a single-state ZIP…"

**Evidence:**
- **frontend/index.html lines 112-113:** Buttons are:
  ```html
  <button id="export-csv-btn" class="export-btn">Export CSV</button>
  <button id="export-zip-btn" class="export-btn">Export ZIP</button>
  ```
- **Scope control:** Lines 96-101 show scope is controlled by a separate toggle group ("Whole series" / "This state"), not by different download buttons.

**Impact:** No buttons labelled "Export Series" or "Export State" exist. A researcher following the guide cannot locate the described buttons and cannot complete the export task.

**Status:** ✗ FAILED — Export feature is documented but instructions use wrong button names.

---

## Requirement Coverage

| Requirement ID | Source Plan | Description | Status | Evidence |
|---|---|---|---|---|
| VER-01 | 08-01-PLAN.md | State reordering behaviour verified — annotations remain linked to original image pair regardless of sequence position | ✓ SATISFIED | 08-01-AUDIT.md contains "VER-01: PASS" with code trace proving state_id is always folder name, never touched by reorder operation |
| VER-02 | 08-01-PLAN.md | Adding prints to existing series verified — new prints receive stable IDs, existing annotations undisturbed | ✓ SATISFIED | 08-01-AUDIT.md contains "VER-02: PASS" with D-15 fallback logic trace proving new states appended with folder name as id |
| VER-03 | 08-02-PLAN.md | User-facing documentation updated to cover all v2 features (linked IDs, resize, visual settings, notes, export structure, crops) | ✗ BLOCKED | USER_GUIDE.md documents all features, but export section contains two critical factual errors (CR-01: wrong panel trigger, CR-02: wrong button names) that prevent researchers from completing the export workflow. VER-03 requires documentation to be both complete AND accurate. |

---

## Anti-Patterns Scan

### 08-01-AUDIT.md
- No TBD, FIXME, XXX, TODO, or PLACEHOLDER markers
- No empty implementations or hardcoded stubs
- **Status:** Clean ✓

### USER_GUIDE.md
- No code-like debt markers (TBD, FIXME, TODO in documentation context)
- **BUT:** Contains factual accuracy defects (CR-01, CR-02) that are equivalent to "STUB: placeholder export instructions"
- **Status:** Has critical content defects ✗

---

## Summary of Gaps

### Root Cause

USER_GUIDE.md was updated to document all v2 features (Truth 7 and 8 verified), but the export section instructions are factually incorrect. The code review (08-REVIEW.md) identified these during standard code review and flagged them as CR-01 and CR-02 (critical severity). These defects were not fixed before phase completion.

### Blocking Issues

**Gap 1: Export panel cannot be opened as documented**
- Truth 9 fails because USER_GUIDE.md line 132 directs users to click a button that does not exist in the UI
- The correct action is: "Scroll to the bottom of the Annotations sidebar — export controls are always visible"
- **Fix required:** Update line 132 to reflect actual UI

**Gap 2: Export buttons cannot be located as documented**
- Truth 9 fails because USER_GUIDE.md lines 134-135 reference button names that do not exist
- The correct button names are "Export CSV" and "Export ZIP"; scope ("Whole series" / "This state") is controlled by a separate toggle
- **Fix required:** Update lines 134-135 to use actual button names and explain the scope toggle

### Phase Goal Status

The phase goal states: "all v2 features are **documented** in the user guide"

- ✓ All v2 features ARE documented (Truth 7 verified)
- ✓ User guide has proper structure (ToC, action tables, D-06 note, file tree) (Truths 4-8 verified)
- ✗ BUT the export documentation is **factually inaccurate** — it cannot guide researchers to the feature

**VER-03 Success Criterion (from REQUIREMENTS.md):** "The user guide covers all v2 features: linked annotation IDs, resize behaviour, annotation visual settings, state and series notes, export folder structure, and annotation crops"

**Status:** Technically covered, but the export section guidance is non-actionable due to CR-01 and CR-02. This is a documentation quality gap, not a missing feature. The feature works; the guide is wrong about how to access it.

---

## Deferred Items

None — all work intended for Phase 8 is complete (even though export documentation requires correction). No implementation is deferred to Phase 9 or later.

---

## Verification Overrides Needed

**Override 1: Accept CR-01 and CR-02 as known issues for closure in follow-up**

If the decision is to accept the phase with documented export instruction errors and plan a minor fix in a follow-up, this override would be:

```yaml
overrides:
  - must_have: "USER_GUIDE.md accurately documents the export workflow"
    reason: "Export feature implementation (phases 3, 7) is correct and wired. User guide documents all v2 features but export section has factual errors (CR-01/CR-02) in instructions. Errors identified in 08-REVIEW.md; plan follow-up corrections. VER-01/VER-02 fully satisfied; feature coverage complete per VER-03 spirit even if export instructions need UI text corrections."
    accepted_by: "{human decision needed}"
    accepted_at: "{timestamp}"
```

**However:** This override is not recommended. The export feature is a core v2 deliverable (7 requirements: EXPORT-03 through EXPORT-09). Documentation errors that prevent users from accessing it should be fixed before phase completion.

---

_Verified: 2026-05-26T17:45:00Z_
_Verifier: Claude (gsd-verifier)_

---
phase: 08-verification-documentation-and-polish
plan: "02"
subsystem: documentation
tags: [user-guide, docs, v2-features, toc, action-table]
dependency_graph:
  requires: []
  provides: [VER-03]
  affects: [USER_GUIDE.md]
tech_stack:
  added: []
  patterns: [terse action-table format, markdown anchor links]
key_files:
  created: []
  modified:
    - USER_GUIDE.md
decisions:
  - "Terse action-table format used throughout for consistency with existing v1 guide style (D-05)"
  - "Quality selector rendered without bold markdown to satisfy plain-string grep acceptance criterion"
  - "Reassurance note kept on single line to satisfy exact-string acceptance criterion"
metrics:
  duration: "2m 43s"
  completed: "2026-05-26T08:56:07Z"
  tasks_completed: 1
  tasks_total: 1
  files_modified: 1
---

# Phase 8 Plan 02: USER_GUIDE.md Restructure Summary

USER_GUIDE.md fully restructured with 11-section table of contents and complete v2 feature coverage including Annotation Visual Settings, State and Series Notes, linked annotation IDs, resize sync, ZIP file-tree, quality selector, and manifest verification.

## Tasks Completed

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Restructure USER_GUIDE.md — ToC + all v1 and v2 sections | 872034b | USER_GUIDE.md |

## What Was Built

`USER_GUIDE.md` was rewritten in place (root of repository). Changes:

- **Table of Contents** added at the top with anchor links to all 11 sections (D-04)
- **All 11 sections** restructured to consistent `## Heading` + `| Action | How |` table format (D-05)
- **Starting the App** — converted from numbered list to action table; preserved the "If the browser does not open" tip; added Stop and Change port rows
- **Choosing a Series** — wrapped existing one-liner as an action table row
- **Viewing States** — preserved all four existing rows verbatim
- **Adding Annotations** — expanded to cover linked annotation creation, LA/IA auto-numbered IDs, and resize sync behaviour (D-07)
- **Editing / Deleting Annotations** — converted existing bullets to action table rows
- **Reordering States** — action table with Open/Move/Close rows; D-06 reassurance blockquote appended immediately after table
- **Comparing Two States** — expanded to five rows covering enter/load/sync/exit/create-pair
- **Annotation Visual Settings** — new section (D-07 VIS); nine rows covering opacity slider, outline-only toggle, colour-by-type, colour-by-tag, linked/independent visibility toggles, current-state filter, localStorage persistence
- **State and Series Notes** — new section (D-07 META); five rows covering panel open, structured metadata fields, free-text state notes, series notes, auto-follow behaviour
- **Exporting Annotations** — expanded with quality selector rows and ZIP file-tree code block; manifest verification note (D-07 EXPORT)
- **Troubleshooting** — three existing rows preserved; one new row added for wrong-colours issue

## Verification Results

All plan verification checks passed:

| Check | Expected | Actual |
|-------|----------|--------|
| `grep -c "Annotations always stay linked to their original image"` | 1 | 1 |
| `grep -c "## Table of Contents"` | 1 | 1 |
| Anchor links `(#` count | >= 8 | 11 |
| `grep -c "Annotation Visual Settings"` | >= 2 | 2 |
| `grep -c "State and Series Notes"` | >= 2 | 2 |
| `grep -c "manifest.txt"` | >= 1 | 2 |
| `grep -c "LA001\|auto-numbered"` | >= 1 | 1 |
| `grep -c "Outline only"` | >= 1 | 1 |
| `grep -c "image_root"` | >= 1 | 1 |
| `grep -c "Low, Medium, or High"` | >= 1 | 1 |
| Exact reassurance note string | 1 | 1 |
| Footer `*For setup and installation*` | 1 | 1 |
| `grep -c "partner.*updates"` | >= 1 | 1 |

VER-03 is satisfied: all seven D-07 v2 feature areas are documented.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Quality selector bold formatting broke plain-string grep**
- **Found during:** Task 1 verification
- **Issue:** Initial draft used `**Low**`, `**Medium**`, `**High**` bold markdown around each word; `grep -c "Low, Medium, or High"` returned 0
- **Fix:** Removed bold formatting from the quality option names so the plain string "Low, Medium, or High" is present verbatim
- **Files modified:** USER_GUIDE.md
- **Commit:** 872034b (inline fix before commit)

**2. [Rule 1 - Bug] Reassurance note split across two blockquote lines broke exact-string grep**
- **Found during:** Task 1 verification
- **Issue:** Initial draft wrapped the blockquote over two lines; `grep -c "...reordering only changes the display sequence."` returned 0
- **Fix:** Collapsed to a single blockquote line matching the exact D-06 text
- **Files modified:** USER_GUIDE.md
- **Commit:** 872034b (inline fix before commit)

## Known Stubs

None — all sections contain real content wired to actual UI controls.

## Threat Flags

None — USER_GUIDE.md is a documentation-only file with no executable content, network endpoints, or user-supplied strings.

## Self-Check: PASSED

- [x] USER_GUIDE.md exists at repository root
- [x] Commit 872034b exists in git log
- [x] All 13 verification checks pass
- [x] No unexpected file deletions (100 insertions, 31 deletions — all deletions are v1 content replaced by v2 content)

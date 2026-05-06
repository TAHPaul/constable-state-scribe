---
phase: 02-annotation-comparison
verified: 2026-05-06T00:00:00Z
status: human_needed
score: 5/5 must-haves verified
overrides_applied: 0
human_verification:
  - test: "Draw a rectangle annotation, save it, reload the page, confirm annotation persists and renders on the correct image location"
    expected: "Annotation reappears with correct image-pixel coordinates — shape overlays the same region after reload"
    why_human: "Coordinate round-trip (image-pixel space through Annotorious) requires browser + live tile server to verify; cannot confirm programmatically from static analysis"
  - test: "Press Cmd+Z immediately after saving an annotation; confirm the annotation disappears from sidebar and viewer"
    expected: "Annotation removed from overlay and sidebar list; a second Cmd+Z is a no-op; Cmd+Shift+Z restores it"
    why_human: "Undo stack is session-only and in-memory; command execution requires live browser with OSD viewer open"
  - test: "Enter comparison mode (click Compare), Ctrl+click a filmstrip item to load a state into the right viewer, pan in the left viewer"
    expected: "Right viewer mirrors the pan instantly with no jitter, no CPU spike, no lag beyond one frame"
    why_human: "Viewport sync real-time behaviour cannot be verified statically; requires two live OSD viewers"
  - test: "In comparison mode, draw a rectangle annotation in the left viewer; verify two records with cross-referenced linked_annotation_id fields are created"
    expected: "DevTools Network shows POST (left) → POST (right) → PUT (left); annotations.json contains both records with left.linked_annotation_id === right.id and vice versa"
    why_human: "Three-API-call linked placement requires a running server and Annotorious drawing tool"
  - test: "Click the sidebar pop-out button; add a new annotation in the main window; confirm the pop-out updates in real time"
    expected: "Pop-out sidebar list updates within one _refreshAnnotations cycle; clicking an item in pop-out navigates the main viewer"
    why_human: "BroadcastChannel behaviour requires two browser windows open simultaneously"
---

# Phase 2: Annotation and Comparison — Verification Report

**Phase Goal:** Researchers can annotate individual states with points and rectangles, manage annotations via a sidebar, undo mistakes, and compare any two states side-by-side with viewport sync and linked cross-state annotations
**Verified:** 2026-05-06
**Status:** human_needed
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths (from ROADMAP.md Success Criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | User can place a point or rectangular area annotation; annotations persist across sessions as JSON files | ? UNCERTAIN (human) | Point tool: canvas-click two-step chain implemented in main.js (lines 549–551). Rectangle tool: activateRectangleTool() promise in overlay.js wired in main.js. Persistence: _save_annotations() uses os.replace() atomic write in annotations.py. Coordinate correctness in browser requires human test. |
| 2 | User can attach text note and change-type tags; later edit or delete | ✓ VERIFIED | form.js: _renderFields builds text/tags inputs from project.json annotation_fields; _handleSave calls putAnnotation on edit, deleteAnnotation on delete with inline confirmation; _ensureProjectJsonDefaults initialises vocabulary/annotation_fields on first POST |
| 3 | User can undo/redo within session (Cmd+Z / Cmd+Shift+Z); annotations display with timestamps | ✓ VERIFIED | undo.js: execute/undo/redo/clearStack; four command classes PlaceAnnotation, EditAnnotation, DeleteAnnotation, BreakLink (+ PlaceLinkedPair); keyboard handler in main.js lines 421–431 with metaKey/ctrlKey detection; timestamps: server assigns ISO created/modified in annotations.py lines 80–82, 94–96 |
| 4 | User can view all annotations for a state in scrollable sidebar; clicking jumps viewer to annotation | ✓ VERIFIED | sidebar.js: renderSidebarList renders items with shape symbol, title, badge, tags, timestamp; highlightSidebarItem with smooth scroll; main.js _jumpToAnnotation uses imageToViewportCoordinates + panTo for point, imageToViewportRectangle + fitBoundsWithConstraints for rectangle (lines 116–133) |
| 5 | User can open side-by-side comparison, sync viewport, place linked annotations, and place independent annotations | ? UNCERTAIN (human) | Structure VERIFIED: _enterComparisonMode/_exitComparisonMode implemented; wireViewportSync with isSyncing flag-guard in sync.js (try/finally pattern); _createLinkedAnnotationPair three-API-call sequence (lines 288–345) with PlaceLinkedPair undo; single-view falls back to openFormForNew with linked_annotation_id: null. Real-time sync correctness requires human verification. |

**Score:** 5/5 truths verified (3 fully verified, 2 verified structurally but require browser confirmation)

### Note on ANNOT-03 (Freehand)

REQUIREMENTS.md maps ANNOT-03 to Phase 2 but ROADMAP.md Phase 2 note explicitly states: "ANNOT-03 (freehand) dropped — researcher confirmed not needed (D-01 in 02-CONTEXT.md)". ANNOT-03 is not in the phase requirement IDs. This is an intentional scope reduction, not a gap.

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `server/routes/annotations.py` | CRUD route handlers for annotations.json per series | ✓ VERIFIED | All four routes present; AnnotationPayload Pydantic model; _save_annotations uses os.replace() atomic write; safe_path traversal protection; Python import confirms no errors |
| `server/main.py` | annotation_routes registered before app.mount | ✓ VERIFIED | Line 33: `app.include_router(annotation_routes.router)` precedes app.mount on lines 41–42 |
| `frontend/src/api/client.js` | fetch wrappers: getAnnotations, postAnnotation, putAnnotation, deleteAnnotation | ✓ VERIFIED | All four exported; encodeURIComponent on all path params; deleteAnnotation omits r.json() (204 no body) |
| `frontend/src/annotations/store.js` | In-memory cache; load/add/update/remove; BroadcastChannel | ✓ VERIFIED | All exports present; loadAnnotations, getAnnotationsForState, getAnnotationById, addAnnotation, updateAnnotation, removeAnnotation, clearAnnotations, initBroadcast |
| `frontend/src/annotations/overlay.js` | Annotorious init, rectangle drawing, setStyle | ✓ VERIFIED | initOverlay, activateRectangleTool (promise), setOverlayAnnotations, addAnnotoriousShape, removeAnnotoriousShape, buildAnnotoriousShape, onAnnotationClick, getAnno — all exported; coordinate comment documents image-pixel space |
| `frontend/src/annotations/form.js` | Placement/edit form with CRUD, tag autocomplete, vocabulary editor | ✓ VERIFIED | initForm, openForm, openFormForNew, closeForm, updateFormContext exported; _onBreakLink module var; _handleSave passes previousRecord; _handleDeleteConfirm passes full record to _onDelete and both records to _onBreakLink |
| `frontend/src/annotations/sidebar.js` | Sidebar list render; item click | ✓ VERIFIED | renderSidebarList, highlightSidebarItem exported; renders shape symbol, title, Linked/Independent badge, tags, timestamp |
| `frontend/src/annotations/undo.js` | Command stack with four command types | ✓ VERIFIED | execute/undo/redo/clearStack/canUndo/canRedo/setUndoMutationCallback; PlaceAnnotation, EditAnnotation, DeleteAnnotation, BreakLink, PlaceLinkedPair all present; _applied=true pattern; BreakLink.reverse() two-step POST+PUT |
| `frontend/src/viewer/sync.js` | wireViewportSync with flag-guard | ✓ VERIFIED | isSyncing local to closure; try/finally reset; panTo(center, true) and zoomTo(zoom, null, true) with immediately=true; update-viewport event; returns cleanup function |
| `frontend/src/main.js` | Full wiring: overlay, store, form, sidebar, undo, comparison mode | ✓ VERIFIED | All modules imported; _enterComparisonMode/_exitComparisonMode; _createLinkedAnnotationPair; _refreshAnnotations; _jumpToAnnotation; undo keyboard handler; point tool canvas-click |
| `frontend/index.html` | Phase 2 DOM skeleton: #viewer-area, #viewer-split, #sidebar, .annot-tools, #compare-btn, #annotation-form | ✓ VERIFIED | All DOM elements present; Annotorious vendor script after OSD before main.js; annotation.css, sidebar.css, comparison.css linked |
| `frontend/src/styles/tokens.css` | Phase 2 tokens: --sidebar-width: 280px, --color-annot-linked: #5b9bd5 | ✓ VERIFIED | Both tokens confirmed in file |
| `frontend/src/styles/layout.css` | #viewer-area, #viewer-split, #sidebar rules | ✓ VERIFIED | All three rules present |
| `frontend/src/styles/annotation.css` | .annotation-form, tool buttons, tag chip, vocab editor | ✓ VERIFIED | File exists with all required rules |
| `frontend/src/styles/sidebar.css` | .sidebar-item, .sidebar-list, scrollbar | ✓ VERIFIED | File exists with all required rules |
| `frontend/src/styles/comparison.css` | .viewer-pane-label, .viewer-divider, .viewer-pane--active | ✓ VERIFIED | File exists with all required rules |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| server/routes/annotations.py | annotations.json | os.replace() atomic write | ✓ WIRED | Line 66: os.replace(tmp, path) — confirmed in file |
| server/main.py | annotations.router | include_router before app.mount | ✓ WIRED | Line 33 before lines 41–42 |
| frontend/src/annotations/overlay.js | store.js | createAnnotation → addAnnotation → renderSidebarList | ✓ WIRED | overlay.js calls addAnnotation via main.js onSave callback chain |
| frontend/src/annotations/form.js | api/client.js | postAnnotation / putAnnotation / deleteAnnotation | ✓ WIRED | Lines 6, 280, 298, 386, 405 in form.js |
| frontend/src/annotations/sidebar.js | form.js | item click → openForm | ✓ WIRED | onItemClick callback passed from main.js calls openForm(record) |
| main.js point tool | OSD canvas-click | viewer.addHandler("canvas-click", _canvasClickHandler) | ✓ WIRED | Lines 536–571; named handler prevents accumulation |
| main.js point tool | viewer.viewport.pointFromPixel | two-step coordinate chain | ✓ WIRED | Lines 549–551: pointFromPixel then viewportToImageCoordinates |
| frontend/src/viewer/sync.js | viewerLeft/viewerRight update-viewport | isSyncing flag-guard + immediately=true | ✓ WIRED | sync.js lines 22–35 and 38–48 |
| main.js comparison mode | wireViewportSync | viewportSyncCleanup = wireViewportSync(...) on right viewer open | ✓ WIRED | Lines 221–225 |
| _createLinkedAnnotationPair | server/routes/annotations.py | POST left → POST right → PUT left | ✓ WIRED | Lines 298, 309, 312 in main.js |
| _broadcastAnnotations | BroadcastChannel | _broadcastChannel.postMessage at end of _refreshAnnotations | ✓ WIRED | Lines 65–69, 90 in main.js |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|--------------|--------|-------------------|--------|
| sidebar.js renderSidebarList | stateAnnotations | loadAnnotations() → GET /api/series/{id}/annotations → _load_annotations() reads annotations.json | Yes — json.loads from disk file, not static | ✓ FLOWING |
| form.js _renderFields | projectJson.annotation_fields | getProjectJson() → GET /api/project-json → project.json read | Yes — real file read | ✓ FLOWING |
| overlay.js setOverlayAnnotations | records from store | _refreshAnnotations → loadAnnotations → getAnnotationsForState | Yes — filtered from server-fetched array | ✓ FLOWING |
| _createLinkedAnnotationPair | updatedLeft, savedRight | postAnnotation → server assigns id/timestamps | Yes — real POST responses | ✓ FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| annotations.py imports without error | `.venv/bin/python -c "from server.routes.annotations import router; print('import OK')"` | "import OK" | ✓ PASS |
| Annotation routes registered in app | `.venv/bin/python -c "from server.main import app; print([r.path for r in app.routes if hasattr(r, 'path') and 'annotation' in r.path])"` | 4 routes listed | ✓ PASS |
| Atomic write pattern present | `grep -n "os.replace" server/routes/annotations.py` | line 66 confirmed | ✓ PASS |
| isSyncing flag-guard in sync.js | `grep -c "isSyncing" frontend/src/viewer/sync.js` | 7 occurrences (guard, set, reset in both functions) | ✓ PASS |
| Two-step coordinate chain | `grep -n "pointFromPixel\|viewportToImageCoordinates" frontend/src/main.js` | Both present consecutively at lines 549–551 | ✓ PASS |
| _createLinkedAnnotationPair three API calls | `grep -n "_createLinkedAnnotationPair\|linked_annotation_id" frontend/src/main.js` | Three sequential calls present at lines 298, 309, 312 | ✓ PASS |
| All REVIEW critical issues fixed | Checked each CR-01 through CR-05 fix in actual code | All five fixes confirmed in codebase | ✓ PASS |

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|------------|-------------|--------|----------|
| ANNOT-01 | 02-PLAN-04 | Point annotation placement | ✓ SATISFIED | canvas-click handler in main.js with two-step coordinate chain; openFormForNew({type:"point",...}) |
| ANNOT-02 | 02-PLAN-03 | Rectangular area annotation | ✓ SATISFIED | activateRectangleTool() promise in overlay.js; wired in main.js rectangle tool handler |
| ANNOT-03 | N/A | Freehand region annotation | NOT IN SCOPE | Explicitly dropped per ROADMAP.md Note: "ANNOT-03 (freehand) dropped — researcher confirmed not needed (D-01 in 02-CONTEXT.md)" |
| ANNOT-04 | 02-PLAN-03 | Text note attachment | ✓ SATISFIED | form.js renders note textarea from annotation_fields; stored in fields.note |
| ANNOT-05 | 02-PLAN-03 | Change-type tags (predefined + custom) | ✓ SATISFIED | form.js _buildTagInput with autocomplete dropdown; vocabulary persisted to project.json; vocab editor modal |
| ANNOT-06 | 02-PLAN-03 | Edit text, tags (shape editing not in scope per plans) | ✓ SATISFIED | form.js openForm() in edit mode calls PUT with updated fields; shape geometry not editable — this is consistent with plans which only describe text/tags editing |
| ANNOT-07 | 02-PLAN-03 | Delete annotation | ✓ SATISFIED | form.js _handleDeleteConfirm calls deleteAnnotation; inline confirmation row pattern |
| ANNOT-08 | 02-PLAN-04 | Undo/redo Cmd+Z / Cmd+Shift+Z | ✓ SATISFIED | undo.js command stack; keyboard handler in main.js lines 421–431; four command types plus PlaceLinkedPair |
| ANNOT-09 | 02-PLAN-01 | Auto created/modified timestamps | ✓ SATISFIED | annotations.py: server assigns datetime.now(timezone.utc).isoformat() on POST; preserves created on PUT |
| ANNOT-10 | 02-PLAN-03/04 | Sidebar list; click jumps to annotation | ✓ SATISFIED | sidebar.js renderSidebarList; main.js _jumpToAnnotation uses OSD fitBoundsWithConstraints/panTo |
| LINK-01 | 02-PLAN-06 | Linked annotation (two-state, comparison mode) | ✓ SATISFIED | _createLinkedAnnotationPair: POST left → POST right → PUT left; cross-reference verified in code; PlaceLinkedPair undo tracks both records |
| LINK-02 | 02-PLAN-03 | Independent (single-state) annotation | ✓ SATISFIED | Single-view path and comparison-mode-without-right-state path both call openFormForNew({linked_annotation_id: null}) |
| COMP-01 | 02-PLAN-05 | Side-by-side comparison view | ? HUMAN | _enterComparisonMode injects #viewer-pane-right and .viewer-divider; createViewer("osd-viewer-right", null); requires browser to confirm visual split |
| COMP-02 | 02-PLAN-05 | Synced viewport | ? HUMAN | wireViewportSync with isSyncing flag-guard; immediately=true on panTo/zoomTo; requires live browser to confirm no jitter |
| COMP-03 | 02-PLAN-05 | Switch between single and comparison view | ✓ SATISFIED | Compare button toggles _enterComparisonMode/_exitComparisonMode; cleanup removes DOM elements, destroys right viewer, calls viewportSyncCleanup() |

**Orphaned requirements check:** REQUIREMENTS.md maps ANNOT-03 to Phase 2. This is addressed by the explicit ROADMAP.md note confirming researcher dropped it. No other orphaned requirements found.

### Anti-Patterns Found

| File | Pattern | Severity | Assessment |
|------|---------|----------|------------|
| comparison.css | `.viewer-pane-label` has duplicate `display: none` before `display: flex` in same rule block (IN-01 from REVIEW) | Info | Dead CSS declaration, not a functional blocker. The `:not(.comparison-mode)` override correctly hides the label in single-view. |
| form.js | `getProjectJson()` called on every form open (IN-02 from REVIEW) | Info | Minor latency issue; falls back to defaults on error. Not blocking. |
| form.js / sidebar.js / main.js | `_escapeHtml` duplicated in three modules (IN-03 from REVIEW) | Info | Minor maintenance concern; all three copies are identical and correct. |

No blockers found. All five REVIEW critical issues (CR-01 through CR-05) are confirmed fixed in the actual code. All four REVIEW warnings (WR-01 through WR-04) are confirmed fixed.

### Human Verification Required

#### 1. Point and rectangle coordinate round-trip

**Test:** Open the app with a real HIROX series; place a point annotation at a recognisable image feature; save; reload the page; confirm the annotation overlay is positioned at the same image feature.
**Expected:** Shape appears at the same image location before and after reload, even after panning/zooming.
**Why human:** Coordinate correctness (image-pixel space through Annotorious createOSDAnnotator) requires a live browser with a real tile pyramid.

#### 2. Undo/redo stack behaviour

**Test:** Place two annotations; press Cmd+Z twice; confirm both disappear; press Cmd+Shift+Z twice; confirm both reappear.
**Expected:** Each undo removes the most recent action from sidebar and overlay; each redo restores it. Stack clears on series switch.
**Why human:** Undo stack is session-only in-memory; requires live browser.

#### 3. Viewport sync — no jitter, no infinite loop

**Test:** Enter comparison mode; load a state in right viewer via Ctrl+click; pan smoothly in left viewer for 3–5 seconds.
**Expected:** Right viewer mirrors every pan/zoom increment with no jitter, no CPU spike visible in DevTools Performance tab, no update-viewport events firing more than once per user gesture.
**Why human:** OSD viewport sync correctness requires live two-viewer scenario; static analysis confirms the flag-guard is present but cannot confirm absence of infinite loop at runtime.

#### 4. Linked annotation three-API-call flow

**Test:** In comparison mode with both states loaded; draw a rectangle in the left viewer; observe DevTools Network tab.
**Expected:** Three requests in order: POST /annotations (201) → POST /annotations (201) → PUT /annotations/{id} (200); form opens in "Edit Annotation" mode (not "New Annotation"); both viewer panes show the annotation shape.
**Why human:** Requires running server + two loaded OSD viewers + Annotorious drawing tool.

#### 5. Pop-out sidebar real-time sync

**Test:** Click the pop-out button; in the main window add an annotation and save it; observe the pop-out window.
**Expected:** Pop-out sidebar list updates within one second without any user action in the pop-out.
**Why human:** BroadcastChannel requires two browser windows; cannot verify programmatically.

### Gaps Summary

No gaps identified. All must-have truths are structurally verified in the codebase. All five REVIEW critical bugs and four warnings confirmed fixed. Human verification items are behavioural correctness checks that require a live browser session, not missing implementation.

The phase is architecturally complete. The 5 human verification items are standard browser-integration tests for the three core real-time behaviours (coordinate accuracy, viewport sync, BroadcastChannel) that cannot be confirmed from static analysis alone.

---

_Verified: 2026-05-06_
_Verifier: Claude (gsd-verifier)_

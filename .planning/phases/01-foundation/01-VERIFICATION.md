---
phase: 01-foundation
verified: 2026-05-06T00:00:00Z
status: human_needed
score: 26/26 must-haves verified (automated checks)
overrides_applied: 0
requirements_verified: [VIEWER-01, VIEWER-02, VIEWER-03, VIEWER-04]
must_haves_checked: 26
must_haves_passed: 26
human_verification:
  - test: "Open http://localhost:8000/ in a browser with a valid IMAGE_ROOT configured in config.toml. Confirm dark background (#1a1a1a), series dropdown populated from IMAGE_ROOT, OSD viewer loads first state's .dzi tiles over HTTP, filmstrip renders with thumbnails."
    expected: "Dark-themed page loads without JS errors. Series dropdown lists real series names. OSD renders tiles (pan/zoom works). Filmstrip shows one item per state with thumbnail images and labels."
    why_human: "Requires real HIROX tile data under IMAGE_ROOT. Server cannot start with placeholder config.toml. Tile rendering, thumbnail content, and OSD pan/zoom cannot be verified programmatically."
  - test: "Open browser DevTools Console after OSD loads a .dzi. Check for '[COORD-VALIDATE] Round-trip: dx=... dy=... → PASS'. Then resize the browser window and check for '[COORD-VALIDATE] Post-resize: ... → PASS'."
    expected: "Both log lines present, both show PASS. FAIL on either indicates a bug in the OSD coordinate chain in single.js."
    why_human: "Coordinate validation fires in the browser at runtime — requires a live viewer with a loaded tile source to exercise the validation path."
  - test: "Visit http://localhost:8000/?debug=coords. Confirm coordinate debug overlay appears inside the viewer pane. Then press Ctrl+Shift+D to toggle it off and on."
    expected: "Overlay visible on ?debug=coords page load. Ctrl+Shift+D toggles visibility. Overlay shows [COORD-VALIDATE] lines."
    why_human: "Requires browser interaction; cannot be exercised via static analysis."
  - test: "Click 'Reorder States'. Drag one state item to a different position in the modal. Check that GET /api/project-json (or curl) shows the updated series_order immediately after drop (no explicit save button). Click Done or press Escape and confirm modal closes."
    expected: "Modal opens with scrim + panel. Drag reorders the list. Auto-save writes updated series_order to project.json atomically. Done and Escape both close the modal cleanly. No project.json.tmp leftover file."
    why_human: "Drag-and-drop interaction, auto-save timing, and file system state require live browser and server with real IMAGE_ROOT."
  - test: "Reload the page after reordering. Navigate to the same series. Confirm filmstrip order matches the order saved in project.json."
    expected: "Order persists across reload because /api/series/{id}/states reads project.json saved_order."
    why_human: "Requires state persistence round-trip across page reload — browser + server with real data."
---

# Phase 1: Foundation Verification Report

**Phase Goal:** Stand up the complete HTTP foundation — tile server, API routes, OSD 6.0.2 viewer, series browser, filmstrip, and state reorder — so a researcher can open the app, navigate between states, and establish the scholarly ordering of a mezzotint print series.
**Verified:** 2026-05-06T00:00:00Z
**Status:** human_needed
**Re-verification:** No — initial verification

## Goal Achievement

All 26 automated must-haves pass static code analysis. Five behavioral truths require human verification with a live browser and real IMAGE_ROOT.

### Observable Truths (Automated)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Server starts with uvicorn server.main:app | ✓ VERIFIED | server/main.py: asynccontextmanager lifespan, FastAPI app instantiated correctly |
| 2 | Tiles served at /tiles/* from IMAGE_ROOT | ✓ VERIFIED | app.mount("/tiles", StaticFiles(directory=str(settings.image_root), check_dir=False), name="tiles") — line 40 |
| 3 | Frontend files served at / | ✓ VERIFIED | app.mount("/", StaticFiles(directory="frontend", html=True), name="frontend") — line 41 |
| 4 | Server fails fast with RuntimeError if IMAGE_ROOT missing | ✓ VERIFIED | lifespan: if not settings.image_root.exists(): raise RuntimeError(...) |
| 5 | API routers registered before StaticFiles mounts | ✓ VERIFIED | include_router lines 31-32 precede app.mount lines 40-41 |
| 6 | check_dir=False on /tiles mount | ✓ VERIFIED | StaticFiles(directory=str(settings.image_root), check_dir=False) line 40 |
| 7 | safe_path() uses Path.is_relative_to() not str.startswith() | ✓ VERIFIED | series.py line 19: if not target.is_relative_to(root.resolve()) |
| 8 | ET.parse in try/except in thumbnail handler | ✓ VERIFIED | series.py lines 95-98: try: tree = ET.parse(dzi_path) except ET.ParseError |
| 9 | int() conversions in try/except in thumbnail handler | ✓ VERIFIED | series.py lines 108-113: try: width = int(...) except (TypeError, ValueError) |
| 10 | os.replace() atomic write in project.py | ✓ VERIFIED | project.py line 33: os.replace(tmp, target) with .with_suffix(".tmp") |
| 11 | OSD vendored at 6.0.2 (345KB, version string confirmed) | ✓ VERIFIED | frontend/vendor/openseadragon.min.js: 345,310 bytes; grep "6.0.2" returns match |
| 12 | index.html loads OSD as classic script before ES module | ✓ VERIFIED | script src="/vendor/openseadragon.min.js" precedes script type="module" src="/src/main.js" |
| 13 | viewer-pane--left class on viewer container | ✓ VERIFIED | index.html: class="viewer-pane viewer-pane--left" |
| 14 | single.js exports createViewer, loadState, runCoordinateValidation | ✓ VERIFIED | All three export function declarations present in single.js |
| 15 | single.js uses pointFromPixel then viewportToImageCoordinates (not direct on screen pixels) | ✓ VERIFIED | lines 38-39: pointFromPixel(screenPt) then viewportToImageCoordinates(vpBack); zero matches for viewportToImageCoordinates(screenPt) |
| 16 | tokens.css has --color-accent: #c89a3a | ✓ VERIFIED | grep -F match found in tokens.css |
| 17 | api/client.js exports getSeries, getStates, getProjectJson, putProjectJson, thumbnailUrl with encodeURIComponent and !r.ok throws | ✓ VERIFIED | All five named exports present; encodeURIComponent on both params; if (!r.ok) throw in every async function |
| 18 | series/browser.js exports populateSeriesDropdown, setActiveState with correct copywriting | ✓ VERIFIED | Both exports present; State: ${stateId} copywriting confirmed |
| 19 | series/filmstrip.js exports renderFilmstrip, updateActiveItem; uses thumbnailUrl and loading="lazy"; aria-current | ✓ VERIFIED | All present; thumbnailUrl import from api/client.js; img.loading = "lazy"; aria-current="true" on active item |
| 20 | main.js imports from api/client.js, series/browser.js, series/filmstrip.js; no Plan 3 placeholders | ✓ VERIFIED | All imports present; zero matches for initialDziUrl or window.__osdViewer |
| 21 | series/reorder.js exports openReorderModal; imports getProjectJson+putProjectJson; reads before writing (saveOrder) | ✓ VERIFIED | export function openReorderModal; saveOrder: getProjectJson() then putProjectJson(current) |
| 22 | reorder.js has role="dialog" and aria-modal="true" | ✓ VERIFIED | panel.setAttribute("role", "dialog"); panel.setAttribute("aria-modal", "true") |
| 23 | reorder.js has Escape key handler | ✓ VERIFIED | escHandler: if (e.key === "Escape") close() |
| 24 | main.js wires reorder-btn to openReorderModal(currentSeriesId, currentStates) | ✓ VERIFIED | lines 85-94 confirmed |
| 25 | CSS files present: layout has .viewer-pane, filmstrip has .filmstrip-item, reorder has .dragging | ✓ VERIFIED | All class names confirmed present in respective files |
| 26 | server/models.py has SeriesInfo, StateInfo, ProjectJson with series_order field | ✓ VERIFIED | All three models and series_order field present |

**Automated Score:** 26/26 truths verified

### Observable Truths (Human Required)

| # | Truth | Status | Reason |
|---|-------|--------|--------|
| H1 | Browser loads dark-themed page; OSD renders tiles over HTTP | ? HUMAN | Requires live server + real IMAGE_ROOT |
| H2 | Console shows [COORD-VALIDATE] Round-trip PASS + Post-resize PASS | ? HUMAN | Requires live OSD viewer with loaded .dzi |
| H3 | ?debug=coords shows overlay; Ctrl+Shift+D toggles it | ? HUMAN | Requires browser interaction |
| H4 | Drag-drop reorder auto-saves; Done/Escape close modal cleanly | ? HUMAN | Requires browser + live server |
| H5 | Reordered state sequence persists across page reload | ? HUMAN | Requires state persistence round-trip |

### Required Artifacts

| Artifact | Status | Details |
|----------|--------|---------|
| `config.toml` | ✓ VERIFIED | Contains image_root placeholder and port = 8000 |
| `requirements.txt` | ✓ VERIFIED | fastapi==0.136.1, uvicorn[standard]==0.46.0, aiofiles==25.1.0, pydantic-settings==2.14.0 |
| `server/__init__.py` | ✓ VERIFIED | Exists |
| `server/config.py` | ✓ VERIFIED | Settings model, @lru_cache get_settings(), tomllib, no hardcoded path |
| `server/main.py` | ✓ VERIFIED | lifespan, CORS, routers before mounts, check_dir=False |
| `server/models.py` | ✓ VERIFIED | SeriesInfo, StateInfo, ProjectJson with series_order |
| `server/routes/__init__.py` | ✓ VERIFIED | Exists |
| `server/routes/series.py` | ✓ VERIFIED | safe_path with is_relative_to, ET.parse in try/except, int() in try/except, thumb_level computation |
| `server/routes/project.py` | ✓ VERIFIED | os.replace() atomic write, .with_suffix(".tmp") |
| `frontend/index.html` | ✓ VERIFIED | OSD classic script before ES module, viewer-pane--left, all required IDs |
| `frontend/vendor/openseadragon.min.js` | ✓ VERIFIED | 345KB, version 6.0.2 |
| `frontend/src/styles/tokens.css` | ✓ VERIFIED | --color-accent: #c89a3a and other design tokens |
| `frontend/src/styles/layout.css` | ✓ VERIFIED | .viewer-pane, flex-direction: column, topbar |
| `frontend/src/styles/filmstrip.css` | ✓ VERIFIED | .filmstrip-item, active states, aria-current |
| `frontend/src/styles/reorder.css` | ✓ VERIFIED | .reorder-panel, .dragging |
| `frontend/src/styles/debug.css` | ✓ VERIFIED | .coord-debug |
| `frontend/src/viewer/single.js` | ✓ VERIFIED | createViewer, loadState, runCoordinateValidation exports; correct coordinate chain |
| `frontend/src/api/client.js` | ✓ VERIFIED | All 5 exports, encodeURIComponent, error throwing |
| `frontend/src/series/browser.js` | ✓ VERIFIED | populateSeriesDropdown, setActiveState, onSeriesSelectChange |
| `frontend/src/series/filmstrip.js` | ✓ VERIFIED | renderFilmstrip, updateActiveItem, thumbnailUrl, lazy loading, aria-current |
| `frontend/src/series/reorder.js` | ✓ VERIFIED | openReorderModal, saveOrder reads before write, role="dialog", aria-modal, Escape key |
| `frontend/src/main.js` | ✓ VERIFIED | All imports wired, reorder-btn handler, no Plan 3 placeholders |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|-----|--------|---------|
| server/main.py | server/config.py | get_settings() in lifespan and mount | ✓ WIRED | Lines 11, 34 |
| server/main.py | server/routes/series.py + project.py | app.include_router (lines 31-32 < lines 40-41) | ✓ WIRED | Router order enforced |
| server/routes/series.py | server/config.py | get_settings() in every handler | ✓ WIRED | Lines 28, 37, 82 |
| server/routes/project.py | IMAGE_ROOT/project.json | tmp.write_text → os.replace(tmp, target) | ✓ WIRED | Lines 31-33 |
| frontend/index.html | frontend/vendor/openseadragon.min.js | classic script before ES module | ✓ WIRED | Script ordering confirmed |
| frontend/src/viewer/single.js | OSD open event | viewer.addHandler("open", () => runCoordinateValidation(viewer)) | ✓ WIRED | Lines 99-101 |
| frontend/src/main.js | frontend/src/viewer/single.js | import { createViewer, createDebugOverlay, setDebugOverlayVisible, loadState } | ✓ WIRED | Lines 4-5 |
| frontend/src/main.js | frontend/src/api/client.js | import { getSeries, getStates } | ✓ WIRED | Line 6 |
| frontend/src/series/filmstrip.js | frontend/src/api/client.js | import { thumbnailUrl } | ✓ WIRED | Line 4 |
| frontend/src/series/reorder.js | frontend/src/api/client.js | import { getProjectJson, putProjectJson } | ✓ WIRED | Line 7 |
| frontend/src/main.js | frontend/src/series/reorder.js | import { openReorderModal }; reorder-btn click handler | ✓ WIRED | Lines 13, 85-94 |

### Anti-Patterns Found

No blockers found. One notable deviation from plan specs:

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| server/routes/series.py | 19 | Uses `is_relative_to()` instead of plan's `str.startswith()` | INFO | Positive deviation — is_relative_to() is more correct and avoids prefix-collision bugs. Plan spec noted the bug; implementation fixed it. |
| server/main.py | 40 | check_dir=False added (not in original Plan 1 spec, added in Plan 2) | INFO | Correct and necessary — prevents import-time failure when IMAGE_ROOT is placeholder. |
| server/routes/series.py | 95-113 | ET.parse and int() both wrapped in try/except (not in original Plan 2 spec) | INFO | Positive deviation — more robust than the plan required. |

### Behavioral Spot-Checks

Step 7b: SKIPPED for live endpoint tests — server cannot start with placeholder IMAGE_ROOT in config.toml. Static code analysis confirms all wiring is complete. Human verification items H1–H5 cover the behavioral assertions.

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|------------|-------------|--------|----------|
| VIEWER-01 | Plan 1 + Plan 3 | Single OSD viewer loading real .dzi over HTTP | ? HUMAN | Server infrastructure VERIFIED; tile rendering requires live browser test (H1) |
| VIEWER-02 | Plan 2 + Plan 4 | Series/state browser UI | ? HUMAN | API endpoints VERIFIED; browser population requires live test (H1) |
| VIEWER-03 | Plan 4 | Thumbnail filmstrip | ? HUMAN | Filmstrip code VERIFIED; visual rendering requires live test (H1) |
| VIEWER-04 | Plan 5 | Drag-and-drop state reordering | ? HUMAN | Reorder modal code VERIFIED; drag interaction requires live test (H4, H5) |

### Human Verification Required

#### 1. Full Page Load and OSD Tile Rendering

**Test:** Configure config.toml with a valid IMAGE_ROOT containing at least one series directory with one state (subdirectory containing a .dzi file and its _files/ pyramid). Start the server: `source .venv/bin/activate && uvicorn server.main:app --host 127.0.0.1 --port 8000`. Open http://localhost:8000/ in Chrome.
**Expected:** Dark background (#1a1a1a) page loads without JS errors in Console. Series dropdown populates with directory names from IMAGE_ROOT. OSD viewer renders tiles from the first state (pan and zoom work). Filmstrip shows one item per state with thumbnail images fetched from /api/thumbnail/...
**Why human:** Requires real HIROX tile pyramid data; server cannot start with placeholder config.toml.

#### 2. Coordinate Validation Passes in Console

**Test:** With OSD loaded on a real .dzi, open DevTools Console. Look for the [COORD-VALIDATE] lines. Then resize the browser window.
**Expected:** `[COORD-VALIDATE] Round-trip: dx=0.000 dy=0.000 → PASS` appears after viewer open. `[COORD-VALIDATE] Post-resize: ... → PASS` appears after resize. No FAIL lines.
**Why human:** The coordinate chain (pointFromPixel → viewportToImageCoordinates) must be exercised in a live OSD instance; static analysis confirms the correct chain is used but cannot verify the numerical result.

#### 3. Debug Overlay via URL and Keyboard

**Test:** Visit http://localhost:8000/?debug=coords. Then press Ctrl+Shift+D to toggle overlay.
**Expected:** Overlay div (#coord-debug) is visible inside the viewer pane on ?debug=coords. Ctrl+Shift+D toggles it on and off. Overlay shows [COORD-VALIDATE] result text.
**Why human:** DOM visibility state and keyboard event handling require browser interaction.

#### 4. Reorder Modal Drag-Drop Auto-Save

**Test:** With a series having 3+ states, click "Reorder States". Drag item from position 3 to position 1. Check `curl http://127.0.0.1:8000/api/project-json | python3 -m json.tool` immediately after drop (before clicking Done). Click Done.
**Expected:** Modal opens with scrim + centred panel showing state identifiers with drag handles (⣿). After drop, project.json series_order shows new order. No explicit save needed — auto-save fires on drop. Done closes modal and scrim. No project.json.tmp leftover.
**Why human:** Drag-and-drop interaction, drop event timing, and filesystem state require live browser + server.

#### 5. Order Persists After Page Reload

**Test:** After reordering (step 4), reload the page (F5) and navigate to the same series.
**Expected:** Filmstrip order matches the series_order saved in project.json. The /api/series/{id}/states endpoint returns states in the saved order.
**Why human:** State persistence round-trip across reload requires live server reading project.json.

---

_Verified: 2026-05-06T00:00:00Z_
_Verifier: Claude (gsd-verifier)_

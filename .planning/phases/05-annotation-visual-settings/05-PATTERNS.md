# Phase 5: Annotation Visual Settings — Pattern Map

**Mapped:** 2026-05-21
**Files analyzed:** 4 new/modified files
**Analogs found:** 4 / 4

---

## File Classification

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| `frontend/src/vis-settings.js` | module/service | event-driven | `frontend/src/export.js` | role-match (init pattern, getter injection, module-private state) |
| `frontend/src/styles/vis-settings.css` | style | — | `frontend/src/styles/export.css` | exact (button styles, section layout, `is-active` / `is-open` toggle) |
| `frontend/src/annotations/overlay.js` | service | event-driven | self (extend) | exact |
| `frontend/src/main.js` | controller/entry | event-driven | self (extend) | exact |

---

## Pattern Assignments

### `frontend/src/vis-settings.js` (new module, event-driven)

**Analog:** `frontend/src/export.js`

**Imports pattern — export.js has none (no imports needed for simple DOM modules). Follow the same convention:** no imports if all dependencies are injected via the `init*` call. If store functions are needed inside the style function, they must be injected as getters.

```javascript
// No ES import block needed if dependencies are all injected.
// If store access is needed:
import { getAnnotationById } from "./annotations/store.js";
// Pattern source: frontend/src/main.js lines 14 — store imports
```

**Module-private state pattern** (overlay.js lines 7–13 / main.js lines 22–36):
```javascript
// frontend/src/annotations/overlay.js lines 7-13
let _anno = null;      // Annotorious annotator instance
let _viewer = null;    // OSD viewer instance
let _linkedIds = new Set();  // IDs of linked annotations for setStyle

// frontend/src/main.js lines 22-35
let viewer = null;
let currentStates = [];
let currentSeriesId = null;
let currentLeftStateId = null;
let isComparisonMode = false;
let viewerRight = null;
let currentRightStateId = null;
let annoRight = null;
```
Apply: vis-settings.js owns `_styleParams`, `_visParams`, `_seriesId`, and `_isComparisonMode` as module-level `let` variables. No exports for these — they are module-private.

**Init function with getter injection pattern** (export.js lines 26–58):
```javascript
// frontend/src/export.js lines 26-58
export function initExportPanel({ getSeriesId, getStateId }) {
    let _scope = "series";

    document.querySelectorAll(".export-scope-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            _scope = btn.dataset.scope;
            document.querySelectorAll(".export-scope-btn").forEach(b =>
                b.classList.toggle("is-active", b === btn)
            );
        });
    });

    document.getElementById("export-csv-btn")?.addEventListener("click", () => {
        const seriesId = getSeriesId();
        if (!seriesId) return;   // guard: no series loaded
        // ...
    });
}
```
Apply: `initVisSettings({ getAnno, getAnnoRight, getAnnotationsForState, getAnnotationById, getSeriesId, getCurrentLeftStateId, getCurrentRightStateId, registerComparisonModeListener })`. All external state accessed via getters so vis-settings.js never holds stale references.

**Named style function + shared params pattern** (overlay.js lines 28–33 + 37–40):
```javascript
// frontend/src/annotations/overlay.js lines 28-40
function _styleFunction(annotation) {
    if (_linkedIds.has(annotation.id)) {
        return { fill: "#5b9bd5", fillOpacity: 0.12, stroke: "#5b9bd5", strokeWidth: 2 };
    }
    return { fill: "#c89a3a", fillOpacity: 0.08, stroke: "#c89a3a", strokeWidth: 2 };
}

export function setLinkedIds(linkedAnnotationIds) {
    _linkedIds = new Set(linkedAnnotationIds);
    if (_anno) _anno.setStyle(_styleFunction);  // re-call with same named ref
}
```
Apply: Replace hardcoded literals with reads from `_styleParams`. Keep the same named-function-reference pattern — `_styleFunction` is defined once; on any settings change, mutate `_styleParams` then call `anno.setStyle(_styleFunction)` and `if (annoRight) annoRight.setStyle(_styleFunction)`.

**Panel open/close toggle pattern** (annotation.css lines 60–76 / main.js compare-btn wiring lines 743–749):
```javascript
// frontend/src/main.js lines 743-749
document.getElementById("compare-btn")?.addEventListener("click", () => {
    if (isComparisonMode) {
        _exitComparisonMode();
    } else {
        _enterComparisonMode();
    }
});

// frontend/src/styles/annotation.css lines 60-76
// .annotation-form uses transform:translateX(100%) hidden / translateX(0) open
// .annotation-form.is-open { transform: translateX(0); display: flex; }
```
Apply: Topbar dropdown uses `panel.classList.toggle("is-open", !isOpen)` and `btn.setAttribute("aria-expanded", ...)`. CSS uses `display:none` / `display:block` or `visibility` with a positioned panel below `#topbar`. Close on outside click and Escape — same pattern as any modal-like control.

**Guard null viewer before call** (main.js lines 127–130, 356–359):
```javascript
// frontend/src/main.js lines 127-130
async function _refreshRightAnnotations(stateId) {
    if (!currentSeriesId || !annoRight) return;
    // ...
}

// frontend/src/main.js lines 356-359
if (annoRight?._rightUpdateHandler) {
    annoRight.off("updateAnnotation", annoRight._rightUpdateHandler);
}
if (viewerRight) { viewerRight.destroy(); viewerRight = null; }
annoRight = null;
```
Apply: All `annoRight.setStyle(...)` calls in vis-settings.js must be guarded: `const right = getAnnoRight(); if (right) right.setStyle(_styleFunction);`

**localStorage persistence pattern** — no existing analog in codebase; use RESEARCH.md Pattern 3 directly (see Shared Patterns below).

---

### `frontend/src/styles/vis-settings.css` (new stylesheet)

**Analog:** `frontend/src/styles/export.css` (exact role match)

**Button base style** (export.css lines 26–44):
```css
/* frontend/src/styles/export.css lines 26-44 */
.export-scope-btn {
  background: var(--color-surface-raised);
  color: var(--color-text-primary);
  border: 1px solid var(--color-border);
  border-radius: 3px;
  padding: 4px 10px;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}

.export-scope-btn:hover {
  background: var(--color-border);
}

.export-scope-btn.is-active {
  background: var(--color-accent-tint);
  border-color: var(--color-accent);
  color: var(--color-accent-text);
}
```
Apply: `#vis-settings-btn` copies `.annot-tool-btn` base (annotation.css lines 10–19) for the icon button. The dropdown panel uses `var(--color-surface)` background, `1px solid var(--color-border)` border, `border-radius: 3px`. Section labels copy `.export-scope-label` (font-size 12px, color var(--color-text-secondary)).

**Topbar button base** (annotation.css lines 10–30):
```css
/* frontend/src/styles/annotation.css lines 10-30 */
.annot-tool-btn {
  background: var(--color-surface-raised);
  color: var(--color-text-secondary);
  border: 1px solid var(--color-border);
  border-radius: 3px;
  padding: 8px 8px;
  font-size: 14px;
  cursor: pointer;
  line-height: 1;
}

.annot-tool-btn:hover {
  background: var(--color-border);
  color: var(--color-text-primary);
}

.annot-tool-btn[aria-pressed="true"] {
  background: var(--color-accent-tint);
  border-color: var(--color-accent);
  color: var(--color-accent-text);
}
```
Apply: `#vis-settings-btn` matches this style identically. Use `aria-expanded` instead of `aria-pressed` since it's a disclosure button, not a toggle tool.

**Compare button style** (annotation.css lines 33–52):
```css
/* frontend/src/styles/annotation.css lines 33-52 */
#compare-btn {
  background: var(--color-surface-raised);
  color: var(--color-text-primary);
  border: 1px solid var(--color-border);
  border-radius: 3px;
  padding: 8px 12px;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
}
```
Apply: If the vis-settings button needs a text label alongside the icon, copy this style block exactly.

**Panel show/hide** (annotation.css lines 60–76):
```css
/* frontend/src/styles/annotation.css lines 60-76 — slide-in pattern */
.annotation-form {
  transform: translateX(100%);
  transition: transform 0.15s ease-out;
}
.annotation-form.is-open {
  transform: translateX(0);
  display: flex;
}
```
Apply: The topbar dropdown does NOT slide — it drops down. Use `display:none` / `display:block` (or `visibility:hidden` + `opacity:0` → `1` for transition). Panel is `position:absolute`, `top: var(--topbar-height)`, `right: var(--space-md)`, `z-index: 100`.

**Color input styling** — no existing analog; use native `<input type="color">` with `width:32px; height:24px; padding:0; border:1px solid var(--color-border); border-radius:3px; cursor:pointer; background:none;`

---

### `frontend/src/annotations/overlay.js` (modify — extend _styleFunction and setLinkedIds)

**Analog:** self (lines 28–40 are the exact section to extend)

**Current _styleFunction** (overlay.js lines 28–33):
```javascript
// frontend/src/annotations/overlay.js lines 28-33
function _styleFunction(annotation) {
    if (_linkedIds.has(annotation.id)) {
        return { fill: "#5b9bd5", fillOpacity: 0.12, stroke: "#5b9bd5", strokeWidth: 2 };
    }
    return { fill: "#c89a3a", fillOpacity: 0.08, stroke: "#c89a3a", strokeWidth: 2 };
}
```
**What changes:** Replace hardcoded literals with reads from a shared `_styleParams` object. Export a `setStyleParams(params)` function that stores the reference so vis-settings.js can mutate the params and re-trigger setStyle.

**setLinkedIds pattern to preserve** (overlay.js lines 37–40):
```javascript
// frontend/src/annotations/overlay.js lines 37-40
export function setLinkedIds(linkedAnnotationIds) {
    _linkedIds = new Set(linkedAnnotationIds);
    if (_anno) _anno.setStyle(_styleFunction);  // re-call with same named ref — PRESERVE THIS
}
```
Apply: Any new `setStyleParams` export must also call `if (_anno) _anno.setStyle(_styleFunction)` after updating the params reference.

**setOverlayAnnotations pattern to preserve** (overlay.js lines 43–52):
```javascript
// frontend/src/annotations/overlay.js lines 43-52
export function setOverlayAnnotations(records) {
    if (!_anno) return;
    const shapes = records.map(buildAnnotoriousShape).filter(Boolean);
    _anno.setAnnotations(shapes);
    const linkedIds = records
        .filter(r => r.linked_annotation_id !== null)
        .map(r => r.id);
    setLinkedIds(linkedIds);
}
```
Apply: D-09 visibility filtering wraps this function from the outside — vis-settings.js calls `setOverlayAnnotations(filtered)` passing an already-filtered array. This function itself does NOT change; the filter is applied by the caller.

---

### `frontend/src/main.js` (modify — add initVisSettings call + comparison mode hooks)

**Analog:** self

**initExportPanel wiring pattern** (main.js lines 799–803):
```javascript
// frontend/src/main.js lines 799-803
initExportPanel({
    getSeriesId: () => currentSeriesId,
    getStateId:  () => currentLeftStateId,
});
```
Apply: Add analogous `initVisSettings({ ... })` call in `init()`, after `initExportPanel`, passing getters for all injected dependencies.

**_enterComparisonMode hook injection point** (main.js lines 240–346):
```javascript
// frontend/src/main.js lines 240-241 — guard pattern to copy
function _enterComparisonMode() {
    if (isComparisonMode) return;
    isComparisonMode = true;
    // ... existing DOM work ...
    // ADD: if (_onComparisonModeChange) _onComparisonModeChange(true);
}
```

**_exitComparisonMode hook injection point** (main.js lines 348–391):
```javascript
// frontend/src/main.js lines 348-349 — guard pattern to copy
function _exitComparisonMode() {
    if (!isComparisonMode) return;
    isComparisonMode = false;
    // ... existing cleanup ...
    // ADD: if (_onComparisonModeChange) _onComparisonModeChange(false);
}
```
Apply: Declare `let _onComparisonModeChange = null;` at module level alongside the other module-level state (lines 22–35). Set it via `registerComparisonModeListener` passed into `initVisSettings`.

**loadSeries hook for settings reload** (main.js lines 495–531):
```javascript
// frontend/src/main.js lines 495-497
async function loadSeries(seriesId) {
    if (isComparisonMode) _exitComparisonMode();
    currentSeriesId = seriesId;
    undoClearStack();
    // ... existing series load ...
    // ADD: loadVisSettings(seriesId)  — called after currentSeriesId is set
}
```
Apply: `loadVisSettings` (exported from vis-settings.js or called via a module-level function) must fire after `currentSeriesId = seriesId` so the localStorage key is correct.

**_refreshAnnotations pattern for re-applying visibility** (main.js lines 85–125):
```javascript
// frontend/src/main.js lines 85-90
async function _refreshAnnotations(stateId) {
    if (!currentSeriesId) return;
    await loadAnnotations(currentSeriesId);
    const stateAnnots = getAnnotationsForState(stateId);
    setOverlayAnnotations(stateAnnots);   // <-- currently unfiltered
    // ...
}
```
Apply: After Phase 5, this becomes `setOverlayAnnotations(applyVisFilter(stateAnnots))` where `applyVisFilter` is exported from vis-settings.js. Same for `_refreshRightAnnotations` (lines 127–161).

---

## Shared Patterns

### Named-function setStyle re-call (D-08 / P14 guard)
**Source:** `frontend/src/annotations/overlay.js` lines 28–40
**Apply to:** `vis-settings.js` (applyStyle function), `overlay.js` (setStyleParams export), `main.js` (comparison mode hooks)
```javascript
// The pattern: define function once, mutate params, re-call setStyle with same reference
function _styleFunction(annotation) {
    // reads from _styleParams — never captures snapshot values directly
}
// On every settings change:
//   _anno.setStyle(_styleFunction);           // left viewer
//   if (annoRight) annoRight.setStyle(_styleFunction);  // right viewer (guarded)
```

### Null-guard for annoRight
**Source:** `frontend/src/main.js` lines 127–130, 356–359
**Apply to:** Every call in `vis-settings.js` that touches the right viewer
```javascript
// frontend/src/main.js lines 127-130
async function _refreshRightAnnotations(stateId) {
    if (!currentSeriesId || !annoRight) return;
```
Apply: `const right = getAnnoRight(); if (right) right.setStyle(_styleFunction);`

### localStorage persistence (no existing codebase analog — use RESEARCH.md Pattern 3)
**Source:** RESEARCH.md Pattern 3 (lines 251–288)
**Apply to:** `vis-settings.js` `loadSettings` and `persistSettings` functions
```javascript
const DEFAULTS = {
    opacity: 0.5,
    outlineOnly: false,
    colorMode: "type",
    typeColors: { linked: "#5b9bd5", independent: "#c89a3a" },
    tagColors: {},
    showIndependent: true,
    showLinked: true,
    showLinkedPartnerOffScreen: true,
};

function loadSettings(seriesId) {
    try {
        const raw = localStorage.getItem(`vis-settings:${seriesId}`);
        if (!raw) return { ...DEFAULTS };
        const parsed = JSON.parse(raw);
        return {
            ...DEFAULTS,
            ...parsed,
            typeColors: { ...DEFAULTS.typeColors, ...(parsed.typeColors || {}) },
            tagColors:  { ...DEFAULTS.tagColors,  ...(parsed.tagColors  || {}) },
        };
    } catch (_) {
        return { ...DEFAULTS };
    }
}

function persistSettings(seriesId, settings) {
    localStorage.setItem(`vis-settings:${seriesId}`, JSON.stringify(settings));
}
```

### is-active / is-open class toggle pattern
**Source:** `frontend/src/styles/export.css` lines 41–45 / `frontend/src/styles/annotation.css` lines 49–52, 73–76
**Apply to:** `vis-settings.css` and `vis-settings.js` DOM wiring
```css
/* export.css lines 41-45 */
.export-scope-btn.is-active {
  background: var(--color-accent-tint);
  border-color: var(--color-accent);
  color: var(--color-accent-text);
}
/* annotation.css lines 73-76 */
.annotation-form.is-open {
  transform: translateX(0);
  display: flex;
}
```
Apply: `#vis-settings-panel.is-open` controls visibility. `#vis-settings-btn[aria-expanded="true"]` shows active state with `border-color: var(--color-accent)`.

### Module init via named export function
**Source:** `frontend/src/export.js` lines 26–58 / `frontend/src/annotations/overlay.js` lines 17–26
**Apply to:** `vis-settings.js`
```javascript
// frontend/src/export.js lines 26-27
export function initExportPanel({ getSeriesId, getStateId }) {

// frontend/src/annotations/overlay.js lines 17-26
export function initOverlay(viewer) {
    _viewer = viewer;
    // ...
    return _anno;
}
```
Apply: `export function initVisSettings({ getAnno, getAnnoRight, ... }) { }` — no return value needed (side-effect module).

### Vocabulary access from project.json
**Source:** `frontend/src/annotations/form.js` lines 138–139
**Apply to:** `vis-settings.js` tag colour swatches
```javascript
// frontend/src/annotations/form.js lines 138-139
const vocabulary = projectJson.vocabulary || ["burnishing", "reworking", "degradation"];
```
Apply: vis-settings.js needs to read `project.json` vocabulary to build tag colour swatches. Use the same `getProjectJson()` API call (imported from `./api/client.js`) or receive vocabulary as a getter injected into `initVisSettings`.

### CSS link tag order in index.html
**Source:** `frontend/index.html` lines 9–17
```html
<!-- frontend/index.html lines 9-17 -->
<link rel="stylesheet" href="/src/styles/tokens.css">
<link rel="stylesheet" href="/src/styles/layout.css">
<link rel="stylesheet" href="/src/styles/filmstrip.css">
<!-- ... -->
<link rel="stylesheet" href="/src/styles/export.css">
```
Apply: Add `<link rel="stylesheet" href="/src/styles/vis-settings.css">` after `export.css`.

---

## No Analog Found

| File | Role | Data Flow | Reason |
|---|---|---|---|
| localStorage read/write | utility | — | No localStorage usage anywhere in the codebase yet; RESEARCH.md Pattern 3 is the reference |
| Tag colour auto-assignment (Okabe-Ito) | utility | — | No colour palette logic exists; RESEARCH.md `autoAssignTagColors` function is the reference |
| `<input type="color">` wiring | utility | event-driven | No native colour picker usage in codebase; RESEARCH.md Code Examples section is the reference |

---

## Metadata

**Analog search scope:** `frontend/src/` (all JS modules and CSS files)
**Files scanned:** 9 (overlay.js, main.js, export.js, store.js, form.js, tokens.css, export.css, annotation.css, layout.css, index.html)
**Pattern extraction date:** 2026-05-21

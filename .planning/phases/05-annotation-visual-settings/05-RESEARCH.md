# Phase 5: Annotation Visual Settings — Research

**Researched:** 2026-05-21
**Domain:** Annotorious 3.x setStyle/setFilter API, localStorage persistence, topbar dropdown UI pattern
**Confidence:** HIGH (core Annotorious API verified; CSS patterns verified from codebase)

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

**D-01: Panel placement**
An icon button in `#topbar`, positioned to the right of existing controls. Clicking opens a dropdown panel below the topbar. Clicking outside or pressing Escape closes it. Style consistent with the Compare button.

**D-02: Controls in the panel**
All five controls apply to both single and comparison mode: opacity slider (VIS-01), outline-only toggle (VIS-02), colour mode selector, colour pickers — annotation-type mode (linked/independent), colour pickers — tag mode (one swatch per `project.json.vocabulary` entry).

**D-03: Default colour mode**
"By annotation type" is default. linked=#5b9bd5, independent=#c89a3a. Both user-adjustable.

**D-04: Multi-tag colour rule**
In tag-colour mode, annotation with multiple tags takes colour of its first tag. No-tag fallback = independent amber (#c89a3a).

**D-05: Visibility toggles — mode-adaptive**
Single view: show independent / show linked. Comparison mode adds a third toggle: show linked — partner not on screen. Third toggle appears only in comparison mode.

**D-06: VIS-05 satisfied by D-05**
VIS-05 covered by the third comparison-mode visibility toggle. No additional filter control needed.

**D-07: Persistence — localStorage, per-project key**
Key: `vis-settings:{series_id}`. Write on every change. Read at series load. Schema:
```json
{
  "opacity": 0.5,
  "outlineOnly": false,
  "colorMode": "type",
  "typeColors": { "linked": "#5b9bd5", "independent": "#c89a3a" },
  "tagColors": { "burnishing": "#...", "reworking": "#...", "degradation": "#..." },
  "showIndependent": true,
  "showLinked": true,
  "showLinkedPartnerOffScreen": true
}
```

**D-08: Architecture — setStyle shared params object (P14)**
Maintain `_styleParams` mutable object shared by both style closures. On settings change: mutate `_styleParams`, then call `_anno.setStyle(_styleFunction)` AND `annoRight.setStyle(_annotoriousStyleFn)`. Never pass a new arrow function — always re-call with the same named function reference.

**D-09: Visibility filtering mechanism**
Visibility toggles filter the set passed to `setOverlayAnnotations` (not via Annotorious opacity). On toggle change: re-compute filtered set → call `setOverlayAnnotations(filtered)` on both viewers.

**D-10: "Linked — partner not on screen" definition**
An annotation is "linked with partner not on screen" when `annotation.linked_annotation_id` is set AND partner's `state_id` is neither `currentLeftStateId` nor `currentRightStateId`.

### Claude's Discretion

None recorded.

### Deferred Ideas (OUT OF SCOPE)

None — discussion stayed within phase scope.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| VIS-01 | User can adjust annotation opacity via slider in Annotation Settings panel | setStyle `fillOpacity`/`strokeOpacity` fields; shared `_styleParams` pattern |
| VIS-02 | User can switch annotations to outline-only mode (no fill colour) | setStyle `fillOpacity: 0` with stroke retained; same `_styleParams` path |
| VIS-03 | User can assign a distinct colour per change-type tag group | setStyle function reads tag from `getAnnotationById(annotation.id)` via app store; tagColors in `_styleParams` |
| VIS-04 | User can independently toggle visibility of linked vs independent annotations | `setOverlayAnnotations(filtered)` with linked/independent filter; D-09 mechanism |
| VIS-05 | User can filter overlay to show only annotations from currently open state(s) | Covered by D-05/D-06 third comparison-mode toggle; same D-09 mechanism |
| VIS-06 | Annotation visual settings persist across browser sessions | localStorage synchronous write on every change; read at series load with defaults |
</phase_requirements>

---

## Summary

Phase 5 adds a Visual Settings panel to the topbar that controls how Annotorious annotation shapes appear. All decisions are locked in CONTEXT.md. The core technical pattern — shared mutable params object + setStyle re-call — is already established in the codebase and confirmed against Annotorious 3.x official documentation.

The main implementation challenge is that `setStyle`'s callback receives the Annotorious-internal annotation object, which in this codebase contains only `id` and `target` (no `bodies` or tag data). Tag-colour mode must therefore look up annotation data from the app's `store.js` by ID inside the style function — the same side-channel pattern already used for `_linkedIds`. This is a direct extension of the existing pattern, not a new architecture.

A notable API discovery: Annotorious 3.x has a `setFilter(fn)` method that hides annotations from the display layer without removing them from the store. CONTEXT.md D-09 prescribes `setOverlayAnnotations(filtered)` instead (a different mechanism that replaces the full shape set). The planner should keep D-09 as specified — both work, and `setOverlayAnnotations` is already a known-working call path in the codebase. `setFilter` is noted as an alternative for future reference.

**Primary recommendation:** Implement vis-settings as a new `frontend/src/vis-settings.js` module with `initVisSettings({ getAnno, getAnnoRight, getAnnotationsForState, getAnnotationById, getSeriesId, onComparisonModeChange })`. The module owns its own `_styleParams` object and exports `applyStyleParams()` which overlay.js and main.js call instead of their current style function invocations.

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| Visual settings panel UI | Browser / Client | — | Purely client-side DOM; no server data needed |
| Opacity / outline-only style | Browser / Client (Annotorious setStyle) | — | Style is a display property; Annotorious SVG layer renders it |
| Colour-by-tag lookup | Browser / Client (app store) | — | Tag data lives in in-memory store.js; no server call needed at render time |
| Visibility filtering | Browser / Client (setOverlayAnnotations) | — | Filtering is a client display concern; annotations stay on server |
| Settings persistence | Browser / Client (localStorage) | — | Per-series, per-browser; no server round-trip |
| Comparison mode integration | Browser / Client (main.js callbacks) | — | Comparison state is main.js module-private; hook via callback injection |

---

## Standard Stack

### Core
| Library | Version | Purpose | Why Standard |
|---------|---------|---------|--------------|
| Annotorious OSD | vendored (v3.x) | setStyle, setFilter for annotation rendering | Already in use; setStyle confirmed as the correct API |
| Vanilla JS ES Modules | — | vis-settings.js module | Project constraint — no build step for v1 |
| localStorage (Web API) | — | Settings persistence | Synchronous, per-origin; sufficient for this use case |
| `<input type="color">` | — | Colour picker swatches | Native browser; zero dependency |

### Supporting
| Library | Version | Purpose | When to Use |
|---------|---------|---------|-------------|
| CSS custom properties | — | `--vis-opacity`, `--vis-*` tokens | Optional: readable alternative to inline setStyle for opacity-only changes |

### Alternatives Considered
| Instead of | Could Use | Tradeoff |
|------------|-----------|----------|
| setOverlayAnnotations (D-09) | anno.setFilter(fn) | setFilter is cleaner for visibility (no store replacement), but D-09 is locked and setOverlayAnnotations is already proven in the codebase |
| CSS custom property for opacity | setStyle fillOpacity | CSS var approach can update opacity without a setStyle call, but breaks the single params-object architecture of D-08 — avoid |

---

## Architecture Patterns

### System Architecture Diagram

```
User interaction (slider/toggle/swatch)
         |
         v
  vis-settings.js (module-private _styleParams + _visParams)
         |
         +---> mutate _styleParams.opacity / fillColor / etc.
         |
         +---> applyStyle()
         |       |---> _anno.setStyle(_styleFunction)      [overlay.js left viewer]
         |       +---> annoRight.setStyle(_annotoriousStyleFn)  [main.js right viewer]
         |
         +---> applyVisibility()
         |       |---> filter = computeFilter(store, leftStateId, rightStateId, visParams)
         |       |---> setOverlayAnnotations(filter(leftAnnots))   [overlay.js]
         |       +---> annoRight.setAnnotations(filter(rightAnnots))  [main.js direct]
         |
         +---> persistSettings(seriesId)
                 +---> localStorage.setItem("vis-settings:{seriesId}", JSON.stringify(...))

On series load:
  loadSettings(seriesId)
    +---> localStorage.getItem / parse / merge with defaults
    +---> applyStyle() + applyVisibility()

On comparison mode enter/exit (callback from main.js):
  onComparisonModeChange(isComparison)
    +---> re-render visibility section of panel DOM
    +---> applyVisibility()  [re-filter with updated toggle state]
```

### Recommended Project Structure
```
frontend/src/
├── vis-settings.js          # NEW: module — panel init, params, style/visibility apply
├── styles/
│   └── vis-settings.css     # NEW: dropdown panel layout, slider, swatches
├── annotations/
│   └── overlay.js           # EXTEND: export setStyleParams() accepting shared ref
└── main.js                  # EXTEND: call initVisSettings(); add onComparisonModeChange callback
```

### Pattern 1: Shared Params + Named Style Function (D-08)
**What:** A mutable params object that the style function closes over. Calling setStyle with the same function reference re-evaluates all shapes immediately.
**When to use:** Any time opacity, colour, or outline-only changes — mutate params first, then re-call setStyle.
**Example:**
```javascript
// Source: confirmed via Context7 /annotorious/annotorious setStyle docs
// and existing overlay.js pattern

// In vis-settings.js (or injected into overlay.js)
const _styleParams = {
    opacity: 0.5,
    outlineOnly: false,
    colorMode: "type",       // "type" | "tag"
    typeColors: { linked: "#5b9bd5", independent: "#c89a3a" },
    tagColors: {},
    noTagFallbackColor: "#c89a3a",
};

function _styleFunction(annotation) {
    // annotation.id is reliable; annotation.bodies is empty in this codebase
    const record = getAnnotationById(annotation.id);   // lookup from store.js
    const isLinked = record?.linked_annotation_id != null;

    let color;
    if (_styleParams.colorMode === "tag" && record) {
        const firstTag = record.fields?.tags?.[0];
        color = firstTag
            ? (_styleParams.tagColors[firstTag] ?? _styleParams.noTagFallbackColor)
            : _styleParams.noTagFallbackColor;
    } else {
        color = isLinked ? _styleParams.typeColors.linked : _styleParams.typeColors.independent;
    }

    return {
        fill: color,
        fillOpacity: _styleParams.outlineOnly ? 0 : _styleParams.opacity * 0.25,
        stroke: color,
        strokeOpacity: 1,
        strokeWidth: 2,
    };
}

// On settings change:
function applyStyle(anno, annoRight) {
    anno.setStyle(_styleFunction);
    if (annoRight) annoRight.setStyle(_styleFunction);  // same named function reference
}
```

### Pattern 2: Visibility Filtering (D-09)
**What:** Compute a filtered array from the in-memory store; call setOverlayAnnotations with filtered array.
**When to use:** Any time show/hide toggles change.
**Example:**
```javascript
// Source: codebase overlay.js setOverlayAnnotations + store.js getAnnotationsForState

function _computeVisibleAnnotations(allAnnots, visParams, currentLeftStateId, currentRightStateId) {
    return allAnnots.filter(record => {
        const isLinked = record.linked_annotation_id != null;

        if (isLinked) {
            // Check partner on-screen status (D-10)
            const partnerRecord = getAnnotationById(record.linked_annotation_id);
            const partnerOnScreen = partnerRecord &&
                (partnerRecord.state_id === currentLeftStateId ||
                 partnerRecord.state_id === currentRightStateId);

            if (!visParams.showLinked) return false;
            if (!partnerOnScreen && !visParams.showLinkedPartnerOffScreen) return false;
            return true;
        } else {
            return visParams.showIndependent;
        }
    });
}
```

### Pattern 3: localStorage Persistence (D-07)
**What:** Synchronous read/write with schema defaults for missing keys.
**When to use:** On every settings change (write); on series load (read).
**Example:**
```javascript
// Source: Web API — localStorage is synchronous and safe for this use case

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
        // Merge: any missing key falls back to default (handles vocabulary growth)
        return {
            ...DEFAULTS,
            ...parsed,
            typeColors: { ...DEFAULTS.typeColors, ...(parsed.typeColors || {}) },
            tagColors: { ...DEFAULTS.tagColors, ...(parsed.tagColors || {}) },
        };
    } catch (_) {
        return { ...DEFAULTS };
    }
}

function persistSettings(seriesId, settings) {
    localStorage.setItem(`vis-settings:${seriesId}`, JSON.stringify(settings));
}
```

### Pattern 4: Topbar Dropdown Panel
**What:** Icon button in `#topbar` toggling a dropdown panel below the topbar. Close on outside click or Escape.
**When to use:** Visual settings panel placement (D-01).
**Example:**
```javascript
// Source: codebase pattern from export.js + annotation.css .is-open toggle

function initVisSettings({ ... }) {
    const btn = document.getElementById("vis-settings-btn");
    const panel = document.getElementById("vis-settings-panel");

    btn.addEventListener("click", () => {
        const isOpen = panel.classList.contains("is-open");
        panel.classList.toggle("is-open", !isOpen);
        btn.setAttribute("aria-expanded", String(!isOpen));
    });

    // Close on outside click
    document.addEventListener("click", (e) => {
        if (!btn.contains(e.target) && !panel.contains(e.target)) {
            panel.classList.remove("is-open");
            btn.setAttribute("aria-expanded", "false");
        }
    });

    // Close on Escape
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
            panel.classList.remove("is-open");
            btn.setAttribute("aria-expanded", "false");
        }
    });
}
```

### Pattern 5: Comparison Mode Callback Hook
**What:** main.js `_enterComparisonMode`/`_exitComparisonMode` need to notify vis-settings so it can re-render the visibility toggle section and re-apply filtering. These functions are module-private — the hook must be injected via a callback.
**When to use:** vis-settings module registration.
**Example:**
```javascript
// In main.js:
let _onComparisonModeChange = null;  // injected by initVisSettings

function _enterComparisonMode() {
    // ... existing code ...
    if (_onComparisonModeChange) _onComparisonModeChange(true);
}

function _exitComparisonMode() {
    // ... existing code ...
    if (_onComparisonModeChange) _onComparisonModeChange(false);
}

// In init():
initVisSettings({
    ...,
    onComparisonModeChange: (fn) => { _onComparisonModeChange = fn; },
});
```

### Anti-Patterns to Avoid
- **New arrow function in setStyle call:** `anno.setStyle(() => ...)` inside an event handler creates a new closure capturing a snapshot of local variables — style will not update when params change later. Always call setStyle with a named function that reads from the shared params object.
- **CSS custom property for opacity:** Setting `document.documentElement.style.setProperty('--vis-opacity', value)` bypasses the `_styleParams` object and creates a split source of truth. Annotorious SVG may not respect CSS vars on arbitrary properties anyway — keep all style state in `_styleParams`.
- **Calling setStyle only on one viewer:** In comparison mode there are two Annotorious instances (`_anno` in overlay.js and `annoRight` in main.js). Missing one leaves stale styles on that pane. Both must be updated on every settings change.
- **Replacing the style function closure:** `_styleFunction = (a) => newLogic` makes the old reference stale. Any code that captured the old reference no longer works. Keep the function reference stable; mutate params instead.
- **Skipping defaults merge on load:** `JSON.parse(localStorage.getItem(...))` alone will return null if the key doesn't exist, and will omit default values for new keys added after the schema was first written. Always merge over DEFAULTS.
- **D-10 filter using annotation.state_id for the "partner off screen" check:** The check must be on the **partner's** `state_id`, not the annotation's own `state_id`. An annotation's own state is always the current state (otherwise it wouldn't be in the overlay).

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Colour picker | Custom colour wheel | `<input type="color">` | Native browser support in all modern browsers; zero JS complexity |
| Annotation visibility | CSS opacity:0 on shapes | `setOverlayAnnotations(filtered)` (D-09) or `anno.setFilter(fn)` | opacity:0 still takes pointer events; Annotorious shapes remain clickable when invisible |
| Settings storage | IndexedDB / custom store | `localStorage` | Synchronous, synchronous, zero setup; data is tiny (< 1 KB per series) |
| Accessible palette | Manual colour selection | Okabe-Ito 8-colour palette (modified for dark bg) | Scientifically validated for color vision deficiency; widely cited standard |

**Key insight:** The entire phase is wiring existing browser primitives (localStorage, input[type=color], CSS) to the already-working Annotorious setStyle API. No novel infrastructure is needed.

---

## Common Pitfalls

### Pitfall 1: setStyle function receives Annotorious-internal annotation, not app record
**What goes wrong:** The style function tries to read `annotation.fields.tags` or `annotation.linked_annotation_id` and gets undefined — the Annotorious annotation object in this codebase only has `id` and `target`.
**Why it happens:** `buildAnnotoriousShape` in overlay.js intentionally creates minimal shapes with only `id` and `target`. Annotorious does not know about the app's record fields.
**How to avoid:** Look up app data inside the style function: `const record = getAnnotationById(annotation.id)`. This is the same pattern used by `_linkedIds` in the existing code — the style function uses the annotation's `id` as a key into the app store.
**Warning signs:** `annotation.fields` is undefined inside the style callback.

### Pitfall 2: setStyle only called on left viewer (P14 — known, documented in STATE.md)
**What goes wrong:** Opacity and colour changes appear on left viewer but not right; in comparison mode the two panes look different.
**Why it happens:** `_anno` lives in overlay.js and `annoRight` lives in main.js as module-level state. They are separate Annotorious instances.
**How to avoid:** Every `applyStyle()` call must reach both instances. The vis-settings module must receive `annoRight` as a dependency (or a getter that returns it), and check `if (annoRight) annoRight.setStyle(_styleFunction)`.
**Warning signs:** Right pane shows different opacity or colours than left after changing settings.

### Pitfall 3: Visibility filter shows ghost annotations
**What goes wrong:** After calling `setOverlayAnnotations(filtered)`, annotations that should be hidden are still visible.
**Why it happens:** `addAnnotoriousShape` may have been called after `setOverlayAnnotations` (e.g., a new annotation was added while a filter was active), bypassing the filter.
**How to avoid:** After any annotation add/update/delete, re-run `applyVisibility()` which calls `setOverlayAnnotations(filtered)` fresh from store. The vis-settings filter must be applied as part of the normal `_refreshAnnotations` / `_refreshRightAnnotations` flow.
**Warning signs:** Adding a new annotation while a visibility toggle is off causes that annotation to appear when it should be hidden.

### Pitfall 4: `annoRight` is null during single-view mode
**What goes wrong:** `applyStyle(anno, annoRight)` throws or calls `null.setStyle(...)`.
**Why it happens:** `annoRight` is only initialised inside `_enterComparisonMode`; in single-view mode it is `null`.
**How to avoid:** Guard all right-viewer calls: `if (annoRight) annoRight.setStyle(...)`. The vis-settings module should use a getter `getAnnoRight` that returns `annoRight` (which may be null) rather than holding a direct reference that becomes stale when comparison mode exits.
**Warning signs:** TypeError on slider drag in single-view mode.

### Pitfall 5: localStorage key collision when series changes
**What goes wrong:** Settings from series A appear when series B is loaded.
**Why it happens:** Settings load is wired to page load rather than to series load.
**How to avoid:** Call `loadSettings(seriesId)` inside `loadSeries(seriesId)` in main.js, after `currentSeriesId` is updated. Also call `persistSettings(seriesId, ...)` with the current `seriesId` getter at write time.
**Warning signs:** Colour settings from one series appear after switching to another.

### Pitfall 6: First-tag colour rule when tag changes after colours are assigned
**What goes wrong:** A researcher changes tags on an annotation; the colour doesn't update because the style function cached the old tag.
**Why it happens:** The style function reads from the in-memory store, which is updated on every CRUD operation. If `_refreshAnnotations` is not called after a tag change, the store and overlay are out of sync.
**How to avoid:** `_refreshAnnotations` (which calls `setOverlayAnnotations`) is already called after every form save in the existing code. This naturally re-applies the filter and style. No extra work needed — just verify the existing onSave callback path.
**Warning signs:** After editing tags, annotation colour doesn't change until page reload.

---

## Code Examples

### setStyle API (verified)
```javascript
// Source: Context7 /annotorious/annotorious — confirmed for createOSDAnnotator
// Style properties: fill, fillOpacity, stroke, strokeOpacity, strokeWidth
// All are optional; numbers are 0-1 for opacity fields

anno.setStyle((annotation) => {
    return {
        fill: "#5b9bd5",
        fillOpacity: 0.12,
        stroke: "#5b9bd5",
        strokeOpacity: 1,
        strokeWidth: 2,
    };
});
```

### setFilter API (alternative to D-09 for future reference)
```javascript
// Source: Context7 /annotorious/annotorious + annotorious.dev/api-reference/filter
// Hides annotations from display layer without removing from store
// anno.setFilter(undefined) clears the filter

anno.setFilter((annotation) => {
    const record = getAnnotationById(annotation.id);
    if (!record) return true;
    const isLinked = record.linked_annotation_id != null;
    return isLinked ? visParams.showLinked : visParams.showIndependent;
});
```

### Native colour input wiring
```javascript
// Source: MDN Web API — input type="color" fires "input" for real-time, "change" on close
// Use "input" for live updates, "change" for confirmed selection

const swatch = document.createElement("input");
swatch.type = "color";
swatch.value = _styleParams.typeColors.linked;
swatch.addEventListener("input", (e) => {
    _styleParams.typeColors.linked = e.target.value;
    applyStyle();
    persistSettings(currentSeriesId, _styleParams);
});
```

### Okabe-Ito palette (modified for dark background)
```javascript
// Source: Okabe & Ito (2008), "Color Universal Design" — scientifically validated
// Black (#000000) replaced with light grey (#e8e8e8) for dark background legibility
// Existing linked (#5b9bd5) and independent (#c89a3a) are NOT in this list —
// they are the annotation-type defaults; these 8 are for tag-colour auto-assignment

const TAG_PALETTE = [
    "#E69F00",  // orange
    "#56B4E9",  // sky blue
    "#009E73",  // bluish green
    "#F0E442",  // yellow
    "#0072B2",  // blue
    "#D55E00",  // vermillion
    "#CC79A7",  // reddish purple
    "#e8e8e8",  // light grey (replaces black for dark bg)
];

// Auto-assign on first load (only if tagColors[tag] not already in storage)
function autoAssignTagColors(vocabulary, existing) {
    const assigned = { ...existing };
    vocabulary.forEach((tag, i) => {
        if (!assigned[tag]) {
            assigned[tag] = TAG_PALETTE[i % TAG_PALETTE.length];
        }
    });
    return assigned;
}
```

---

## State of the Art

| Old Approach | Current Approach | When Changed | Impact |
|--------------|------------------|--------------|--------|
| Hardcoded fill/stroke literals in _styleFunction | Shared mutable _styleParams object | Phase 5 (this phase) | Style becomes data-driven; settings panel possible |
| No visibility control | setOverlayAnnotations(filtered) on toggle | Phase 5 (this phase) | Researchers can hide linked or independent annotations |
| No persistence | localStorage per series_id | Phase 5 (this phase) | Settings survive page reload |

**Note on setFilter:** Annotorious 3.x has `anno.setFilter(fn)` which hides annotations without removing them from the store. This is cleaner than `setOverlayAnnotations(filtered)` for pure visibility use cases — the store remains intact and the filter re-evaluates on any annotation selection/hover. D-09 in CONTEXT.md specifies `setOverlayAnnotations` instead. The planner should follow D-09; `setFilter` is noted here for completeness.

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `setStyle` called with the same named function reference re-evaluates immediately against all current annotations without a manual refresh | Code Examples / Pattern 1 | MEDIUM — if Annotorious caches the result, shapes won't update; workaround: call `setAnnotations` to force re-render |
| A2 | `setFilter` (alternative to D-09) fires immediately on call and re-evaluates on each annotation render | State of the Art | LOW — only relevant if D-09 is reconsidered |
| A3 | `annoRight.setStyle` accepts the same named function that overlay.js uses (no instance-specific binding required) | Pattern 1 | LOW — both instances are `createOSDAnnotator` results from the same library; API is the same |

**All other claims are VERIFIED against Context7 docs or CITED from the existing codebase.**

---

## Open Questions

1. **Opacity slider: scale fillOpacity only, or also strokeOpacity?**
   - What we know: CONTEXT.md §Specifics says "opacity slider affects fillOpacity and can optionally scale strokeWidth (or leave stroke at full opacity)"
   - What's unclear: Whether stroke opacity should also scale (making annotations disappear entirely at 0) or remain at full opacity (annotations are always outlined even at minimum fill)
   - Recommendation: Keep stroke at full opacity (strokeOpacity: 1) at all times; only scale `fillOpacity`. At opacity=0 this gives outline-only appearance, which duplicates VIS-02 — the planner should decide whether opacity=0 and outlineOnly are independent or linked. Keeping them independent is cleaner UI.

2. **Colour swatch click vs inline `<input type="color">`**
   - What we know: Native `<input type="color">` opens the system picker on click; it can be hidden and `.click()` triggered from a custom swatch element
   - What's unclear: Whether the panel is wide enough to show inline colour inputs directly or needs the hidden-input pattern
   - Recommendation: Use visible `<input type="color">` elements directly — no hidden-input trick needed. The panel width (280px, matching `--sidebar-width`) is sufficient for small swatch inputs.

3. **`onComparisonModeChange` hook: callback injection vs module import**
   - What we know: `_enterComparisonMode` and `_exitComparisonMode` are module-private in main.js; vis-settings needs to know when comparison mode changes
   - What's unclear: Whether to use callback injection (vis-settings calls `onComparisonModeChange(fn)` to register) or direct call (`_onComparisonModeChange?.()` from main.js)
   - Recommendation: Inject a setter: `initVisSettings` receives `{ registerComparisonModeListener }` and registers its own handler. This keeps vis-settings.js decoupled from main.js internals. Planner defines the exact API.

---

## Environment Availability

Step 2.6: SKIPPED (no external dependencies — this phase is purely client-side JS/CSS changes with no new CLI tools, databases, or runtimes required).

---

## Project Constraints (from CLAUDE.md)

| Directive | Implication for Phase 5 |
|-----------|------------------------|
| Vanilla JS ES Modules — no build step for v1 | vis-settings.js must be a plain ES module; no TypeScript, no bundler |
| Coordinate space: store in image pixel space | Not applicable to this phase (no annotation geometry changes) |
| Atomic JSON writes via os.replace() | Not applicable — no server-side file writes in this phase; localStorage only |
| Viewport sync flag-guard pattern | Not applicable — no viewport changes in this phase |
| Registration seam: do not build registration | Not applicable |
| OSD script loading: classic before ES module | vis-settings.js is an ES module — `<script type="module">` in index.html (already set) |
| Named-function handler pattern for viewer.addHandler events | Apply if any OSD events are wired in vis-settings (unlikely; vis-settings doesn't touch OSD directly) |

---

## Sources

### Primary (HIGH confidence)
- Context7 `/annotorious/annotorious` — setStyle API, setFilter API, DrawingStyle properties (fill, fillOpacity, stroke, strokeOpacity, strokeWidth), annotation data model
- Context7 `/websites/annotorious_dev` — setFilter method signature, DrawingStyle full property list with defaults
- Codebase: `frontend/src/annotations/overlay.js` — existing _styleFunction pattern, setOverlayAnnotations, buildAnnotoriousShape
- Codebase: `frontend/src/main.js` — _annotoriousStyleFn duplicate, annoRight lifecycle, _enterComparisonMode/_exitComparisonMode
- Codebase: `frontend/src/styles/tokens.css` — existing colour tokens (#5b9bd5, #c89a3a)
- Codebase: `frontend/index.html` — #topbar structure, existing button patterns

### Secondary (MEDIUM confidence)
- Okabe & Ito (2008) Color Universal Design — 8-colour accessible palette; confirmed by multiple current sources as the scientific standard
- MDN Web API — `<input type="color">` fires `input` event for real-time updates

### Tertiary (LOW confidence)
- [ASSUMED] setStyle with same named function reference triggers immediate re-render without explicit setAnnotations call (A1 above)

---

## Metadata

**Confidence breakdown:**
- Standard stack: HIGH — Annotorious setStyle/setFilter verified via Context7 and annotorious.dev
- Architecture: HIGH — patterns are direct extensions of existing working code in overlay.js and main.js
- Pitfalls: HIGH — Pitfalls 1-3 verified from codebase reading; Pitfall 4-6 HIGH from code logic analysis

**Research date:** 2026-05-21
**Valid until:** 2026-07-01 (stable stack; localStorage/Annotorious API unlikely to change)

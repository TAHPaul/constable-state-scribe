// frontend/src/vis-settings.js
// Shared annotation visual-settings module — D-07/D-08/D-09/D-10 architecture.
//
// P14 GUARD: All settings changes mutate _styleParams in place then re-call setStyle
// with the SAME named function reference returned by getStyleFunction().
// Never replace _styleFunction with a new closure — always mutate _styleParams instead.

import { getAnnotationById } from "./annotations/store.js";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Immutable defaults for the full settings schema (D-07). */
const DEFAULTS = Object.freeze({
    opacity: 0.5,
    outlineOnly: false,
    colorMode: "type",                // "type" | "tag"
    typeColors: Object.freeze({ linked: "#5b9bd5", independent: "#c89a3a", linkedOffScreen: "#9e6ac8" }),
    tagColors: Object.freeze({}),
    noTagFallbackColor: "#c89a3a",
    showIndependent: true,
    showLinked: true,
    showLinkedPartnerOffScreen: true,
});

/**
 * Okabe-Ito 8-colour accessible palette (modified for dark background).
 * Source: Okabe & Ito (2008), "Color Universal Design".
 * Black replaced with light grey (#e8e8e8) for dark-bg legibility.
 */
const TAG_PALETTE = [
    "#E69F00",  // orange
    "#56B4E9",  // sky blue
    "#009E73",  // bluish green
    "#F0E442",  // yellow
    "#0072B2",  // blue
    "#D55E00",  // vermillion
    "#CC79A7",  // reddish purple
    "#e8e8e8",  // light grey (replaces black for dark background)
];

// ---------------------------------------------------------------------------
// Module-private state
// ---------------------------------------------------------------------------

/** Live settings object — callers mutate this in place, never replace it. */
let _styleParams = {
    ...DEFAULTS,
    typeColors: { ...DEFAULTS.typeColors },
    tagColors: { ...DEFAULTS.tagColors },
};

/** Current series id, set by loadSettingsForSeries. Used by persistSettings. */
let _seriesId = null;

/**
 * Runtime "is this annotation linked?" set.
 * Updated by setLinkedIdSet so the style function does not need access to
 * overlay.js _linkedIds directly.
 */
let _linkedIdSet = new Set();

/** Dependency-injected getters set by initVisSettings. */
let _opts = null;

// ---------------------------------------------------------------------------
// Named style function (P14 guard — never replaced, params mutated in place)
// ---------------------------------------------------------------------------

/**
 * Annotorious style callback.
 * Reads from _styleParams and _linkedIdSet; looks up app record for tag-colour mode.
 * Tolerates missing records (provisional shapes, stale ids) per T-05P1-03.
 *
 * @param {Object} annotation - Annotorious annotation object (has .id; may lack body fields)
 * @returns {Object} DrawingStyle
 */
function _styleFunction(annotation) {
    // Look up app record first — it is the authoritative source for linked classification.
    // Deriving isLinked from _linkedIdSet caused colour flicker in comparison mode because
    // whichever viewer refreshed last would overwrite the shared set (Bug 2 fix).
    const record = getAnnotationById(annotation.id);  // null for in-flight/provisional shapes
    const isLinked = record?.linked_annotation_id != null;

    let color;
    if (_styleParams.colorMode === "tag" && record) {
        // D-03/D-04: first tag wins; no-tag falls back to noTagFallbackColor
        const firstTag = record.fields?.tags?.[0];
        color = firstTag
            ? (_styleParams.tagColors[firstTag] ?? _styleParams.noTagFallbackColor)
            : _styleParams.noTagFallbackColor;
    } else {
        // Default "type" mode (or record missing — treat as independent/untagged)
        if (isLinked) {
            // In comparison mode, use a third colour for linked annotations whose partner
            // is not visible in either viewer (user-configurable, D-03 extension).
            const rightId = _opts?.getCurrentRightStateId?.();
            if (rightId && _styleParams.typeColors.linkedOffScreen) {
                const leftId = _opts?.getCurrentLeftStateId?.();
                const partner = getAnnotationById(record.linked_annotation_id);
                const partnerOnScreen = partner &&
                    (partner.state_id === leftId || partner.state_id === rightId);
                color = partnerOnScreen
                    ? _styleParams.typeColors.linked
                    : _styleParams.typeColors.linkedOffScreen;
            } else {
                color = _styleParams.typeColors.linked;
            }
        } else {
            color = _styleParams.typeColors.independent;
        }
    }

    return {
        fill: color,
        fillOpacity: _styleParams.outlineOnly ? 0 : _styleParams.opacity,
        stroke: color,
        strokeOpacity: 1,  // stroke always fully opaque; outlineOnly and opacity are independent
        strokeWidth: 2,
    };
}

// ---------------------------------------------------------------------------
// Exported functions
// ---------------------------------------------------------------------------

/**
 * Load stored settings for a series, merge over DEFAULTS, auto-assign tag colours
 * for any vocabulary entries not yet in storage, and persist the merged result.
 *
 * @param {string} seriesId
 * @param {string[]} [vocabulary=[]] - project.json vocabulary array for auto-colour assignment
 * @returns {Object} The merged _styleParams (live reference)
 */
export function loadSettingsForSeries(seriesId, vocabulary = []) {
    _seriesId = seriesId;

    let stored = {};
    try {
        const raw = localStorage.getItem(`vis-settings:${seriesId}`);
        if (raw) {
            stored = JSON.parse(raw);
        }
    } catch (_) {
        // T-05P1-01: corrupt/missing JSON — fall back to DEFAULTS
        stored = {};
    }

    // Deep-merge: top-level spread, then nested typeColors and tagColors
    _styleParams = {
        ...DEFAULTS,
        ...stored,
        typeColors: { ...DEFAULTS.typeColors, ...(stored.typeColors || {}) },
        tagColors: { ...DEFAULTS.tagColors, ...(stored.tagColors || {}) },
    };

    // Auto-assign Okabe-Ito colours for vocabulary entries missing from tagColors
    vocabulary.forEach((tag, i) => {
        if (!_styleParams.tagColors[tag]) {
            _styleParams.tagColors[tag] = TAG_PALETTE[i % TAG_PALETTE.length];
        }
    });

    // Persist the merged (and auto-assigned) result so palette assignments are durable
    persistSettings();

    return _styleParams;
}

/**
 * Synchronously persist current _styleParams to localStorage.
 * No-op if seriesId is not yet set.
 * Wrapped in try/catch — T-05P1-05: QuotaExceededError is logged, not thrown.
 */
export function persistSettings() {
    if (!_seriesId) return;
    try {
        localStorage.setItem(`vis-settings:${_seriesId}`, JSON.stringify(_styleParams));
    } catch (err) {
        console.error("[vis-settings] localStorage write failed:", err);
    }
}

/**
 * Return the live _styleParams reference.
 * Callers (panel UI in Plan 02) mutate it in place, then call applyStyle / persistSettings.
 *
 * @returns {Object}
 */
export function getStyleParams() {
    return _styleParams;
}

/**
 * Replace the shared linked-id classification set.
 * Called by overlay.js setLinkedIds so the style function stays in sync
 * without direct access to overlay.js _linkedIds.
 *
 * @param {Iterable<string>} linkedIds
 */
export function setLinkedIdSet(linkedIds) {
    _linkedIdSet = new Set(linkedIds);
}

/**
 * Return the single named _styleFunction reference.
 * Both _anno.setStyle(...) and annoRight.setStyle(...) call this with the SAME
 * reference (P14 guard, D-08). Verified: getStyleFunction() === getStyleFunction().
 *
 * @returns {Function}
 */
export function getStyleFunction() {
    return _styleFunction;
}

/**
 * Re-call setStyle on both Annotorious instances using the shared named function.
 * Guards against null instances (Pitfall 4: annoRight is null in single-view mode).
 *
 * @param {Object|null} anno      - Left-viewer Annotorious instance (may be null pre-init)
 * @param {Object|null} annoRight - Right-viewer Annotorious instance (null in single-view)
 */
export function applyStyle(anno, annoRight) {
    anno?.setStyle(_styleFunction);
    if (annoRight) annoRight.setStyle(_styleFunction);
}

/**
 * Filter an array of annotation records according to the current visibility params.
 * Implements D-09 (filter mechanism) + D-10 (partner-off-screen definition).
 *
 * @param {Object[]} records             - Full array of app annotation records for a state
 * @param {string|null} currentLeftStateId
 * @param {string|null} currentRightStateId
 * @returns {Object[]} Filtered array of records that should be visible
 */
export function computeVisibleAnnotations(records, currentLeftStateId, currentRightStateId) {
    return records.filter(record => {
        if (record.linked_annotation_id != null) {
            // Linked annotation branch
            if (!_styleParams.showLinked) return false;

            // D-10: partner "on screen" = partner's state_id is either loaded state
            const partner = getAnnotationById(record.linked_annotation_id);
            const partnerOnScreen = partner &&
                (partner.state_id === currentLeftStateId ||
                 partner.state_id === currentRightStateId);

            // Only apply partner-off-screen filter in comparison mode (currentRightStateId != null).
            // In single-state view there is no visible partner by definition, so linked annotations
            // must always be shown regardless of this toggle (Bug 4 fix).
            if (currentRightStateId && !partnerOnScreen && !_styleParams.showLinkedPartnerOffScreen) return false;
            return true;
        } else {
            // Independent annotation branch
            return _styleParams.showIndependent;
        }
    });
}

/**
 * Initialise the vis-settings module with dependency-injected getters.
 * Resolves the DOM panel nodes, builds all three sections, and wires
 * open/close and comparison-mode-listener event handlers.
 *
 * @param {Object} opts
 * @param {() => Object|null} opts.getAnno                     - Returns left-viewer anno instance
 * @param {() => Object|null} opts.getAnnoRight                - Returns right-viewer anno (null in single mode)
 * @param {() => string|null} opts.getCurrentLeftStateId
 * @param {() => string|null} opts.getCurrentRightStateId
 * @param {() => string|null} opts.getCurrentSeriesId
 * @param {() => string[]}    opts.getVocabulary               - Returns project vocabulary array
 * @param {() => void}        [opts.refreshLeft]               - Trigger left annotation re-render
 * @param {() => void}        [opts.refreshRight]              - Trigger right annotation re-render
 * @param {(fn: Function) => void} [opts.registerComparisonModeListener] - Register mode-change callback
 */
export function initVisSettings(opts) {
    _opts = opts;

    // Resolve DOM nodes — graceful degrade if HTML shell not present (e.g. sidebar popout)
    const btn = document.getElementById("vis-settings-btn");
    const panel = document.getElementById("vis-settings-panel");
    if (!btn || !panel) {
        console.warn("[vis-settings] DOM nodes #vis-settings-btn / #vis-settings-panel not found — panel wiring skipped.");
        return;
    }

    // Build the three sections into their pre-existing anchor divs
    _buildOpacitySection(document.getElementById("vis-settings-opacity-section"));
    _buildColorSection(document.getElementById("vis-settings-color-section"));
    _buildVisibilitySection(document.getElementById("vis-settings-visibility-section"));

    // Open / close logic (Pattern 4)
    btn.addEventListener("click", () => {
        const isOpen = panel.classList.contains("is-open");
        panel.classList.toggle("is-open", !isOpen);
        btn.setAttribute("aria-expanded", String(!isOpen));
        // Remove hidden attr on first interaction so CSS display:flex can take effect
        if (!isOpen) panel.removeAttribute("hidden");
    });

    // Close on outside click — only while panel is open (T-05P2-05 mitigation)
    document.addEventListener("click", (e) => {
        if (!panel.classList.contains("is-open")) return;
        if (!btn.contains(e.target) && !panel.contains(e.target)) {
            panel.classList.remove("is-open");
            btn.setAttribute("aria-expanded", "false");
        }
    });

    // Close on Escape
    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && panel.classList.contains("is-open")) {
            panel.classList.remove("is-open");
            btn.setAttribute("aria-expanded", "false");
            btn.focus();
        }
    });

    // Register comparison-mode listener so the visibility section rebuilds on mode change
    _opts.registerComparisonModeListener?.((isComparison) => {
        _buildVisibilitySection(document.getElementById("vis-settings-visibility-section"));
    });
}

// ---------------------------------------------------------------------------
// Module-private panel section builders
// ---------------------------------------------------------------------------

/**
 * Build the Opacity & outline section into the given anchor element.
 * Controls: opacity range slider + current-value display, outline-only checkbox.
 * @param {HTMLElement|null} anchor
 */
function _buildOpacitySection(anchor) {
    if (!anchor) return;
    anchor.innerHTML = "";  // empty string assignment — no user content, safe reset

    // Section label
    const label = document.createElement("span");
    label.className = "vis-settings-label";
    label.textContent = "Opacity & outline";
    anchor.appendChild(label);

    // --- Opacity slider row ---
    const sliderRow = document.createElement("div");
    sliderRow.className = "vis-settings-row";

    const slider = document.createElement("input");
    slider.type = "range";
    slider.className = "vis-settings-slider";
    slider.min = "0";
    slider.max = "100";
    slider.step = "1";
    slider.value = String(Math.round(_styleParams.opacity * 100));
    slider.setAttribute("aria-label", "Annotation opacity");

    const valueDisplay = document.createElement("span");
    valueDisplay.className = "vis-settings-slider-value";
    valueDisplay.textContent = slider.value + "%";

    slider.addEventListener("input", (e) => {
        _styleParams.opacity = Number(e.target.value) / 100;
        valueDisplay.textContent = e.target.value + "%";
        applyStyle(_opts.getAnno(), _opts.getAnnoRight());
        persistSettings();
    });

    sliderRow.appendChild(slider);
    sliderRow.appendChild(valueDisplay);
    anchor.appendChild(sliderRow);

    // --- Outline-only toggle row ---
    const outlineRow = document.createElement("div");
    outlineRow.className = "vis-settings-row";

    const outlineId = "vis-settings-outline-toggle";
    const outlineToggle = document.createElement("input");
    outlineToggle.type = "checkbox";
    outlineToggle.className = "vis-settings-toggle";
    outlineToggle.id = outlineId;
    outlineToggle.checked = _styleParams.outlineOnly;
    outlineToggle.setAttribute("aria-label", "Outline only (no fill)");

    const outlineLabel = document.createElement("label");
    outlineLabel.htmlFor = outlineId;
    outlineLabel.textContent = "Outline only";

    outlineToggle.addEventListener("change", (e) => {
        _styleParams.outlineOnly = e.target.checked;
        applyStyle(_opts.getAnno(), _opts.getAnnoRight());
        persistSettings();
    });

    outlineRow.appendChild(outlineToggle);
    outlineRow.appendChild(outlineLabel);
    anchor.appendChild(outlineRow);
}

/**
 * Build the Colour section into the given anchor element.
 * Controls: colour-mode segmented selector, dynamic swatch row.
 * @param {HTMLElement|null} anchor
 */
function _buildColorSection(anchor) {
    if (!anchor) return;
    anchor.innerHTML = "";

    // Section label
    const label = document.createElement("span");
    label.className = "vis-settings-label";
    label.textContent = "Colour";
    anchor.appendChild(label);

    // --- Colour-mode segmented selector ---
    const colorModeRow = document.createElement("div");
    colorModeRow.className = "vis-settings-colormode";

    const modeType = document.createElement("button");
    modeType.type = "button";
    modeType.className = "vis-settings-colormode-btn" + (_styleParams.colorMode === "type" ? " is-active" : "");
    modeType.dataset.mode = "type";
    modeType.textContent = "By type";

    const modeTag = document.createElement("button");
    modeTag.type = "button";
    modeTag.className = "vis-settings-colormode-btn" + (_styleParams.colorMode === "tag" ? " is-active" : "");
    modeTag.dataset.mode = "tag";
    modeTag.textContent = "By tag";

    // Swatch row container — populated by _renderColorSwatchRow
    const swatchContainer = document.createElement("div");
    swatchContainer.id = "vis-settings-color-swatch-row";

    function _onModeClick(selectedMode) {
        _styleParams.colorMode = selectedMode;
        modeType.classList.toggle("is-active", selectedMode === "type");
        modeTag.classList.toggle("is-active", selectedMode === "tag");
        _renderColorSwatchRow(swatchContainer);
        applyStyle(_opts.getAnno(), _opts.getAnnoRight());
        persistSettings();
    }

    modeType.addEventListener("click", () => _onModeClick("type"));
    modeTag.addEventListener("click", () => _onModeClick("tag"));

    colorModeRow.appendChild(modeType);
    colorModeRow.appendChild(modeTag);
    anchor.appendChild(colorModeRow);
    anchor.appendChild(swatchContainer);

    // Initial render
    _renderColorSwatchRow(swatchContainer);
}

/**
 * Render the colour swatch row inside the given container element.
 * In type mode: linked + independent swatches.
 * In tag mode: one swatch per vocabulary entry (auto-assigns missing palette colours).
 * @param {HTMLElement|null} container
 */
function _renderColorSwatchRow(container) {
    if (!container) return;
    container.innerHTML = "";

    if (_styleParams.colorMode === "type") {
        // Type mode: two swatches (linked, independent)
        const swatchDefs = [
            { key: "linked",          label: "Linked (partner visible)" },
            { key: "independent",     label: "Independent" },
            { key: "linkedOffScreen", label: "Linked (partner off-screen)" },
        ];

        swatchDefs.forEach(({ key, label }) => {
            const row = document.createElement("div");
            row.className = "vis-settings-row";

            const swatchLabel = document.createElement("label");
            swatchLabel.textContent = label;
            swatchLabel.style.fontSize = "13px";
            swatchLabel.style.color = "var(--color-text-primary)";

            const swatch = document.createElement("input");
            swatch.type = "color";
            swatch.className = "vis-settings-swatch";
            swatch.value = _styleParams.typeColors[key];
            swatch.setAttribute("aria-label", label + " annotation colour");

            swatch.addEventListener("input", (e) => {
                _styleParams.typeColors[key] = e.target.value;
                applyStyle(_opts.getAnno(), _opts.getAnnoRight());
                persistSettings();
            });

            row.appendChild(swatchLabel);
            row.appendChild(swatch);
            container.appendChild(row);
        });
    } else {
        // Tag mode: one swatch per vocabulary entry
        let vocab = _opts.getVocabulary?.() || [];
        if (!vocab.length) vocab = ["burnishing", "reworking", "degradation"];

        // Auto-assign Okabe-Ito colours for any tag missing from tagColors (idempotent)
        vocab.forEach((tag, i) => {
            if (!_styleParams.tagColors[tag]) {
                _styleParams.tagColors[tag] = TAG_PALETTE[i % TAG_PALETTE.length];
            }
        });

        const tagRow = document.createElement("div");
        tagRow.className = "vis-settings-tag-swatch-row";

        vocab.forEach((tag) => {
            const wrapper = document.createElement("div");
            wrapper.className = "vis-settings-tag-swatch";

            const tagLabel = document.createElement("span");
            tagLabel.className = "vis-settings-tag-swatch-label";
            tagLabel.textContent = tag;
            tagLabel.title = tag;  // tooltip for truncated labels

            const swatch = document.createElement("input");
            swatch.type = "color";
            swatch.className = "vis-settings-swatch";
            swatch.value = _styleParams.tagColors[tag];
            swatch.setAttribute("aria-label", tag + " tag colour");

            swatch.addEventListener("input", (e) => {
                _styleParams.tagColors[tag] = e.target.value;
                applyStyle(_opts.getAnno(), _opts.getAnnoRight());
                persistSettings();
            });

            wrapper.appendChild(tagLabel);
            wrapper.appendChild(swatch);
            tagRow.appendChild(wrapper);
        });

        // "No tag" fallback swatch — shown for annotations with no tags assigned
        const noTagWrapper = document.createElement("div");
        noTagWrapper.className = "vis-settings-tag-swatch";

        const noTagLabel = document.createElement("span");
        noTagLabel.className = "vis-settings-tag-swatch-label";
        noTagLabel.textContent = "No tag";
        noTagLabel.title = "Colour for annotations with no tags";

        const noTagSwatch = document.createElement("input");
        noTagSwatch.type = "color";
        noTagSwatch.className = "vis-settings-swatch";
        noTagSwatch.value = _styleParams.noTagFallbackColor;
        noTagSwatch.setAttribute("aria-label", "No tag fallback colour");

        noTagSwatch.addEventListener("input", (e) => {
            _styleParams.noTagFallbackColor = e.target.value;
            applyStyle(_opts.getAnno(), _opts.getAnnoRight());
            persistSettings();
        });

        noTagWrapper.appendChild(noTagLabel);
        noTagWrapper.appendChild(noTagSwatch);
        tagRow.appendChild(noTagWrapper);

        container.appendChild(tagRow);
    }
}

/**
 * Build (or rebuild) the Visibility section into the given anchor element.
 * Adapts dynamically: single-view shows 2 toggles; comparison mode adds a 3rd.
 * Called on init and whenever the registerComparisonModeListener callback fires.
 * @param {HTMLElement|null} anchor
 */
function _buildVisibilitySection(anchor) {
    if (!anchor) return;
    anchor.innerHTML = "";

    // Detect comparison mode from #app class (the CSS class main.js manages)
    const isComparisonMode = document.getElementById("app")?.classList.contains("comparison-mode") ?? false;

    // Section label
    const label = document.createElement("span");
    label.className = "vis-settings-label";
    label.textContent = "Visibility";
    anchor.appendChild(label);

    // Toggle definition array — third entry conditional on comparison mode
    const toggleDefs = [
        { key: "showIndependent", labelText: "Show independent" },
        { key: "showLinked",      labelText: "Show linked" },
    ];
    if (isComparisonMode) {
        toggleDefs.push({ key: "showLinkedPartnerOffScreen", labelText: "Show linked — partner off-screen" });
    }

    let idCounter = 0;
    toggleDefs.forEach(({ key, labelText }) => {
        const row = document.createElement("div");
        row.className = "vis-settings-row";

        const toggleId = "vis-settings-vis-toggle-" + key;
        const toggle = document.createElement("input");
        toggle.type = "checkbox";
        toggle.className = "vis-settings-toggle";
        toggle.id = toggleId;
        toggle.checked = _styleParams[key];
        toggle.setAttribute("aria-label", labelText);

        const rowLabel = document.createElement("label");
        rowLabel.htmlFor = toggleId;
        rowLabel.textContent = labelText;

        toggle.addEventListener("change", (e) => {
            _styleParams[key] = e.target.checked;
            applyVisibility();
            persistSettings();
        });

        row.appendChild(toggle);
        row.appendChild(rowLabel);
        anchor.appendChild(row);
        idCounter++;
    });
}

/**
 * Rebuild all three panel sections from the current _styleParams.
 * Call after loadSettingsForSeries so the panel controls reflect the loaded values.
 */
export function rebuildPanel() {
    _buildOpacitySection(document.getElementById("vis-settings-opacity-section"));
    _buildColorSection(document.getElementById("vis-settings-color-section"));
    _buildVisibilitySection(document.getElementById("vis-settings-visibility-section"));
}

/**
 * Re-render the colour swatch row to reflect a new vocabulary after series load.
 * Called by Plan 03 after loadSettingsForSeries(seriesId, vocabulary) runs.
 * No-op if colour mode is not "tag".
 */
export function rebuildPanelForVocabulary() {
    if (_styleParams.colorMode !== "tag") return;
    const container = document.getElementById("vis-settings-color-swatch-row");
    _renderColorSwatchRow(container);
}

/**
 * Re-trigger annotation refresh on both viewers.
 * Plan 03 wires refreshLeft/refreshRight to route through computeVisibleAnnotations.
 */
export function applyVisibility() {
    _opts?.refreshLeft?.();
    _opts?.refreshRight?.();
}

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
    typeColors: Object.freeze({ linked: "#5b9bd5", independent: "#c89a3a" }),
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
    const isLinked = _linkedIdSet.has(annotation.id);
    // Pitfall 1: Annotorious annotation has only id+target. Look up app record from store.
    const record = getAnnotationById(annotation.id);  // may be null for in-flight shapes

    let color;
    if (_styleParams.colorMode === "tag" && record) {
        // D-03/D-04: first tag wins; no-tag falls back to noTagFallbackColor
        const firstTag = record.fields?.tags?.[0];
        color = firstTag
            ? (_styleParams.tagColors[firstTag] ?? _styleParams.noTagFallbackColor)
            : _styleParams.noTagFallbackColor;
    } else {
        // Default "type" mode (or record missing — treat as independent/untagged)
        color = isLinked
            ? _styleParams.typeColors.linked
            : _styleParams.typeColors.independent;
    }

    return {
        fill: color,
        // 0.25 fill-tint multiplier: slider 0–1 maps to 0–0.25 effective fill opacity
        // so full-bright matches the previous visual range at lower slider settings.
        fillOpacity: _styleParams.outlineOnly ? 0 : _styleParams.opacity * 0.25,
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

            if (!partnerOnScreen && !_styleParams.showLinkedPartnerOffScreen) return false;
            return true;
        } else {
            // Independent annotation branch
            return _styleParams.showIndependent;
        }
    });
}

/**
 * Initialise the vis-settings module with dependency-injected getters.
 * Plan 01 records opts only — no DOM work.
 * Plan 02 will add panel-build logic to this same module.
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
    // Plan 02 will add: _buildPanel(), event wiring, comparison-mode listener registration.
}

/**
 * Re-trigger annotation refresh on both viewers.
 * Plan 03 wires refreshLeft/refreshRight to route through computeVisibleAnnotations.
 * In Plan 01 this is a no-op placeholder — _opts may be null or callbacks absent.
 */
export function applyVisibility() {
    _opts?.refreshLeft?.();
    _opts?.refreshRight?.();
}

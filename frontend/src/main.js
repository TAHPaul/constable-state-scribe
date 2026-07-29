// frontend/src/main.js
// App entry point. Wires API, viewer, series browser, and filmstrip together.

import { createViewer, createDebugOverlay, setDebugOverlayVisible, loadState, resetViewport, cancelPendingTiles } from "./viewer/single.js";
import { wireViewportSync } from "./viewer/sync.js";
import { getSeries, getStates, getProjectJson, postAnnotation, putAnnotation } from "./api/client.js";
import { initVisSettings, applyStyle, computeVisibleAnnotations, loadSettingsForSeries, rebuildPanel, rebuildPanelForVocabulary, getStyleFunction, setLinkedIdSet } from "./vis-settings.js";
import {
    populateSeriesDropdown,
    onSeriesSelectChange,
    setActiveState,
} from "./series/browser.js";
import { renderFilmstrip, updateActiveItem } from "./series/filmstrip.js";
import { openReorderModal } from "./series/reorder.js";
import { loadAnnotations, getAnnotationsForState, getAnnotationById, addAnnotation, updateAnnotation, clearAnnotations, initBroadcast } from "./annotations/store.js";
import { initOverlay, setOverlayAnnotations, activateRectangleTool, activateRectangleToolOn, cancelRectangleToolOn, getAnno, onAnnotationClick, onAnnotationUpdate, buildAnnotoriousShape, addAnnotoriousShape, removeAnnotoriousShape } from "./annotations/overlay.js";
import { initForm, openForm, openFormForNew, closeForm, updateFormContext } from "./annotations/form.js";
import { renderSidebarList, renderComparisonSidebarList, highlightSidebarItem } from "./annotations/sidebar.js";
import { clearStack as undoClearStack } from "./annotations/undo.js";
import { initExportPanel } from "./export.js";
import { initNotesPanel, confirmStateSwitch, confirmSeriesSwitch, onSeriesChange as notesOnSeriesChange, onStateChange as notesOnStateChange } from "./notes.js";

// Module-level state
let viewer = null;
let currentStates = [];
let currentSeriesId = null;
let currentLeftStateId = null;    // Phase 2: track which state is in left viewer
let isComparisonMode = false;     // Phase 2: comparison mode flag
// Comparison mode state (Plan 05)
let viewerRight = null;          // right OSD viewer instance in comparison mode
let currentRightStateId = null;  // state loaded in right viewer
let viewportSyncCleanup = null;  // returned by wireViewportSync; called on exit
let annoRight = null;            // Annotorious instance for right viewer
let _activePaneSide = "left";    // "left" or "right"
let _leftPaneClickHandler = null;
let _linkedAnnotationIds = new Set(); // for right-pane Annotorious style function
let _broadcastChannel = null;   // BroadcastChannel to pop-out window; initialised in init() for main-window path
let _onComparisonModeChange = null;  // injected by initVisSettings registerComparisonModeListener (Plan 05)
let _currentVocabulary = null;       // vocabulary captured from loadSeries; read by getVocabulary() closure in initVisSettings
let _suppressCrossRefresh = false;  // prevents infinite cross-refresh loops between left/right in comparison mode

// Escape HTML special characters to prevent XSS when interpolating into innerHTML (CR-05)
function _escapeHtml(str) {
    return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

// Push the current left-state annotation list to the pop-out sidebar window.
// Called at the end of _refreshAnnotations so every store mutation is reflected
// in the pop-out immediately without polling.
function _broadcastAnnotations() {
    if (!_broadcastChannel || !currentLeftStateId) return;

    const enrich = (annots) => annots.map(a => {
        if (!a.linked_annotation_id) return a;
        const partner = getAnnotationById(a.linked_annotation_id);
        if (!partner) return a;
        return { ...a, _partnerTitle: partner.fields?.title || partner.id, _partnerStateId: partner.state_id };
    });

    const annotations = enrich(getAnnotationsForState(currentLeftStateId));
    if (isComparisonMode && currentRightStateId) {
        // Comparison mode: send full payload so pop-out can render three-section layout (Gap 19).
        const rightAnnotations = enrich(getAnnotationsForState(currentRightStateId));
        _broadcastChannel.postMessage({
            type: "annotations-update",
            annotations,
            isComparisonMode: true,
            rightAnnotations,
            leftStateId: currentLeftStateId,
            rightStateId: currentRightStateId,
        });
    } else {
        _broadcastChannel.postMessage({ type: "annotations-update", annotations });
    }
}

async function _refreshAnnotations(stateId) {
    if (!currentSeriesId) return;
    await loadAnnotations(currentSeriesId);
    const stateAnnots = getAnnotationsForState(stateId);
    // Filter overlay through visibility settings; sidebar remains unfiltered so researcher can
    // re-show hidden annotations via the panel toggles (D-09, T-05P3-05 accepted risk).
    const visibleStateAnnots = computeVisibleAnnotations(stateAnnots, currentLeftStateId, currentRightStateId);
    setOverlayAnnotations(visibleStateAnnots);
    if (isComparisonMode) {
        // Comparison mode: render both-state sidebar if right state is loaded
        if (currentRightStateId) {
            const rightAnnots = getAnnotationsForState(currentRightStateId);
            renderComparisonSidebarList({
                leftAnnotations: getAnnotationsForState(currentLeftStateId),
                rightAnnotations: rightAnnots,
                leftStateId: currentLeftStateId,
                rightStateId: currentRightStateId,
                onLeftItemClick: (record) => {
                    _jumpToAnnotation(viewer, record);
                    updateFormContext(currentSeriesId, currentLeftStateId);
                    openForm(record);
                    highlightSidebarItem(record.id);
                },
                onRightItemClick: (record) => {
                    _jumpToAnnotation(viewerRight, record);
                    updateFormContext(currentSeriesId, currentRightStateId);
                    openForm(record);
                    highlightSidebarItem(record.id);
                },
                onPairClick: (leftRecord, rightRecord) => {
                    _jumpToAnnotation(viewer, leftRecord);
                    _jumpToAnnotation(viewerRight, rightRecord);
                    updateFormContext(currentSeriesId, currentLeftStateId);
                    openForm(leftRecord);
                    highlightSidebarItem(leftRecord.id);
                    applyStyle(getAnno(), annoRight);
                },
            });
        }
        // If right not loaded yet, fall through to single-state render below
    } else {
        renderSidebarList(stateAnnots, {
            onItemClick: (record) => {
                _jumpToAnnotation(viewer, record);
                openForm(record);
                highlightSidebarItem(record.id);
            },
        });
    }
    _updateStateLabel();
    _broadcastAnnotations();
    // When the left state changes in comparison mode, refilter the right overlay too —
    // computeVisibleAnnotations for the right depends on currentLeftStateId (Bug 3 fix).
    if (!_suppressCrossRefresh && isComparisonMode && currentRightStateId) {
        _suppressCrossRefresh = true;
        try { await _refreshRightAnnotations(currentRightStateId); } finally { _suppressCrossRefresh = false; }
    }
}

async function _refreshRightAnnotations(stateId) {
    if (!currentSeriesId || !annoRight) return;
    await loadAnnotations(currentSeriesId);
    const stateAnnots = getAnnotationsForState(stateId);
    // Filter overlay through visibility settings (D-09); bookkeeping uses full unfiltered set
    const visibleStateAnnots = computeVisibleAnnotations(stateAnnots, currentLeftStateId, stateId);
    // Clear before re-populating — prevents stale IDs from previous right-pane states (CR-04)
    _linkedAnnotationIds.clear();
    stateAnnots.filter(a => a.linked_annotation_id !== null).forEach(a => _linkedAnnotationIds.add(a.id));
    // Sync shared linked-id classification set in vis-settings so style function has current data
    setLinkedIdSet([..._linkedAnnotationIds]);
    // Render shapes on right Annotorious (filtered set only)
    const shapes = visibleStateAnnots.map(buildAnnotoriousShape).filter(Boolean);
    annoRight.setAnnotations(shapes);
    annoRight.setStyle(getStyleFunction());
    // In comparison mode, always render the dual-state sidebar after right-pane refresh
    if (currentLeftStateId) {
        const leftAnnots = getAnnotationsForState(currentLeftStateId);
        renderComparisonSidebarList({
            leftAnnotations: leftAnnots,
            rightAnnotations: stateAnnots,
            leftStateId: currentLeftStateId,
            rightStateId: stateId,
            onLeftItemClick: (record) => {
                _jumpToAnnotation(viewer, record);
                updateFormContext(currentSeriesId, currentLeftStateId);
                openForm(record);
                highlightSidebarItem(record.id);
            },
            onRightItemClick: (record) => {
                _jumpToAnnotation(viewerRight, record);
                updateFormContext(currentSeriesId, stateId);
                openForm(record);
                highlightSidebarItem(record.id);
            },
            onPairClick: (leftRecord, rightRecord) => {
                _jumpToAnnotation(viewer, leftRecord);
                _jumpToAnnotation(viewerRight, rightRecord);
                updateFormContext(currentSeriesId, currentLeftStateId);
                openForm(leftRecord);
                highlightSidebarItem(leftRecord.id);
                applyStyle(getAnno(), annoRight);
            },
        });
    }
    _broadcastAnnotations();
    // When the right state changes in comparison mode, refilter the left overlay too —
    // computeVisibleAnnotations for the left depends on currentRightStateId (Bug 3 fix).
    if (!_suppressCrossRefresh && isComparisonMode && currentLeftStateId) {
        _suppressCrossRefresh = true;
        try { await _refreshAnnotations(currentLeftStateId); } finally { _suppressCrossRefresh = false; }
    }
}

function _jumpToAnnotation(viewerInstance, record) {
    if (!viewerInstance || !record) return;
    if (record.type === "point") {
        const { x, y } = record.coords;
        const vpCoord = viewerInstance.viewport.imageToViewportCoordinates(
            new OpenSeadragon.Point(x, y)
        );
        viewerInstance.viewport.panTo(vpCoord);
        viewerInstance.viewport.zoomTo(viewerInstance.viewport.getMaxZoom() * 0.05);
    } else {
        const { x, y, w, h } = record.coords;
        const pad = 0.2;
        const vpRect = viewerInstance.viewport.imageToViewportRectangle(
            new OpenSeadragon.Rect(x - w * pad, y - h * pad, w * (1 + 2 * pad), h * (1 + 2 * pad))
        );
        viewerInstance.viewport.fitBoundsWithConstraints(vpRect);
    }
}

function _setActivePaneSide(side) {
    _activePaneSide = side;
    document.getElementById("viewer-pane")?.classList.toggle("viewer-pane--active", side === "left");
    document.getElementById("viewer-pane-right")?.classList.toggle("viewer-pane--active", side === "right");

    // In comparison mode, always show both states regardless of which pane is active
    if (isComparisonMode && currentLeftStateId && currentRightStateId) {
        const leftAnnots  = getAnnotationsForState(currentLeftStateId);
        const rightAnnots = getAnnotationsForState(currentRightStateId);
        renderComparisonSidebarList({
            leftAnnotations: leftAnnots,
            rightAnnotations: rightAnnots,
            leftStateId: currentLeftStateId,
            rightStateId: currentRightStateId,
            onLeftItemClick: (record) => {
                _jumpToAnnotation(viewer, record);
                updateFormContext(currentSeriesId, currentLeftStateId);
                openForm(record);
                highlightSidebarItem(record.id);
            },
            onRightItemClick: (record) => {
                _jumpToAnnotation(viewerRight, record);
                updateFormContext(currentSeriesId, currentRightStateId);
                openForm(record);
                highlightSidebarItem(record.id);
            },
            onPairClick: (leftRecord, rightRecord) => {
                _jumpToAnnotation(viewer, leftRecord);
                _jumpToAnnotation(viewerRight, rightRecord);
                updateFormContext(currentSeriesId, currentLeftStateId);
                openForm(leftRecord);
                highlightSidebarItem(leftRecord.id);
                applyStyle(getAnno(), annoRight);
            },
        });
        return;  // early return — do not fall through to stateId checks below
    }
    const stateId = side === "left" ? currentLeftStateId : currentRightStateId;
    if (!stateId) return;
    const stateAnnots = getAnnotationsForState(stateId);
    const activeViewer = side === "left" ? viewer : viewerRight;
    renderSidebarList(stateAnnots, {
        onItemClick: (record) => {
            _jumpToAnnotation(activeViewer, record);
            openForm(record);
            highlightSidebarItem(record.id);
        },
    });
}

function _updateStateLabel() {
    const label = document.getElementById("state-label");
    if (!label) return;
    if (isComparisonMode && currentLeftStateId && currentRightStateId) {
        label.innerHTML = `<span class="state-label-left">${_escapeHtml(currentLeftStateId)}</span><span class="state-label-sep"> | </span><span class="state-label-right">${_escapeHtml(currentRightStateId)}</span>`;
    } else if (isComparisonMode && currentLeftStateId) {
        label.innerHTML = `<span class="state-label-left">${_escapeHtml(currentLeftStateId)}</span><span class="state-label-sep"> | </span><span class="state-label-right" style="color:var(--color-text-secondary)">—</span>`;
    } else {
        label.textContent = `State: ${currentLeftStateId || "—"}`;
    }
    const leftLabel = document.querySelector(".viewer-pane--left .viewer-pane-label");
    if (leftLabel) leftLabel.textContent = currentLeftStateId || "—";
    const rightLabel = document.querySelector(".viewer-pane--right .viewer-pane-label");
    if (rightLabel) rightLabel.textContent = currentRightStateId || "No state loaded. Ctrl+click filmstrip.";
}

function _enterComparisonMode() {
    if (isComparisonMode) return;
    isComparisonMode = true;

    document.getElementById("app")?.classList.add("comparison-mode");

    // Inject right pane and divider into #viewer-split
    const split = document.getElementById("viewer-split");
    if (split && !document.getElementById("viewer-pane-right")) {
        const divider = document.createElement("div");
        divider.className = "viewer-divider";
        divider.id = "viewer-divider";
        split.appendChild(divider);

        const rightPane = document.createElement("div");
        rightPane.id = "viewer-pane-right";
        rightPane.className = "viewer-pane viewer-pane--right";
        rightPane.setAttribute("aria-label", "Right viewer");
        rightPane.innerHTML = `
            <div class="viewer-pane-label" aria-label="Right viewer — no state loaded">No state loaded. Ctrl+click filmstrip.</div>
            <div id="osd-viewer-right" style="width:100%;height:100%;position:absolute;top:0;left:0;"></div>
        `;
        split.appendChild(rightPane);
        rightPane.addEventListener("click", () => _setActivePaneSide("right"));
    }

    // Create right OSD viewer
    viewerRight = createViewer("osd-viewer-right", null);

    // Init right-pane Annotorious after right viewer opens (uses window.AnnotoriousOSD directly —
    // do NOT call initOverlay() which would overwrite the left viewer's module-level _anno ref)
    viewerRight.addHandler("open", function initAnnoRight() {
        viewerRight.removeHandler("open", initAnnoRight);
        const { createOSDAnnotator } = window.AnnotoriousOSD;
        annoRight = createOSDAnnotator(viewerRight, { drawingEnabled: false, theme: "dark" });
        annoRight.setStyle(getStyleFunction());
        // Force Annotorious SVG repaint when wireViewportSync updates the right viewer's viewport
        // programmatically — without this, non-scaling-stroke only applies on user interaction.
        let _annoRightRedrawPending = false;
        viewerRight.addHandler("update-viewport", () => {
            if (_annoRightRedrawPending || !annoRight) return;
            _annoRightRedrawPending = true;
            requestAnimationFrame(() => {
                if (annoRight) annoRight.setStyle(getStyleFunction());
                _annoRightRedrawPending = false;
            });
        });
        // Wire click handler so right-pane shapes are clickable (CR-03)
        annoRight.on("clickAnnotation", (annotatoriousAnnot) => {
            const record = getAnnotationById(annotatoriousAnnot.id);
            if (record) {
                _setActivePaneSide("right");
                updateFormContext(currentSeriesId, currentRightStateId);
                highlightSidebarItem(annotatoriousAnnot.id);
                openForm(record);
            }
        });
        // Persist right-viewer annotation move/resize (Gap 13 — right pane).
        // Named so _exitComparisonMode can remove it (CR-03).
        const _rightUpdateHandler = (newAnnot) => {
            if (!currentSeriesId || !currentRightStateId) return;  // CR-03: guard stale-callback after exit
            if (!newAnnot?.target?.selector?.geometry) return;  // CR-02: guard absent geometry
            const { x, y, w, h } = newAnnot.target.selector.geometry;
            const record = getAnnotationById(newAnnot.id);
            if (!record || record.type === "point") return;  // CR-02: skip point annotations
            const newCoords = { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
            const updated = { ...record, coords: newCoords };
            updateAnnotation(updated);
            putAnnotation(currentSeriesId, updated.id, updated)
                .then(saved => updateAnnotation(saved))
                .catch(err => console.error("[main] right-pane annotation move/resize failed:", err));
            // Sync linked partner coords — linked partner move/resize sync (right pane)
            if (updated.linked_annotation_id) {
                const partner = getAnnotationById(updated.linked_annotation_id);
                if (partner) {
                    const partnerUpdated = { ...partner, coords: newCoords };
                    putAnnotation(partner.series_id, partner.id, partnerUpdated)
                        .then(partnerSaved => {
                            updateAnnotation(partnerSaved);
                            // D-07/D-08 + P11: update left-viewer shape only if it shows partner's state
                            if (currentLeftStateId === partnerSaved.state_id) {
                                removeAnnotoriousShape(partnerSaved.id);
                                addAnnotoriousShape(partnerSaved);
                            }
                        })
                        .catch(err => console.error("[main] linked partner move/resize sync failed (right pane):", err));
                }
            }
        };
        annoRight.on("updateAnnotation", _rightUpdateHandler);
        annoRight._rightUpdateHandler = _rightUpdateHandler;
        if (currentRightStateId && currentSeriesId) {
            _refreshRightAnnotations(currentRightStateId);
        }
    });

    // Wire viewport sync AFTER right viewer opens a tile source
    viewerRight.addHandler("open", function wireSyncOnOpen() {
        viewerRight.removeHandler("open", wireSyncOnOpen);
        if (viewportSyncCleanup) viewportSyncCleanup(); // clean up previous if any
        viewportSyncCleanup = wireViewportSync(viewer, viewerRight);
    });

    // Wire left pane click → set active (named function for cleanup on exit)
    if (!_leftPaneClickHandler) {
        _leftPaneClickHandler = () => _setActivePaneSide("left");
        document.getElementById("viewer-pane")?.addEventListener("click", _leftPaneClickHandler);
    }

    const compareBtn = document.getElementById("compare-btn");
    if (compareBtn) {
        compareBtn.classList.add("is-active");
        compareBtn.setAttribute("aria-pressed", "true");
    }

    _setActivePaneSide("left");
    _updateStateLabel();
    if (_onComparisonModeChange) _onComparisonModeChange(true);
}

function _exitComparisonMode() {
    if (!isComparisonMode) return;
    isComparisonMode = false;

    document.getElementById("app")?.classList.remove("comparison-mode");

    if (viewportSyncCleanup) { viewportSyncCleanup(); viewportSyncCleanup = null; }
    if (annoRight?._rightUpdateHandler) {
        annoRight.off("updateAnnotation", annoRight._rightUpdateHandler);  // CR-03: remove before destroy
    }
    // destroy() does not stop OSD's failed-tile retry timers — purge first
    if (viewerRight) { cancelPendingTiles(viewerRight); viewerRight.destroy(); viewerRight = null; }
    annoRight = null;
    currentRightStateId = null;
    _linkedAnnotationIds.clear();

    document.getElementById("viewer-pane-right")?.remove();
    document.getElementById("viewer-divider")?.remove();

    if (_leftPaneClickHandler) {
        document.getElementById("viewer-pane")?.removeEventListener("click", _leftPaneClickHandler);
        _leftPaneClickHandler = null;
    }

    const compareBtn = document.getElementById("compare-btn");
    if (compareBtn) {
        compareBtn.classList.remove("is-active");
        compareBtn.setAttribute("aria-pressed", "false");
    }

    _activePaneSide = "left";
    _updateStateLabel();

    if (currentLeftStateId) {
        const stateAnnots = getAnnotationsForState(currentLeftStateId);
        renderSidebarList(stateAnnots, {
            onItemClick: (record) => {
                _jumpToAnnotation(viewer, record);
                openForm(record);
                highlightSidebarItem(record.id);
            },
        });
    }
    _broadcastAnnotations();
    // Re-render left overlay with single-view filter (currentRightStateId is now null,
    // so computeVisibleAnnotations shows all linked annotations regardless of the
    // "partner off-screen" toggle — Bug 4 fix).
    if (currentLeftStateId) _refreshAnnotations(currentLeftStateId);
    if (_onComparisonModeChange) _onComparisonModeChange(false);
}

// Create two linked annotation records (one per state) and open the left record
// in edit mode so the user can fill in title/note/tags. Called from tool handlers
// when isComparisonMode && currentRightStateId is set (D-19, D-21).
// Three API calls in sequence: POST left → POST right (with left.id) → PUT left (update linked_annotation_id).
async function _createLinkedAnnotationPair(coords, type) {
    // Step 1: POST the left placeholder (empty fields; linked_annotation_id to be filled after right is created)
    const leftRecord = {
        type,
        coords,
        state_id: currentLeftStateId,
        series_id: currentSeriesId,
        linked_annotation_id: null,  // will be updated after right record created
        auto_number_prefix: "LA",    // linked pair — server assigns LA-prefix label
        fields: { title: "", note: "", tags: [] },
    };
    const savedLeft = await postAnnotation(currentSeriesId, leftRecord);

    // Step 2: POST the right record with SAME label as left (shared LA label, e.g. LA001 on both)
    const rightRecord = {
        type,
        coords,  // same image-space coords (D-21)
        state_id: currentRightStateId,
        series_id: currentSeriesId,
        linked_annotation_id: savedLeft.id,
        fields: { title: savedLeft.fields?.title || "", note: "", tags: [] },
    };
    const savedRight = await postAnnotation(currentSeriesId, rightRecord);

    // Step 3: PUT the left record to update its linked_annotation_id to the right's UUID
    const updatedLeft = await putAnnotation(currentSeriesId, savedLeft.id, {
        ...savedLeft,
        linked_annotation_id: savedRight.id,
    });

    // Add both records to in-memory store
    addAnnotation(updatedLeft);
    addAnnotation(savedRight);

    // Render shapes: left on left overlay (addAnnotoriousShape uses _anno in overlay.js),
    // right on right overlay (annoRight is the right-viewer Annotorious instance)
    addAnnotoriousShape(updatedLeft);
    if (annoRight) {
        const rightShape = buildAnnotoriousShape(savedRight);
        if (rightShape) annoRight.addAnnotation(rightShape);
    }

    // Open the form for the LEFT record in EDIT mode so user can fill in title/note/tags.
    // openForm() calls PUT on save — the left record already exists on the server.
    // The right record starts with empty fields; the curator can click it separately to edit.
    openForm(updatedLeft);
    highlightSidebarItem(updatedLeft.id);

    // Refresh sidebar to show the new pair in the left pane list
    _refreshAnnotations(currentLeftStateId);

    // Also refresh right annotations so the right sidebar shows the new entry (WR-04)
    if (isComparisonMode && currentRightStateId) {
        await _refreshRightAnnotations(currentRightStateId);
    }
}

function _initSidebarPopout() {
    // Hide everything except the sidebar
    document.getElementById("topbar")?.style.setProperty("display", "none");
    document.getElementById("viewer-split")?.style.setProperty("display", "none");
    document.getElementById("filmstrip")?.style.setProperty("display", "none");
    document.getElementById("sidebar")?.style.setProperty("width", "100%");
    document.getElementById("sidebar")?.style.setProperty("border-left", "none");

    const bc = new BroadcastChannel("annotations-update");
    bc.onmessage = (event) => {
        if (event.data.type === "annotations-update") {
            if (event.data.isComparisonMode) {
                // Comparison mode: render three-section layout mirroring the main sidebar (Gap 19).
                renderComparisonSidebarList({
                    leftAnnotations:  event.data.annotations,
                    rightAnnotations: event.data.rightAnnotations || [],
                    leftStateId:      event.data.leftStateId,
                    rightStateId:     event.data.rightStateId,
                    onLeftItemClick: (record) => {
                        bc.postMessage({ type: "jump-to-annotation", annotationId: record.id });
                    },
                    onRightItemClick: (record) => {
                        bc.postMessage({ type: "jump-to-annotation", annotationId: record.id });
                    },
                });
            } else {
                renderSidebarList(event.data.annotations, {
                    onItemClick: (record) => {
                        bc.postMessage({ type: "jump-to-annotation", annotationId: record.id });
                    },
                });
            }
        }
    };
    bc.postMessage({ type: "request-annotations" });
    const headingEl = document.querySelector(".sidebar-heading");
    if (headingEl) headingEl.textContent = "Annotations";
    const countEl = document.querySelector(".sidebar-count");
    if (countEl) countEl.textContent = "Waiting for main window…";
}

// Visible failure notice with a Retry button.
// Bootstrap failures used to be console.error-only, leaving an empty tool with no
// explanation when the server was still starting or the image drive wasn't mounted.
function _showStartupNotice(message) {
    let el = document.getElementById("startup-notice");
    if (!el) {
        el = document.createElement("div");
        el.id = "startup-notice";
        const text = document.createElement("span");
        text.dataset.role = "message";
        el.appendChild(text);
        const btn = document.createElement("button");
        btn.textContent = "Retry";
        btn.addEventListener("click", () => location.reload());
        el.appendChild(btn);
        document.body.appendChild(el);
    }
    el.querySelector('[data-role="message"]').textContent = message;
    el.style.display = "flex";
}

function _hideStartupNotice() {
    const el = document.getElementById("startup-notice");
    if (el) el.style.display = "none";
}

async function loadSeries(seriesId) {
    if (isComparisonMode) _exitComparisonMode();
    currentSeriesId = seriesId;
    undoClearStack();  // clear undo history when switching series

    // Fetch project.json (for vocabulary) and states in parallel; degrade gracefully on failure (T-05P3-03)
    let states = [];
    const [projectJsonResult, statesResult] = await Promise.allSettled([
        getProjectJson(),
        getStates(seriesId),
    ]);

    const projectJson = projectJsonResult.status === "fulfilled" ? projectJsonResult.value : {};
    states = statesResult.status === "fulfilled" ? statesResult.value : [];

    if (projectJsonResult.status === "rejected") {
        console.error("Failed to load project.json:", projectJsonResult.reason);
    }
    if (statesResult.status === "rejected") {
        console.error("Failed to load states:", statesResult.reason);
        _showStartupNotice(`Could not load states for “${seriesId}” — is the image drive mounted?`);
    } else {
        _hideStartupNotice();
    }

    // Extract vocabulary; fall back to defaults so tag-colour mode always has entries
    const vocabulary = projectJson.vocabulary || ["burnishing", "reworking", "degradation"];
    _currentVocabulary = vocabulary;

    // Load per-series settings, rebuild tag swatch row, and apply style to both viewers
    // BEFORE the first _refreshAnnotations call so the overlay opens with correct colours
    loadSettingsForSeries(seriesId, vocabulary);
    rebuildPanel();          // sync panel controls to loaded values (persistence fix)
    rebuildPanelForVocabulary();
    applyStyle(getAnno(), annoRight);
    notesOnSeriesChange(seriesId, projectJson.state_metadata_fields || []);

    currentStates = states;

    const firstState = states[0] || null;
    const activeId = firstState ? firstState.id : null;

    // Render filmstrip for this series
    renderFilmstrip(seriesId, states, activeId, (state) => {
        if (!confirmStateSwitch()) return;
        // User clicked a filmstrip item — load it in the viewer
        loadState(viewer, state.dzi_url);
        setActiveState(state.id);
        updateActiveItem(state.id);
        currentLeftStateId = state.id;
        notesOnStateChange(state.id);
        updateFormContext(currentSeriesId, state.id);  // keep form in sync with active state
        _refreshAnnotations(state.id);
    });

    // Load first state into viewer
    if (firstState && viewer) {
        loadState(viewer, firstState.dzi_url);
        setActiveState(firstState.id);
        currentLeftStateId = firstState.id;
        notesOnStateChange(firstState.id);
        updateFormContext(currentSeriesId, currentLeftStateId);  // keep form in sync with new series
        _refreshAnnotations(firstState.id);
    } else if (!firstState) {
        setActiveState("—");
    }
}

async function init() {
    // Coordinate debug overlay (D-19)
    createDebugOverlay("viewer-pane");

    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get("debug") === "coords") {
        setDebugOverlayVisible(true);
    }

    document.addEventListener("keydown", (e) => {
        // Debug overlay toggle (Phase 1)
        if (e.ctrlKey && e.shiftKey && e.key === "D") {
            const el = document.getElementById("coord-debug");
            if (el) setDebugOverlayVisible(el.style.display === "none");
        }
    });

    // Create OSD viewer (no initial URL — loaded after API returns first state)
    viewer = createViewer("osd-viewer", null);
    // Force Annotorious SVG repaint when wireViewportSync updates the left viewer's viewport
    // programmatically (left viewer becomes the secondary when the right pane is active).
    let _annoLeftRedrawPending = false;
    viewer.addHandler("update-viewport", () => {
        if (_annoLeftRedrawPending) return;
        _annoLeftRedrawPending = true;
        requestAnimationFrame(() => {
            const anno = getAnno();
            if (anno) anno.setStyle(getStyleFunction());
            _annoLeftRedrawPending = false;
        });
    });

    // Init Annotorious after first viewer open event
    viewer.addHandler("open", function initAnnotorious() {
        viewer.removeHandler("open", initAnnotorious);
        initOverlay(viewer);
        initForm(currentSeriesId, currentLeftStateId, {
            onSave: (savedRecord, previousRecord) => {
                // Remove provisional preview shape if present (added before form opened for new annotations)
                removeAnnotoriousShape("__provisional__");
                _refreshAnnotations(currentLeftStateId);
                // Refresh right pane sidebar after any save so linked metadata sync is visible
                // immediately and linked-to partner title reference updates (Gaps 6 + 11 fix).
                // setTimeout(0) lets the fire-and-forget PUT in form.js apply partner update
                // to the store before the sidebar re-renders.
                if (isComparisonMode && currentRightStateId) {
                    setTimeout(() => _refreshRightAnnotations(currentRightStateId), 0);
                }
            },
            onDelete: (deletedRecord, partnerRecord) => {
                _refreshAnnotations(currentLeftStateId);
                // Refresh right pane so partner shape disappears immediately (Gap 5 fix).
                if (isComparisonMode && currentRightStateId) {
                    _refreshRightAnnotations(currentRightStateId);
                }
            },
            onBreakLink: (survivingRecord, partnerRecord) => {
                _refreshAnnotations(currentLeftStateId);
                // Refresh right pane so deleted partner shape disappears immediately (Gap 5 fix).
                if (isComparisonMode && currentRightStateId) {
                    _refreshRightAnnotations(currentRightStateId);
                }
            },
        });
        // Wire Annotorious shape click → open form in edit mode
        onAnnotationClick((annotationId) => {
            const record = getAnnotationById(annotationId);
            if (record) {
                // Ensure sidebar shows LEFT-pane annotations before highlighting.
                // Without this, if right pane was last active, the sidebar shows right-pane
                // annotations and highlightSidebarItem finds no matching item.
                if (_activePaneSide !== "left") {
                    _setActivePaneSide("left");
                }
                highlightSidebarItem(annotationId);
                openForm(record);
            }
        });
        // Persist annotation move/resize to server (Gap 13).
        onAnnotationUpdate((newAnnot) => {
            if (!newAnnot?.target?.selector?.geometry) return;  // CR-02: guard absent geometry
            const { x, y, w, h } = newAnnot.target.selector.geometry;
            const record = getAnnotationById(newAnnot.id);
            if (!record || record.type === "point") return;  // CR-02: skip point annotations
            const newCoords = { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
            const updated = { ...record, coords: newCoords };
            updateAnnotation(updated);
            putAnnotation(currentSeriesId, updated.id, updated)
                .then(saved => updateAnnotation(saved))
                .catch(err => console.error("[main] annotation move/resize failed:", err));
            // Sync linked partner coords (Gap 15)
            if (updated.linked_annotation_id) {
                const partner = getAnnotationById(updated.linked_annotation_id);
                if (partner) {
                    const partnerUpdated = { ...partner, coords: newCoords };
                    putAnnotation(partner.series_id, partner.id, partnerUpdated)
                        .then(partnerSaved => {
                            updateAnnotation(partnerSaved);
                            // D-07 + P11: update right-viewer shape only if right viewer shows partner's state
                            if (annoRight && currentRightStateId === partnerSaved.state_id) {
                                try { annoRight.removeAnnotation(partnerSaved.id); } catch (_) {}
                                const shape = buildAnnotoriousShape(partnerSaved);
                                if (shape) annoRight.addAnnotation(shape);
                            }
                        })
                        .catch(err => console.error("[main] linked partner move/resize sync failed:", err));
                }
            }
        });
    });

    // Wire annotation tool buttons (rectangle tool; point tool wired in Plan 04)
    document.querySelectorAll(".annot-tools .annot-tool-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            const isActive = btn.getAttribute("aria-pressed") === "true";
            // Deactivate all tools first
            document.querySelectorAll(".annot-tools .annot-tool-btn").forEach(b => {
                b.setAttribute("aria-pressed", "false");
            });
            document.getElementById("viewer-pane")?.classList.remove("viewer-pane--tool-active");

            if (isActive) return;  // toggle off

            btn.setAttribute("aria-pressed", "true");
            document.getElementById("viewer-pane")?.classList.add("viewer-pane--tool-active");

            if (btn.dataset.tool === "rectangle") {
                // Disable navigation on left viewer
                viewer.setMouseNavEnabled(false);
                viewer.gestureSettingsMouse.clickToZoom = false;
                viewer.gestureSettingsMouse.scrollToZoom = false;
                // Suppress pointer events on OSD canvas so drag goes to Annotorious SVG, not OSD (Test 4 fix).
                const osdCanvas = document.querySelector("#osd-viewer canvas");
                if (osdCanvas) osdCanvas.style.pointerEvents = "none";
                // Also disable on right viewer if open
                if (viewerRight) {
                    viewerRight.setMouseNavEnabled(false);
                    viewerRight.gestureSettingsMouse.clickToZoom = false;
                    viewerRight.gestureSettingsMouse.scrollToZoom = false;
                    const osdCanvasRight = document.querySelector("#osd-viewer-right canvas");
                    if (osdCanvasRight) osdCanvasRight.style.pointerEvents = "none";
                }

                const _restoreNav = () => {
                    viewer.setMouseNavEnabled(true);
                    viewer.gestureSettingsMouse.clickToZoom = true;
                    viewer.gestureSettingsMouse.scrollToZoom = true;
                    // Re-query at restore time (WR-01: avoid stale reference if OSD recreated canvas).
                    const liveCanvas = document.querySelector("#osd-viewer canvas");
                    if (liveCanvas) liveCanvas.style.pointerEvents = "";
                    if (viewerRight) {
                        viewerRight.setMouseNavEnabled(true);
                        viewerRight.gestureSettingsMouse.clickToZoom = true;
                        viewerRight.gestureSettingsMouse.scrollToZoom = true;
                        const osdCanvasRight = document.querySelector("#osd-viewer-right canvas");
                        if (osdCanvasRight) osdCanvasRight.style.pointerEvents = "";
                    }
                    btn.setAttribute("aria-pressed", "false");
                    document.getElementById("viewer-pane")?.classList.remove("viewer-pane--tool-active");
                };

                // In comparison mode, race both viewers so the researcher can draw
                // on either pane without needing to click it first (Gap 17).
                let drawPromise;
                if (isComparisonMode && annoRight) {
                    // Activate drawing on both instances simultaneously.
                    // Promise.race resolves with whichever createAnnotation fires first.
                    // The losing instance must be disabled immediately after the race.
                    const leftPromise  = activateRectangleTool();
                    const rightPromise = activateRectangleToolOn(annoRight);
                    drawPromise = Promise.race([leftPromise, rightPromise]).then((coords) => {
                        // Cancel both instances: removes the loser's pending listener and
                        // disables drawing. Idempotent on the winner (CR-01 fix).
                        cancelRectangleToolOn(getAnno());
                        cancelRectangleToolOn(annoRight);
                        return coords;
                    });
                } else {
                    drawPromise = activateRectangleTool();
                }

                drawPromise.then(async (coords) => {
                    _restoreNav();

                    if (isComparisonMode && currentRightStateId) {
                        // Comparison mode: create linked pair regardless of which pane was drawn on
                        try {
                            await _createLinkedAnnotationPair(coords, "rectangle");
                        } catch (err) {
                            console.error("[main] linked annotation placement failed:", err);
                        }
                    } else {
                        // Single-view or no right state: independent annotation.
                        // Show provisional shape immediately so researcher sees drawn region
                        // while filling the form (Gap 7 fix).
                        const provisionalRecord = {
                            id: "__provisional__",
                            type: "rectangle",
                            coords,
                            state_id: currentLeftStateId,
                            series_id: currentSeriesId,
                            linked_annotation_id: null,
                            fields: { title: "", note: "", tags: [] },
                        };
                        addAnnotoriousShape(provisionalRecord);

                        openFormForNew({
                            type: "rectangle",
                            coords,
                            state_id: currentLeftStateId,
                            series_id: currentSeriesId,
                            linked_annotation_id: null,
                        });
                    }
                }).catch(() => {
                    _restoreNav();
                });
            }
        });
    });

    // Wire Compare button (D-13, COMP-03)
    document.getElementById("compare-btn")?.addEventListener("click", () => {
        if (isComparisonMode) {
            _exitComparisonMode();
        } else {
            _enterComparisonMode();
        }
    });

    // Ctrl/Cmd+click filmstrip item → load into right viewer (D-14)
    // Uses event delegation on #filmstrip with data-state-id attribute
    document.getElementById("filmstrip")?.addEventListener("click", (event) => {
        if (!isComparisonMode) return;
        if (!(event.ctrlKey || event.metaKey)) return;
        const item = event.target.closest("[data-state-id]");
        if (!item) return;
        const stateId = item.dataset.stateId;
        const state = currentStates.find(s => s.id === stateId);
        if (!state) return;
        event.stopPropagation(); // prevent regular filmstrip click handler
        currentRightStateId = stateId;
        if (viewerRight && state.dzi_url) {
            loadState(viewerRight, state.dzi_url);
            _refreshRightAnnotations(stateId);
            _updateStateLabel();
            _setActivePaneSide("right");
        }
    }, true); // capture phase — intercept before filmstrip.js bubbling handlers

    // Wire sidebar pop-out button (D-18) — BroadcastChannel established here
    document.getElementById("sidebar-popout-btn")?.addEventListener("click", () => {
        window.open("/?sidebar=1", "annotations-sidebar", "width=360,height=800,resizable=yes");
    });

    // Sidebar pop-out mode detection (D-18)
    if (new URLSearchParams(location.search).get("sidebar") === "1") {
        _initSidebarPopout();
    } else {
        // Main window: open BroadcastChannel so _broadcastAnnotations() can push updates
        // to any pop-out sidebar window that is open. The channel is created here rather
        // than at module level so it is only created once per page load.
        _broadcastChannel = new BroadcastChannel("annotations-update");
        // Listen for jump-to-annotation requests from the pop-out
        _broadcastChannel.onmessage = (event) => {
            if (event.data.type === "jump-to-annotation") {
                const record = getAnnotationById(event.data.annotationId);
                if (record) {
                    _jumpToAnnotation(viewer, record);
                    highlightSidebarItem(record.id);
                    openForm(record);
                }
            } else if (event.data.type === "request-annotations") {
                _broadcastAnnotations();
            }
        };
    }

    initExportPanel({
        getSeriesId: () => currentSeriesId,
        getStateId:  () => currentLeftStateId,
    });

    initNotesPanel({ getProjectJson, getSeriesId: () => currentSeriesId, getStateId: () => currentLeftStateId });

    initVisSettings({
        getAnno: () => getAnno(),
        getAnnoRight: () => annoRight,
        getCurrentLeftStateId: () => currentLeftStateId,
        getCurrentRightStateId: () => currentRightStateId,
        getCurrentSeriesId: () => currentSeriesId,
        getVocabulary: () => {
            // Returns vocabulary captured from loadSeries; falls back to defaults.
            return _currentVocabulary || ["burnishing", "reworking", "degradation"];
        },
        refreshLeft: () => { if (currentLeftStateId) _refreshAnnotations(currentLeftStateId); },
        refreshRight: () => { if (isComparisonMode && currentRightStateId) _refreshRightAnnotations(currentRightStateId); },
        registerComparisonModeListener: (fn) => { _onComparisonModeChange = fn; },
    });

    // Load series list and populate dropdown (getSeries retries internally on
    // network failure/5xx — covers the server still starting up)
    let seriesList = [];
    let seriesLoadFailed = false;
    try {
        seriesList = await getSeries();
    } catch (err) {
        console.error("Failed to load series:", err);
        seriesLoadFailed = true;
    }

    if (seriesLoadFailed) {
        _showStartupNotice("Could not reach the State Scribe server — it may still be starting. Check the terminal window, then retry.");
    } else if (seriesList.length === 0) {
        _showStartupNotice("The server is running but no series were found in image_root — check that the image drive is mounted (see config.toml).");
    }

    populateSeriesDropdown(seriesList);

    // Wire up series change handler
    onSeriesSelectChange(async (seriesId) => {
        if (!confirmSeriesSwitch()) return;
        await loadSeries(seriesId);
    });

    // Wire Reorder States button (D-14)
    const reorderBtn = document.getElementById("reorder-btn");
    if (reorderBtn) {
        reorderBtn.addEventListener("click", () => {
            if (!currentSeriesId) return;
            openReorderModal(currentSeriesId, currentStates, async (newOrder) => {
                // Re-fetch states in their new server-persisted order and re-render filmstrip.
                // This avoids a page reload while keeping the client in sync with project.json.
                // (Gap closure: Test 5 — filmstrip must update in-place after reorder)
                try {
                    const refreshed = await getStates(currentSeriesId);
                    currentStates = refreshed;
                    const activeId = refreshed[0] ? refreshed[0].id : null;
                    renderFilmstrip(currentSeriesId, refreshed, activeId, (state) => {
                        loadState(viewer, state.dzi_url);
                        setActiveState(state.id);
                        updateActiveItem(state.id);
                        currentLeftStateId = state.id;
                        updateFormContext(currentSeriesId, state.id);
                        _refreshAnnotations(state.id);
                    });
                } catch (err) {
                    console.error("[main] Failed to refresh states after reorder:", err);
                }
            });
        });
    }

    // Wire reset-btn to return viewer to fit-to-viewer (gap closure: Test 6)
    const resetBtn = document.getElementById("reset-btn");
    if (resetBtn && viewer) {
        resetBtn.addEventListener("click", () => resetViewport(viewer));
    }

    // Auto-load first series
    if (seriesList.length > 0) {
        await loadSeries(seriesList[0].id);
    }
}

document.addEventListener("DOMContentLoaded", init);

// frontend/src/main.js
// App entry point. Wires API, viewer, series browser, and filmstrip together.

import { createViewer, createDebugOverlay, setDebugOverlayVisible, loadState, resetViewport } from "./viewer/single.js";
import { wireViewportSync } from "./viewer/sync.js";
import { getSeries, getStates } from "./api/client.js";
import {
    populateSeriesDropdown,
    onSeriesSelectChange,
    setActiveState,
} from "./series/browser.js";
import { renderFilmstrip, updateActiveItem } from "./series/filmstrip.js";
import { openReorderModal } from "./series/reorder.js";
import { loadAnnotations, getAnnotationsForState, getAnnotationById, clearAnnotations, initBroadcast } from "./annotations/store.js";
import { initOverlay, setOverlayAnnotations, activateRectangleTool, onAnnotationClick, getAnno, buildAnnotoriousShape } from "./annotations/overlay.js";
import { initForm, openForm, openFormForNew, closeForm, updateFormContext } from "./annotations/form.js";
import { renderSidebarList, highlightSidebarItem } from "./annotations/sidebar.js";
import {
    execute as undoExecute,
    undo as undoUndo,
    redo as undoRedo,
    clearStack as undoClearStack,
    setUndoMutationCallback,
    PlaceAnnotation,
    EditAnnotation,
    DeleteAnnotation,
    BreakLink,
} from "./annotations/undo.js";

// Module-level state
let viewer = null;
let currentStates = [];
let currentSeriesId = null;
let currentLeftStateId = null;    // Phase 2: track which state is in left viewer
let isComparisonMode = false;     // Phase 2: comparison mode flag
let _canvasClickHandler = null;  // named handler for point tool; cleaned up on state switch

// Comparison mode state (Plan 05)
let viewerRight = null;          // right OSD viewer instance in comparison mode
let currentRightStateId = null;  // state loaded in right viewer
let viewportSyncCleanup = null;  // returned by wireViewportSync; called on exit
let annoRight = null;            // Annotorious instance for right viewer
let _activePaneSide = "left";    // "left" or "right"
let _leftPaneClickHandler = null;
let _linkedAnnotationIds = new Set(); // for right-pane Annotorious style function

// Shared style function for right-viewer Annotorious instance
// Uses _linkedAnnotationIds Set populated in _refreshRightAnnotations
function _annotoriousStyleFn(annotation) {
    return _linkedAnnotationIds.has(annotation.id)
        ? { fill: "#5b9bd5", fillOpacity: 0.12, stroke: "#5b9bd5", strokeWidth: 2 }
        : { fill: "#c89a3a", fillOpacity: 0.08, stroke: "#c89a3a", strokeWidth: 2 };
}

async function _refreshAnnotations(stateId) {
    if (!currentSeriesId) return;
    await loadAnnotations(currentSeriesId);
    const stateAnnots = getAnnotationsForState(stateId);
    setOverlayAnnotations(stateAnnots);
    renderSidebarList(stateAnnots, {
        onItemClick: (record) => {
            // Jump to annotation location in viewer
            _jumpToAnnotation(viewer, record);
            openForm(record);
            highlightSidebarItem(record.id);
        },
    });
    _updateStateLabel();
}

async function _refreshRightAnnotations(stateId) {
    if (!currentSeriesId || !annoRight) return;
    await loadAnnotations(currentSeriesId);
    const stateAnnots = getAnnotationsForState(stateId);
    // Update _linkedAnnotationIds Set for style function
    stateAnnots.filter(a => a.linked_annotation_id !== null).forEach(a => _linkedAnnotationIds.add(a.id));
    // Render shapes on right Annotorious
    const shapes = stateAnnots.map(buildAnnotoriousShape).filter(Boolean);
    annoRight.setAnnotations(shapes);
    annoRight.setStyle(_annotoriousStyleFn);
    // Update sidebar if right is active pane
    if (_activePaneSide === "right") {
        renderSidebarList(stateAnnots, {
            onItemClick: (record) => {
                _jumpToAnnotation(viewerRight, record);
                openForm(record);
                highlightSidebarItem(record.id);
            },
        });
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
        label.innerHTML = `<span class="state-label-left">${currentLeftStateId}</span><span class="state-label-sep"> | </span><span class="state-label-right">${currentRightStateId}</span>`;
    } else if (isComparisonMode && currentLeftStateId) {
        label.innerHTML = `<span class="state-label-left">${currentLeftStateId}</span><span class="state-label-sep"> | </span><span class="state-label-right" style="color:var(--color-text-secondary)">—</span>`;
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
        annoRight.setStyle(_annotoriousStyleFn);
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
}

function _exitComparisonMode() {
    if (!isComparisonMode) return;
    isComparisonMode = false;

    document.getElementById("app")?.classList.remove("comparison-mode");

    if (viewportSyncCleanup) { viewportSyncCleanup(); viewportSyncCleanup = null; }
    if (viewerRight) { viewerRight.destroy(); viewerRight = null; }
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
}

function _initSidebarPopout() {
    // Hide everything except the sidebar
    document.getElementById("topbar")?.style.setProperty("display", "none");
    document.getElementById("viewer-area")?.style.setProperty("display", "none");
    document.getElementById("filmstrip")?.style.setProperty("display", "none");
    document.getElementById("sidebar")?.style.setProperty("width", "100%");
    document.getElementById("sidebar")?.style.setProperty("border-left", "none");

    const bc = new BroadcastChannel("annotations-update");
    bc.onmessage = (event) => {
        if (event.data.type === "annotations-update") {
            renderSidebarList(event.data.annotations, {
                onItemClick: (record) => {
                    bc.postMessage({ type: "jump-to-annotation", annotationId: record.id });
                },
            });
        }
    };
    const headingEl = document.querySelector(".sidebar-heading");
    if (headingEl) headingEl.textContent = "Annotations";
    const countEl = document.querySelector(".sidebar-count");
    if (countEl) countEl.textContent = "Waiting for main window…";
}

async function loadSeries(seriesId) {
    currentSeriesId = seriesId;
    undoClearStack();  // clear undo history when switching series
    let states = [];
    try {
        states = await getStates(seriesId);
    } catch (err) {
        console.error("Failed to load states:", err);
    }
    currentStates = states;

    const firstState = states[0] || null;
    const activeId = firstState ? firstState.id : null;

    // Render filmstrip for this series
    renderFilmstrip(seriesId, states, activeId, (state) => {
        // User clicked a filmstrip item — load it in the viewer
        loadState(viewer, state.dzi_url);
        setActiveState(state.id);
        updateActiveItem(state.id);
        currentLeftStateId = state.id;
        _refreshAnnotations(state.id);
    });

    // Load first state into viewer
    if (firstState && viewer) {
        loadState(viewer, firstState.dzi_url);
        setActiveState(firstState.id);
        currentLeftStateId = firstState.id;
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
        // Undo/redo (D-11, ANNOT-08)
        const isMac = navigator.platform.toUpperCase().includes("MAC");
        const mod = isMac ? e.metaKey : e.ctrlKey;
        if (mod && e.key === "z" && !e.shiftKey) {
            e.preventDefault();
            undoUndo();
        }
        if (mod && (e.key === "Z" || (e.key === "z" && e.shiftKey))) {
            e.preventDefault();
            undoRedo();
        }
    });

    // Create OSD viewer (no initial URL — loaded after API returns first state)
    viewer = createViewer("osd-viewer", null);

    // Init Annotorious after first viewer open event
    viewer.addHandler("open", function initAnnotorious() {
        viewer.removeHandler("open", initAnnotorious);
        initOverlay(viewer);
        initForm(currentSeriesId, currentLeftStateId, {
            onSave: (savedRecord, previousRecord) => {
                // previousRecord is null for new placement, object for edit
                if (previousRecord) {
                    undoExecute(new EditAnnotation(currentSeriesId, previousRecord, savedRecord));
                } else {
                    undoExecute(new PlaceAnnotation(currentSeriesId, savedRecord));
                }
                _refreshAnnotations(currentLeftStateId);
            },
            onDelete: (deletedId, partnerRecord) => {
                const deleted = getAnnotationById(deletedId) || { id: deletedId };
                undoExecute(new DeleteAnnotation(currentSeriesId, deleted, partnerRecord || null));
                _refreshAnnotations(currentLeftStateId);
            },
            onBreakLink: (survivingRecord, partnerRecord) => {
                undoExecute(new BreakLink(currentSeriesId, survivingRecord, partnerRecord));
                _refreshAnnotations(currentLeftStateId);
            },
        });
        // Wire Annotorious shape click → open form in edit mode
        onAnnotationClick((annotationId) => {
            const record = getAnnotationById(annotationId);
            if (record) {
                highlightSidebarItem(annotationId);
                openForm(record);
            }
        });
        // Set undo mutation callback to refresh sidebar after undo/redo
        setUndoMutationCallback(() => {
            if (currentLeftStateId) {
                const stateAnnots = getAnnotationsForState(currentLeftStateId);
                setOverlayAnnotations(stateAnnots);
                renderSidebarList(stateAnnots, {
                    onItemClick: (record) => {
                        _jumpToAnnotation(viewer, record);
                        openForm(record);
                        highlightSidebarItem(record.id);
                    },
                });
            }
        });
    });

    // Wire annotation tool buttons (rectangle tool; point tool wired in Plan 04)
    document.querySelectorAll(".annot-tool-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            const isActive = btn.getAttribute("aria-pressed") === "true";
            // Deactivate all tools first
            document.querySelectorAll(".annot-tool-btn").forEach(b => {
                b.setAttribute("aria-pressed", "false");
            });
            document.getElementById("viewer-pane")?.classList.remove("viewer-pane--tool-active");

            if (isActive) return;  // toggle off

            btn.setAttribute("aria-pressed", "true");
            document.getElementById("viewer-pane")?.classList.add("viewer-pane--tool-active");

            if (btn.dataset.tool === "rectangle") {
                activateRectangleTool().then((coords) => {
                    btn.setAttribute("aria-pressed", "false");
                    document.getElementById("viewer-pane")?.classList.remove("viewer-pane--tool-active");
                    openFormForNew({
                        type: "rectangle",
                        coords,
                        state_id: currentLeftStateId,
                        series_id: currentSeriesId,
                        linked_annotation_id: null,
                    });
                }).catch(() => {
                    btn.setAttribute("aria-pressed", "false");
                    document.getElementById("viewer-pane")?.classList.remove("viewer-pane--tool-active");
                });
            }
            if (btn.dataset.tool === "point") {
                // Point placement: OSD canvas-click intercept (RESEARCH.md Pattern 3)
                // Disable Annotorious drawing to prevent it from consuming the click (Pitfall 4)
                const anno = getAnno();
                if (anno) anno.setDrawingEnabled(false);

                viewer.setMouseNavEnabled(false);

                // Named handler pattern: remove previous handler before adding new one
                // to prevent accumulation on repeated tool activations (Pitfall 7)
                if (_canvasClickHandler) {
                    viewer.removeHandler("canvas-click", _canvasClickHandler);
                }

                _canvasClickHandler = function onPointClick(event) {
                    viewer.removeHandler("canvas-click", _canvasClickHandler);
                    _canvasClickHandler = null;
                    viewer.setMouseNavEnabled(true);
                    btn.setAttribute("aria-pressed", "false");
                    document.getElementById("viewer-pane")?.classList.remove("viewer-pane--tool-active");

                    // CRITICAL: two-step coordinate chain (CLAUDE.md / RESEARCH.md Pattern 3)
                    // Step 1: viewer-element pixels → OSD viewport coordinates
                    const vpCoord = viewer.viewport.pointFromPixel(event.position);
                    // Step 2: OSD viewport coordinates → image pixel coordinates
                    const imgCoord = viewer.viewport.viewportToImageCoordinates(vpCoord);

                    openFormForNew({
                        type: "point",
                        coords: { x: Math.round(imgCoord.x), y: Math.round(imgCoord.y) },
                        state_id: currentLeftStateId,
                        series_id: currentSeriesId,
                        linked_annotation_id: null,
                    });
                };

                viewer.addHandler("canvas-click", _canvasClickHandler);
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
    }

    // Load series list and populate dropdown
    let seriesList = [];
    try {
        seriesList = await getSeries();
    } catch (err) {
        console.error("Failed to load series:", err);
    }

    populateSeriesDropdown(seriesList);

    // Wire up series change handler
    onSeriesSelectChange(async (seriesId) => {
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

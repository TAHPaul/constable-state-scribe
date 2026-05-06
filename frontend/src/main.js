// frontend/src/main.js
// App entry point. Wires API, viewer, series browser, and filmstrip together.

import { createViewer, createDebugOverlay, setDebugOverlayVisible } from "./viewer/single.js";
import { loadState } from "./viewer/single.js";
import { getSeries, getStates } from "./api/client.js";
import {
    populateSeriesDropdown,
    onSeriesSelectChange,
    setActiveState,
} from "./series/browser.js";
import { renderFilmstrip, updateActiveItem } from "./series/filmstrip.js";
import { openReorderModal } from "./series/reorder.js";

// Module-level state
let viewer = null;
let currentStates = [];
let currentSeriesId = null;

async function loadSeries(seriesId) {
    currentSeriesId = seriesId;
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
    });

    // Load first state into viewer
    if (firstState && viewer) {
        loadState(viewer, firstState.dzi_url);
        setActiveState(firstState.id);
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
        if (e.ctrlKey && e.shiftKey && e.key === "D") {
            const el = document.getElementById("coord-debug");
            if (el) setDebugOverlayVisible(el.style.display === "none");
        }
    });

    // Create OSD viewer (no initial URL — loaded after API returns first state)
    viewer = createViewer("osd-viewer", null);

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
            // Pass current series and states to the modal
            // currentSeriesId and currentStates are module-level vars updated by loadSeries()
            if (currentSeriesId) {
                openReorderModal(currentSeriesId, currentStates);
            }
        });
    }

    // Auto-load first series
    if (seriesList.length > 0) {
        await loadSeries(seriesList[0].id);
    }
}

document.addEventListener("DOMContentLoaded", init);

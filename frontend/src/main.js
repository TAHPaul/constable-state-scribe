// frontend/src/main.js
// App entry point. Runs after DOM is ready and window.OpenSeadragon is set.
// Plan 4 (series/browser, filmstrip, api/client) wires up dynamic series/state loading.

import { createViewer, createDebugOverlay, setDebugOverlayVisible } from "./viewer/single.js";

async function init() {
    // Initialise coordinate debug overlay (D-19)
    createDebugOverlay("viewer-pane");

    // Check for ?debug=coords in URL (D-19)
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get("debug") === "coords") {
        setDebugOverlayVisible(true);
    }

    // Keyboard shortcut: Ctrl+Shift+D toggles debug overlay (D-19)
    document.addEventListener("keydown", (e) => {
        if (e.ctrlKey && e.shiftKey && e.key === "D") {
            const el = document.getElementById("coord-debug");
            if (el) {
                const visible = el.style.display !== "none";
                setDebugOverlayVisible(!visible);
            }
        }
    });

    // Create OSD viewer on the #osd-viewer element.
    // TEMPORARY: hardcoded .dzi URL for smoke-testing tile loading before Plan 4 wires
    // up the series API. Replace this URL with the path to a real .dzi under IMAGE_ROOT.
    // Example: "/tiles/spring/01/image.dzi"
    // If no real .dzi is available yet, the viewer will log an open-failed error — that is expected.
    const initialDziUrl = "/tiles/spring/01/image.dzi";
    const viewer = createViewer("osd-viewer", initialDziUrl);

    // Plan 4 imports this viewer instance and replaces the hardcoded URL.
    // Export viewer on window for Plan 4 integration (temporary coupling point).
    window.__osdViewer = viewer;
}

document.addEventListener("DOMContentLoaded", init);

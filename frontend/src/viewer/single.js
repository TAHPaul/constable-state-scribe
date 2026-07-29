// frontend/src/viewer/single.js
// Depends on window.OpenSeadragon being set by /vendor/openseadragon.min.js (classic script)

// Coordinate round-trip validation (D-19 requirement)
// Verifies that image pixel coordinates survive a viewport resize without drift.
// CRITICAL (CLAUDE.md): annotations must be stored in IMAGE PIXEL SPACE, not screen space.
// Correct chain documented in RESEARCH.md Pitfall 3 and Pattern 2.
export function runCoordinateValidation(viewer) {
    const debugEl = document.getElementById("coord-debug");

    function setLine(id, text, cls) {
        if (!debugEl) return;
        let line = debugEl.querySelector(`[data-line="${id}"]`);
        if (!line) {
            line = document.createElement("span");
            line.className = "coord-debug-line";
            line.dataset.line = id;
            debugEl.appendChild(line);
        }
        line.textContent = text;
        line.className = `coord-debug-line ${cls || ""}`;
    }

    if (debugEl) {
        setLine("status", "[COORD-VALIDATE] Running…", "");
    }

    // Test point: known image pixel coordinates
    const testPx = new OpenSeadragon.Point(1000, 1000);

    // Forward: image → viewport → screen (using explicit two-step chain for logging clarity)
    const vpPt = viewer.viewport.imageToViewportCoordinates(testPx);
    const screenPt = viewer.viewport.pixelFromPoint(vpPt);

    // Reverse: screen → viewport → image
    // IMPORTANT: do NOT call viewportToImageCoordinates on raw screen pixels (Pitfall 3)
    // pointFromPixel converts screen pixel to viewport coords first
    const vpBack = viewer.viewport.pointFromPixel(screenPt);
    const imgBack = viewer.viewport.viewportToImageCoordinates(vpBack);

    const dx = Math.abs(imgBack.x - testPx.x);
    const dy = Math.abs(imgBack.y - testPx.y);
    const pass = dx < 0.5 && dy < 0.5;
    const resultText = `[COORD-VALIDATE] Round-trip: dx=${dx.toFixed(3)} dy=${dy.toFixed(3)} → ${pass ? "PASS" : "FAIL"}`;

    console.log(resultText);
    if (!pass) {
        console.error("[COORD-VALIDATE] CRITICAL: coordinate round-trip failed. Check OSD version and viewer element sizing.");
    }

    if (debugEl) {
        setLine("initial", resultText, pass ? "pass" : "fail");
    }

    // Post-resize validation: fires once when the window is next resized
    const onResize = () => {
        const vpPt2 = viewer.viewport.imageToViewportCoordinates(testPx);
        const screenPt2 = viewer.viewport.pixelFromPoint(vpPt2);
        const vpBack2 = viewer.viewport.pointFromPixel(screenPt2);
        const imgBack2 = viewer.viewport.viewportToImageCoordinates(vpBack2);
        const dx2 = Math.abs(imgBack2.x - testPx.x);
        const dy2 = Math.abs(imgBack2.y - testPx.y);
        const pass2 = dx2 < 0.5 && dy2 < 0.5;
        const resizeText = `[COORD-VALIDATE] Post-resize: dx=${dx2.toFixed(3)} dy=${dy2.toFixed(3)} → ${pass2 ? "PASS" : "FAIL"}`;

        console.log(resizeText);
        if (!pass2) {
            console.error("[COORD-VALIDATE] CRITICAL: coordinate round-trip failed after resize.");
        }
        if (debugEl) {
            setLine("resize", resizeText, pass2 ? "pass" : "fail");
        }
    };
    window.addEventListener("resize", onResize, { once: true });
}

// Create an OSD viewer mounted on containerId, loading the given dziUrl.
// Exported so Phase 2 can call createViewer() twice for side-by-side comparison.
export function createViewer(containerId, dziUrl) {
    const viewer = OpenSeadragon({
        id: containerId,
        prefixUrl: "/vendor/openseadragon-images/",
        tileSources: dziUrl,
        showNavigator: false,
        animationTime: 0.3,
        springStiffness: 10,
        blendTime: 0,  // PERF-01: no crossfade (was 0.1); researchers prefer instant tile appearance
        // OSD 6.x: default drawer is 'auto' (WebGL if available, else canvas)
        // Suppress missing icon errors — openseadragon-images/ not vendored in Phase 1
        showZoomControl: false,
        showHomeControl: false,
        showFullPageControl: false,
        showSequenceControl: false,

        // PERF-01: tile-load tuning for SMB/network-mounted HIROX tile sources.
        // Decrease maxImageCacheCount if memory pressure is observed.
        imageLoaderLimit: 6,         // max concurrent tile requests; 6 = browser's per-origin HTTP/1.1 cap
        maxImageCacheCount: 500,     // tiles held in browser memory; reduces re-fetch on pan/zoom across 20+ states
        immediateRender: true,       // show coarser tile immediately while fine tiles load — critical on slow network
        timeout: 60000,              // ms per tile job; SMB latency spikes can exceed the 30 s default
        tileRetryMax: 2,             // retry failed tiles twice; SMB transient errors can recover quickly
        tileRetryDelay: 1000,        // ms between retries
    });

    viewer.addHandler("open-failed", (event) => {
        console.error("[OSD] open-failed:", event.message);
    });

    viewer.addHandler("open", () => {
        runCoordinateValidation(viewer);
    });

    return viewer;
}

// Purge OSD's failed-tile retry backlog.
// viewer.open() → close() aborts QUEUED tile jobs, but OSD 6's ImageLoader.clear()
// never empties `failedTiles` — tiles that timed out (60 s SMB stalls, tileRetryMax: 2)
// stay in that list and are silently retried whenever the loader goes idle. Without
// this purge, tiles of previously viewed states keep hitting the server long after
// a state switch, starving the current state's tile requests.
export function cancelPendingTiles(viewer) {
    const loader = viewer && viewer.imageLoader;
    if (loader && Array.isArray(loader.failedTiles)) {
        loader.failedTiles.length = 0;
    }
}

// Load a new DZI into an existing viewer instance.
// Saves and restores the viewport zoom+pan across the open() call so researchers
// stay oriented in the same region of the print after a state switch.
// (Gap closure: Test 6 — retain zoom+position on state switch)
//
// On the very first load (no prior tileSources), world().getHomeBounds() is null so
// we skip restore and let OSD fit-to-viewer normally.
export function loadState(viewer, dziUrl) {
    let savedCenter = null;
    let savedZoom = null;

    // Only save if a tile source is already open (world has a content item)
    if (viewer.world.getItemCount() > 0) {
        try {
            savedCenter = viewer.viewport.getCenter(true);
            savedZoom = viewer.viewport.getZoom(true);
        } catch (_) {
            // getCenter/getZoom can throw if viewport is not yet initialised — treat as first load
            savedCenter = null;
            savedZoom = null;
        }
    }

    viewer.addHandler("open", function restoreViewport() {
        viewer.removeHandler("open", restoreViewport);
        if (savedCenter !== null && savedZoom !== null) {
            // Immediately set zoom then pan — both are instantaneous (no animation)
            viewer.viewport.zoomTo(savedZoom, null, true);
            viewer.viewport.panTo(savedCenter, true);
        }
    });

    cancelPendingTiles(viewer);
    viewer.open(dziUrl);
}

// Reset the viewer to fit-to-viewer (home position).
// Called by the reset-btn click handler in main.js.
export function resetViewport(viewer) {
    viewer.viewport.goHome(true);
}

// Create the coordinate debug overlay element inside the viewer pane.
// Called by main.js on init. The overlay is hidden by default; shown via ?debug=coords or Ctrl+Shift+D.
export function createDebugOverlay(viewerPaneId) {
    const pane = document.getElementById(viewerPaneId);
    if (!pane) return;

    const debugEl = document.createElement("div");
    debugEl.id = "coord-debug";
    debugEl.className = "coord-debug";
    debugEl.style.display = "none";

    const initialLine = document.createElement("span");
    initialLine.className = "coord-debug-line";
    initialLine.dataset.line = "status";
    initialLine.textContent = "[COORD-VALIDATE] Waiting for viewer open…";
    debugEl.appendChild(initialLine);

    pane.appendChild(debugEl);
    return debugEl;
}

// Show or hide the debug overlay.
export function setDebugOverlayVisible(visible) {
    const el = document.getElementById("coord-debug");
    if (el) el.style.display = visible ? "block" : "none";
}

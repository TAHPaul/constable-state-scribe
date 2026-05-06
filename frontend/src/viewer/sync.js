// frontend/src/viewer/sync.js
// Viewport synchronisation between two OSD viewer instances (COMP-02, D-15).
//
// CRITICAL CONSTRAINTS (CLAUDE.md):
// 1. Flag-guard pattern: isSyncing boolean prevents infinite sync loop.
// 2. immediately=true on both panTo() and zoomTo() — prevents animation events
//    from re-triggering the sync cycle.
// 3. Named handler functions stored and returned so comparison mode exit can
//    call viewer.removeHandler() to clean up — prevents handler accumulation.
// 4. requestAnimationFrame throttle — sync runs at most once per display frame.
//    OSD fires update-viewport on every animation step during kinetic pan;
//    rAF coalesces rapid-fire events so panTo/zoomTo are called once per frame.
//
// WHY update-viewport not animation: update-viewport fires on ALL viewport mutations
// including immediate snaps; animation only fires during animated transitions.
// For instantly-synced viewers (immediately=true), update-viewport is correct.

/**
 * Wire bidirectional viewport sync between two OSD viewers.
 * @param {OpenSeadragon.Viewer} viewerLeft
 * @param {OpenSeadragon.Viewer} viewerRight
 * @returns {Function} cleanup — call to remove sync handlers (e.g. on comparison mode exit)
 */
export function wireViewportSync(viewerLeft, viewerRight) {
    let isSyncing = false;
    let rafLeft = null;   // pending rAF ID for left→right sync
    let rafRight = null;  // pending rAF ID for right→left sync

    function syncLeftToRight() {
        // Cancel any already-queued rAF — we only need the latest viewport state
        if (rafLeft !== null) {
            cancelAnimationFrame(rafLeft);
            rafLeft = null;
        }
        rafLeft = requestAnimationFrame(() => {
            rafLeft = null;
            if (isSyncing) return;
            isSyncing = true;
            try {
                const center = viewerLeft.viewport.getCenter(true);
                const zoom   = viewerLeft.viewport.getZoom(true);
                viewerRight.viewport.panTo(center, true);      // immediately=true — no animation
                viewerRight.viewport.zoomTo(zoom, null, true); // immediately=true — no animation
            } finally {
                isSyncing = false;
            }
        });
    }

    function syncRightToLeft() {
        if (rafRight !== null) {
            cancelAnimationFrame(rafRight);
            rafRight = null;
        }
        rafRight = requestAnimationFrame(() => {
            rafRight = null;
            if (isSyncing) return;
            isSyncing = true;
            try {
                const center = viewerRight.viewport.getCenter(true);
                const zoom   = viewerRight.viewport.getZoom(true);
                viewerLeft.viewport.panTo(center, true);
                viewerLeft.viewport.zoomTo(zoom, null, true);
            } finally {
                isSyncing = false;
            }
        });
    }

    viewerLeft.addHandler("update-viewport", syncLeftToRight);
    viewerRight.addHandler("update-viewport", syncRightToLeft);

    // Return cleanup function for comparison mode exit.
    // Also cancel any pending rAFs to prevent callbacks firing after cleanup.
    return function cleanup() {
        viewerLeft.removeHandler("update-viewport", syncLeftToRight);
        viewerRight.removeHandler("update-viewport", syncRightToLeft);
        if (rafLeft !== null) { cancelAnimationFrame(rafLeft); rafLeft = null; }
        if (rafRight !== null) { cancelAnimationFrame(rafRight); rafRight = null; }
    };
}

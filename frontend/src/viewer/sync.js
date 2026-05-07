// frontend/src/viewer/sync.js
// Viewport synchronisation between two OSD viewer instances (COMP-02, D-15).
//
// CRITICAL CONSTRAINTS (CLAUDE.md):
// 1. Flag-guard pattern: isSyncing / isPanSyncing prevent infinite sync loops.
// 2. immediately=true on both panTo() and zoomTo() — no animation on the receiving viewer.
// 3. Named handler functions stored and returned so comparison mode exit can
//    call viewer.removeHandler() to clean up — prevents handler accumulation.
//
// EVENT STRATEGY:
// canvas-drag + canvas-release handle pan sync (fire on user mouse gesture only —
// panTo() on the receiving viewer does NOT re-trigger canvas-drag, so no loop).
// canvas-scroll handles zoom sync (zoomTo CAN re-trigger scroll indirectly on some
// OSD versions, so isSyncing guards against it).
// This replaces update-viewport (which fired on every OSD animation step causing jitter).

/**
 * Wire bidirectional viewport sync between two OSD viewers.
 * @param {OpenSeadragon.Viewer} viewerLeft
 * @param {OpenSeadragon.Viewer} viewerRight
 * @returns {Function} cleanup — call to remove sync handlers (e.g. on comparison mode exit)
 */
export function wireViewportSync(viewerLeft, viewerRight) {
    let isSyncing = false;     // guard for zoom sync
    let isPanSyncing = false;  // guard for pan sync (belt-and-suspenders)

    // --- Pan sync ---
    // canvas-drag fires during drag; canvas-release fires on mouse up.
    // Both use panTo(center, true) — immediately=true, no animation on receiving viewer.
    function syncPanLeftToRight() {
        if (isPanSyncing) return;
        isPanSyncing = true;
        try {
            const center = viewerLeft.viewport.getCenter(true);
            viewerRight.viewport.panTo(center, true);
        } finally {
            isPanSyncing = false;
        }
    }

    function syncPanRightToLeft() {
        if (isPanSyncing) return;
        isPanSyncing = true;
        try {
            const center = viewerRight.viewport.getCenter(true);
            viewerLeft.viewport.panTo(center, true);
        } finally {
            isPanSyncing = false;
        }
    }

    // --- Zoom sync ---
    // canvas-scroll fires on mouse wheel zoom. zoomTo CAN trigger secondary scroll
    // events on the receiving viewer in some OSD builds, so isSyncing guards it.
    function syncZoomLeftToRight() {
        if (isSyncing) return;
        isSyncing = true;
        try {
            const zoom = viewerLeft.viewport.getZoom(true);
            const center = viewerLeft.viewport.getCenter(true);
            viewerRight.viewport.zoomTo(zoom, null, true);
            viewerRight.viewport.panTo(center, true);
        } finally {
            isSyncing = false;
        }
    }

    function syncZoomRightToLeft() {
        if (isSyncing) return;
        isSyncing = true;
        try {
            const zoom = viewerRight.viewport.getZoom(true);
            const center = viewerRight.viewport.getCenter(true);
            viewerLeft.viewport.zoomTo(zoom, null, true);
            viewerLeft.viewport.panTo(center, true);
        } finally {
            isSyncing = false;
        }
    }

    viewerLeft.addHandler("canvas-drag", syncPanLeftToRight);
    viewerLeft.addHandler("canvas-release", syncPanLeftToRight);
    viewerLeft.addHandler("canvas-scroll", syncZoomLeftToRight);
    // animation-finish fires after OSD spring animation ends — syncs final zoom/pan accurately.
    // canvas-scroll gives immediate response; animation-finish corrects any residual offset.
    viewerLeft.addHandler("animation-finish", syncZoomLeftToRight);

    viewerRight.addHandler("canvas-drag", syncPanRightToLeft);
    viewerRight.addHandler("canvas-release", syncPanRightToLeft);
    viewerRight.addHandler("canvas-scroll", syncZoomRightToLeft);
    viewerRight.addHandler("animation-finish", syncZoomRightToLeft);

    // Return cleanup function for comparison mode exit.
    return function cleanup() {
        viewerLeft.removeHandler("canvas-drag", syncPanLeftToRight);
        viewerLeft.removeHandler("canvas-release", syncPanLeftToRight);
        viewerLeft.removeHandler("canvas-scroll", syncZoomLeftToRight);
        viewerLeft.removeHandler("animation-finish", syncZoomLeftToRight);

        viewerRight.removeHandler("canvas-drag", syncPanRightToLeft);
        viewerRight.removeHandler("canvas-release", syncPanRightToLeft);
        viewerRight.removeHandler("canvas-scroll", syncZoomRightToLeft);
        viewerRight.removeHandler("animation-finish", syncZoomRightToLeft);
    };
}

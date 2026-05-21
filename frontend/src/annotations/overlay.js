// frontend/src/annotations/overlay.js
// Annotorious OSD annotator: init, rectangle drawing, shape rendering, setStyle.
// Point placement is handled in main.js via OSD canvas-click (Plan 04).
// CRITICAL: Annotorious rectangle geometry from createAnnotation is ALREADY in image pixel space
// for createOSDAnnotator — no coordinate conversion required (RESEARCH.md Pitfall 1).
//
// Style function is now delegated to vis-settings.js (Plan 05-01).
// P14 guard: _anno.setStyle always called with getStyleFunction() — same named reference.

import { getStyleFunction, setLinkedIdSet } from "../vis-settings.js";

let _anno = null;      // Annotorious annotator instance
let _viewer = null;    // OSD viewer instance
let _linkedIds = new Set();  // IDs of linked annotations — local bookkeeping for add/remove

// Tracks the pending createAnnotation listener per anno instance so cancelRectangleToolOn
// can remove it without needing a closure reference from the caller.
const _pendingDrawListeners = new WeakMap();

// initOverlay must be called after viewer.open() fires.
// Pass the OSD viewer instance.
export function initOverlay(viewer) {
    _viewer = viewer;
    const { createOSDAnnotator } = window.AnnotoriousOSD;
    _anno = createOSDAnnotator(viewer, {
        drawingEnabled: false,
        theme: "dark",
    });
    _anno.setStyle(getStyleFunction());
    return _anno;
}

// Update linked IDs set and refresh style.
// Call this whenever annotations change (after load or after add/update/remove).
export function setLinkedIds(linkedAnnotationIds) {
    _linkedIds = new Set(linkedAnnotationIds);
    // Keep the shared vis-settings classification set in lock-step
    setLinkedIdSet(linkedAnnotationIds);
    if (_anno) _anno.setStyle(getStyleFunction());
}

// Load a set of annotation records onto the Annotorious overlay (replaces current shapes).
export function setOverlayAnnotations(records) {
    if (!_anno) return;
    const shapes = records.map(buildAnnotoriousShape).filter(Boolean);
    _anno.setAnnotations(shapes);
    // Refresh style to reflect linked status
    const linkedIds = records
        .filter(r => r.linked_annotation_id !== null)
        .map(r => r.id);
    setLinkedIds(linkedIds);
}

// Add a single annotation shape to the Annotorious overlay.
export function addAnnotoriousShape(record) {
    if (!_anno) return;
    const shape = buildAnnotoriousShape(record);
    if (shape) _anno.addAnnotation(shape);
    if (record.linked_annotation_id !== null) {
        _linkedIds.add(record.id);
        // Keep shared vis-settings classification set in sync when a new linked shape is added
        setLinkedIdSet([..._linkedIds]);
        _anno.setStyle(getStyleFunction());
    }
}

// Remove a single annotation shape by ID from the Annotorious overlay.
export function removeAnnotoriousShape(id) {
    if (!_anno) return;
    _anno.removeAnnotation(id);
    _linkedIds.delete(id);
    // Keep shared vis-settings classification set in sync when a linked shape is removed
    setLinkedIdSet([..._linkedIds]);
}

/**
 * Re-trigger style render on the left-viewer Annotorious instance.
 * Callers should mutate the params object from vis-settings.getStyleParams() before
 * calling this. The params argument is ignored at this layer — vis-settings.js owns
 * the params reference. Used by Plan 02 panel UI to repaint after settings changes.
 *
 * @param {Object} [_params] - Ignored; mutation goes through getStyleParams()
 */
export function setStyleParams(_params) {
    if (_anno) _anno.setStyle(getStyleFunction());
}

// Activate rectangle drawing mode. Returns a promise that resolves with
// the extracted image-pixel coords { x, y, w, h } after the user draws.
// Rejects if the user cancels (tool deactivated without drawing).
// Callers should handle both resolve and reject.
export function activateRectangleTool() {
    return activateRectangleToolOn(_anno);
}

/**
 * Activate rectangle drawing on a specific Annotorious instance.
 * Used to draw on the right-viewer Annotorious (annoRight) from main.js.
 * Returns a promise that resolves with image-pixel coords { x, y, w, h }.
 */
export function activateRectangleToolOn(anno) {
    // Cancel any stale pending listener before registering a new one (CR-01).
    // Prevents a previous Promise.race loser from accumulating a second listener.
    const stale = _pendingDrawListeners.get(anno);
    if (stale) { anno.off("createAnnotation", stale); _pendingDrawListeners.delete(anno); }

    return new Promise((resolve, reject) => {
        if (!anno) { reject(new Error("Annotorious instance not provided")); return; }
        anno.setDrawingEnabled(true);
        anno.setDrawingTool("rectangle");

        function onCreateAnnotation(annotatoriousAnnot) {
            anno.off("createAnnotation", onCreateAnnotation);
            _pendingDrawListeners.delete(anno);
            anno.setDrawingEnabled(false);
            // Remove the Annotorious-internal annotation; we re-add with our own UUID
            anno.removeAnnotation(annotatoriousAnnot.id);
            // Geometry is ALREADY in image pixel space for createOSDAnnotator (RESEARCH.md Pitfall 1)
            const { x, y, w, h } = annotatoriousAnnot.target.selector.geometry;
            resolve({ x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) });
        }

        _pendingDrawListeners.set(anno, onCreateAnnotation);
        anno.on("createAnnotation", onCreateAnnotation);
    });
}

/**
 * Cancel a pending rectangle draw on an Annotorious instance.
 * Safe to call on the winning instance (idempotent — no-op if no listener pending).
 * Used by Promise.race callers to clean up the losing instance (CR-01).
 */
export function cancelRectangleToolOn(anno) {
    if (!anno) return;
    const listener = _pendingDrawListeners.get(anno);
    if (listener) {
        anno.off("createAnnotation", listener);
        _pendingDrawListeners.delete(anno);
    }
    anno.setDrawingEnabled(false);
}

// Get the raw Annotorious annotator instance for canvas-click wiring in main.js
export function getAnno() {
    return _anno;
}

export function getViewer() {
    return _viewer;
}

// Wire clickAnnotation event. Callback receives the annotation ID from the store.
export function onAnnotationClick(callback) {
    if (!_anno) return;
    _anno.on("clickAnnotation", (annotatoriousAnnot) => {
        callback(annotatoriousAnnot.id);
    });
}

// Wire updateAnnotation event (drag/resize). Callback receives (newAnnot, prevAnnot).
export function onAnnotationUpdate(callback) {
    if (!_anno) return;
    _anno.on("updateAnnotation", (newAnnot, prevAnnot) => callback(newAnnot, prevAnnot));
}

// Build the Annotorious shape object from our record format.
// Point: 1x1 RECTANGLE selector (renders as circle via setStyle).
// Rectangle: standard RECTANGLE selector.
export function buildAnnotoriousShape(record) {
    if (record.type === "point") {
        const { x, y } = record.coords;
        return {
            id: record.id,
            target: {
                selector: {
                    type: "RECTANGLE",
                    geometry: { x, y, w: 1, h: 1, bounds: { minX: x, minY: y, maxX: x + 1, maxY: y + 1 } },
                },
            },
        };
    }
    if (record.type === "rectangle") {
        const { x, y, w, h } = record.coords;
        return {
            id: record.id,
            target: {
                selector: {
                    type: "RECTANGLE",
                    geometry: { x, y, w, h, bounds: { minX: x, minY: y, maxX: x + w, maxY: y + h } },
                },
            },
        };
    }
    return null;
}

// frontend/src/annotations/store.js
// In-memory annotation cache for the current series.
// All persistence goes through the API; this module caches the response.

import { getAnnotations } from "../api/client.js";

// Module-level state
let _annotations = [];          // all annotations for current series
let _currentSeriesId = null;
let _broadcastChannel = null;   // set by initBroadcast()

export function initBroadcast() {
    _broadcastChannel = new BroadcastChannel("annotations-update");
    return _broadcastChannel;
}

export async function loadAnnotations(seriesId) {
    _currentSeriesId = seriesId;
    try {
        _annotations = await getAnnotations(seriesId);
    } catch (err) {
        console.error("[store] Failed to load annotations:", err);
        _annotations = [];
    }
    return _annotations;
}

export function getAnnotationsForState(stateId) {
    return _annotations.filter(a => a.state_id === stateId);
}

export function getAllAnnotations() {
    return _annotations;
}

export function getAnnotationById(id) {
    return _annotations.find(a => a.id === id) || null;
}

export function addAnnotation(record) {
    _annotations.push(record);
    _broadcast();
}

export function updateAnnotation(record) {
    const idx = _annotations.findIndex(a => a.id === record.id);
    if (idx !== -1) _annotations[idx] = record;
    _broadcast();
}

export function removeAnnotation(id) {
    _annotations = _annotations.filter(a => a.id !== id);
    _broadcast();
}

export function clearAnnotations() {
    _annotations = [];
    _currentSeriesId = null;
}

function _broadcast() {
    if (_broadcastChannel) {
        _broadcastChannel.postMessage({
            type: "annotations-update",
            seriesId: _currentSeriesId,
            annotations: _annotations,
        });
    }
}

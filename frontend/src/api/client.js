// frontend/src/api/client.js
// Fetch wrappers for all /api/* endpoints.
// All functions throw on non-2xx responses to allow callers to handle errors explicitly.

/**
 * GET /api/series
 * @returns {Promise<Array<{id: string, display: string}>>}
 */
export async function getSeries() {
    const r = await fetch("/api/series");
    if (!r.ok) throw new Error(`GET /api/series → ${r.status}`);
    return r.json();
}

/**
 * GET /api/series/{seriesId}/states
 * @returns {Promise<Array<{id: string, display: string, dzi_url: string}>>}
 */
export async function getStates(seriesId) {
    const r = await fetch(`/api/series/${encodeURIComponent(seriesId)}/states`);
    if (!r.ok) throw new Error(`GET /api/series/${seriesId}/states → ${r.status}`);
    return r.json();
}

/**
 * GET /api/project-json
 * @returns {Promise<object>}
 */
export async function getProjectJson() {
    const r = await fetch("/api/project-json");
    if (!r.ok) throw new Error(`GET /api/project-json → ${r.status}`);
    return r.json();
}

/**
 * PUT /api/project-json
 * @param {object} payload
 * @returns {Promise<{ok: boolean}>}
 */
export async function putProjectJson(payload) {
    const r = await fetch("/api/project-json", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
    });
    if (!r.ok) throw new Error(`PUT /api/project-json → ${r.status}`);
    return r.json();
}

/**
 * Returns the URL for a state's thumbnail image.
 * Use directly as <img src="..."> — no fetch needed.
 * @param {string} seriesId
 * @param {string} stateId
 * @returns {string}
 */
export function thumbnailUrl(seriesId, stateId) {
    return `/api/thumbnail/${encodeURIComponent(seriesId)}/${encodeURIComponent(stateId)}`;
}

/**
 * GET /api/series/{seriesId}/annotations
 * @returns {Promise<Array>}
 */
export async function getAnnotations(seriesId) {
    const r = await fetch(`/api/series/${encodeURIComponent(seriesId)}/annotations`);
    if (!r.ok) throw new Error(`GET /api/series/${seriesId}/annotations → ${r.status}`);
    return r.json();
}

/**
 * POST /api/series/{seriesId}/annotations
 * @param {string} seriesId
 * @param {object} annotation - {type, state_id, series_id, coords, linked_annotation_id, fields}
 * @returns {Promise<object>} - server-assigned id, created, modified added
 */
export async function postAnnotation(seriesId, annotation) {
    const r = await fetch(`/api/series/${encodeURIComponent(seriesId)}/annotations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(annotation),
    });
    if (!r.ok) throw new Error(`POST /api/series/${seriesId}/annotations → ${r.status}`);
    return r.json();
}

/**
 * PUT /api/series/{seriesId}/annotations/{annotationId}
 * @param {string} seriesId
 * @param {string} annotationId
 * @param {object} annotation - full annotation record (id preserved server-side)
 * @returns {Promise<object>} - updated record with new modified timestamp
 */
export async function putAnnotation(seriesId, annotationId, annotation) {
    const r = await fetch(
        `/api/series/${encodeURIComponent(seriesId)}/annotations/${encodeURIComponent(annotationId)}`,
        {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(annotation),
        }
    );
    if (!r.ok) throw new Error(`PUT /api/series/${seriesId}/annotations/${annotationId} → ${r.status}`);
    return r.json();
}

/**
 * DELETE /api/series/{seriesId}/annotations/{annotationId}
 * @returns {Promise<void>}
 */
export async function deleteAnnotation(seriesId, annotationId) {
    const r = await fetch(
        `/api/series/${encodeURIComponent(seriesId)}/annotations/${encodeURIComponent(annotationId)}`,
        { method: "DELETE" }
    );
    if (!r.ok) throw new Error(`DELETE /api/series/${seriesId}/annotations/${annotationId} → ${r.status}`);
    // 204 No Content — no body to parse
}

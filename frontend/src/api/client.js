// frontend/src/api/client.js
// Fetch wrappers for all /api/* endpoints.
// All functions throw on non-2xx responses to allow callers to handle errors explicitly.

// Read-only bootstrap GETs retry on network failure and 5xx before throwing.
// Right after launch the server may still be binding, and the first scan of the
// SMB-mounted image_root can be slow — a transient failure here used to leave
// the app permanently empty until a manual refresh. Mutations are never retried.
const RETRY_DELAYS_MS = [300, 800, 2000];

async function getJsonWithRetry(url) {
    let lastErr = null;
    for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
        if (attempt > 0) {
            await new Promise((res) => setTimeout(res, RETRY_DELAYS_MS[attempt - 1]));
        }
        let response;
        try {
            response = await fetch(url);
        } catch (err) {
            lastErr = err;      // network-level failure (server not up yet) — retry
            continue;
        }
        if (response.ok) return response.json();
        const httpErr = new Error(`GET ${url} → ${response.status}`);
        if (response.status < 500) throw httpErr;   // 4xx is definitive — no retry
        lastErr = httpErr;                           // 5xx — retry
    }
    throw lastErr;
}

/**
 * GET /api/series
 * @returns {Promise<Array<{id: string, display: string}>>}
 */
export function getSeries() {
    return getJsonWithRetry("/api/series");
}

/**
 * GET /api/series/{seriesId}/states
 * @returns {Promise<Array<{id: string, display: string, dzi_url: string}>>}
 */
export function getStates(seriesId) {
    return getJsonWithRetry(`/api/series/${encodeURIComponent(seriesId)}/states`);
}

/**
 * GET /api/project-json
 * @returns {Promise<object>}
 */
export function getProjectJson() {
    return getJsonWithRetry("/api/project-json");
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

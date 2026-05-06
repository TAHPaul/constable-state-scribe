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

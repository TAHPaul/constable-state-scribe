// frontend/src/export.js
// Export panel module — scope toggle and download trigger.
// Initialised once from main.js init().

/**
 * Trigger a browser file download without navigating away from the page.
 * Server must respond with Content-Disposition: attachment.
 * @param {string} url - Full URL to the export endpoint
 */
function triggerDownload(url) {
    const a = document.createElement("a");
    a.href = url;
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
}

/**
 * Initialise the export panel DOM wiring.
 * Must be called once from main.js init().
 * @param {Object} opts
 * @param {() => string|null} opts.getSeriesId - Returns current series id (or null if none)
 * @param {() => string|null} opts.getStateId  - Returns current left-pane state id (or null)
 */
export function initExportPanel({ getSeriesId, getStateId }) {
    let _scope = "series";

    // Scope toggle: Whole series / This state
    document.querySelectorAll(".export-scope-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            _scope = btn.dataset.scope;
            document.querySelectorAll(".export-scope-btn").forEach(b =>
                b.classList.toggle("is-active", b === btn)
            );
        });
    });

    // Export CSV button
    document.getElementById("export-csv-btn")?.addEventListener("click", () => {
        const seriesId = getSeriesId();
        if (!seriesId) return;   // no series loaded — no-op
        const stateId = getStateId() || "";
        const url = `/api/series/${encodeURIComponent(seriesId)}/export/csv`
            + `?scope=${_scope}&state_id=${encodeURIComponent(stateId)}`;
        triggerDownload(url);
    });

    // Export ZIP button
    document.getElementById("export-zip-btn")?.addEventListener("click", () => {
        const seriesId = getSeriesId();
        if (!seriesId) return;   // no series loaded — no-op
        const stateId = getStateId() || "";
        const url = `/api/series/${encodeURIComponent(seriesId)}/export/zip`
            + `?scope=${_scope}&state_id=${encodeURIComponent(stateId)}`;
        triggerDownload(url);
    });
}

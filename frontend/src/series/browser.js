// frontend/src/series/browser.js
// Manages the series <select> dropdown and the state label in the top bar.
// Calls onSeriesChange(seriesId) when the user selects a different series.

/**
 * Populate the #series-select dropdown.
 * @param {Array<{id: string, display: string}>} seriesList
 * @param {string|null} selectedId — series to pre-select (first in list if null)
 */
export function populateSeriesDropdown(seriesList, selectedId = null) {
    const select = document.getElementById("series-select");
    if (!select) return;

    select.innerHTML = "";

    if (!seriesList || seriesList.length === 0) {
        // Copywriting: no series found (from UI-SPEC.md)
        select.innerHTML = '<option value="" disabled>No image series found. Check IMAGE_ROOT in config.toml.</option>';
        return;
    }

    seriesList.forEach(series => {
        const opt = document.createElement("option");
        opt.value = series.id;
        opt.textContent = series.display;
        if (series.id === selectedId) opt.selected = true;
        select.appendChild(opt);
    });

    // Auto-select first if no selectedId
    if (!selectedId && seriesList.length > 0) {
        select.value = seriesList[0].id;
    }
}

/**
 * Register the series-select change handler.
 * @param {function(seriesId: string): void} onSeriesChange
 */
export function onSeriesSelectChange(onSeriesChange) {
    const select = document.getElementById("series-select");
    if (!select) return;
    select.addEventListener("change", () => {
        if (select.value) onSeriesChange(select.value);
    });
}

/**
 * Update the #state-label text in the top bar.
 * Copywriting: "State: {stateId}" (UI-SPEC.md Copywriting Contract)
 * @param {string} stateId
 */
export function setActiveState(stateId) {
    const label = document.getElementById("state-label");
    if (label) label.textContent = `State: ${stateId}`;
}

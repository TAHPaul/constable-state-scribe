// frontend/src/series/filmstrip.js
// Renders filmstrip items and manages the active-state highlight.

import { thumbnailUrl } from "../api/client.js";

let _currentSeriesId = null;
let _onStateClick = null;

/**
 * Render the filmstrip with state items.
 * @param {string} seriesId
 * @param {Array<{id: string, display: string, dzi_url: string}>} states
 * @param {string|null} activeStateId — state to highlight as active
 * @param {function(state: object): void} onStateClick — called when user clicks an item
 */
export function renderFilmstrip(seriesId, states, activeStateId, onStateClick) {
    const filmstrip = document.getElementById("filmstrip");
    if (!filmstrip) return;

    _currentSeriesId = seriesId;
    _onStateClick = onStateClick;

    filmstrip.innerHTML = "";

    if (!states || states.length === 0) {
        const empty = document.createElement("p");
        empty.className = "filmstrip-empty";
        // Copywriting (UI-SPEC.md)
        empty.textContent = "No states found for this series.";
        filmstrip.appendChild(empty);
        return;
    }

    states.forEach(state => {
        const btn = document.createElement("button");
        btn.className = "filmstrip-item";
        btn.dataset.stateId = state.id;
        btn.dataset.dziUrl = state.dzi_url;

        if (state.id === activeStateId) {
            btn.classList.add("active");
            btn.setAttribute("aria-current", "true");
        }

        // Thumbnail image — lazy loaded from /api/thumbnail/{series_id}/{state_id}
        const img = document.createElement("img");
        img.className = "filmstrip-thumb";
        img.src = thumbnailUrl(seriesId, state.id);
        img.alt = `State ${state.display} thumbnail`;  // Copywriting (UI-SPEC.md)
        img.loading = "lazy";

        // State label below thumbnail — bare identifier, no "State:" prefix (80px width)
        const label = document.createElement("span");
        label.className = "filmstrip-label";
        label.textContent = state.display;  // e.g. "01"

        btn.appendChild(img);
        btn.appendChild(label);

        btn.addEventListener("click", () => {
            if (_onStateClick) _onStateClick(state);
        });

        filmstrip.appendChild(btn);
    });
}

/**
 * Update the active filmstrip item highlight without re-rendering.
 * @param {string} stateId
 */
export function updateActiveItem(stateId) {
    const filmstrip = document.getElementById("filmstrip");
    if (!filmstrip) return;

    filmstrip.querySelectorAll(".filmstrip-item").forEach(btn => {
        const isActive = btn.dataset.stateId === stateId;
        btn.classList.toggle("active", isActive);
        if (isActive) {
            btn.setAttribute("aria-current", "true");
        } else {
            btn.removeAttribute("aria-current");
        }
    });
}

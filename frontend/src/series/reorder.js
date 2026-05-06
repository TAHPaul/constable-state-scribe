// frontend/src/series/reorder.js
// State reorder modal with native HTML5 drag-and-drop.
// D-11: auto-save on every drop — no explicit save button.
// D-12: separate modal (not in-filmstrip drag).
// D-13: sortable text list of state identifiers (directory names in Phase 1).

import { getProjectJson, putProjectJson } from "../api/client.js";

let draggedItem = null;

/**
 * Save the new state order to project.json via PUT /api/project-json.
 * Reads current project.json first to preserve other fields (image_root, metadata, etc.)
 * @param {string} seriesId
 * @param {string[]} newOrder — array of state directory names in new sequence
 */
async function saveOrder(seriesId, newOrder) {
    try {
        const current = await getProjectJson();
        current.series_order = current.series_order || {};
        current.series_order[seriesId] = newOrder;
        await putProjectJson(current);
        // Auto-save is silent — no toast, no confirmation (D-11, UI-SPEC.md States table)
    } catch (err) {
        // Local tool: failure is exceptional; log only (UI-SPEC.md States and Feedback)
        console.error("[reorder] Failed to save state order:", err);
    }
}

/**
 * Get the element after which the dragged item should be inserted.
 * @param {HTMLElement} list
 * @param {number} clientY — mouse Y position during dragover
 * @returns {HTMLElement|null}
 */
function getDragAfterElement(list, clientY) {
    const items = [...list.querySelectorAll("li:not(.dragging)")];
    return items.reduce((closest, child) => {
        const box = child.getBoundingClientRect();
        const offset = clientY - box.top - box.height / 2;
        return (offset < 0 && offset > closest.offset)
            ? { offset, element: child }
            : closest;
    }, { offset: Number.NEGATIVE_INFINITY }).element;
}

/**
 * Build the sortable list of state identifiers.
 * @param {Array<{id: string, display: string}>} states
 * @param {string} seriesId
 * @param {function(string[]): void} [onReorderSave]
 * @returns {HTMLElement} — the <ul> element
 */
function buildReorderList(states, seriesId, onReorderSave) {
    const list = document.createElement("ul");
    list.id = "reorder-list";
    list.className = "reorder-list";

    states.forEach(state => {
        const li = document.createElement("li");
        li.draggable = true;
        li.dataset.stateId = state.id;

        // Drag handle indicator — braille dots (UI-SPEC.md Component Inventory)
        const handle = document.createElement("span");
        handle.className = "drag-handle";
        handle.textContent = "⣿";
        handle.setAttribute("aria-hidden", "true");

        // State identifier — monospace font per UI-SPEC.md Typography
        const idSpan = document.createElement("span");
        idSpan.className = "reorder-state-id";
        idSpan.textContent = state.display;

        li.appendChild(handle);
        li.appendChild(idSpan);

        li.addEventListener("dragstart", () => {
            draggedItem = li;
            li.classList.add("dragging");
        });

        li.addEventListener("dragend", () => {
            draggedItem = null;
            li.classList.remove("dragging");
        });

        li.addEventListener("dragover", (e) => {
            e.preventDefault();
            if (!draggedItem) return;
            const after = getDragAfterElement(list, e.clientY);
            if (after == null) {
                list.appendChild(draggedItem);
            } else {
                list.insertBefore(draggedItem, after);
            }
        });

        list.appendChild(li);
    });

    // Auto-save on drop — fires after dragend settles the new order (D-11)
    list.addEventListener("drop", async (e) => {
        e.preventDefault();
        const newOrder = [...list.querySelectorAll("li")].map(li => li.dataset.stateId);
        await saveOrder(seriesId, newOrder);
        // Notify caller so filmstrip can re-render without page reload (gap closure: Test 5)
        if (typeof onReorderSave === "function") {
            onReorderSave(newOrder);
        }
    });

    return list;
}

/**
 * Open the reorder modal for a series.
 * @param {string} seriesId
 * @param {Array<{id: string, display: string, dzi_url: string}>} states
 * @param {function(string[]): void} [onReorderSave] — optional callback invoked after each successful save;
 *   receives the new state order as an array of state id strings.
 */
export function openReorderModal(seriesId, states, onReorderSave) {
    // Create scrim
    const scrim = document.createElement("div");
    scrim.className = "reorder-scrim";

    // Create panel
    const panel = document.createElement("div");
    panel.className = "reorder-panel";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.setAttribute("aria-labelledby", "reorder-heading");

    // Header row: heading + Done button
    const header = document.createElement("div");
    header.className = "reorder-header";

    const heading = document.createElement("h2");
    heading.id = "reorder-heading";
    heading.className = "reorder-heading";
    heading.textContent = "Reorder States";  // Copywriting (UI-SPEC.md)

    const closeBtn = document.createElement("button");
    closeBtn.id = "reorder-close";
    closeBtn.textContent = "Done";  // Copywriting (UI-SPEC.md)
    closeBtn.setAttribute("aria-label", "Close reorder panel");

    header.appendChild(heading);
    header.appendChild(closeBtn);

    // Instruction text
    const instruction = document.createElement("p");
    instruction.className = "reorder-instruction";
    instruction.textContent = "Drag to reorder. Changes save automatically.";  // Copywriting (UI-SPEC.md)

    // Sortable list
    const list = buildReorderList(states, seriesId, onReorderSave);

    panel.appendChild(header);
    panel.appendChild(instruction);
    panel.appendChild(list);

    // Scrim click also closes (user expectation for modal scrim)
    scrim.addEventListener("click", close);
    closeBtn.addEventListener("click", close);

    function close() {
        scrim.remove();
        panel.remove();
        document.removeEventListener("keydown", escHandler);
    }

    function escHandler(e) {
        if (e.key === "Escape") close();
    }
    document.addEventListener("keydown", escHandler);

    // Mount to body
    document.body.appendChild(scrim);
    document.body.appendChild(panel);

    // Move focus to the Done button (Accessibility — UI-SPEC.md)
    closeBtn.focus();
}

// frontend/src/annotations/sidebar.js
// Renders the annotation list in #sidebar. Handles sidebar click → openForm.

import { getAnnotationById } from "./store.js";

export function renderSidebarList(stateAnnotations, { onItemClick } = {}) {
    const listEl = document.querySelector(".sidebar-list");
    const countEl = document.querySelector(".sidebar-count");
    if (!listEl) return;

    listEl.innerHTML = "";

    const count = stateAnnotations.length;
    if (countEl) {
        countEl.textContent = count === 0
            ? "No annotations yet."
            : `${count} annotation${count === 1 ? "" : "s"}`;
    }

    for (const record of stateAnnotations) {
        const li = document.createElement("li");
        li.className = "sidebar-item";
        li.setAttribute("role", "listitem");
        li.dataset.annotationId = record.id;
        if (record.linked_annotation_id) li.classList.add("is-linked");

        const isLinked = !!record.linked_annotation_id;
        const shapeSymbol = record.type === "point" ? "●" : "▭";
        const badgeClass = isLinked ? "badge-linked" : "badge-independent";
        const badgeText = isLinked ? "Linked" : "Independent";
        const title = record.fields?.title?.trim() || "Untitled";
        const tags = record.fields?.tags || [];
        const modified = record.modified
            ? `Modified ${record.modified.slice(0, 16).replace("T", " ")}`
            : "";

        const linkedRef = isLinked && record.linked_annotation_id
            ? (() => {
                const partner = getAnnotationById(record.linked_annotation_id);
                if (!partner) return "";
                const partnerTitle = partner.fields?.title || partner.id;
                return `<span class="sidebar-item-linked-ref">Linked to: ${_escapeHtml(partnerTitle)} (${_escapeHtml(partner.state_id)})</span>`;
            })()
            : "";

        li.innerHTML = `
            <div class="sidebar-item-header">
                <span class="sidebar-item-shape" aria-hidden="true">${shapeSymbol}</span>
                <span class="sidebar-item-title" title="${_escapeHtml(title)}">${_escapeHtml(title)}</span>
                <span class="sidebar-item-badge ${badgeClass}">${badgeText}</span>
            </div>
            ${tags.length > 0 ? `<div class="sidebar-item-tags">${tags.map(t => `<span class="tag-chip">${_escapeHtml(t)}</span>`).join("")}</div>` : ""}
            ${linkedRef}
            ${modified ? `<span class="sidebar-item-timestamp">${modified}</span>` : ""}
        `;

        li.addEventListener("click", () => {
            highlightSidebarItem(record.id);
            if (onItemClick) onItemClick(record);
        });

        li.setAttribute("tabindex", "0");
        li.addEventListener("keydown", (e) => {
            if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                li.click();
            }
        });

        listEl.appendChild(li);
    }
}

export function highlightSidebarItem(annotationId) {
    document.querySelectorAll(".sidebar-item.is-active").forEach(el => el.classList.remove("is-active"));
    const item = document.querySelector(`.sidebar-item[data-annotation-id="${CSS.escape(annotationId)}"]`);
    if (item) {
        item.classList.add("is-active");
        item.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
}

function _escapeHtml(str) {
    return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

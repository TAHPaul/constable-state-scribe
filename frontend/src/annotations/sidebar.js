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

        const linkedRef = isLinked
            ? (() => {
                const partner = getAnnotationById(record.linked_annotation_id);
                const partnerTitle = partner?.fields?.title || partner?.id || record._partnerTitle;
                const partnerStateId = partner?.state_id || record._partnerStateId || "";
                if (!partnerTitle) return "";
                return `<span class="sidebar-item-linked-ref">Linked to: ${_escapeHtml(partnerTitle)} (${_escapeHtml(partnerStateId)})</span>`;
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

/**
 * Render the sidebar for comparison mode — shows annotations from BOTH states.
 *
 * Layout:
 *   [Linked Pairs] section — pairs where both sides are currently loaded (left + right)
 *   [Left state label] section — left annotations not part of an active pair
 *   [Right state label] section — right annotations not part of an active pair
 *
 * @param {Object} opts
 * @param {Array}  opts.leftAnnotations  — all annotations for left state
 * @param {Array}  opts.rightAnnotations — all annotations for right state
 * @param {string} opts.leftStateId      — label for left state section
 * @param {string} opts.rightStateId     — label for right state section
 * @param {Function} opts.onLeftItemClick  — callback(record) for unpaired left-state items
 * @param {Function} opts.onRightItemClick — callback(record) for unpaired right-state items
 * @param {Function} [opts.onPairClick]   — callback(leftRecord, rightRecord) for linked pairs;
 *   pans both viewers and opens the form. Falls back to onLeftItemClick if omitted.
 */
export function renderComparisonSidebarList({
    leftAnnotations,
    rightAnnotations,
    leftStateId,
    rightStateId,
    onLeftItemClick,
    onRightItemClick,
    onPairClick,
} = {}) {
    const listEl = document.querySelector(".sidebar-list");
    const countEl = document.querySelector(".sidebar-count");
    if (!listEl) return;

    listEl.innerHTML = "";

    // Build a lookup set of right annotation IDs for efficient pair detection
    const rightIds = new Set(rightAnnotations.map(a => a.id));
    const leftIds  = new Set(leftAnnotations.map(a => a.id));

    // Identify linked pairs: left annotation that links to a right annotation currently loaded.
    const linkedPairs = [];
    const pairedLeftIds  = new Set();
    const pairedRightIds = new Set();

    for (const left of leftAnnotations) {
        if (left.linked_annotation_id && rightIds.has(left.linked_annotation_id)) {
            const right = rightAnnotations.find(r => r.id === left.linked_annotation_id);
            if (right) {
                linkedPairs.push({ left, right });
                pairedLeftIds.add(left.id);
                pairedRightIds.add(right.id);
            }
        }
    }
    // Also handle pairs where the right links to the left (reverse direction)
    for (const right of rightAnnotations) {
        if (right.linked_annotation_id && leftIds.has(right.linked_annotation_id) && !pairedRightIds.has(right.id)) {
            const left = leftAnnotations.find(l => l.id === right.linked_annotation_id);
            if (left && !pairedLeftIds.has(left.id)) {
                linkedPairs.push({ left, right });
                pairedLeftIds.add(left.id);
                pairedRightIds.add(right.id);
            }
        }
    }

    const unpaired_left  = leftAnnotations.filter(a => !pairedLeftIds.has(a.id));
    const unpaired_right = rightAnnotations.filter(a => !pairedRightIds.has(a.id));

    const total = leftAnnotations.length + rightAnnotations.length;
    if (countEl) {
        countEl.textContent = total === 0
            ? "No annotations yet."
            : `${total} annotation${total === 1 ? "" : "s"} across both states`;
    }

    // --- Section: Linked Pairs ---
    if (linkedPairs.length > 0) {
        listEl.appendChild(_makeSectionHeader("Linked Pairs"));
        for (const { left, right } of linkedPairs) {
            listEl.appendChild(_makeComparisonPairItem(left, right, onPairClick || ((l) => onLeftItemClick?.(l))));
        }
    }

    // --- Section: Left state ---
    listEl.appendChild(_makeSectionHeader(leftStateId || "Left state"));
    if (unpaired_left.length === 0) {
        listEl.appendChild(_makeEmptyNotice("No independent annotations"));
    } else {
        for (const record of unpaired_left) {
            listEl.appendChild(_makeSidebarItem(record, onLeftItemClick));
        }
    }

    // --- Section: Right state ---
    listEl.appendChild(_makeSectionHeader(rightStateId || "Right state"));
    if (unpaired_right.length === 0) {
        listEl.appendChild(_makeEmptyNotice("No independent annotations"));
    } else {
        for (const record of unpaired_right) {
            listEl.appendChild(_makeSidebarItem(record, onRightItemClick));
        }
    }
}

function _makeSectionHeader(text) {
    const li = document.createElement("li");
    li.className = "sidebar-section-header";
    li.setAttribute("role", "presentation");
    li.textContent = text;
    return li;
}

function _makeEmptyNotice(text) {
    const li = document.createElement("li");
    li.className = "sidebar-empty-notice";
    li.setAttribute("role", "presentation");
    li.textContent = text;
    return li;
}

function _makeComparisonPairItem(leftRecord, rightRecord, onPairClick) {
    const li = document.createElement("li");
    li.className = "sidebar-item sidebar-item--pair";
    li.setAttribute("role", "listitem");
    li.setAttribute("tabindex", "0");
    li.dataset.annotationId = leftRecord.id;

    const sharedTitle = leftRecord.fields?.title?.trim() || rightRecord.fields?.title?.trim() || "Untitled";
    const tags = leftRecord.fields?.tags || [];

    li.innerHTML = `
        <div class="sidebar-item-header">
            <span class="sidebar-item-shape" aria-hidden="true">▭</span>
            <span class="sidebar-item-title" title="${_escapeHtml(sharedTitle)}">${_escapeHtml(sharedTitle)}</span>
            <span class="sidebar-item-badge badge-linked">Linked</span>
        </div>
        ${tags.length > 0 ? `<div class="sidebar-item-tags">${tags.map(t => `<span class="tag-chip">${_escapeHtml(t)}</span>`).join("")}</div>` : ""}
        <div class="sidebar-pair-states">
            <span class="sidebar-pair-state-label" aria-hidden="true">← ${_escapeHtml(leftRecord.state_id)}</span>
            <span class="sidebar-pair-state-sep" aria-hidden="true"> · </span>
            <span class="sidebar-pair-state-label" aria-hidden="true">→ ${_escapeHtml(rightRecord.state_id)}</span>
        </div>
    `;

    const _onClick = () => {
        highlightSidebarItem(leftRecord.id);
        if (onPairClick) onPairClick(leftRecord, rightRecord);
    };
    li.addEventListener("click", _onClick);
    li.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); _onClick(); } });

    return li;
}

function _makeSidebarItem(record, onItemClick) {
    const li = document.createElement("li");
    li.className = "sidebar-item";
    li.setAttribute("role", "listitem");
    li.dataset.annotationId = record.id;
    if (record.linked_annotation_id) li.classList.add("is-linked");

    const title = record.fields?.title?.trim() || "Untitled";
    const tags = record.fields?.tags || [];
    const isLinked = !!record.linked_annotation_id;
    const badgeClass = isLinked ? "badge-linked" : "badge-independent";
    const badgeText = isLinked ? "Linked" : "Independent";
    const shapeSymbol = record.type === "point" ? "●" : "▭";
    const modified = record.modified
        ? `Modified ${record.modified.slice(0, 16).replace("T", " ")}`
        : "";

    const linkedRef = isLinked
        ? (() => {
            const partner = getAnnotationById(record.linked_annotation_id);
            const partnerTitle = partner?.fields?.title || partner?.id || record._partnerTitle;
            const partnerStateId = partner?.state_id || record._partnerStateId || "";
            if (!partnerTitle) return "";
            return `<span class="sidebar-item-linked-ref">Linked to: ${_escapeHtml(partnerTitle)} (${_escapeHtml(partnerStateId)})</span>`;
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
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); li.click(); }
    });

    return li;
}

function _escapeHtml(str) {
    return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

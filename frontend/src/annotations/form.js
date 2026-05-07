// frontend/src/annotations/form.js
// Annotation placement and edit form panel.
// Reads annotation_fields from project.json to render fields dynamically (D-08).
// Vocabulary stored in project.json vocabulary array (D-09, D-10).

import { getProjectJson, putProjectJson, postAnnotation, putAnnotation, deleteAnnotation } from "../api/client.js";
import { addAnnotation, updateAnnotation, removeAnnotation, getAnnotationById } from "./store.js";
import { addAnnotoriousShape, removeAnnotoriousShape } from "./overlay.js";

// Callbacks wired by main.js after init
let _onSave = null;     // called with (savedRecord, previousRecord) after POST or PUT
let _onDelete = null;   // called with (deletedRecord, partnerRecord) after DELETE
let _onBreakLink = null;  // called with (survivingRecord, partnerRecord) after break-link
let _currentRecord = null;   // null = new placement, object = edit mode
let _currentSeriesId = null;
let _currentStateId = null;
let _isDirty = false;

const formEl = () => document.getElementById("annotation-form");
const headingEl = () => document.getElementById("annot-form-heading");
const bodyEl = () => document.querySelector(".annot-form-body");
const saveBtn = () => document.getElementById("annot-save-btn");
const cancelBtn = () => document.querySelector(".annot-cancel-btn");
const deleteBtn = () => document.querySelector(".annot-delete-btn");
const confirmRow = () => document.querySelector(".annot-confirm-row");

export function initForm(seriesId, stateId, { onSave, onDelete, onBreakLink } = {}) {
    _currentSeriesId = seriesId;
    _currentStateId = stateId;
    _onSave = onSave;
    _onDelete = onDelete;
    _onBreakLink = onBreakLink || null;

    // Wire footer buttons once (idempotent — check for already-wired flag)
    const form = formEl();
    if (form && !form.dataset.wired) {
        form.dataset.wired = "1";
        saveBtn()?.addEventListener("click", _handleSave);
        cancelBtn()?.addEventListener("click", closeForm);
        deleteBtn()?.addEventListener("click", _handleDeleteRequest);
        document.querySelector(".annot-confirm-delete")?.addEventListener("click", _handleDeleteConfirm);
        document.querySelector(".annot-cancel-delete")?.addEventListener("click", _cancelDelete);
        document.querySelector(".annot-form-close")?.addEventListener("click", closeForm);
    }
}

export function updateFormContext(seriesId, stateId) {
    _currentSeriesId = seriesId;
    _currentStateId = stateId;
}

// Open the form in placement mode (new annotation with pre-filled coords + type).
// partialRecord: { type, coords, state_id, series_id }
export async function openFormForNew(partialRecord) {
    _currentRecord = null;
    _isDirty = false;
    headingEl().textContent = "New Annotation";
    deleteBtn().style.display = "none";
    cancelBtn().style.display = "";
    _hideConfirm();
    await _renderFields(null);  // empty fields
    saveBtn().disabled = true;
    // Store partial record for _handleSave to use
    formEl().dataset.pending = JSON.stringify(partialRecord);
    _openPanel();
}

// Open the form in edit mode for an existing annotation.
export async function openForm(record) {
    _currentRecord = record;
    _isDirty = false;
    headingEl().textContent = "Edit Annotation";
    deleteBtn().style.display = "";
    cancelBtn().style.display = "none";
    _hideConfirm();
    await _renderFields(record.fields || {});
    _renderLinkedNotice(record);
    saveBtn().disabled = true;  // enabled on first change
    formEl().dataset.pending = "";
    _openPanel();
}

export function closeForm() {
    const form = formEl();
    form.classList.remove("is-open");
    form.style.display = "none";
    _currentRecord = null;
    _isDirty = false;
    _hideConfirm();
}

function _openPanel() {
    const form = formEl();
    form.style.display = "flex";
    // Trigger slide-in (transition from translateX(100%) to 0)
    requestAnimationFrame(() => form.classList.add("is-open"));
}

async function _renderFields(values) {
    const body = bodyEl();
    // Abort any previous dropdown click listener before clearing body (WR-01)
    if (window._formDropdownAbort) window._formDropdownAbort.abort();
    window._formDropdownAbort = new AbortController();
    body.innerHTML = "";

    let projectJson = {};
    try { projectJson = await getProjectJson(); } catch (_) {}

    // Ensure annotation_fields exist (D-10 defaults)
    const fields = projectJson.annotation_fields || [
        { key: "title", label: "Title", type: "text" },
        { key: "note",  label: "Note",  type: "text" },
        { key: "tags",  label: "Change type", type: "tags" },
    ];

    for (const fieldDef of fields) {
        const wrapper = document.createElement("div");
        wrapper.className = "annot-field-wrapper";

        const label = document.createElement("label");
        label.className = "annot-field-label";
        label.textContent = fieldDef.label;
        wrapper.appendChild(label);

        if (fieldDef.type === "text") {
            const inputTag = fieldDef.key === "note" ? "textarea" : "input";
            const input = document.createElement(inputTag);
            input.className = fieldDef.key === "note" ? "annot-field-textarea" : "annot-field-input";
            if (fieldDef.key !== "note") input.type = "text";
            input.dataset.fieldKey = fieldDef.key;
            input.value = values?.[fieldDef.key] || "";
            if (!values && fieldDef.key === "title") {
                input.placeholder = "Auto-assigned on save (e.g. IA001)";
            }
            input.addEventListener("input", _onFieldChange);
            wrapper.appendChild(input);
        } else if (fieldDef.type === "tags") {
            const vocabulary = projectJson.vocabulary || ["burnishing", "reworking", "degradation"];
            const currentTags = values?.tags || [];
            wrapper.appendChild(_buildTagInput(fieldDef.key, currentTags, vocabulary, projectJson));
            // Add "Manage vocabulary" link
            const manageLink = document.createElement("button");
            manageLink.className = "tag-manage-link";
            manageLink.textContent = "Manage vocabulary";
            manageLink.addEventListener("click", () => _openVocabEditor(projectJson));
            wrapper.appendChild(manageLink);
        }

        body.appendChild(wrapper);
    }
}

function _buildTagInput(fieldKey, currentTags, vocabulary, projectJson) {
    const area = document.createElement("div");
    area.className = "tag-input-area";
    area.dataset.fieldKey = fieldKey;

    // Render existing tags as removable chips
    for (const tag of currentTags) {
        area.appendChild(_makeTagChip(tag, area));
    }

    const textInput = document.createElement("input");
    textInput.type = "text";
    textInput.placeholder = "Add tag…";
    area.appendChild(textInput);

    const dropdown = document.createElement("ul");
    dropdown.className = "tag-autocomplete";
    dropdown.style.display = "none";
    dropdown.setAttribute("role", "listbox");
    area.appendChild(dropdown);

    textInput.addEventListener("input", () => {
        const q = textInput.value.trim().toLowerCase();
        _renderAutocomplete(dropdown, vocabulary, q, area, textInput, projectJson);
    });

    textInput.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && textInput.value.trim()) {
            e.preventDefault();
            const tag = textInput.value.trim();
            _addTagChip(tag, area, textInput, projectJson);
        }
        if (e.key === "Escape") {
            dropdown.style.display = "none";
        }
    });

    // Close dropdown on outside click — use AbortController signal to remove listener on next render (WR-01)
    document.addEventListener("click", (e) => {
        if (!area.contains(e.target)) dropdown.style.display = "none";
    }, { capture: true, signal: window._formDropdownAbort?.signal });

    return area;
}

function _renderAutocomplete(dropdown, vocabulary, query, area, textInput, projectJson) {
    const existing = _getTagsFromArea(area);
    const filtered = vocabulary.filter(t =>
        t.toLowerCase().includes(query) && !existing.includes(t)
    );
    dropdown.innerHTML = "";
    if (!query || filtered.length === 0) { dropdown.style.display = "none"; return; }
    for (const term of filtered) {
        const li = document.createElement("li");
        li.setAttribute("role", "option");
        li.textContent = term;
        li.addEventListener("click", () => {
            _addTagChip(term, area, textInput, projectJson);
            dropdown.style.display = "none";
        });
        dropdown.appendChild(li);
    }
    dropdown.style.display = "block";
}

function _addTagChip(tag, area, textInput, projectJson) {
    const existing = _getTagsFromArea(area);
    if (existing.includes(tag)) return;
    area.insertBefore(_makeTagChip(tag, area), textInput);
    textInput.value = "";
    _onFieldChange();
    // Auto-save new inline tag to project.json vocabulary (D-09)
    const vocab = projectJson.vocabulary || ["burnishing", "reworking", "degradation"];
    if (!vocab.includes(tag)) {
        vocab.push(tag);
        projectJson.vocabulary = vocab;
        putProjectJson(projectJson).catch(err => console.error("[form] vocab save failed:", err));
    }
}

function _makeTagChip(tag, area) {
    const btn = document.createElement("button");
    btn.className = "tag-chip tag-chip--removable";
    btn.dataset.tag = tag;
    btn.innerHTML = `${_escapeHtml(tag)} <span aria-hidden="true">\xd7</span>`;
    btn.addEventListener("click", (e) => {
        e.preventDefault();
        btn.remove();
        _onFieldChange();
    });
    return btn;
}

function _getTagsFromArea(area) {
    return Array.from(area.querySelectorAll(".tag-chip[data-tag]")).map(el => el.dataset.tag);
}

function _getFieldValues() {
    const values = {};
    bodyEl().querySelectorAll("[data-field-key]").forEach(el => {
        const key = el.dataset.fieldKey;
        if (el.classList.contains("tag-input-area")) {
            values[key] = _getTagsFromArea(el);
        } else {
            values[key] = el.value;
        }
    });
    return values;
}

function _onFieldChange() {
    _isDirty = true;
    const values = _getFieldValues();
    const hasContent = Object.values(values).some(v =>
        Array.isArray(v) ? v.length > 0 : v.trim() !== ""
    );
    saveBtn().disabled = !hasContent;
}

async function _handleSave() {
    saveBtn().disabled = true;
    const fields = _getFieldValues();
    const errorEl = bodyEl().querySelector(".annot-save-error");
    if (errorEl) errorEl.remove();

    try {
        if (_currentRecord) {
            // Edit mode — PUT
            // Use freshest record from store: preserves coords if user dragged/resized after opening form (Gap 15).
            const freshRecord = getAnnotationById(_currentRecord.id) || _currentRecord;
            const previousRecord = freshRecord;
            const updated = { ...freshRecord, fields };
            const saved = await putAnnotation(_currentSeriesId, _currentRecord.id, updated);
            updateAnnotation(saved);
            removeAnnotoriousShape(saved.id);  // remove stale shape before re-adding (Annotorious rejects duplicate IDs)
            addAnnotoriousShape(saved);
            if (_onSave) _onSave(saved, previousRecord);  // second arg = previousRecord for EditAnnotation undo
            // Linked metadata sync: if this annotation is part of a linked pair,
            // propagate the same fields to the partner annotation (UAT gap).
            // Partner's coords, state_id, type, series_id, linked_annotation_id are preserved.
            if (saved.linked_annotation_id) {
                const partner = getAnnotationById(saved.linked_annotation_id);
                if (partner) {
                    const partnerUpdated = { ...partner, fields };
                    putAnnotation(partner.series_id, partner.id, partnerUpdated)
                        .then(updatedPartner => updateAnnotation(updatedPartner))
                        .catch(err => console.error("[form] linked sync failed:", err));
                }
            }
            closeForm();
        } else {
            // Placement mode — POST
            const pending = JSON.parse(formEl().dataset.pending || "{}");
            const record = {
                type: pending.type,
                state_id: pending.state_id || _currentStateId,
                series_id: pending.series_id || _currentSeriesId,
                coords: pending.coords,
                linked_annotation_id: pending.linked_annotation_id || null,
                fields,
            };
            // Ensure project.json has defaults (D-10)
            await _ensureProjectJsonDefaults();
            const saved = await postAnnotation(_currentSeriesId, record);
            addAnnotation(saved);
            addAnnotoriousShape(saved);
            if (_onSave) _onSave(saved, null);  // null = new placement (not an edit)
            closeForm();
        }
    } catch (err) {
        console.error("[form] save failed:", err);
        const errMsg = document.createElement("p");
        errMsg.className = "annot-save-error";
        errMsg.textContent = "Save failed. Try again.";
        bodyEl().appendChild(errMsg);
        saveBtn().disabled = false;
    }
}

async function _ensureProjectJsonDefaults() {
    try {
        const pj = await getProjectJson();
        let changed = false;
        if (!pj.vocabulary) {
            pj.vocabulary = ["burnishing", "reworking", "degradation"];
            changed = true;
        }
        if (!pj.annotation_fields) {
            pj.annotation_fields = [
                { key: "title", label: "Title", type: "text" },
                { key: "note",  label: "Note",  type: "text" },
                { key: "tags",  label: "Change type", type: "tags" },
            ];
            changed = true;
        }
        if (changed) await putProjectJson(pj);
    } catch (_) {}
}

function _renderLinkedNotice(record) {
    // Remove any existing notice
    bodyEl().querySelector(".annot-form-linked-notice")?.remove();
    if (!record.linked_annotation_id) return;

    const notice = document.createElement("div");
    notice.className = "annot-form-linked-notice";
    const partner = getAnnotationById(record.linked_annotation_id);
    const partnerLabel = partner
        ? `${_escapeHtml(partner.fields?.title || partner.id)} (${_escapeHtml(partner.state_id)})`
        : _escapeHtml(record.linked_annotation_id);
    notice.innerHTML = `
        <span class="annot-form-linked-text">Linked to: ${partnerLabel}</span>
        <button class="annot-form-break-link">Break link</button>
    `;
    notice.querySelector(".annot-form-break-link").addEventListener("click", () => {
        _showBreakLinkConfirm(record);
    });
    bodyEl().prepend(notice);
}

function _showBreakLinkConfirm(record) {
    const row = confirmRow();
    if (!row) return;
    row.querySelector(".annot-confirm-text").textContent =
        "Break link? The annotation on the other state will be deleted.";
    row.querySelector(".annot-confirm-delete").textContent = "Yes, break link";
    row.style.display = "flex";
    row.dataset.action = "breaklink";
    row.dataset.recordId = record.id;
    row.dataset.linkedId = record.linked_annotation_id;
}

function _handleDeleteRequest() {
    const row = confirmRow();
    if (!row) return;
    row.querySelector(".annot-confirm-text").textContent = "Delete this annotation?";
    row.querySelector(".annot-confirm-delete").textContent = "Yes, delete";
    row.style.display = "flex";
    row.dataset.action = "delete";
}

async function _handleDeleteConfirm() {
    const row = confirmRow();
    const action = row.dataset.action;

    if (action === "delete" && _currentRecord) {
        try {
            let partnerRecord = null;
            if (_currentRecord.linked_annotation_id) {
                // Capture partner BEFORE deletion for undo (partner will no longer exist after delete)
                partnerRecord = getAnnotationById(_currentRecord.linked_annotation_id);
                await deleteAnnotation(_currentRecord.series_id, _currentRecord.linked_annotation_id).catch(() => {});
                try { removeAnnotoriousShape(_currentRecord.linked_annotation_id); } catch (_) {}
                removeAnnotation(_currentRecord.linked_annotation_id);
            }
            await deleteAnnotation(_currentRecord.series_id, _currentRecord.id);
            removeAnnotoriousShape(_currentRecord.id);
            removeAnnotation(_currentRecord.id);
            if (_onDelete) _onDelete(_currentRecord, partnerRecord);  // pass full record for undo
            closeForm();
        } catch (err) {
            console.error("[form] delete failed:", err);
        }
    } else if (action === "breaklink") {
        // PUT surviving annotation (null link) + DELETE partner (D-20)
        const recordId = row.dataset.recordId;
        const linkedId = row.dataset.linkedId;
        try {
            // Capture BOTH records BEFORE any mutations (needed for BreakLink undo command)
            const survivingBefore = getAnnotationById(recordId);
            const partnerBefore = getAnnotationById(linkedId);

            if (survivingBefore) {
                const updated = { ...survivingBefore, linked_annotation_id: null };
                const saved = await putAnnotation(_currentSeriesId, recordId, updated);
                updateAnnotation(saved);
                addAnnotoriousShape(saved);  // refreshes style to independent (amber)
            }
            await deleteAnnotation(partnerBefore?.series_id || _currentSeriesId, linkedId).catch(() => {});
            removeAnnotoriousShape(linkedId);
            removeAnnotation(linkedId);

            // Call onBreakLink with pre-mutation records so undo can restore them correctly
            if (_onBreakLink) _onBreakLink(survivingBefore, partnerBefore);
            closeForm();
        } catch (err) {
            console.error("[form] break-link failed:", err);
        }
    }
}

function _cancelDelete() {
    _hideConfirm();
}

function _hideConfirm() {
    const row = confirmRow();
    if (row) {
        row.style.display = "none";
        row.dataset.action = "";
    }
}

async function _openVocabEditor(projectJson) {
    const vocabulary = projectJson.vocabulary || ["burnishing", "reworking", "degradation"];

    const scrim = document.createElement("div");
    scrim.className = "vocab-editor-scrim";
    scrim.setAttribute("role", "dialog");
    scrim.setAttribute("aria-modal", "true");
    scrim.setAttribute("aria-labelledby", "vocab-editor-heading");
    scrim.innerHTML = `
        <div class="vocab-editor-panel">
            <h2 id="vocab-editor-heading" class="vocab-editor-heading">Manage change-type vocabulary</h2>
            <p class="vocab-editor-instruction">These terms appear as tag options when annotating. Add or remove as needed.</p>
            <ul class="vocab-editor-list"></ul>
            <div class="vocab-editor-add-row">
                <input type="text" class="vocab-editor-input" placeholder="New term…" aria-label="New vocabulary term">
                <button class="vocab-editor-add-btn">Add</button>
            </div>
            <button class="vocab-editor-done">Done</button>
        </div>
    `;

    const listEl = scrim.querySelector(".vocab-editor-list");
    const renderList = (terms) => {
        listEl.innerHTML = "";
        for (const term of terms) {
            const li = document.createElement("li");
            li.className = "vocab-editor-item";
            li.innerHTML = `<span class="vocab-editor-term">${_escapeHtml(term)}</span>
                <button class="vocab-editor-remove" aria-label="Remove ${_escapeHtml(term)}">\xd7</button>`;
            li.querySelector(".vocab-editor-remove").addEventListener("click", async () => {
                const idx = vocabulary.indexOf(term);
                if (idx !== -1) vocabulary.splice(idx, 1);
                projectJson.vocabulary = vocabulary;
                renderList(vocabulary);
                await putProjectJson(projectJson).catch(err => console.error("[vocab] remove failed:", err));
            });
            listEl.appendChild(li);
        }
    };
    renderList(vocabulary);

    scrim.querySelector(".vocab-editor-add-btn").addEventListener("click", async () => {
        const input = scrim.querySelector(".vocab-editor-input");
        const term = input.value.trim();
        if (term && !vocabulary.includes(term)) {
            vocabulary.push(term);
            projectJson.vocabulary = vocabulary;
            renderList(vocabulary);
            input.value = "";
            await putProjectJson(projectJson).catch(err => console.error("[vocab] add failed:", err));
        }
    });

    scrim.querySelector(".vocab-editor-done").addEventListener("click", () => {
        document.body.removeChild(scrim);
    });

    document.addEventListener("keydown", function closeOnEsc(e) {
        if (e.key === "Escape") {
            if (document.body.contains(scrim)) {
                document.body.removeChild(scrim);
            }
            document.removeEventListener("keydown", closeOnEsc);
        }
    });

    document.body.appendChild(scrim);
}

function _escapeHtml(str) {
    return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

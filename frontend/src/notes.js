/**
 * notes.js — State and series notes panel module.
 *
 * Exports:
 *   initNotesPanel(opts)        — wire DOM, build tabs, load initial data
 *   confirmStateSwitch()        — guard: returns true or prompts on dirty state
 *   confirmSeriesSwitch()       — guard: returns true or prompts on dirty state/series
 *   onSeriesChange(id, fields)  — called when active series changes
 *   onStateChange(stateId)      — called when active state changes
 *
 * All DOM construction uses createElement/textContent/setAttribute.
 * innerHTML is used ONLY to clear anchor containers (no user content present).
 */

// ---------------------------------------------------------------------------
// Module-level private state
// ---------------------------------------------------------------------------

let _seriesId = null;
let _stateId = null;
let _stateMetadataFields = [];   // array of { label, key, type, options? }
let _serverNotes = null;          // last confirmed-saved { state_notes, series_notes }
let _isDirtyState = false;
let _isDirtySeries = false;

/** Module-level ref to the state-tab header element — updated by _populateStateTab. */
let _stateHeaderEl = null;

// ---------------------------------------------------------------------------
// Private helpers
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// DOM builders
// ---------------------------------------------------------------------------

/**
 * Build the State tab content into the given anchor element.
 * Clears anchor, then populates: header, structured fields, free-text textarea, save button.
 * @param {HTMLElement} anchor — the #notes-tab-state element
 */
function _buildStateTab(anchor) {
    anchor.innerHTML = "";

    // State header
    _stateHeaderEl = document.createElement("div");
    _stateHeaderEl.className = "notes-header";
    _stateHeaderEl.textContent = "State: " + (_stateId || "—");
    anchor.appendChild(_stateHeaderEl);

    // Structured metadata fields
    for (const field of _stateMetadataFields) {
        const row = document.createElement("div");
        row.className = "notes-field-row";

        const label = document.createElement("label");
        label.className = "notes-field-label";
        label.textContent = field.label;
        label.htmlFor = "notes-field-" + field.key;

        let control;
        if (field.type === "select") {
            control = document.createElement("select");
            control.className = "notes-field-select";
            control.id = "notes-field-" + field.key;

            // Prepend empty option
            const emptyOpt = document.createElement("option");
            emptyOpt.value = "";
            emptyOpt.textContent = "— select —";
            control.appendChild(emptyOpt);

            for (const opt of (field.options || [])) {
                const optEl = document.createElement("option");
                optEl.value = opt;
                optEl.textContent = opt;
                control.appendChild(optEl);
            }
        } else {
            control = document.createElement("input");
            control.type = "text";
            control.className = "notes-field-input";
            control.id = "notes-field-" + field.key;
        }

        control.addEventListener("input", () => {
            _isDirtyState = true;
            const btn = document.getElementById("notes-state-save-btn");
            if (btn) btn.disabled = false;
        });

        row.appendChild(label);
        row.appendChild(control);
        anchor.appendChild(row);
    }

    // Free-text notes textarea
    const notesRow = document.createElement("div");
    notesRow.className = "notes-field-row";

    const notesLabel = document.createElement("label");
    notesLabel.className = "notes-field-label";
    notesLabel.textContent = "Notes";
    notesLabel.htmlFor = "notes-state-textarea";

    const notesTextarea = document.createElement("textarea");
    notesTextarea.className = "notes-textarea";
    notesTextarea.id = "notes-state-textarea";
    notesTextarea.addEventListener("input", () => {
        _isDirtyState = true;
        const btn = document.getElementById("notes-state-save-btn");
        if (btn) btn.disabled = false;
    });

    notesRow.appendChild(notesLabel);
    notesRow.appendChild(notesTextarea);
    anchor.appendChild(notesRow);

    // Save button
    const saveBtn = document.createElement("button");
    saveBtn.className = "notes-save-btn";
    saveBtn.id = "notes-state-save-btn";
    saveBtn.textContent = "Save state notes";
    saveBtn.disabled = true;
    saveBtn.addEventListener("click", () => { _saveStateNotes(); });
    anchor.appendChild(saveBtn);
}

/**
 * Build the Series tab content into the given anchor element.
 * Clears anchor, then populates: series notes textarea and save button.
 * @param {HTMLElement} anchor — the #notes-tab-series element
 */
function _buildSeriesTab(anchor) {
    anchor.innerHTML = "";

    const row = document.createElement("div");
    row.className = "notes-field-row";

    const label = document.createElement("label");
    label.className = "notes-field-label";
    label.textContent = "Series notes";
    label.htmlFor = "notes-series-textarea";

    const textarea = document.createElement("textarea");
    textarea.className = "notes-textarea";
    textarea.id = "notes-series-textarea";
    textarea.addEventListener("input", () => {
        _isDirtySeries = true;
        const btn = document.getElementById("notes-series-save-btn");
        if (btn) btn.disabled = false;
    });

    row.appendChild(label);
    row.appendChild(textarea);
    anchor.appendChild(row);

    const saveBtn = document.createElement("button");
    saveBtn.className = "notes-save-btn";
    saveBtn.id = "notes-series-save-btn";
    saveBtn.textContent = "Save series notes";
    saveBtn.disabled = true;
    saveBtn.addEventListener("click", () => { _saveSeriesNotes(); });
    anchor.appendChild(saveBtn);
}

// ---------------------------------------------------------------------------
// Data population
// ---------------------------------------------------------------------------

/**
 * Populate the state tab fields from the cached _serverNotes for the given stateId.
 * Resets dirty flag and disables save button.
 * @param {string} stateId
 */
function _populateStateTab(stateId) {
    if (_stateHeaderEl) {
        _stateHeaderEl.textContent = "State: " + (stateId || "—");
    }

    const entry = (_serverNotes?.state_notes?.[stateId]) || { fields: {}, notes: "" };

    for (const field of _stateMetadataFields) {
        const el = document.getElementById("notes-field-" + field.key);
        if (el) el.value = entry.fields?.[field.key] || "";
    }

    const notesEl = document.getElementById("notes-state-textarea");
    if (notesEl) notesEl.value = entry.notes || "";

    const btn = document.getElementById("notes-state-save-btn");
    if (btn) btn.disabled = true;

    _isDirtyState = false;
}

/**
 * Populate the series tab textarea from cached _serverNotes.
 * Resets dirty flag and disables save button.
 */
function _populateSeriesTab() {
    const el = document.getElementById("notes-series-textarea");
    if (el) el.value = (_serverNotes?.series_notes) || "";

    const btn = document.getElementById("notes-series-save-btn");
    if (btn) btn.disabled = true;

    _isDirtySeries = false;
}

// ---------------------------------------------------------------------------
// Network operations
// ---------------------------------------------------------------------------

/**
 * Fetch notes for the given series from the server and populate both tabs.
 * @param {string} seriesId
 */
async function _loadNotes(seriesId) {
    try {
        const response = await fetch(`/api/series/${encodeURIComponent(seriesId)}/notes`);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        _serverNotes = await response.json();
        _populateStateTab(_stateId);
        _populateSeriesTab();
    } catch (err) {
        console.error("[notes] Failed to load notes:", err);
    }
}

/**
 * Collect current state tab field values and PUT to server.
 * Updates _serverNotes on success and flashes the save button.
 */
async function _saveStateNotes() {
    if (!_stateId || !_seriesId) return;
    const fieldsObj = {};
    for (const field of _stateMetadataFields) {
        const el = document.getElementById("notes-field-" + field.key);
        if (el) fieldsObj[field.key] = el.value;
    }

    const notesEl = document.getElementById("notes-state-textarea");
    const textareaValue = notesEl ? notesEl.value : "";

    const updatedStateNotes = {
        ...(_serverNotes?.state_notes || {}),
        [_stateId]: { fields: fieldsObj, notes: textareaValue }
    };

    try {
        const response = await fetch(`/api/series/${encodeURIComponent(_seriesId)}/notes`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                state_notes: updatedStateNotes,
                series_notes: _serverNotes?.series_notes || ""
            })
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        // Update local cache only after confirmed success
        if (!_serverNotes) _serverNotes = { state_notes: {}, series_notes: "" };
        _serverNotes.state_notes = updatedStateNotes;

        _isDirtyState = false;

        const btn = document.getElementById("notes-state-save-btn");
        if (btn) {
            btn.disabled = true;
            btn.textContent = "Saved ✓";
            setTimeout(() => {
                btn.textContent = "Save state notes";
                btn.disabled = true;
            }, 1500);
        }
    } catch (err) {
        console.error("[notes] Save state notes failed:", err);
    }
}

/**
 * Collect current series tab textarea value and PUT to server.
 * Updates _serverNotes on success and flashes the save button.
 */
async function _saveSeriesNotes() {
    if (!_seriesId) return;
    const el = document.getElementById("notes-series-textarea");
    const textareaValue = el ? el.value : "";

    try {
        const response = await fetch(`/api/series/${encodeURIComponent(_seriesId)}/notes`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                state_notes: _serverNotes?.state_notes || {},
                series_notes: textareaValue
            })
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        // Update local cache only after confirmed success
        if (!_serverNotes) _serverNotes = { state_notes: {}, series_notes: "" };
        _serverNotes.series_notes = textareaValue;

        _isDirtySeries = false;

        const btn = document.getElementById("notes-series-save-btn");
        if (btn) {
            btn.disabled = true;
            btn.textContent = "Saved ✓";
            setTimeout(() => {
                btn.textContent = "Save series notes";
                btn.disabled = true;
            }, 1500);
        }
    } catch (err) {
        console.error("[notes] Save series notes failed:", err);
    }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Initialise the Notes panel: wire open/close, build tabs, load initial data.
 *
 * @param {object} opts
 * @param {function} opts.getProjectJson  — returns project config object (reserved)
 * @param {function} opts.getSeriesId     — returns current series ID (reserved)
 * @param {function} opts.getStateId      — returns current state ID (reserved)
 */
export function initNotesPanel(opts) {
    const btn   = document.getElementById("notes-btn");
    const panel = document.getElementById("notes-panel");

    if (!btn || !panel) {
        console.warn("[notes] DOM nodes #notes-btn / #notes-panel not found — panel wiring skipped.");
        return;
    }

    // Build tab strip
    const tabStrip = document.createElement("div");
    tabStrip.className = "notes-tabs";

    const stateTabBtn = document.createElement("button");
    stateTabBtn.className = "notes-tab-btn is-active";
    stateTabBtn.dataset.tab = "state";
    stateTabBtn.textContent = "State";

    const seriesTabBtn = document.createElement("button");
    seriesTabBtn.className = "notes-tab-btn";
    seriesTabBtn.dataset.tab = "series";
    seriesTabBtn.textContent = "Series";

    tabStrip.appendChild(stateTabBtn);
    tabStrip.appendChild(seriesTabBtn);
    panel.appendChild(tabStrip);

    // Build tab content panels
    const stateContent = document.createElement("div");
    stateContent.className = "notes-tab-content";
    stateContent.id = "notes-tab-state";
    panel.appendChild(stateContent);

    const seriesContent = document.createElement("div");
    seriesContent.className = "notes-tab-content";
    seriesContent.id = "notes-tab-series";
    seriesContent.setAttribute("hidden", "");
    panel.appendChild(seriesContent);

    // Populate tab content
    _buildStateTab(stateContent);
    _buildSeriesTab(seriesContent);

    // Wire tab button clicks
    const tabBtns = [stateTabBtn, seriesTabBtn];
    const tabContents = [stateContent, seriesContent];

    stateTabBtn.addEventListener("click", () => {
        stateTabBtn.classList.add("is-active");
        seriesTabBtn.classList.remove("is-active");
        stateContent.removeAttribute("hidden");
        seriesContent.setAttribute("hidden", "");
    });

    seriesTabBtn.addEventListener("click", () => {
        seriesTabBtn.classList.add("is-active");
        stateTabBtn.classList.remove("is-active");
        seriesContent.removeAttribute("hidden");
        stateContent.setAttribute("hidden", "");
    });

    // Open / close logic — EXACTLY per vis-settings pattern (lines 295-325 vis-settings.js)
    btn.addEventListener("click", () => {
        const isOpen = panel.classList.contains("is-open");
        panel.classList.toggle("is-open", !isOpen);
        btn.setAttribute("aria-expanded", String(!isOpen));
        if (!isOpen) panel.removeAttribute("hidden");
    });

    document.addEventListener("click", (e) => {
        if (!panel.classList.contains("is-open")) return;
        if (_isDirtyState || _isDirtySeries) return;
        if (!btn.contains(e.target) && !panel.contains(e.target)) {
            panel.classList.remove("is-open");
            btn.setAttribute("aria-expanded", "false");
        }
    });

    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && panel.classList.contains("is-open")) {
            if (_isDirtyState || _isDirtySeries) return;
            panel.classList.remove("is-open");
            btn.setAttribute("aria-expanded", "false");
            btn.focus();
        }
    });

    // If series is already set (edge case: init called after series loaded)
    if (_seriesId) {
        _loadNotes(_seriesId);
    }
}

/**
 * Guard function for state switching.
 * Returns true immediately when no dirty state notes are present.
 * Shows window.confirm when the researcher has unsaved state tab edits.
 * @returns {boolean}
 */
export function confirmStateSwitch() {
    if (!_isDirtyState) return true;
    return window.confirm("You have unsaved state notes. Discard changes and switch state?");
}

/**
 * Guard function for series switching.
 * Returns true immediately when no dirty notes are present.
 * Shows window.confirm when the researcher has unsaved state or series tab edits.
 * @returns {boolean}
 */
export function confirmSeriesSwitch() {
    if (!_isDirtyState && !_isDirtySeries) return true;
    return window.confirm("You have unsaved notes. Discard changes and switch series?");
}

/**
 * Called by main.js when the active series changes.
 * Rebuilds the state tab with the new field schema and reloads notes from server.
 * @param {string} seriesId
 * @param {Array<{label: string, key: string, type: string, options?: string[]}>} stateMetadataFields
 */
export function onSeriesChange(seriesId, stateMetadataFields) {
    _seriesId = seriesId;
    _stateMetadataFields = stateMetadataFields || [];

    // Rebuild state tab with potentially new field schema
    const stateAnchor = document.getElementById("notes-tab-state");
    if (stateAnchor) _buildStateTab(stateAnchor);

    // Reset dirty flags — new series context
    _isDirtyState = false;
    _isDirtySeries = false;

    // Load notes from server (fire-and-forget — async, caller does not await)
    _loadNotes(seriesId);
}

/**
 * Called by main.js when the active state changes within the current series.
 * Populates the state tab from cached server data without a network round-trip.
 * @param {string} stateId
 */
export function onStateChange(stateId) {
    _stateId = stateId;

    // If notes not yet loaded, _loadNotes will populate when it arrives
    if (_serverNotes === null) return;

    _populateStateTab(stateId);
    _isDirtyState = false;
}

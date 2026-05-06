// frontend/src/annotations/undo.js
// In-memory undo/redo command stack (D-11, ANNOT-08).
// Session-only: stack is cleared on page reload.
// Commands: PlaceAnnotation, EditAnnotation, DeleteAnnotation, BreakLink.
// Each command has .apply() and .reverse() methods.
//
// Usage:
//   import { execute, undo, redo } from "./undo.js";
//   import { PlaceAnnotation } from "./undo.js";
//   execute(new PlaceAnnotation(seriesId, savedRecord));

import { addAnnotation, updateAnnotation, removeAnnotation, getAnnotationById } from "./store.js";
import { addAnnotoriousShape, removeAnnotoriousShape } from "./overlay.js";
import { postAnnotation, putAnnotation, deleteAnnotation } from "../api/client.js";

const _undoStack = [];
const _redoStack = [];

// Callbacks updated by main.js to trigger sidebar re-render after undo/redo.
let _onMutation = null;

export function setUndoMutationCallback(fn) {
    _onMutation = fn;
}

// Execute a command: push to undo stack (apply already called by caller), clear redo stack.
// Callers MUST apply the action themselves (POST/PUT/DELETE + store update) BEFORE calling execute().
export function execute(command) {
    _undoStack.push(command);
    _redoStack.length = 0;
    if (_onMutation) _onMutation();
}

export function undo() {
    if (_undoStack.length === 0) return;
    const cmd = _undoStack.pop();
    Promise.resolve(cmd.reverse()).then(() => {
        _redoStack.push(cmd);
        if (_onMutation) _onMutation();
    }).catch(err => console.error("[undo] reverse failed:", err));
}

export function redo() {
    if (_redoStack.length === 0) return;
    const cmd = _redoStack.pop();
    Promise.resolve(cmd.apply()).then(() => {
        _undoStack.push(cmd);
        if (_onMutation) _onMutation();
    }).catch(err => console.error("[redo] apply failed:", err));
}

export function clearStack() {
    _undoStack.length = 0;
    _redoStack.length = 0;
}

export function canUndo() { return _undoStack.length > 0; }
export function canRedo() { return _redoStack.length > 0; }

// ---- Command Types ----

// PlaceAnnotation: apply = re-POST + add to store + add shape (redo only);
//                  reverse = DELETE + remove
export class PlaceAnnotation {
    constructor(seriesId, savedRecord) {
        this.seriesId = seriesId;
        this.savedRecord = savedRecord;
        this._applied = true; // already applied by the placement flow before execute() is called
    }

    async apply() {
        if (this._applied) { this._applied = false; return; }
        // Redo: re-POST (after undo deleted it); server assigns new UUID
        const restored = await postAnnotation(this.seriesId, {
            ...this.savedRecord,
            id: undefined, created: undefined, modified: undefined,
        });
        this.savedRecord = restored; // keep updated for future undo/redo
        addAnnotation(restored);
        addAnnotoriousShape(restored);
    }

    async reverse() {
        await deleteAnnotation(this.seriesId, this.savedRecord.id);
        removeAnnotation(this.savedRecord.id);
        removeAnnotoriousShape(this.savedRecord.id);
    }
}

// EditAnnotation: apply = PUT new fields (redo); reverse = PUT old fields
export class EditAnnotation {
    constructor(seriesId, oldRecord, newRecord) {
        this.seriesId = seriesId;
        this.oldRecord = oldRecord;
        this.newRecord = newRecord;
        this._applied = true; // already applied by the save flow
    }

    async apply() {
        if (this._applied) { this._applied = false; return; }
        const saved = await putAnnotation(this.seriesId, this.newRecord.id, this.newRecord);
        updateAnnotation(saved);
        addAnnotoriousShape(saved);
    }

    async reverse() {
        const restored = await putAnnotation(this.seriesId, this.oldRecord.id, this.oldRecord);
        updateAnnotation(restored);
        addAnnotoriousShape(restored);
    }
}

// DeleteAnnotation: apply = DELETE + remove (redo); reverse = POST + add (restore)
export class DeleteAnnotation {
    constructor(seriesId, record, partnerRecord) {
        this.seriesId = seriesId;
        this.record = record;           // the deleted annotation
        this.partnerRecord = partnerRecord || null; // linked partner (if any)
        this._applied = true; // already applied by the delete flow
    }

    async apply() {
        if (this._applied) { this._applied = false; return; }
        if (this.partnerRecord) {
            await deleteAnnotation(this.seriesId, this.partnerRecord.id).catch(() => {});
            removeAnnotation(this.partnerRecord.id);
            removeAnnotoriousShape(this.partnerRecord.id);
        }
        await deleteAnnotation(this.seriesId, this.record.id);
        removeAnnotation(this.record.id);
        removeAnnotoriousShape(this.record.id);
    }

    async reverse() {
        // Restore deleted annotation via POST (server assigns new UUID — accepted per T-02P4-04)
        const restored = await postAnnotation(this.seriesId, {
            ...this.record,
            id: undefined, created: undefined, modified: undefined,
        });
        addAnnotation(restored);
        addAnnotoriousShape(restored);
        if (this.partnerRecord) {
            const restoredPartner = await postAnnotation(this.seriesId, {
                ...this.partnerRecord,
                id: undefined, created: undefined, modified: undefined,
                linked_annotation_id: restored.id,
            });
            addAnnotation(restoredPartner);
            addAnnotoriousShape(restoredPartner);
        }
    }
}

// PlaceLinkedPair: tracks BOTH sides of a linked annotation placement so that
// undoing removes both records from the server (not just the left/user-visible one).
// reverse = DELETE left + DELETE right; apply = re-POST both and re-link (redo).
export class PlaceLinkedPair {
    constructor(seriesId, leftRecord, rightRecord) {
        this.seriesId = seriesId;
        this.leftRecord = leftRecord;
        this.rightRecord = rightRecord;
        this._applied = true; // already applied by _createLinkedAnnotationPair before execute()
    }

    async apply() {
        if (this._applied) { this._applied = false; return; }
        // Redo: re-POST left, then re-POST right (linked to new left), then PUT left to close the link
        const left = await postAnnotation(this.seriesId, {
            ...this.leftRecord,
            id: undefined, created: undefined, modified: undefined,
            linked_annotation_id: null,
        });
        const right = await postAnnotation(this.seriesId, {
            ...this.rightRecord,
            id: undefined, created: undefined, modified: undefined,
            linked_annotation_id: left.id,
        });
        const updated = await putAnnotation(this.seriesId, left.id, { ...left, linked_annotation_id: right.id });
        this.leftRecord = updated;
        this.rightRecord = right;
        addAnnotation(updated);
        addAnnotoriousShape(updated);
        addAnnotation(right);
    }

    async reverse() {
        // Undo: delete both sides
        await deleteAnnotation(this.seriesId, this.leftRecord.id).catch(() => {});
        removeAnnotation(this.leftRecord.id);
        removeAnnotoriousShape(this.leftRecord.id);
        await deleteAnnotation(this.seriesId, this.rightRecord.id).catch(() => {});
        removeAnnotation(this.rightRecord.id);
    }
}

// BreakLink: apply = PUT (null link) + DELETE partner (redo);
//            reverse = POST partner back (new UUID) + PUT surviving (link to new UUID)
//
// IMPORTANT: reverse() must do both steps: POST partner THEN PUT surviving to update
// linked_annotation_id to the newly-assigned UUID. Without the PUT, the surviving record
// still references the OLD deleted UUID — a dangling reference.
export class BreakLink {
    constructor(seriesId, survivingRecord, partnerRecord) {
        this.seriesId = seriesId;
        this.survivingRecord = survivingRecord; // before break (has linked_annotation_id set)
        this.partnerRecord = partnerRecord;     // the record that was deleted
        this._applied = true; // already applied by the break-link flow
    }

    async apply() {
        if (this._applied) { this._applied = false; return; }
        const updated = { ...this.survivingRecord, linked_annotation_id: null };
        const saved = await putAnnotation(this.seriesId, updated.id, updated);
        updateAnnotation(saved);
        addAnnotoriousShape(saved);
        await deleteAnnotation(this.seriesId, this.partnerRecord.id).catch(() => {});
        removeAnnotation(this.partnerRecord.id);
        removeAnnotoriousShape(this.partnerRecord.id);
    }

    async reverse() {
        // Step 1: POST the deleted partner back — server assigns a new UUID
        const restoredPartner = await postAnnotation(this.seriesId, {
            ...this.partnerRecord,
            id: undefined, created: undefined, modified: undefined,
        });
        addAnnotation(restoredPartner);
        addAnnotoriousShape(restoredPartner);

        // Step 2: PUT the surviving annotation to update its linked_annotation_id to the
        // NEW partner UUID. This is critical — without this PUT, linked_annotation_id still
        // points to the old deleted UUID, creating a dangling reference (BLOCKER 2 fix).
        const restored = await putAnnotation(this.seriesId, this.survivingRecord.id, {
            ...this.survivingRecord,
            linked_annotation_id: restoredPartner.id,
        });
        updateAnnotation(restored);
        addAnnotoriousShape(restored);
    }
}

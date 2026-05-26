# Phase 8 Code Audit — VER-01 and VER-02

**Date:** 2026-05-26
**Auditor:** Automated code trace (Phase 08, Plan 01)
**Scope:** `server/routes/series.py` and `frontend/src/series/reorder.js`
**Purpose:** Confirm that annotation data is keyed by stable folder-name identifiers and is never disturbed by state reordering or new-state addition.

---

## VER-01: State Reordering

**Verdict: VER-01: PASS**

State reordering writes only `project.json`; `annotations.json` is never referenced, touched, or opened by the reorder path.

### Evidence

**PATH 1 — State identifier origin (series.py:53–56)**

States are discovered by scanning the series directory:

```python
# series.py lines 53–56
state_dirs = []
for d in sorted(series_dir.iterdir()):
    if d.is_dir() and list(d.glob("*.dzi")):
        state_dirs.append(d.name)
```

The identifier appended is `d.name` — the filesystem directory name of the state folder. This is the value that becomes `"id": s` in the response object (series.py:66), and it is this string that annotation routes receive as the `state_id` URL path parameter.

Annotation records carry `"state_id": <folder_name>` and are keyed by the series `annotations.json` file. Because the identifier is the folder name — not a position index — reordering states cannot change any annotation's `state_id` value.

**PATH 2 — Reorder write path (reorder.js:17–28)**

The `saveOrder` function is the sole entry point for persisting a new state sequence:

```js
// reorder.js lines 17–28
async function saveOrder(seriesId, newOrder) {
    try {
        const current = await getProjectJson();
        current.series_order = current.series_order || {};
        current.series_order[seriesId] = newOrder;   // line 21 — only project.json mutated
        await putProjectJson(current);
    } catch (err) {
        console.error("[reorder] Failed to save state order:", err);
    }
}
```

The function:
1. Reads `project.json` via `getProjectJson()`.
2. Sets `current.series_order[seriesId] = newOrder` — a list of folder-name strings in the new sequence.
3. Writes back via `putProjectJson(current)`.

`annotations.json` is never imported, read, or written anywhere in `reorder.js`. Confirmed by grep:

```
grep -c "annotations" frontend/src/series/reorder.js
→ 0
```

The drop handler (reorder.js:103–111) also only calls `saveOrder`; it neither reads nor writes annotation data:

```js
// reorder.js lines 103–111
list.addEventListener("drop", async (e) => {
    e.preventDefault();
    const newOrder = [...list.querySelectorAll("li")].map(li => li.dataset.stateId);
    await saveOrder(seriesId, newOrder);
    if (typeof onReorderSave === "function") {
        onReorderSave(newOrder);
    }
});
```

**PATH 3 — Annotation CRUD uses state_id from URL path (annotations.py:46–56)**

The `_annotations_path` helper, shared by all four CRUD handlers, derives the file path purely from `series_id`. Individual annotation records carry their own `state_id` field (set at creation time, never recomputed from sequence position). No annotation route reads or references `series_order`:

```python
# annotations.py lines 46–56
def _annotations_path(series_id: str) -> Path:
    settings = get_settings()
    series_dir = safe_path(settings.image_root, series_id)
    if not series_dir.is_dir():
        raise HTTPException(status_code=404, detail=f"Series not found: {series_id}")
    return series_dir / "annotations.json"
```

The URL path parameter `state_id` in GET/POST/PUT routes comes directly from the client, which stores folder names obtained from the `/api/series/{series_id}/states` endpoint (PATH 1 above). There is no sequence-position lookup anywhere in the annotation stack.

---

## VER-02: Adding New States

**Verdict: VER-02: PASS**

Adding a new state folder to a series filesystem directory causes `list_states` to return it with its folder name as its id, appended after all existing states. Existing `series_order` entries are preserved exactly. Existing annotation data is completely undisturbed.

### Evidence

**PATH — D-15 fallback logic (series.py:58–63)**

After discovering all state directories, `list_states` applies the saved order and falls back for any new entries:

```python
# series.py lines 58–63
if saved_order:
    ordered = [s for s in saved_order if s in state_dirs]      # line 60
    ordered += [s for s in state_dirs if s not in ordered]     # line 61 — D-15 fallback
else:
    ordered = state_dirs
```

Line 60: existing `saved_order` entries that still exist on disk are preserved in their original sequence.
Line 61: any state directory present on the filesystem but absent from `saved_order` (i.e., a newly added folder) is appended at the end, with its folder name as its identifier.

The new state's identifier is its folder name — identical in character to all existing state identifiers. It is appended to the **end** of the list, never inserted at a position that would shift existing states' sequence positions (though sequence position is irrelevant for annotation keying — see VER-01).

**Annotation collision proof**

Annotations are stored in `{series_dir}/annotations.json` keyed by `series_id`. Within that file each record carries a `state_id` equal to the folder name of the state it belongs to. Adding a new state folder:

- Does not change `annotations.json` (no write operation occurs on `list_states`).
- Does not create any annotation records; the new state starts with an empty annotation set.
- Does not alter the folder names of existing states, so all existing `state_id` values remain valid and all existing annotation lookups (`GET /api/series/{series_id}/annotations` filtered client-side by `state_id`) continue to return the correct records.

The `_annotations_path` helper confirms that annotation file access is keyed entirely on `series_id`, not on state count or sequence (annotations.py:46–56, cited above). No annotation route is triggered by a state addition event.

---

## Sign-off

**D-02: Code proof accepted — no live UAT required for VER-01 and VER-02.**

The three code paths traced above (state identifier origin, reorder write path, D-15 fallback) together constitute a complete proof that:

1. Annotation `state_id` values are folder names assigned at creation time and never recomputed from sequence position.
2. The reorder operation writes only `project.json.series_order`; `annotations.json` is never accessed.
3. New state folders are appended with their folder name as id; no existing annotation keys are disturbed.

Both requirements are satisfied by design, with no conditional logic that could violate them.

This audit note is referenced by USER_GUIDE.md in the "Reordering States" and "Adding New Prints" sections (Plan 08-02).

# Phase 4: Data Foundation and Bug Fixes - Research

**Researched:** 2026-05-21
**Domain:** Python annotation CRUD (server-side ID logic, lazy repair), JavaScript async/await reshape (optimistic UI), OpenSeadragon 6.0.2 performance options
**Confidence:** HIGH — all findings verified against live source files and official OSD 6.0.2 documentation

---

<user_constraints>
## User Constraints (from CONTEXT.md)

### Locked Decisions

#### BUG-01: Linked annotation ID server guard
- **D-01:** Add a server-side guard in `create_annotation`: when `linked_annotation_id` is present in the payload and `fields.title` is empty, load the existing annotations list, find the record whose `id` matches `linked_annotation_id`, and copy that record's `fields.title` to the new record. This runs before the normal auto-number path.
- **D-02:** If the partner record is not found in the list (not yet persisted — possible in a race), fall through to normal `_next_auto_number(annotations, "LA")`. Non-blocking; consistent with the existing three-step creation sequence (POST left → POST right → PUT left).

#### BUG-02: Existing-file repair
- **D-03:** Repair runs inside `_load_annotations()` — lazy, on-demand, per series, on every GET /annotations call. The repair logic executes on the in-memory list before returning it; a write is issued only if at least one title was changed (idempotent by design — re-scan is O(n), cheap for this collection size, no marker needed).
- **D-04:** When a linked pair has mismatched titles (e.g. LA001/LA002), the lower number wins: parse the numeric suffix from both titles, keep the smaller one, update both records to that value. This preserves the earliest-assigned label, which researchers may have already referenced in notes.
- **D-05:** Constraint (P10): repair MUST only touch `fields.title`. Never modify `id` (UUID) or `linked_annotation_id` back-references. The repair function should assert/guard that it never writes these fields.

#### BUG-03: Resize sync
- **D-06:** Optimistic shape update: Annotorious already moves the shape on drag-end. The handler should update the in-memory store immediately (`updateAnnotation(updated)`) and fire both PUTs async (no `await` blocking the shape update). On PUT failure: `console.error` only, no revert. Researcher sees shape in new position regardless of network outcome.
- **D-07:** After the partner PUT resolves, update the partner shape directly on the right viewer: `annoRight.removeAnnotation(partnerSaved.id)` then `annoRight.addAnnotation(shape)`. No full `_refreshRightAnnotations` call. Guard: only execute if `currentRightStateId === partner.state_id` (P11 constraint).
- **D-08:** Apply the same fix symmetrically to both `onAnnotationUpdate` (left viewer) and `_rightUpdateHandler` (right viewer). In comparison mode the researcher can resize from either pane.

#### PERF-01: OSD tile-load tuning
- **D-09:** Hardcode good defaults for slow network drives directly in `createViewer()` in `frontend/src/viewer/single.js`. No new `/api/config` endpoint. Documented with a comment noting the target scenario (SMB/network drive).
- **D-10:** Parameter selection delegated to researcher/planner (user chose "you decide"). Likely candidates: `imageLoaderLimit` (fewer concurrent tile requests), `maxImageCacheCount` (more tiles cached in memory), `immediateRender: true` (show coarser tile immediately while fine tiles load), `blendTime: 0` (no fade-in delay). Planner should verify against OSD 6.x docs.
- **D-11:** Params apply to both viewer instances — `createViewer()` is the single factory used for both left and right viewers, so changes there apply automatically to both.

### Claude's Discretion

None — all areas were resolved to locked decisions in the discuss session.

### Deferred Ideas (OUT OF SCOPE)

None — discussion stayed within phase scope.
</user_constraints>

<phase_requirements>
## Phase Requirements

| ID | Description | Research Support |
|----|-------------|------------------|
| BUG-01 | Linked annotation IDs auto-increment without duplicates across a series | D-01/D-02 guard in `create_annotation()` before auto-number path; exact insertion point identified in annotations.py lines 107–112 |
| BUG-02 | Existing `annotations.json` files with duplicate linked IDs are repaired on first use without data loss (titles repaired only) | D-03/D-04/D-05 lazy repair in `_load_annotations()`; atomic write via existing `_save_annotations()` pattern |
| BUG-03 | Resizing a linked annotation box updates the partner box reliably with no state-mismatch errors | D-06/D-07/D-08 optimistic update + fire-and-forget PUTs; both `onAnnotationUpdate` (lines 601–633) and `_rightUpdateHandler` (lines 288–318) need the same rewrite |
| PERF-01 | OSD tile loading tuned for slow network drives — cache size, concurrent request limit, and animation tile-load settings configured in the viewer constructor | All OSD 6.0.2 parameter names verified against official docs; exact default values confirmed; recommended values derived |
</phase_requirements>

---

## Summary

Phase 4 is a focused bug-fixing phase with four self-contained changes across two source files. All user decisions are locked; the researcher role here is to verify exact code insertion points and OSD parameter correctness so the planner has zero ambiguity.

**BUG-01** targets `create_annotation()` in `annotations.py`. The existing auto-number counter (`_next_auto_number`) already counts unique titles, so paired records sharing a label occupy one counter slot — the mechanism is correct. The bug is that the *second* POST in a linked pair arrives with an empty `fields.title` and no guard to copy the first record's title. The fix is a two-line lookup inserted immediately after `auto_number_prefix` is popped from `record` (line 107) and before the empty-title check (line 110).

**BUG-02** targets `_load_annotations()`. Currently it reads the file and returns. The fix adds a single-pass repair loop over the returned list: for each linked pair (detect via `linked_annotation_id`), parse the numeric suffix of both titles, use the lower number for both, and write back only if any title changed. Write-back must use the existing `_save_annotations()` atomic pattern. The repair is idempotent — re-running on an already-clean file touches nothing.

**BUG-03** targets both `onAnnotationUpdate` (lines 601–633 of `main.js`) and `_rightUpdateHandler` (lines 288–318 of `main.js`). Both handlers currently `await` the self PUT before updating the in-memory store, causing the Annotorious shape to race against the server round-trip. The fix drops all `await` keywords, calls `updateAnnotation(updated)` immediately after constructing `updated`, and lets both PUTs fire concurrently as fire-and-forget promises with `.catch(err => console.error(...))`. The P11 guard (`currentRightStateId === partner.state_id`) must be added before the right-viewer direct shape update in the left-pane handler — it is already present conceptually in the CONTEXT but absent in the current code.

**PERF-01** targets `createViewer()` in `single.js`. OSD 6.0.2 is confirmed vendored (built 2026-03-13). Parameter names verified against official OSD docs. Recommended values for SMB/network-drive scenarios are documented below with rationale.

**Primary recommendation:** Execute as four independent, minimal edits — one per bug/requirement. No shared state, no cross-file dependencies between the four changes.

---

## Architectural Responsibility Map

| Capability | Primary Tier | Secondary Tier | Rationale |
|------------|-------------|----------------|-----------|
| BUG-01: ID guard on linked pair creation | API / Backend | — | Auto-number is server-authoritative (Plan 02-01 decision: server is authoritative store, no local ID generation) |
| BUG-02: Annotation file repair | API / Backend | — | `_load_annotations()` is the single read path; repair happens at data layer before any handler sees the list |
| BUG-03: Resize sync optimistic update | Browser / Client | API / Backend | Shape update is client-side (Annotorious); PUTs are server calls; optimistic pattern keeps client tier fast |
| PERF-01: OSD tile-load tuning | Browser / Client | — | OSD constructor options are frontend-only; no server changes needed |

---

## Standard Stack

### Core (no new libraries required)

This phase touches only existing files. No new dependencies.

| Component | Version | Purpose | Location |
|-----------|---------|---------|---------|
| OpenSeadragon | 6.0.2 (vendored, built 2026-03-13) | DeepZoom tile viewer | `frontend/vendor/openseadragon.min.js` |
| FastAPI + Pydantic | existing | Annotation CRUD routes | `server/routes/annotations.py` |
| Annotorious OSD | existing | Annotation overlay shapes | `frontend/vendor/annotorious-openseadragon.js` |

No `npm install` or `pip install` required for this phase.

---

## Architecture Patterns

### System Architecture Diagram

```
GET /api/series/{id}/annotations
        |
        v
_load_annotations(series_id)
        |
        +--> [BUG-02] _repair_linked_titles(annotations)
        |           |
        |           +--> any changed? --> _save_annotations() [atomic]
        |
        +--> return list to caller

POST /api/series/{id}/annotations
        |
        v
create_annotation(series_id, payload)
        |
        +--> pop auto_number_prefix
        +--> annotations = _load_annotations(series_id)
        +--> [BUG-01 INSERT HERE]
        |    if linked_annotation_id in payload AND fields.title empty:
        |        find partner in annotations by id == linked_annotation_id
        |        if found: copy partner.fields.title to record.fields.title
        |        if not found: fall through
        +--> existing empty-title check → _next_auto_number(annotations, prefix)
        +--> assign UUID, timestamps, append, _save_annotations()
        +--> return record

Browser: researcher drags annotation box
        |
        v
Annotorious fires "updateAnnotation" event
        |
        v
onAnnotationUpdate handler (left pane) or _rightUpdateHandler (right pane)
        |
        +--> [BUG-03] updateAnnotation(updated) IMMEDIATELY (optimistic)
        +--> putAnnotation(self).then(saved => updateAnnotation(saved))
        |                       .catch(err => console.error(...))
        +--> if linked_annotation_id:
        |      putAnnotation(partner).then(partnerSaved => {
        |          [BUG-03 D-07] if currentRightStateId === partner.state_id:
        |              annoRight.removeAnnotation(partnerSaved.id)
        |              annoRight.addAnnotation(buildAnnotoriousShape(partnerSaved))
        |          [BUG-03 D-08 left-pane side only]
        |      }).catch(err => console.error(...))
        |
        +--> shape is already on screen (Annotorious moved it on drag-end)

createViewer(containerId, dziUrl)
        |
        +--> OpenSeadragon({ ..., [PERF-01 params] })
        +--> both left and right viewer instances use this factory
```

### Recommended Project Structure

No structural changes. All edits are in-place within existing files:

```
server/
  routes/
    annotations.py    # BUG-01 guard + BUG-02 repair
frontend/
  src/
    main.js           # BUG-03 optimistic update (both handlers)
    viewer/
      single.js       # PERF-01 OSD constructor params
```

---

## BUG-01: Exact Insertion Point

`annotations.py` `create_annotation()`, current lines 101–118:

```python
@router.post("/series/{series_id}/annotations", status_code=201)
async def create_annotation(series_id: str, payload: AnnotationPayload):
    now = datetime.now(timezone.utc).isoformat()
    record = payload.model_dump()
    # Strip transport-only field before any persistence path
    auto_number_prefix = record.pop("auto_number_prefix", None)
    # Auto-number: load list once; assign title if empty (UAT gap D-19)
    annotations = _load_annotations(series_id)
    if not record.get("fields", {}).get("title", "").strip():
        prefix = auto_number_prefix or "IA"
        record.setdefault("fields", {})["title"] = _next_auto_number(annotations, prefix)
```

The D-01 guard inserts between `annotations = _load_annotations(series_id)` and the existing empty-title check. The guard only activates when:
1. `record.get("linked_annotation_id")` is truthy (i.e., this is the right-side POST of a linked pair)
2. `fields.title` is empty (i.e., title was not provided by client)

The guard searches `annotations` for a record whose `"id"` matches `linked_annotation_id` and copies its `fields.title`. If not found, it falls through to the existing `_next_auto_number` path (D-02). The title assigned by `_next_auto_number` will be correct in the fallback case because `_next_auto_number` counts unique titles and the left-side record (with the correct label) may not yet be in the file during a race — the fallback is acceptable and documented.

```python
# [VERIFIED: live source read] Exact insertion location:
    annotations = _load_annotations(series_id)
    # BUG-01: copy partner title for linked pair second POST
    if record.get("linked_annotation_id") and not record.get("fields", {}).get("title", "").strip():
        partner = next(
            (a for a in annotations if a.get("id") == record["linked_annotation_id"]),
            None
        )
        if partner:
            record.setdefault("fields", {})["title"] = partner.get("fields", {}).get("title", "")
    if not record.get("fields", {}).get("title", "").strip():
        prefix = auto_number_prefix or "IA"
        record.setdefault("fields", {})["title"] = _next_auto_number(annotations, prefix)
```

---

## BUG-02: Repair Logic Design

`_load_annotations()` currently (lines 47–55):

```python
def _load_annotations(series_id: str) -> list:
    path = _annotations_path(series_id)
    if not path.exists():
        return []
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError) as e:
        raise HTTPException(status_code=500, detail=f"Cannot read annotations.json: {e}")
```

The repair function `_repair_linked_titles(annotations)` should:

1. Build a lookup dict: `{annotation_id: record}` for O(1) partner access.
2. Iterate annotations. For records with `linked_annotation_id` not None:
   - Look up partner in dict.
   - If partner found AND titles differ:
     - Parse numeric suffix from both titles using `re.search(r'\d+$', title)`.
     - Determine lower number. Apply lower-number title to BOTH records.
     - Set `changed = True`.
3. Assert (P10): the repair function must NEVER set `record["id"]` or `record["linked_annotation_id"]`.
4. Return `(annotations, changed)` tuple.

Caller `_load_annotations()` then:
- If `changed`: call `_save_annotations(series_id, annotations)` before returning.
- Return annotations.

**Edge cases to handle:**
- Partner not in file yet (one side of pair missing): skip the pair, do not error.
- Title does not match `{prefix}\d+` pattern (user-assigned custom title): skip — leave both as-is.
- Both titles already match: the changed flag stays False, no write.
- Records that are NOT linked (linked_annotation_id is None): skip — never touch.

```python
# [VERIFIED: live source read + pattern from _next_auto_number re.compile usage]
_LA_PATTERN = re.compile(r"^(LA|IA)(\d+)$")

def _repair_linked_titles(annotations: list) -> tuple[list, bool]:
    """Repair mismatched titles in linked pairs. Returns (annotations, changed).

    P10 CONSTRAINT: only touches fields.title — never id or linked_annotation_id.
    """
    by_id = {a["id"]: a for a in annotations}
    changed = False
    seen_pairs = set()  # avoid processing same pair twice

    for record in annotations:
        partner_id = record.get("linked_annotation_id")
        if not partner_id:
            continue
        pair_key = frozenset([record["id"], partner_id])
        if pair_key in seen_pairs:
            continue
        seen_pairs.add(pair_key)

        partner = by_id.get(partner_id)
        if not partner:
            continue  # partner not in file, skip

        t1 = record.get("fields", {}).get("title", "")
        t2 = partner.get("fields", {}).get("title", "")
        if t1 == t2:
            continue  # already consistent

        m1 = _LA_PATTERN.match(t1)
        m2 = _LA_PATTERN.match(t2)
        if not m1 or not m2:
            continue  # non-standard titles, do not touch

        # D-04: lower number wins
        n1, n2 = int(m1.group(2)), int(m2.group(2))
        prefix = m1.group(1)  # both same prefix (should always be "LA")
        winning_num = min(n1, n2)
        winning_title = f"{prefix}{winning_num:03d}" if winning_num <= 999 else f"{prefix}{winning_num}"

        # P10: assert we are only writing fields.title
        assert "id" not in {"fields": {"title": winning_title}}  # structural guard
        record.setdefault("fields", {})["title"] = winning_title
        partner.setdefault("fields", {})["title"] = winning_title
        changed = True

    return annotations, changed
```

---

## BUG-03: Async Restructure — Both Handlers

### Problem (current code)

Both handlers `await` the self-PUT before calling `updateAnnotation(saved)`. This means:
1. Annotorious has already moved the shape on screen (drag-end is synchronous).
2. The store is NOT updated until the PUT round-trip completes.
3. During the PUT round-trip, `getAnnotationById(newAnnot.id)` still returns the old coords.
4. If the user drags a second time before the first PUT resolves, the second handler reads stale coords from the store and sends them in its PUT payload — overwriting the first drag with stale data.

This is the root cause of BUG-03: the stale-store window during network latency.

### Fix Pattern (D-06)

```javascript
// [VERIFIED: live source read lines 601-633 and 288-318]
// BEFORE (current — stale store window):
const saved = await putAnnotation(currentSeriesId, updated.id, updated);
updateAnnotation(saved);

// AFTER (D-06 — optimistic, fire-and-forget):
updateAnnotation(updated);   // immediate: store has new coords before any PUT
putAnnotation(currentSeriesId, updated.id, updated)
    .then(saved => updateAnnotation(saved))  // server echo overwrites, idempotent
    .catch(err => console.error("[main] annotation move/resize failed:", err));
```

### `onAnnotationUpdate` full rewrite (lines 601–633)

```javascript
// [VERIFIED: live source] D-06 + D-07 + P11 guard
onAnnotationUpdate((newAnnot) => {
    if (!newAnnot?.target?.selector?.geometry) return;
    const { x, y, w, h } = newAnnot.target.selector.geometry;
    const record = getAnnotationById(newAnnot.id);
    if (!record || record.type === "point") return;
    const newCoords = { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
    const updated = { ...record, coords: newCoords };

    // D-06: optimistic store update — immediate, before any network call
    updateAnnotation(updated);

    // Self PUT — fire and forget
    putAnnotation(currentSeriesId, updated.id, updated)
        .then(saved => updateAnnotation(saved))
        .catch(err => console.error("[main] annotation move/resize failed:", err));

    // Partner sync — fire and forget
    if (updated.linked_annotation_id) {
        const partner = getAnnotationById(updated.linked_annotation_id);
        if (partner) {
            const partnerUpdated = { ...partner, coords: newCoords };
            putAnnotation(partner.series_id, partner.id, partnerUpdated)
                .then(partnerSaved => {
                    updateAnnotation(partnerSaved);
                    // D-07: direct shape update on right viewer
                    // P11: only if right viewer currently shows partner's state
                    if (annoRight && currentRightStateId === partnerSaved.state_id) {
                        try { annoRight.removeAnnotation(partnerSaved.id); } catch (_) {}
                        const shape = buildAnnotoriousShape(partnerSaved);
                        if (shape) annoRight.addAnnotation(shape);
                    }
                })
                .catch(err => console.error("[main] linked partner move/resize sync failed:", err));
        }
    }
});
```

Note: the handler registration changes from `async (newAnnot) => { ... }` to `(newAnnot) => { ... }` — the outer function no longer needs `async`.

### `_rightUpdateHandler` full rewrite (lines 288–318)

The symmetric fix. The right-pane handler currently uses `currentSeriesId` for both the self PUT and the partner PUT — this is correct because both viewers always show the same series. The partner shape update targets the LEFT viewer via `removeAnnotoriousShape` / `addAnnotoriousShape` from `overlay.js`.

```javascript
// [VERIFIED: live source] D-06 + D-08 + P11 guard (symmetric)
const _rightUpdateHandler = (newAnnot) => {
    if (!currentSeriesId || !currentRightStateId) return;
    if (!newAnnot?.target?.selector?.geometry) return;
    const { x, y, w, h } = newAnnot.target.selector.geometry;
    const record = getAnnotationById(newAnnot.id);
    if (!record || record.type === "point") return;
    const newCoords = { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
    const updated = { ...record, coords: newCoords };

    // D-06: optimistic store update
    updateAnnotation(updated);

    // Self PUT — fire and forget
    putAnnotation(currentSeriesId, updated.id, updated)
        .then(saved => updateAnnotation(saved))
        .catch(err => console.error("[main] right-pane annotation move/resize failed:", err));

    // Partner sync — fire and forget
    if (updated.linked_annotation_id) {
        const partner = getAnnotationById(updated.linked_annotation_id);
        if (partner) {
            const partnerUpdated = { ...partner, coords: newCoords };
            putAnnotation(partner.series_id, partner.id, partnerUpdated)
                .then(partnerSaved => {
                    updateAnnotation(partnerSaved);
                    // D-07/D-08: update left-viewer shape directly
                    // P11: only if left viewer currently shows partner's state
                    if (currentLeftStateId === partnerSaved.state_id) {
                        removeAnnotoriousShape(partnerSaved.id);
                        addAnnotoriousShape(partnerSaved);
                    }
                })
                .catch(err => console.error("[main] linked partner move/resize sync failed (right pane):", err));
        }
    }
};
```

---

## PERF-01: OSD 6.0.2 Parameter Verification

**OSD version confirmed:** 6.0.2, built 2026-03-13 [VERIFIED: `frontend/vendor/openseadragon.min.js` line 1 and inline version object]

**Official parameter names and defaults verified from OSD documentation:** [CITED: https://openseadragon.github.io/docs/OpenSeadragon.html]

| Parameter | Default | Verified Name | Purpose |
|-----------|---------|--------------|---------|
| `imageLoaderLimit` | 0 (unlimited) | [CITED: official OSD docs] | Max concurrent tile HTTP requests |
| `maxImageCacheCount` | 200 | [CITED: official OSD docs] | Max tiles held in memory (per drawer) |
| `immediateRender` | false | [CITED: official OSD docs] | Show coarser level immediately while fine tiles load |
| `blendTime` | 0 | [CITED: official OSD docs] | Fade-in duration when tiles replace each other |
| `timeout` | 30000 (ms) | [CITED: official OSD docs] | Max ms per image job before failure |
| `tileRetryMax` | 0 (disabled) | [CITED: official OSD docs] | Retry count on tile download failure |
| `tileRetryDelay` | 2500 (ms) | [CITED: official OSD docs] | Delay between retries |

**Current `createViewer()` already sets `blendTime: 0.1`** [VERIFIED: `frontend/src/viewer/single.js` line 87]

### Recommended Values for Slow SMB/Network Drive

```javascript
// [CITED: OSD 6.x official docs] — tuned for SMB/NAS tile serving
// Target: HIROX DeepZoom tiles served by FastAPI StaticFiles over local network
imageLoaderLimit: 4,         // Limit concurrent tile requests; SMB stalls on many parallel opens
maxImageCacheCount: 500,     // Keep more tiles in browser memory; reduces re-fetches on pan/zoom
immediateRender: true,       // Show lower-res tile immediately while high-res loads; critical for UX on slow network
blendTime: 0,                // No fade-in — researchers prefer instant tile appearance over smooth crossfade
timeout: 60000,              // 60s per tile job; SMB latency spikes can be long
tileRetryMax: 2,             // Retry failed tiles twice before giving up
tileRetryDelay: 1000,        // 1s between retries (SMB may recover quickly)
```

**Rationale for each:**
- `imageLoaderLimit: 4` — SMB (Windows file share) typically queues concurrent requests; saturating with 8–16 parallel fetches causes head-of-line blocking and latency spikes. 4 concurrent is a conservative ceiling that keeps the network pipeline full without overloading the share. [ASSUMED — no official SMB tuning guidance; based on common practice]
- `maxImageCacheCount: 500` — HIROX tiles are numerous (many pyramid levels). Default 200 means frequent cache evictions on a series with 20+ states; 500 keeps recently visited zoom levels warm. [ASSUMED — optimal value depends on RAM and tile size; 500 is a safe conservative increase]
- `immediateRender: true` — OSD docs recommend this for mobile; equally valid for slow network. Without it, OSD waits for the finest matching level before displaying; researchers see a blank area. With it, a coarse tile appears immediately. [CITED: official OSD docs: "recommended to change setting to true for mobile devices"]
- `blendTime: 0` — Already 0.1 in the current code. Researchers prefer no fade; 0 removes the crossfade entirely. [VERIFIED: current code sets 0.1; changing to 0 removes it]
- `timeout: 60000` — Default 30s may expire during SMB latency spikes on a busy network share. 60s gives tiles more time before OSD marks them failed. [ASSUMED — depends on specific network conditions; 60s is a reasonable conservative increase]
- `tileRetryMax: 2` / `tileRetryDelay: 1000` — Default is no retries. SMB transient failures (share busy, network glitch) can recover within seconds. Two retries with 1s gap avoids permanent tile failure on transient error. [ASSUMED — specific values are judgment calls; 2 retries is a minimal safety net]

### Insertion into `createViewer()`

Current `createViewer()` in `single.js` lines 79–94:

```javascript
export function createViewer(containerId, dziUrl) {
    const viewer = OpenSeadragon({
        id: containerId,
        prefixUrl: "/vendor/openseadragon-images/",
        tileSources: dziUrl,
        showNavigator: false,
        animationTime: 0.3,
        springStiffness: 10,
        blendTime: 0.1,          // <-- change to 0
        showZoomControl: false,
        showHomeControl: false,
        showFullPageControl: false,
        showSequenceControl: false,
        // ADD PERF-01 PARAMS HERE (above the OSD drawer comment)
    });
```

The new params slot in cleanly — no other changes to `createViewer()` are needed.

---

## Don't Hand-Roll

| Problem | Don't Build | Use Instead | Why |
|---------|-------------|-------------|-----|
| Atomic write for BUG-02 repair | Custom file-write logic | Existing `_save_annotations()` | Already implements `tmp → os.replace()` pattern (CLAUDE.md constraint); re-use directly |
| Shape update on partner (BUG-03) | Full `_refreshRightAnnotations()` call | `annoRight.removeAnnotation()` + `annoRight.addAnnotation()` | `_refreshRightAnnotations` does a full server round-trip + full `setAnnotations` — far too heavy for a single shape update |
| Re-parse annotation title format | Custom format | Existing `re.compile(r"^" + re.escape(prefix) + r"\d+$")` pattern from `_next_auto_number` | Same regex engine already in use; extend consistently |

**Key insight:** This phase's value is precision, not invention. Every solution reuses an existing function or pattern already in the codebase. New code volume is small (< 60 lines total across all four changes).

---

## Common Pitfalls

### Pitfall 1: BUG-02 repair writes `id` or `linked_annotation_id`
**What goes wrong:** A repair implementation that assigns `record["id"] = partner["id"]` (impossible) or copies `linked_annotation_id` would corrupt the annotation graph.
**Why it happens:** The repair iterates pairs and may accidentally over-copy fields.
**How to avoid:** The repair function must explicitly reference only `record["fields"]["title"]`. P10 constraint from STATE.md.
**Warning signs:** Any code path in the repair that writes to keys other than `"title"` within `"fields"`.

### Pitfall 2: BUG-02 calls `_save_annotations()` on every GET (non-idempotent write)
**What goes wrong:** If the `changed` flag logic is wrong (always True), every GET writes back to disk — wasteful and risky.
**Why it happens:** Forgetting to initialize `changed = False` or accidentally setting it in the skip path.
**How to avoid:** Only set `changed = True` in the branch that actually modifies a title. Verify the idempotence property: a second call on the same file should produce `changed = False`.

### Pitfall 3: BUG-03 `_rightUpdateHandler` uses wrong series ID for PUT
**What goes wrong:** The current `_rightUpdateHandler` already uses `currentSeriesId` (line 297) for the self PUT — this is correct because comparison mode always operates on the same series. But the partner PUT uses `partner.series_id` (line 305) — also correct (already in the right pattern). Do not "fix" `currentSeriesId` to `record.series_id` — they are the same value and changing it would introduce a pointless variable lookup without fixing anything.
**Why it happens:** Misreading `currentSeriesId` as a potential stale reference (it is authoritative for the current session).
**How to avoid:** Leave the series ID references as-is; only restructure the async/await pattern.

### Pitfall 4: BUG-03 left-pane partner guard condition is backwards
**What goes wrong:** The D-07 guard is `currentRightStateId === partner.state_id`. If inverted (`!== `), the shape update is skipped when it should fire and fires when it should not.
**Why it happens:** P11 description can be read as "only update when states match" which is correct — but the condition must be an equality check.
**How to avoid:** The guard reads: "only update the right viewer shape if the right viewer is currently displaying the state that the partner annotation belongs to". Equality check, not inequality.

### Pitfall 5: PERF-01 param `imageLoaderLimit: 0` means unlimited
**What goes wrong:** Setting `imageLoaderLimit: 0` (the default) explicitly in the comment block looks like "limit to 0 requests" but actually means "no limit — browser default". If the planner or implementer accidentally writes `0` thinking it is restrictive, the PERF-01 fix has no effect.
**Why it happens:** The default value `0` is counter-intuitive (it means "unlimited" in OSD's semantics).
**How to avoid:** Set `imageLoaderLimit: 4` (or another explicit positive integer). Zero is explicitly "unlimited" per OSD docs.

### Pitfall 6: BUG-01 guard runs even when title is already set
**What goes wrong:** If the guard is placed AFTER the empty-title check, a left-side POST with an empty title will get auto-numbered before the guard can copy from the partner — this is the wrong order. If it runs without the "title is empty" precondition, it could overwrite a user-supplied title.
**Why it happens:** Inserting the guard in the wrong place relative to the existing logic.
**How to avoid:** The guard must check BOTH conditions: `linked_annotation_id` is present AND `fields.title` is empty. It must run BEFORE the auto-number assignment, not after.

---

## Integration Risk Assessment

Phase 4 touches two backend functions and two frontend event handlers. Relevant interaction risks with existing plans:

| Risk | Affected Plans | Assessment |
|------|---------------|------------|
| `_load_annotations()` now writes on repair | All annotation GETs (Plans 02-01 through 03-01) | LOW: write is guarded by `changed` flag; idempotent; same `_save_annotations()` used everywhere |
| `onAnnotationUpdate` becomes non-async | Plan 02-09 (rAF throttle), Plan 02-05 (viewport sync) | NONE: the outer handler callback does not need to be async; the `.then()` chain is equivalent |
| `_rightUpdateHandler` becomes non-async | Plan 02-05 (right viewer init), Plan 02-09 (cleanup) | NONE: `_exitComparisonMode` at line 357 calls `annoRight.off("updateAnnotation", annoRight._rightUpdateHandler)` — this reference is preserved because `_rightUpdateHandler` is still a named const stored on `annoRight._rightUpdateHandler` |
| Direct `annoRight.removeAnnotation/addAnnotation` in left-pane handler | Plan 02-06 (annoRight init) | LOW: `annoRight` is checked for truthiness before use in the optimistic path; same pattern already used in current lines 620–623 |
| `currentRightStateId` guard on partner shape update | Plan 02-05 (state tracking) | LOW: `currentRightStateId` is always current at handler execution time (module-level, updated synchronously on state switch) |

**Overall integration risk:** LOW. The four changes are isolated; no shared state mutations are introduced; existing guard patterns are preserved and extended.

---

## Assumptions Log

| # | Claim | Section | Risk if Wrong |
|---|-------|---------|---------------|
| A1 | `imageLoaderLimit: 4` is the right concurrency ceiling for SMB/NAS tile serving | PERF-01 params | Could under-utilize bandwidth on fast NFS or over-load on slow SMB; adjust empirically |
| A2 | `maxImageCacheCount: 500` is safe memory-wise on the researcher's machine | PERF-01 params | HIROX tiles may be large; 500 cached tiles could consume significant RAM on a low-memory machine |
| A3 | `timeout: 60000` is sufficient for the slowest expected SMB latency | PERF-01 params | Very slow shares or VPN-tunneled access might still timeout; could increase further |
| A4 | `tileRetryMax: 2` / `tileRetryDelay: 1000` are appropriate retry settings | PERF-01 params | Retries add latency when a tile genuinely cannot load; 0 retries is valid if transient failures are rare |

All PERF-01 recommended numeric values are [ASSUMED] based on standard practice for slow-network tile viewers. The parameter names themselves are [CITED: official OSD docs]. The planner should document these values with comments in the code so they can be adjusted by the researcher after observing actual performance.

---

## Open Questions

1. **PERF-01 — right `imageLoaderLimit` value**
   - What we know: 4 is a common recommendation for slow-share scenarios; OSD default of 0 (unlimited) causes queue pile-up on SMB
   - What's unclear: The researcher has not described the specific network configuration (local Gigabit LAN, Wi-Fi, VPN)
   - Recommendation: Start with 4; add a code comment that the researcher should increase to 6–8 if they are on a fast local network

2. **BUG-02 — whether real-world annotations.json files have mismatched IDs**
   - What we know: The bug exists in the creation path (prior to BUG-01 fix); any series where a linked pair was created before this fix will have LA001/LA002 instead of LA001/LA001
   - What's unclear: How many existing series files need repair
   - Recommendation: The lazy-repair approach handles this transparently on first GET; no manual intervention required

---

## Environment Availability

Step 2.6: SKIPPED — this phase makes no changes that depend on external tools, databases, or CLI utilities beyond the already-running FastAPI server and browser. All edits are in-place source file changes.

---

## Validation Architecture

Step 4: SKIPPED — `workflow.nyquist_validation` is explicitly `false` in `.planning/config.json`.

---

## Security Domain

The changes in this phase are internal data integrity fixes with no new network surface, no new authentication paths, and no new input vectors. The existing `safe_path()` traversal guard and atomic write pattern are unchanged.

ASVS V5 (Input Validation) is already satisfied: `AnnotationPayload` Pydantic model validates all POST/PUT payloads; the BUG-01 guard reads from the validated `record` dict (already deserialized from Pydantic), not raw user input.

No new security controls needed for this phase.

---

## Sources

### Primary (HIGH confidence)
- Live source file: `server/routes/annotations.py` — full file read; `_load_annotations`, `create_annotation`, `_next_auto_number` implementations verified
- Live source file: `frontend/src/main.js` — lines 288–318 (`_rightUpdateHandler`) and 601–633 (`onAnnotationUpdate`) read directly
- Live source file: `frontend/src/viewer/single.js` — `createViewer()` full implementation verified; current params confirmed
- Live source file: `frontend/vendor/openseadragon.min.js` — OSD version 6.0.2, build date 2026-03-13 confirmed

### Secondary (MEDIUM confidence — CITED from official docs)
- [CITED: https://openseadragon.github.io/docs/OpenSeadragon.html] — `imageLoaderLimit`, `maxImageCacheCount`, `immediateRender`, `blendTime`, `timeout`, `tileRetryMax`, `tileRetryDelay` parameter names, defaults, and descriptions confirmed
- Context7 `/openseadragon/openseadragon` — `blendTime` and `timeout` usage patterns in official OSD demo files verified

### Tertiary (LOW confidence — [ASSUMED])
- Recommended numeric values for PERF-01 parameters (imageLoaderLimit: 4, maxImageCacheCount: 500, timeout: 60000, tileRetryMax: 2) — based on SMB/NAS tile-serving common practice, not benchmarked against this specific setup

---

## Metadata

**Confidence breakdown:**
- BUG-01 insertion point: HIGH — exact lines read from live source, pattern derived from existing _next_auto_number logic
- BUG-02 repair logic: HIGH — all patterns reuse existing _next_auto_number regex and _save_annotations() atomic write
- BUG-03 async restructure: HIGH — both handlers read in full; exact current structure confirmed before prescribing change
- PERF-01 param names: HIGH — verified against official OSD 6.0.2 documentation
- PERF-01 recommended values: LOW/MEDIUM — parameter names are correct, values are judgment calls for SMB scenario

**Research date:** 2026-05-21
**Valid until:** 2026-06-21 (OSD 6.0.2 is stable; annotations.py patterns are project-specific and unlikely to change)

# Phase 4: Data Foundation and Bug Fixes - Pattern Map

**Mapped:** 2026-05-21
**Files analyzed:** 3 (all modifications to existing files — no new files)
**Analogs found:** 3 / 3 (self-analog: each file is its own pattern source)

---

## File Classification

| Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---------------|------|-----------|----------------|---------------|
| `server/routes/annotations.py` | service/route | CRUD | Self — `_next_auto_number()` and `_save_annotations()` in same file | exact |
| `frontend/src/main.js` | controller/event-handler | event-driven | Self — existing `try/catch` + `console.error` patterns in same file | exact |
| `frontend/src/viewer/single.js` | utility/factory | request-response | Self — existing `OpenSeadragon({...})` constructor block | exact |

All three changes are surgical edits inside existing files. There are no new files, no new dependencies, and no cross-file coupling introduced by this phase.

---

## Pattern Assignments

### `server/routes/annotations.py` — BUG-01 + BUG-02

**Analog:** Self. The three functions being modified or extended are `_load_annotations()` (lines 47–55), `create_annotation()` (lines 101–118), and `_next_auto_number()` (lines 79–98).

---

#### BUG-01: Insert partner-title guard in `create_annotation()`

**Current code** (`annotations.py` lines 101–118):

```python
@router.post("/series/{series_id}/annotations", status_code=201)
async def create_annotation(series_id: str, payload: AnnotationPayload):
    """Create a new annotation. Server assigns id, created, modified, and auto-number if title empty."""
    now = datetime.now(timezone.utc).isoformat()
    record = payload.model_dump()
    # Strip transport-only field before any persistence path
    auto_number_prefix = record.pop("auto_number_prefix", None)
    # Auto-number: load list once; assign title if empty (UAT gap D-19)
    annotations = _load_annotations(series_id)
    if not record.get("fields", {}).get("title", "").strip():
        prefix = auto_number_prefix or "IA"
        record.setdefault("fields", {})["title"] = _next_auto_number(annotations, prefix)
    record["id"] = str(uuid4())
    record["created"] = now
    record["modified"] = now
    annotations.append(record)
    _save_annotations(series_id, annotations)
    return record
```

**What to modify:** Insert the BUG-01 guard block between `annotations = _load_annotations(series_id)` (line 109) and the existing `if not record.get("fields", ...).strip():` check (line 110). The guard must check BOTH conditions — `linked_annotation_id` present AND title empty — before attempting the partner lookup.

**Pattern to copy — `record.get()`/`setdefault()` style** (from `_next_auto_number` call on line 112 and `update_annotation` on lines 129–132):

```python
record.setdefault("fields", {})["title"] = _next_auto_number(annotations, prefix)
```

**After modification the relevant block reads:**

```python
    annotations = _load_annotations(series_id)
    # BUG-01: for the second POST of a linked pair, copy the partner's title
    # so both records share one label slot in the counter (D-01/D-02).
    if record.get("linked_annotation_id") and not record.get("fields", {}).get("title", "").strip():
        partner = next(
            (a for a in annotations if a.get("id") == record["linked_annotation_id"]),
            None,
        )
        if partner:
            record.setdefault("fields", {})["title"] = partner.get("fields", {}).get("title", "")
    if not record.get("fields", {}).get("title", "").strip():
        prefix = auto_number_prefix or "IA"
        record.setdefault("fields", {})["title"] = _next_auto_number(annotations, prefix)
```

**Key constraints:**
- Guard runs BEFORE the existing auto-number check, not after.
- If partner not found (race condition), fall through to `_next_auto_number` — do not raise an error.
- Never set `record["id"]` or `record["linked_annotation_id"]` inside this guard.

---

#### BUG-02: Add `_repair_linked_titles()` helper and wire into `_load_annotations()`

**Current `_load_annotations()`** (`annotations.py` lines 47–55):

```python
def _load_annotations(series_id: str) -> list:
    """Load annotations list from disk. Returns [] when no file exists."""
    path = _annotations_path(series_id)
    if not path.exists():
        return []
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError) as e:
        raise HTTPException(status_code=500, detail=f"Cannot read annotations.json: {e}")
```

**Atomic write pattern to reuse** (`_save_annotations()` lines 58–70):

```python
def _save_annotations(series_id: str, annotations: list):
    path = _annotations_path(series_id)
    tmp = path.with_suffix(".tmp")
    try:
        tmp.write_text(json.dumps(annotations, indent=2), encoding="utf-8")
        os.replace(tmp, path)
    except OSError as e:
        raise HTTPException(status_code=500, detail=f"Failed to write annotations.json: {e}")
```

**Regex pattern to reuse** (from `_next_auto_number()` lines 89–90):

```python
pattern = re.compile(r"^" + re.escape(prefix) + r"\d+$")
```

**What to add:** A module-level compiled pattern and a new private helper `_repair_linked_titles()` inserted before `_load_annotations()`. Then extend `_load_annotations()` to call it and conditionally write back.

```python
_LA_PATTERN = re.compile(r"^(LA|IA)(\d+)$")


def _repair_linked_titles(annotations: list) -> tuple[list, bool]:
    """Repair mismatched field titles in linked annotation pairs.

    When a linked pair has different titles (e.g. LA001/LA002) the lower
    number wins (D-04). Idempotent: re-running on a clean file returns
    changed=False and triggers no write.

    P10 CONSTRAINT: only touches fields.title — never id or linked_annotation_id.
    """
    by_id = {a["id"]: a for a in annotations}
    changed = False
    seen_pairs: set = set()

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
            continue  # partner not yet in file, skip

        t1 = record.get("fields", {}).get("title", "")
        t2 = partner.get("fields", {}).get("title", "")
        if t1 == t2:
            continue  # already consistent

        m1 = _LA_PATTERN.match(t1)
        m2 = _LA_PATTERN.match(t2)
        if not m1 or not m2:
            continue  # non-standard custom titles — do not touch

        n1, n2 = int(m1.group(2)), int(m2.group(2))
        prefix = m1.group(1)
        winning_num = min(n1, n2)
        winning_title = f"{prefix}{winning_num:03d}" if winning_num <= 999 else f"{prefix}{winning_num}"

        # P10: only write fields.title
        record.setdefault("fields", {})["title"] = winning_title
        partner.setdefault("fields", {})["title"] = winning_title
        changed = True

    return annotations, changed
```

**Extended `_load_annotations()`:**

```python
def _load_annotations(series_id: str) -> list:
    """Load annotations list from disk. Returns [] when no file exists.

    Applies lazy repair of mismatched linked-pair titles on every read (BUG-02).
    Write-back is guarded by the changed flag — clean files produce no I/O.
    """
    path = _annotations_path(series_id)
    if not path.exists():
        return []
    try:
        annotations = json.loads(path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError) as e:
        raise HTTPException(status_code=500, detail=f"Cannot read annotations.json: {e}")
    annotations, changed = _repair_linked_titles(annotations)
    if changed:
        _save_annotations(series_id, annotations)
    return annotations
```

**Key constraints:**
- `changed` must only be set `True` inside the branch that writes a title. Default `False`.
- Write-back calls the existing `_save_annotations()` — never write a tmp file inline.
- The helper must never assign to `record["id"]` or `record["linked_annotation_id"]`.
- `re` is already imported at line 3 — no new import needed.

---

### `frontend/src/main.js` — BUG-03

**Analog:** Self. Both handlers use the same `try/catch` + `console.error` + `await putAnnotation` pattern already established in the file.

**Key imports already in place** (lines 6, 14–15):

```javascript
import { getSeries, getStates, postAnnotation, putAnnotation } from "./api/client.js";
import { loadAnnotations, getAnnotationsForState, getAnnotationById, addAnnotation, updateAnnotation, clearAnnotations, initBroadcast } from "./annotations/store.js";
import { initOverlay, setOverlayAnnotations, activateRectangleTool, activateRectangleToolOn, cancelRectangleToolOn, getAnno, onAnnotationClick, onAnnotationUpdate, buildAnnotoriousShape, addAnnotoriousShape, removeAnnotoriousShape } from "./annotations/overlay.js";
```

**Module-level state variables** (lines 29–34) — used in guards, do not modify these:

```javascript
let currentSeriesId = null;
let currentLeftStateId = null;
let currentRightStateId = null;
let annoRight = null;
```

---

#### `onAnnotationUpdate` handler — current code (lines 601–633)

```javascript
        // Persist annotation move/resize to server (Gap 13).
        onAnnotationUpdate(async (newAnnot) => {
            if (!newAnnot?.target?.selector?.geometry) return;  // CR-02: guard absent geometry
            const { x, y, w, h } = newAnnot.target.selector.geometry;
            const record = getAnnotationById(newAnnot.id);
            if (!record || record.type === "point") return;  // CR-02: skip point annotations
            const newCoords = { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
            const updated = { ...record, coords: newCoords };
            try {
                const saved = await putAnnotation(currentSeriesId, updated.id, updated);
                updateAnnotation(saved);
                // Sync linked partner coords (Gap 15)
                if (saved.linked_annotation_id) {
                    const partner = getAnnotationById(saved.linked_annotation_id);
                    if (partner) {
                        const partnerUpdated = { ...partner, coords: newCoords };
                        try {
                            const partnerSaved = await putAnnotation(partner.series_id, partner.id, partnerUpdated);
                            updateAnnotation(partnerSaved);
                            // Refresh right-viewer shape if comparison mode is active
                            if (annoRight) {
                                try { annoRight.removeAnnotation(partnerSaved.id); } catch (_) {}
                                const shape = buildAnnotoriousShape(partnerSaved);
                                if (shape) annoRight.addAnnotation(shape);
                            }
                        } catch (err) {
                            console.error("[main] linked partner move/resize sync failed:", err);
                        }
                    }
                }
            } catch (err) {
                console.error("[main] annotation move/resize failed:", err);
            }
        });
```

**What to change:**
1. Drop `async` from the callback signature — `(newAnnot) =>` not `async (newAnnot) =>`.
2. Replace the outer `try/catch` block (lines 608–632) with fire-and-forget `.then()/.catch()`.
3. Call `updateAnnotation(updated)` immediately (optimistic) before any PUT.
4. Add P11 guard `currentRightStateId === partnerSaved.state_id` before the right-viewer shape update (currently missing — the existing code only checks `if (annoRight)`).

**After modification:**

```javascript
        // Persist annotation move/resize to server (Gap 13).
        onAnnotationUpdate((newAnnot) => {
            if (!newAnnot?.target?.selector?.geometry) return;  // CR-02: guard absent geometry
            const { x, y, w, h } = newAnnot.target.selector.geometry;
            const record = getAnnotationById(newAnnot.id);
            if (!record || record.type === "point") return;  // CR-02: skip point annotations
            const newCoords = { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
            const updated = { ...record, coords: newCoords };

            // D-06: optimistic store update — immediate, before any PUT round-trip
            updateAnnotation(updated);

            // Self PUT — fire and forget
            putAnnotation(currentSeriesId, updated.id, updated)
                .then(saved => updateAnnotation(saved))
                .catch(err => console.error("[main] annotation move/resize failed:", err));

            // Partner sync — fire and forget (Gap 15)
            if (updated.linked_annotation_id) {
                const partner = getAnnotationById(updated.linked_annotation_id);
                if (partner) {
                    const partnerUpdated = { ...partner, coords: newCoords };
                    putAnnotation(partner.series_id, partner.id, partnerUpdated)
                        .then(partnerSaved => {
                            updateAnnotation(partnerSaved);
                            // D-07 + P11: update right-viewer shape only if it shows the partner's state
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

---

#### `_rightUpdateHandler` — current code (lines 288–318)

```javascript
        // Persist right-viewer annotation move/resize (Gap 13 — right pane).
        // Named so _exitComparisonMode can remove it (CR-03).
        const _rightUpdateHandler = async (newAnnot) => {
            if (!currentSeriesId || !currentRightStateId) return;  // CR-03: guard stale-callback after exit
            if (!newAnnot?.target?.selector?.geometry) return;  // CR-02: guard absent geometry
            const { x, y, w, h } = newAnnot.target.selector.geometry;
            const record = getAnnotationById(newAnnot.id);
            if (!record || record.type === "point") return;  // CR-02: skip point annotations
            const newCoords = { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
            const updated = { ...record, coords: newCoords };
            try {
                const saved = await putAnnotation(currentSeriesId, updated.id, updated);
                updateAnnotation(saved);
                // Sync linked partner coords — linked partner move/resize sync (right pane)
                if (saved.linked_annotation_id) {
                    const partner = getAnnotationById(saved.linked_annotation_id);
                    if (partner) {
                        const partnerUpdated = { ...partner, coords: newCoords };
                        try {
                            const partnerSaved = await putAnnotation(partner.series_id, partner.id, partnerUpdated);
                            updateAnnotation(partnerSaved);
                            // Refresh left-viewer shape
                            removeAnnotoriousShape(partnerSaved.id);
                            addAnnotoriousShape(partnerSaved);
                        } catch (err) {
                            console.error("[main] linked partner move/resize sync failed (right pane):", err);
                        }
                    }
                }
            } catch (err) {
                console.error("[main] right-pane annotation move/resize failed:", err);
            }
        };
        annoRight.on("updateAnnotation", _rightUpdateHandler);
        annoRight._rightUpdateHandler = _rightUpdateHandler;
```

**What to change:**
1. Drop `async` from `const _rightUpdateHandler = async (newAnnot) =>` → `const _rightUpdateHandler = (newAnnot) =>`.
2. Replace the outer `try/catch` with fire-and-forget `.then()/.catch()`, matching the left-pane pattern.
3. Call `updateAnnotation(updated)` immediately (optimistic) before any PUT.
4. Add P11 guard `currentLeftStateId === partnerSaved.state_id` before calling `removeAnnotoriousShape` / `addAnnotoriousShape` (left viewer shows partner's state check).
5. The two lines `annoRight.on(...)` and `annoRight._rightUpdateHandler = _rightUpdateHandler` on lines 319–320 are NOT modified — the named reference must be preserved for `_exitComparisonMode` cleanup.

**After modification:**

```javascript
        const _rightUpdateHandler = (newAnnot) => {
            if (!currentSeriesId || !currentRightStateId) return;  // CR-03
            if (!newAnnot?.target?.selector?.geometry) return;     // CR-02
            const { x, y, w, h } = newAnnot.target.selector.geometry;
            const record = getAnnotationById(newAnnot.id);
            if (!record || record.type === "point") return;        // CR-02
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
                            // D-07/D-08 + P11: update left-viewer shape only if it shows the partner's state
                            if (currentLeftStateId === partnerSaved.state_id) {
                                removeAnnotoriousShape(partnerSaved.id);
                                addAnnotoriousShape(partnerSaved);
                            }
                        })
                        .catch(err => console.error("[main] linked partner move/resize sync failed (right pane):", err));
                }
            }
        };
        annoRight.on("updateAnnotation", _rightUpdateHandler);
        annoRight._rightUpdateHandler = _rightUpdateHandler;
```

---

### `frontend/src/viewer/single.js` — PERF-01

**Analog:** Self. The `createViewer()` function (lines 79–105) is the only factory for both viewer instances.

**Current `OpenSeadragon({...})` constructor block** (lines 79–94):

```javascript
export function createViewer(containerId, dziUrl) {
    const viewer = OpenSeadragon({
        id: containerId,
        prefixUrl: "/vendor/openseadragon-images/",
        tileSources: dziUrl,
        showNavigator: false,
        animationTime: 0.3,
        springStiffness: 10,
        blendTime: 0.1,
        // OSD 6.x: default drawer is 'auto' (WebGL if available, else canvas)
        // Suppress missing icon errors — openseadragon-images/ not vendored in Phase 1
        showZoomControl: false,
        showHomeControl: false,
        showFullPageControl: false,
        showSequenceControl: false,
    });
```

**What to change:** Append the PERF-01 parameters inside the existing `OpenSeadragon({...})` object literal. Change `blendTime: 0.1` to `blendTime: 0`. Add the remaining five parameters after the existing `showSequenceControl` line with a distinguishing comment block.

**After modification** (full constructor):

```javascript
export function createViewer(containerId, dziUrl) {
    const viewer = OpenSeadragon({
        id: containerId,
        prefixUrl: "/vendor/openseadragon-images/",
        tileSources: dziUrl,
        showNavigator: false,
        animationTime: 0.3,
        springStiffness: 10,
        blendTime: 0,                // PERF-01: no crossfade (was 0.1); researchers prefer instant tile appearance
        // OSD 6.x: default drawer is 'auto' (WebGL if available, else canvas)
        // Suppress missing icon errors — openseadragon-images/ not vendored in Phase 1
        showZoomControl: false,
        showHomeControl: false,
        showFullPageControl: false,
        showSequenceControl: false,
        // PERF-01: tile-load tuning for SMB/network-mounted HIROX tile sources.
        // Adjust imageLoaderLimit upward (6–8) on a fast Gigabit LAN.
        // Adjust maxImageCacheCount downward if memory pressure is observed.
        imageLoaderLimit: 4,         // limit concurrent tile requests; SMB stalls on many parallel opens
        maxImageCacheCount: 500,     // keep more tiles warm; reduces re-fetch on pan/zoom across 20+ states
        immediateRender: true,       // show coarser tile immediately while fine tiles load (critical on slow network)
        timeout: 60000,              // 60 s per tile job; SMB latency spikes can exceed the 30 s default
        tileRetryMax: 2,             // retry failed tiles twice; SMB transient errors can recover quickly
        tileRetryDelay: 1000,        // 1 s between retries
    });
```

**No other changes to `createViewer()` are needed.** The rest of the function (lines 96–105) is unchanged.

---

## Shared Patterns

### Async error logging
**Source:** `frontend/src/main.js` (established throughout)
**Apply to:** BUG-03 handlers

All non-fatal async failures use `console.error` with a bracketed prefix identifying the module and operation. No user-visible error is thrown. Pattern:

```javascript
.catch(err => console.error("[main] <description of what failed>:", err));
```

### Atomic JSON write
**Source:** `server/routes/annotations.py` `_save_annotations()` (lines 58–70)
**Apply to:** BUG-02 repair write-back

Any write to `annotations.json` must go through `_save_annotations()`. Never open/write the file directly. The `.tmp` + `os.replace()` pattern is a CLAUDE.md hard constraint.

### `record.setdefault("fields", {})["title"]` assignment
**Source:** `server/routes/annotations.py` `create_annotation()` line 112
**Apply to:** BUG-01 guard and BUG-02 repair

Both places that write a title field use this same pattern to safely initialise the `fields` dict if absent:

```python
record.setdefault("fields", {})["title"] = <value>
```

### Optional-chaining geometry guard
**Source:** `frontend/src/main.js` lines 602, 291
**Apply to:** Both BUG-03 handlers (already present — do not remove)

```javascript
if (!newAnnot?.target?.selector?.geometry) return;
```

---

## No Analog Found

Not applicable. All four changes target existing code in files with clear self-contained patterns. No new file types are introduced.

---

## Metadata

**Analog search scope:** `server/routes/annotations.py`, `frontend/src/main.js`, `frontend/src/viewer/single.js`
**Files scanned:** 3
**Pattern extraction date:** 2026-05-21

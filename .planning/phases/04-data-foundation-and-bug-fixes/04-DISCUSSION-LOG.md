# Phase 4: Data Foundation and Bug Fixes - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-05-21
**Phase:** 04-data-foundation-and-bug-fixes
**Areas discussed:** BUG-01 server guard, BUG-02 repair trigger, BUG-03 resize sync detail, PERF-01 param location

---

## BUG-01: Server Guard

| Option | Description | Selected |
|--------|-------------|----------|
| Add server guard | In create_annotation: if linked_annotation_id is set and title is empty, look up partner and copy its title. Belt-and-suspenders. | ✓ |
| JS fix only | Trust the client pre-fill. Simpler; works as long as no future code path forgets to pre-fill. | |

**User's choice:** Add server guard
**Notes:** —

---

| Option | Description | Selected |
|--------|-------------|----------|
| Fall through to auto-number (Recommended) | If partner not yet in list, assign next LA number. Non-blocking, consistent with three-step creation sequence. | ✓ |
| Return HTTP 422 | Require partner to exist before dependent record. Would break POST left → POST right → PUT left sequence. | |

**User's choice:** Fall through to auto-number
**Notes:** —

---

## BUG-02: Repair Trigger

| Option | Description | Selected |
|--------|-------------|----------|
| GET /annotations (lazy) | Repair on first load per series. No startup delay. Researcher never encounters corrupt state. | ✓ |
| Server startup scan | Eager scan at boot time. Adds startup latency proportional to number of series. | |
| Standalone migration script | Explicit, one-time run. Requires researcher to remember to run it. | |

**User's choice:** GET /annotations (lazy)
**Notes:** —

---

| Option | Description | Selected |
|--------|-------------|----------|
| Lower number wins | Take min(LA001, LA002) → both become LA001. Preserves earliest-assigned label. | ✓ |
| Left-state title wins | Record in earlier state keeps its title. Requires loading series order. | |
| Higher number wins | Take max — avoids gaps but less intuitive. | |

**User's choice:** Lower number wins
**Notes:** —

---

| Option | Description | Selected |
|--------|-------------|----------|
| Re-scan every GET | Simple, O(n), idempotent — no write if titles already match. | ✓ |
| Write a marker after first repair | Add "migrated_v2" flag to annotations.json. Avoids scan cost but adds schema complexity. | |

**User's choice:** Re-scan every GET
**Notes:** —

---

## BUG-03: Resize Sync Detail

| Option | Description | Selected |
|--------|-------------|----------|
| Shape moves immediately, server confirms async | Annotorious updates shape on drag. PUTs in background. console.error on failure, no revert. | ✓ |
| Shape held until server confirms | Current behavior — lag visible on slow network drives. | |

**User's choice:** Shape moves immediately, server confirms async
**Notes:** —

---

| Option | Description | Selected |
|--------|-------------|----------|
| Update partner shape directly | Remove + add Annotorious annotation on right viewer. Guard: currentRightStateId === partner.state_id. No flicker. | ✓ |
| Full _refreshRightAnnotations | Simpler code but triggers server GET and re-renders everything — visible flicker on slow drives. | |

**User's choice:** Update partner shape directly
**Notes:** —

---

| Option | Description | Selected |
|--------|-------------|----------|
| Fix both symmetrically | Apply same pattern to onAnnotationUpdate (left) and _rightUpdateHandler (right). | ✓ |
| Left-to-right only | Leave right-pane resize handler as sequential. Known gap. | |

**User's choice:** Fix both symmetrically
**Notes:** —

---

## PERF-01: Param Location

| Option | Description | Selected |
|--------|-------------|----------|
| Hardcoded defaults in viewer/single.js | Good defaults, documented comment. No new API endpoint. | ✓ |
| Configurable via config.toml | Museum staff can tune. Requires new /api/config endpoint — scope beyond PERF-01. | |

**User's choice:** Hardcoded defaults in viewer/single.js
**Notes:** —

---

| Option | Description | Selected |
|--------|-------------|----------|
| You decide (delegated to planner) | Let researcher/planner pick based on OSD docs. | ✓ |
| imageLoaderLimit only | Minimal change, most common network bottleneck. | |
| Full set: limit + cache + render | imageLoaderLimit, maxImageCacheCount, immediateRender, blendTime=0. | |

**User's choice:** You decide
**Notes:** Likely candidates noted: imageLoaderLimit, maxImageCacheCount, immediateRender: true, blendTime: 0

---

| Option | Description | Selected |
|--------|-------------|----------|
| Both viewers | createViewer() used for both; params apply automatically. | ✓ |
| Left viewer only | No reason to treat viewers differently. | |

**User's choice:** Both viewers
**Notes:** —

---

## Claude's Discretion

- **PERF-01 specific values**: Planner to choose exact OSD param values based on OSD 6.x documentation for network-mounted tile sources. Likely: imageLoaderLimit, maxImageCacheCount, immediateRender: true, blendTime: 0.

## Deferred Ideas

None — discussion stayed within phase scope.

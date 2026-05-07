---
phase: 02-annotation-comparison
reviewed: 2026-05-07T00:00:00Z
depth: standard
files_reviewed: 2
files_reviewed_list:
  - frontend/src/main.js
  - frontend/src/annotations/sidebar.js
findings:
  critical: 1
  warning: 3
  info: 2
  total: 6
status: issues_found
---

# Phase 2: Code Review Report (Plans 02-25 / 02-26)

**Reviewed:** 2026-05-07
**Depth:** standard
**Files Reviewed:** 2
**Status:** issues_found

## Summary

Review covers the two specific change sets from plans 02-25 and 02-26:

- **02-25 (main.js):** Added `request-annotations` handler to `_broadcastChannel.onmessage`; added `bc.postMessage({ type: "request-annotations" })` in `_initSidebarPopout()`; added `_broadcastAnnotations()` at the end of `_refreshRightAnnotations()` and `_exitComparisonMode()`.
- **02-26 (sidebar.js):** Added `linkedRef` IIFE block to `_makeSidebarItem()` mirroring the pattern already in `renderSidebarList()`.

The broadcast request/response round-trip logic in 02-25 is functionally correct for the main flow. The `linkedRef` block in 02-26 is structurally sound for the main window but silently produces no output in the pop-out window due to store isolation — a defect that is also present in the identical pattern already in `renderSidebarList()`. The pre-existing `_escapeHtml` function is missing double-quote escaping; all four HTML attribute call sites (including the one introduced by 02-26) are exposed to attribute-injection XSS.

---

## Critical Issues

### CR-01: `_escapeHtml` does not escape `"` — attribute injection XSS in `title=` and `aria-label=` attributes

**File:** `frontend/src/annotations/sidebar.js:49, 264, 215, 218` and `frontend/src/main.js:37`

**Issue:** Both copies of `_escapeHtml` (sidebar.js line 283, main.js line 37) escape only `&`, `<`, and `>`. They do not escape `"`. All call sites that embed the result inside a double-quoted HTML attribute in an `innerHTML` template string are vulnerable to attribute injection.

The affected attributes are:

- `sidebar.js:49` — `title="${_escapeHtml(title)}"` in `renderSidebarList` (user-controlled annotation title)
- `sidebar.js:264` — `title="${_escapeHtml(title)}"` in `_makeSidebarItem` (new in 02-26; same issue)
- `sidebar.js:215` — `aria-label="Jump to left state: ${_escapeHtml(leftRecord.state_id)}"` in `_makeComparisonPairItem`
- `sidebar.js:218` — `aria-label="Jump to right state: ${_escapeHtml(rightRecord.state_id)}"` in `_makeComparisonPairItem`

An annotation title of `foo" onmouseover="alert(document.cookie)` produces:
```html
<span class="sidebar-item-title" title="foo" onmouseover="alert(document.cookie)"">
```
This is an XSS via event-handler injection. Annotation titles are user-controlled input persisted to `annotations.json` and re-displayed across sessions.

**Fix:** Add `"` (and defensively `'`) escaping to both copies of `_escapeHtml`:

```js
// sidebar.js line 283 and main.js line 37 — replace both:
function _escapeHtml(str) {
    return String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}
```

All existing and new call sites are then safe for both element content and attribute contexts.

---

## Warnings

### WR-01: `getAnnotationById` always returns `undefined` in the pop-out window — `linkedRef` silently renders empty for every linked annotation

**File:** `frontend/src/annotations/sidebar.js:39–43, 254–258`

**Issue:** The `linkedRef` IIFE in both `renderSidebarList` (lines 37–44, pre-existing) and `_makeSidebarItem` (lines 252–259, new in 02-26) calls `getAnnotationById(record.linked_annotation_id)` to look up the partner annotation's title and state for the "Linked to: …" line.

In the pop-out window, `sidebar.js` is a fresh module with its own isolated import of `store.js`. The pop-out never calls `loadAnnotations()` — it only receives raw annotation objects over `BroadcastChannel`. Consequently `getAnnotationById()` returns `undefined` for every lookup, the `if (!partner) return ""` branch fires, and `linkedRef` is always `""`. No error is thrown; the feature is just invisible.

The defect exists in the pre-existing `renderSidebarList` code and is now replicated in `_makeSidebarItem`. It affects every pop-out user who views linked annotations in either single-state or comparison mode.

**Fix:** Embed the partner data in the broadcast payload so the pop-out does not need to query its empty store. In `_broadcastAnnotations()`, enrich annotations before sending:

```js
function _broadcastAnnotations() {
    if (!_broadcastChannel || !currentLeftStateId) return;

    const enrich = (annots) => annots.map(a => {
        if (!a.linked_annotation_id) return a;
        const partner = getAnnotationById(a.linked_annotation_id);
        if (!partner) return a;
        return {
            ...a,
            _partnerTitle: partner.fields?.title || partner.id,
            _partnerStateId: partner.state_id,
        };
    });

    const annotations = enrich(getAnnotationsForState(currentLeftStateId));
    if (isComparisonMode && currentRightStateId) {
        const rightAnnotations = enrich(getAnnotationsForState(currentRightStateId));
        _broadcastChannel.postMessage({
            type: "annotations-update",
            annotations,
            isComparisonMode: true,
            rightAnnotations,
            leftStateId: currentLeftStateId,
            rightStateId: currentRightStateId,
        });
    } else {
        _broadcastChannel.postMessage({ type: "annotations-update", annotations });
    }
}
```

Then in the `linkedRef` IIFE, fall back to the enriched fields when `getAnnotationById` returns `undefined`:

```js
const linkedRef = isLinked
    ? (() => {
        const partner = getAnnotationById(record.linked_annotation_id);
        const partnerTitle = partner?.fields?.title || partner?.id || record._partnerTitle || record.linked_annotation_id;
        const partnerStateId = partner?.state_id || record._partnerStateId || "";
        if (!partnerTitle) return "";
        return `<span class="sidebar-item-linked-ref">Linked to: ${_escapeHtml(partnerTitle)} (${_escapeHtml(partnerStateId)})</span>`;
      })()
    : "";
```

Apply to both the `renderSidebarList` and `_makeSidebarItem` versions.

### WR-02: `_makeSidebarItem` hardcodes shape symbol as `▭` — point annotations in comparison-mode unpaired sections show the wrong symbol

**File:** `frontend/src/annotations/sidebar.js:250`

**Issue:** `_makeSidebarItem` unconditionally sets `const shapeSymbol = "▭"` regardless of `record.type`. `renderSidebarList` at line 28 correctly uses `record.type === "point" ? "●" : "▭"`. Unpaired point annotations appearing in the Left State and Right State sections of `renderComparisonSidebarList` will display the rectangle symbol instead of the point symbol.

This pre-existing defect in `_makeSidebarItem` was not introduced by 02-26, but that plan touched the function and is the natural moment to repair the parity gap.

**Fix:**
```js
// sidebar.js line 250 — replace:
const shapeSymbol = "▭";
// with:
const shapeSymbol = record.type === "point" ? "●" : "▭";
```

### WR-03: `_makeSidebarItem` omits the modification timestamp — comparison-mode unpaired sections show no `modified` date

**File:** `frontend/src/annotations/sidebar.js:261–269`

**Issue:** `renderSidebarList` computes and renders a `<span class="sidebar-item-timestamp">` for annotations that carry a `modified` field (lines 33–35, 54). `_makeSidebarItem` does not compute or render this field. Annotations in the unpaired Left/Right sections of comparison mode never show their modification time, creating an inconsistent experience relative to single-state view.

Pre-existing omission, same natural fix point as WR-02.

**Fix:** Add the timestamp block to `_makeSidebarItem`:

```js
// After `const shapeSymbol` declarations, add:
const modified = record.modified
    ? `Modified ${record.modified.slice(0, 16).replace("T", " ")}`
    : "";

// In li.innerHTML template, after the tags line:
${modified ? `<span class="sidebar-item-timestamp">${modified}</span>` : ""}
```

---

## Info

### IN-01: Redundant condition `isLinked && record.linked_annotation_id` in both `linkedRef` IIFEs

**File:** `frontend/src/annotations/sidebar.js:37, 252`

**Issue:** `isLinked` is defined as `!!record.linked_annotation_id` on the preceding line in both functions. The ternary guard `isLinked && record.linked_annotation_id ? ... : ""` repeats the same test twice. The double-check adds no correctness value (both terms evaluate identically for any non-empty-string UUID or `null`) and may mislead future maintainers into thinking a falsy-but-non-null value for `linked_annotation_id` is an intentional extra case.

**Fix:** Simplify to just `isLinked`:
```js
const linkedRef = isLinked
    ? (() => { ... })()
    : "";
```

### IN-02: `request-annotations` response is a silent no-op if the pop-out opens before the main window finishes `loadSeries()`

**File:** `frontend/src/main.js:475, 53`

**Issue:** The pop-out sends `{ type: "request-annotations" }` at line 475 immediately after wiring `bc.onmessage`. The main window receives this in its `_broadcastChannel.onmessage` handler and calls `_broadcastAnnotations()`. However, `_broadcastAnnotations()` guards with `if (!_broadcastChannel || !currentLeftStateId) return` at line 53. If the pop-out is opened during the narrow window between the `_broadcastChannel` assignment (line 773) and the completion of `loadSeries()` (line 837), `currentLeftStateId` is still `null` and the response is silently dropped.

The pop-out stays at "Waiting for main window…" until `_refreshAnnotations` fires naturally as part of series load. This recovers on its own — no data is lost — but the "request-annotations" optimisation introduced in 02-25 does not help for this timing window.

No code change is required for v1 internal use. Noted so the assumption is explicit.

---

_Reviewed: 2026-05-07_
_Reviewer: Claude (gsd-code-reviewer)_
_Depth: standard_

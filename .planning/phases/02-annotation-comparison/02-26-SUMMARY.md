---
plan: 02-26
phase: 02-annotation-comparison
status: complete
completed: 2026-05-07
files_modified: [frontend/src/annotations/sidebar.js]
key_files:
  created: []
  modified: [frontend/src/annotations/sidebar.js]
---

# Plan 02-26: Partner Title + State Display in _makeSidebarItem (Gap 20)

## What Was Built

Two edits to `frontend/src/annotations/sidebar.js` — the `_makeSidebarItem` function now shows the same `sidebar-item-linked-ref` span as `renderSidebarList`, so unpaired linked annotations in comparison mode show which other state their partner belongs to.

## Changes Made

**Edit 1** — Added `linkedRef` IIFE block after `const shapeSymbol = "▭"` inside `_makeSidebarItem`:
```javascript
const linkedRef = isLinked && record.linked_annotation_id
    ? (() => {
        const partner = getAnnotationById(record.linked_annotation_id);
        if (!partner) return "";
        const partnerTitle = partner.fields?.title || partner.id;
        return `<span class="sidebar-item-linked-ref">Linked to: ${_escapeHtml(partnerTitle)} (${_escapeHtml(partner.state_id)})</span>`;
      })()
    : "";
```

**Edit 2** — Added `${linkedRef}` interpolation to the `li.innerHTML` template after the tags line.

Both `partnerTitle` and `partner.state_id` are passed through `_escapeHtml()` — matches the XSS mitigation pattern used in `renderSidebarList`.

## Verification

- `grep -c "sidebar-item-linked-ref" sidebar.js` → 2 ✓
- `grep -c "linkedRef" sidebar.js` returns multiple lines in both renderSidebarList and _makeSidebarItem ✓
- `grep -c "getAnnotationById" sidebar.js` → 3 (import + renderSidebarList + _makeSidebarItem) ✓
- `${linkedRef}` interpolated in _makeSidebarItem li.innerHTML template ✓
- `_escapeHtml` called on both partnerTitle and partner.state_id ✓

## Self-Check: PASSED

All three must-have truths satisfied:
- Unpaired linked annotations show "Linked to: <partner title> (<partner state_id>)" ✓
- The span class is `sidebar-item-linked-ref` matching the plan spec ✓
- Annotations without a link show nothing extra (linkedRef → empty string) ✓

---
slug: export-bugfixes
date: 2026-05-11
status: complete
---

# Summary: export-bugfixes

All three fixes applied and committed.

## Changes

- `server/routes/export.py`: removed direct coords["w"]/coords["h"] from _merge_linked_pairs rows; added "coords" key; _build_csv reads w/h via .get(); ZIP loop passes row["coords"] directly; _build_thumbnail guards missing dimensions. Added import re and _sanitize_zip_component/_ZIP_UNSAFE for ZIP-slip fix; _thumbnail_filename now sanitises both components.
- `frontend/src/main.js`: post-reorder renderFilmstrip callback now sets currentLeftStateId, calls updateFormContext(), and calls _refreshAnnotations() — matching the original loadSeries callback.

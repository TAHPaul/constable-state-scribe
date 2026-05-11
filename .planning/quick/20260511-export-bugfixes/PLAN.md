---
slug: export-bugfixes
date: 2026-05-11
status: complete
---

# Quick Task: export-bugfixes

Fix three bugs identified in the v1 milestone audit (CR-01, CR-02) and verification report.

## Tasks

1. Remove point annotation code paths from export.py: replace direct coords["w"]/coords["h"] access in _merge_linked_pairs with stored "coords" dict; update _build_csv to read from row["coords"]; pass row["coords"] directly to _build_thumbnail in ZIP loop; add guard in _build_thumbnail for missing w/h (returns None).
2. Fix ZIP-slip in _thumbnail_filename: sanitise annotation_id and state_id with _sanitize_zip_component() (regex strips /\:*?"<>| and .. sequences) before using as ZIP entry path.
3. Fix post-reorder filmstrip callback in main.js: add currentLeftStateId = state.id, updateFormContext(currentSeriesId, state.id), and _refreshAnnotations(state.id) — mirroring the original loadSeries callback.

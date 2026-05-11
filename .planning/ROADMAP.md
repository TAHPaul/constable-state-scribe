# Roadmap: Constable State Scribe

## Milestones

- [x] **v1 (2026-05-11)** — Complete annotation and comparison tool with archival export: HIROX tile server + OSD viewer, full annotation CRUD, side-by-side comparison with linked annotations, CSV + ZIP export — [archive](.planning/milestones/v1-ROADMAP.md)

---

## v2 (Next Milestone)

> Not yet planned. Run `/gsd-new-milestone` to define goals, requirements, and roadmap.

**Candidate items from v1 tech debt and deferred requirements:**
- PDF annotation report (pdfmake) — deferred from v1 per D-08/D-12
- Tile paste stride fix for DZI Overlap > 0 (WR-01) — thumbnail pixel-accuracy
- state_id safe_path validation in _build_thumbnail (CR-03)
- ValueError/TypeError guard for malformed DZI dimensions in _build_thumbnail (WR-03)
- State metadata fields (date, title, provenance per state)
- Image registration integration seam (applied mathematics department parallel project)

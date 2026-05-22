# Phase 7: Export Restructure - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-05-22
**Phase:** 07-export-restructure
**Areas discussed:** Crop filenames & CSV cross-reference, Metadata export structure, Quality selector UI

---

## Crop Filenames & CSV Cross-Reference

### Q1: Linked pair crop naming convention

| Option | Description | Selected |
|--------|-------------|----------|
| `LA001_state-01.jpg` + `LA001_state-02.jpg` | State ID suffix makes provenance unambiguous — each crop traceable to its state. Consistent with existing independent annotation convention. | ✓ |
| `LA001a.jpg` + `LA001b.jpg` | Shorter, cleaner. 'a' = primary, 'b' = secondary. Less explicit about which state each crop belongs to. | |
| `LA001_{series_id_state-01}.jpg` | Verbose — includes series context for standalone use outside the archive. | |

**User's choice:** `{annotation_id}_{state_id}.jpg` pattern
**Notes:** Consistency with existing independent annotation filename convention was the deciding factor.

---

### Q2: CSV crop_filename column

| Option | Description | Selected |
|--------|-------------|----------|
| Add crop_filename column | Explicit machine-readable cross-reference. Linked pairs: two filenames separated by `; `. | ✓ |
| No new column — shared annotation_id is enough | Annotation_id already matches filename stem. README explains convention. Keeps D-06 column order stable. | |

**User's choice:** Add `crop_filename` column
**Notes:** Explicit cross-reference preferred over convention-based lookup.

---

## Metadata Export Structure

### Q1: states.csv structure

| Option | Description | Selected |
|--------|-------------|----------|
| One row per state, fixed columns | Always 8 columns: state_id + 6 default fields + notes. Predictable but drops custom fields. | |
| One row per state, dynamic columns from project.json | Columns from state_metadata_fields keys — reflects actual schema including customisations. | ✓ (after follow-up) |
| Two files: states.csv + state_notes.txt | Separates tabular from free-text. More files to manage. | |

**Follow-up Q:** Fixed 6 defaults or driven by project.json?

| Option | Description | Selected |
|--------|-------------|----------|
| Driven by project.json fields | Reflects actual schema at export time — customisations honoured. README explains source. | ✓ |
| Hardcode 6 default fields | Simple, consistent. Custom fields silently dropped. | |

**Notes:** User initially selected "fixed columns" but on follow-up clarifying that fields are configurable, chose project.json-driven columns. Planner note: column schema is determined at export time by reading project.json.state_metadata_fields.

---

### Q2: Series notes placement

| Option | Description | Selected |
|--------|-------------|----------|
| `metadata/series_notes.txt` | Keeps all metadata together. Flat text, self-evident. | ✓ |
| Appended to README.txt | One fewer file. Muddies README as structural doc. | |
| Both: metadata/series_notes.txt AND mention in README | Maximum discoverability. Slight duplication. | |

**User's choice:** `metadata/series_notes.txt`
**Notes:** Clean separation — metadata directory holds all metadata.

---

## Quality Selector UI

### Q1: Quality control presentation

| Option | Description | Selected |
|--------|-------------|----------|
| Three preset buttons: Low/Medium/High | Matches existing scope toggle pattern. Low=75, Medium=85 (default), High=95. | ✓ |
| Numeric slider 75–95 | More precise. Requires new slider component — none in export panel today. | |

**User's choice:** Preset buttons (Low/Medium/High)
**Notes:** Qualitative labels suit the researcher's mental model better than raw JPEG quality numbers.

---

### Q2: API transport for quality

| Option | Description | Selected |
|--------|-------------|----------|
| Query param `?quality=75` on existing endpoint | Clean extension — export.js already builds URL with query params. Server default=85. | ✓ |
| New /export/zip/v2 endpoint | Cleaner versioning. No external callers to break anyway. | |

**User's choice:** Query param on existing endpoint
**Notes:** No versioning needed — same endpoint, new optional param.

---

## Claude's Discretion

- `manifest.txt` format: `{sha256hash}  {filepath}` (two-space separator, GNU sha256sum-compatible) — user did not specify, Claude chose industry-standard format.
- Empty `metadata/series_notes.txt` still included when series notes are absent — consistent, predictable archive structure.
- Crop not generated (missing DZI): filename still listed in `crop_filename` CSV column; README notes what this means.

## Deferred Ideas

None surfaced during discussion.

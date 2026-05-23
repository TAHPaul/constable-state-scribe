"""Tests for export.py helper functions — Phase 7 refactoring (TDD RED gate).

Covers:
1. _merge_linked_pairs: complete linked pair → 2 rows, D-01 crop_filename
2. _merge_linked_pairs: orphan linked annotation → 1 row, D-02 crop_filename
3. _merge_linked_pairs: independent annotation → 1 row, D-02 crop_filename
4. _build_csv: header includes "crop_filename" as last column
5. _build_csv: linked pair collapses to 1 CSV row with both filenames joined by "; "
"""
import csv
import io
from datetime import datetime, timezone

import pytest

from server.routes.export import _build_csv, _merge_linked_pairs


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _ts(offset: int = 0) -> str:
    """Return a deterministic ISO timestamp string (UTC). offset shifts seconds."""
    return f"2026-05-01T12:00:{offset:02d}+00:00"


def _make_annotation(
    ann_id: str,
    state_id: str,
    title: str,
    linked_annotation_id: str | None = None,
    created_offset: int = 0,
) -> dict:
    return {
        "id": ann_id,
        "type": "rectangle",
        "state_id": state_id,
        "series_id": "test-series",
        "coords": {"x": 10, "y": 20, "w": 100, "h": 50},
        "fields": {"title": title, "tags": [], "note": ""},
        "linked_annotation_id": linked_annotation_id,
        "created": _ts(created_offset),
        "modified": _ts(created_offset),
    }


# ---------------------------------------------------------------------------
# Test 1: Complete linked pair → 2 rows with D-01 crop_filenames
# ---------------------------------------------------------------------------

class TestMergeLinkedPairsCompletePair:
    """_merge_linked_pairs returns exactly 2 rows for a complete linked pair."""

    def _make_pair(self):
        ann1 = _make_annotation(
            "uuid-primary", "state-01", "LA001",
            linked_annotation_id="uuid-secondary",
            created_offset=0,
        )
        ann2 = _make_annotation(
            "uuid-secondary", "state-02", "LA001",
            linked_annotation_id="uuid-primary",
            created_offset=1,
        )
        return [ann1, ann2]

    def test_returns_two_rows(self):
        rows = _merge_linked_pairs(self._make_pair())
        assert len(rows) == 2, f"Expected 2 rows for a complete linked pair, got {len(rows)}"

    def test_d01_crop_filename_primary(self):
        """Primary row: crop_filename = {annotation_id}_{state_id}.jpg (D-01)."""
        rows = _merge_linked_pairs(self._make_pair())
        state_ids = {r["_primary_state_id"] for r in rows}
        assert "state-01" in state_ids
        assert "state-02" in state_ids

    def test_d01_crop_filename_format(self):
        """Both rows carry D-01-formatted crop_filename fields."""
        rows = _merge_linked_pairs(self._make_pair())
        filenames = {r["crop_filename"] for r in rows}
        assert "LA001_state-01.jpg" in filenames, f"Missing LA001_state-01.jpg in {filenames}"
        assert "LA001_state-02.jpg" in filenames, f"Missing LA001_state-02.jpg in {filenames}"

    def test_is_linked_true(self):
        rows = _merge_linked_pairs(self._make_pair())
        for r in rows:
            assert r["_is_linked"] is True


# ---------------------------------------------------------------------------
# Test 2: Orphan linked annotation (partner missing) → 1 row, D-02 filename
# ---------------------------------------------------------------------------

class TestMergeLinkedPairsOrphan:
    def _make_orphan(self):
        return [
            _make_annotation(
                "uuid-orphan", "state-01", "LA002",
                linked_annotation_id="uuid-missing",
            )
        ]

    def test_returns_one_row(self):
        rows = _merge_linked_pairs(self._make_orphan())
        assert len(rows) == 1

    def test_d02_crop_filename(self):
        """Orphan: crop_filename = {state_id}_{title}.jpg (D-02)."""
        rows = _merge_linked_pairs(self._make_orphan())
        assert rows[0]["crop_filename"] == "state-01_LA002.jpg"

    def test_is_linked_false(self):
        rows = _merge_linked_pairs(self._make_orphan())
        assert rows[0]["_is_linked"] is False


# ---------------------------------------------------------------------------
# Test 3: Independent annotation → 1 row, D-02 filename
# ---------------------------------------------------------------------------

class TestMergeLinkedPairsIndependent:
    def _make_independent(self):
        return [
            _make_annotation("uuid-ia", "state-03", "IA001")
        ]

    def test_returns_one_row(self):
        rows = _merge_linked_pairs(self._make_independent())
        assert len(rows) == 1

    def test_d02_crop_filename(self):
        rows = _merge_linked_pairs(self._make_independent())
        assert rows[0]["crop_filename"] == "state-03_IA001.jpg"

    def test_is_linked_false(self):
        rows = _merge_linked_pairs(self._make_independent())
        assert rows[0]["_is_linked"] is False


# ---------------------------------------------------------------------------
# Test 4: _build_csv header includes "crop_filename" as last column
# ---------------------------------------------------------------------------

class TestBuildCsvHeader:
    def test_crop_filename_last_column(self):
        rows_text = _build_csv([])
        reader = csv.reader(io.StringIO(rows_text))
        header = next(reader)
        assert header[-1] == "crop_filename", (
            f"Expected 'crop_filename' as last header column, got '{header[-1]}'. "
            f"Full header: {header}"
        )

    def test_all_d06_columns_present(self):
        rows_text = _build_csv([])
        reader = csv.reader(io.StringIO(rows_text))
        header = next(reader)
        for col in ["annotation_id", "type", "state_ids", "linked_to_id",
                    "x", "y", "width", "height", "tags", "note",
                    "created", "modified", "crop_filename"]:
            assert col in header, f"Missing column '{col}' in header {header}"


# ---------------------------------------------------------------------------
# Test 5: _build_csv linked pair collapses to 1 CSV row with both filenames
# ---------------------------------------------------------------------------

class TestBuildCsvLinkedPairCollapse:
    def _make_pair(self):
        ann1 = _make_annotation(
            "uuid-p1", "state-01", "LA001",
            linked_annotation_id="uuid-p2",
            created_offset=0,
        )
        ann2 = _make_annotation(
            "uuid-p2", "state-02", "LA001",
            linked_annotation_id="uuid-p1",
            created_offset=1,
        )
        return [ann1, ann2]

    def test_one_data_row_for_linked_pair(self):
        csv_text = _build_csv(self._make_pair())
        reader = csv.reader(io.StringIO(csv_text))
        next(reader)  # skip header
        data_rows = list(reader)
        assert len(data_rows) == 1, (
            f"Expected 1 CSV data row for a linked pair, got {len(data_rows)}"
        )

    def test_crop_filename_contains_both_files(self):
        csv_text = _build_csv(self._make_pair())
        reader = csv.DictReader(io.StringIO(csv_text))
        rows = list(reader)
        assert len(rows) == 1
        crop_field = rows[0]["crop_filename"]
        assert "LA001_state-01.jpg" in crop_field, f"Missing primary crop in: {crop_field}"
        assert "LA001_state-02.jpg" in crop_field, f"Missing secondary crop in: {crop_field}"
        assert "; " in crop_field, f"Expected '; ' separator in: {crop_field}"

import json
import os
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional
from uuid import uuid4

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from server.config import get_settings
from server.routes.series import safe_path


class AnnotationPayload(BaseModel):
    """Minimal schema for annotation POST and PUT payloads.

    Validates that required fields are present so structurally invalid annotations
    cannot be persisted and crash the frontend (WR-03).
    """

    type: str
    state_id: str
    series_id: str
    coords: dict[str, Any]
    fields: dict[str, Any] = {}
    linked_annotation_id: Optional[str] = None
    auto_number_prefix: Optional[str] = None  # "LA" for linked pairs, "IA" for independent (default)


class NotesPayload(BaseModel):
    """Schema for PUT /api/series/{series_id}/notes.

    state_notes: per-state structured metadata keyed by state_id.
    series_notes: free-text note applying to the whole series.
    """

    state_notes: dict[str, Any] = {}
    series_notes: str = ""


router = APIRouter(prefix="/api")


def _annotations_path(series_id: str) -> Path:
    """Return path to annotations.json for the given series.

    Raises HTTP 400 if series_id contains a traversal attempt (via safe_path).
    Raises HTTP 404 if the series directory does not exist.
    """
    settings = get_settings()
    series_dir = safe_path(settings.image_root, series_id)
    if not series_dir.is_dir():
        raise HTTPException(status_code=404, detail=f"Series not found: {series_id}")
    return series_dir / "annotations.json"


def _read_annotations_file(series_id: str) -> dict:
    """Read the full annotations.json file and return a normalised keyed-object (v2 format).

    Handles both v1 (flat JSON array) and v2 (keyed object with annotations, state_notes,
    series_notes) files transparently.  Never calls _repair_linked_titles() — that is
    the responsibility of _load_annotations().

    Returns a dict with keys: "annotations" (list), "state_notes" (dict), "series_notes" (str).
    When the file does not exist, returns the same structure with empty defaults.
    """
    path = _annotations_path(series_id)
    if not path.exists():
        return {"annotations": [], "state_notes": {}, "series_notes": ""}
    try:
        decoded = json.loads(path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError) as e:
        raise HTTPException(status_code=500, detail=f"Cannot read annotations.json: {e}")
    if isinstance(decoded, list):
        # v1 flat-list file — wrap into v2 keyed-object
        return {"annotations": decoded, "state_notes": {}, "series_notes": ""}
    # v2 keyed-object — default any missing keys
    decoded.setdefault("annotations", [])
    decoded.setdefault("state_notes", {})
    decoded.setdefault("series_notes", "")
    return decoded


def _load_annotations(series_id: str) -> list:
    """Load annotations list from disk. Returns [] when no file exists.

    BUG-02 lazy repair: after loading, calls _repair_linked_titles() to normalise
    any mismatched linked-pair titles and atomically re-saves if changes were made.
    """
    data = _read_annotations_file(series_id)
    annotations = data["annotations"]
    annotations, changed = _repair_linked_titles(annotations)
    if changed:
        _save_annotations(series_id, annotations, _existing_data=data)
    return annotations


def _save_annotations(series_id: str, annotations: list, _existing_data: dict | None = None):
    """Atomically write annotations list to disk, preserving state_notes and series_notes.

    Pass _existing_data when the caller already holds the full file dict (avoids a
    second read and eliminates the TOCTOU window between load and save).
    When _existing_data is None, reads via _read_annotations_file() as before.
    Writes atomically via .tmp → os.replace() (CLAUDE.md constraint).
    """
    path = _annotations_path(series_id)
    full_dict = _existing_data if _existing_data is not None else _read_annotations_file(series_id)
    full_dict["annotations"] = annotations
    tmp = path.with_suffix(".tmp")
    try:
        tmp.write_text(json.dumps(full_dict, indent=2), encoding="utf-8")
        os.replace(tmp, path)
    except OSError as e:
        raise HTTPException(status_code=500, detail=f"Failed to write annotations.json: {e}")


@router.get("/series/{series_id}/annotations")
async def get_annotations(series_id: str):
    """Return all annotations for a series. Returns [] when no annotations.json exists."""
    return _load_annotations(series_id)


@router.get("/series/{series_id}/notes")
async def get_notes(series_id: str):
    """Return state and series notes for a series.

    Works on both v1 flat-list and v2 keyed-object annotations.json files —
    v1 files return empty defaults; no disk write occurs.
    """
    data = _read_annotations_file(series_id)
    return {"state_notes": data["state_notes"], "series_notes": data["series_notes"]}


@router.put("/series/{series_id}/notes")
async def update_notes(series_id: str, payload: NotesPayload):
    """Replace state_notes and series_notes for a series; annotations array is untouched.

    Reads the full annotations file first to preserve the annotations array, then
    writes atomically via .tmp -> os.replace() (CLAUDE.md: atomic writes).
    Series_id path traversal is mitigated by _annotations_path() -> safe_path() (T-06P1-02).
    """
    path = _annotations_path(series_id)
    full_dict = _read_annotations_file(series_id)
    full_dict["state_notes"] = payload.state_notes
    full_dict["series_notes"] = payload.series_notes
    tmp = path.with_suffix(".tmp")
    try:
        tmp.write_text(json.dumps(full_dict, indent=2), encoding="utf-8")
        os.replace(tmp, path)
    except OSError as e:
        raise HTTPException(status_code=500, detail=f"Failed to write annotations.json: {e}")
    return {"ok": True}


_LA_PATTERN = re.compile(r"^(LA|IA)(\d+)$")


def _repair_linked_titles(annotations: list) -> tuple[list, bool]:
    """BUG-02 lazy repair: normalise mismatched titles within linked pairs on load.

    P10 CONSTRAINT: only touches fields.title — never id or linked_annotation_id.

    For each linked pair, if the two titles differ but both match _LA_PATTERN,
    overwrite both with the title whose numeric suffix is the lower of the two.
    Pairs whose titles already match, or that contain non-pattern titles, are
    left untouched.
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
            continue

        t1 = record.get("fields", {}).get("title", "")
        t2 = partner.get("fields", {}).get("title", "")
        if t1 == t2:
            continue  # already consistent — do NOT set changed

        m1 = _LA_PATTERN.match(t1)
        m2 = _LA_PATTERN.match(t2)
        if not m1 or not m2:
            continue  # non-pattern title; leave untouched

        winning_num = min(int(m1.group(2)), int(m2.group(2)))
        # Use group(1) from whichever match produced the lower number
        winning_prefix = m1.group(1) if int(m1.group(2)) <= int(m2.group(2)) else m2.group(1)
        winning_title = (
            f"{winning_prefix}{winning_num:03d}" if winning_num <= 999 else f"{winning_prefix}{winning_num}"
        )

        # P10: assign only to fields.title
        record.setdefault("fields", {})["title"] = winning_title
        partner.setdefault("fields", {})["title"] = winning_title
        changed = True

    return annotations, changed


def _next_auto_number(annotations: list, prefix: str = "IA") -> str:
    """Return the next auto-number label for a new annotation.

    Format: {prefix}{NNN} where NNN is zero-padded to 3 digits up to 999,
    then plain integer above 999.

    Count is based on the number of UNIQUE titles already using this prefix.
    This ensures linked pairs (which share one title across two records) occupy
    a single counter slot — consecutive pairs are LA001, LA002, LA003 (Gap 18).
    """
    pattern = re.compile(r"^" + re.escape(prefix) + r"\d+$")
    existing = {
        a.get("fields", {}).get("title", "")
        for a in annotations
        if pattern.match(a.get("fields", {}).get("title", ""))
    }
    count = len(existing) + 1
    if count <= 999:
        return f"{prefix}{count:03d}"
    return f"{prefix}{count}"


@router.post("/series/{series_id}/annotations", status_code=201)
async def create_annotation(series_id: str, payload: AnnotationPayload):
    """Create a new annotation. Server assigns id, created, modified, and auto-number if title empty."""
    now = datetime.now(timezone.utc).isoformat()
    record = payload.model_dump()
    # Strip transport-only field before any persistence path
    auto_number_prefix = record.pop("auto_number_prefix", None)
    # Auto-number: load list once; assign title if empty (UAT gap D-19)
    annotations = _load_annotations(series_id)
    # BUG-01 guard (D-01/D-02): if this is the second POST in a linked pair and
    # no title was provided, copy the partner's title instead of auto-numbering.
    if (
        record.get("linked_annotation_id")
        and not record.get("fields", {}).get("title", "").strip()
    ):
        partner = next(
            (a for a in annotations if a["id"] == record["linked_annotation_id"]),
            None,
        )
        if partner:
            record.setdefault("fields", {})["title"] = partner.get("fields", {}).get("title", "")
    if not record.get("fields", {}).get("title", "").strip():
        prefix = auto_number_prefix or "IA"
        record.setdefault("fields", {})["title"] = _next_auto_number(annotations, prefix)
    record["id"] = str(uuid4())
    record["created"] = now
    record["modified"] = now
    annotations.append(record)
    _save_annotations(series_id, annotations)
    return record


@router.put("/series/{series_id}/annotations/{annotation_id}")
async def update_annotation(series_id: str, annotation_id: str, payload: AnnotationPayload):
    """Update an existing annotation. Preserves created timestamp; updates modified."""
    now = datetime.now(timezone.utc).isoformat()
    annotations = _load_annotations(series_id)
    idx = next((i for i, a in enumerate(annotations) if a["id"] == annotation_id), None)
    if idx is None:
        raise HTTPException(status_code=404, detail=f"Annotation not found: {annotation_id}")
    record = payload.model_dump()
    record.pop("auto_number_prefix", None)
    record["id"] = annotation_id
    record["created"] = annotations[idx].get("created", now)
    record["modified"] = now
    annotations[idx] = record
    _save_annotations(series_id, annotations)
    return record


@router.delete("/series/{series_id}/annotations/{annotation_id}", status_code=204)
async def delete_annotation(series_id: str, annotation_id: str):
    """Delete an annotation by id. Returns 204 No Content on success."""
    annotations = _load_annotations(series_id)
    filtered = [a for a in annotations if a["id"] != annotation_id]
    if len(filtered) == len(annotations):
        raise HTTPException(status_code=404, detail=f"Annotation not found: {annotation_id}")
    _save_annotations(series_id, filtered)

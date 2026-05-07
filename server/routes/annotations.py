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


def _load_annotations(series_id: str) -> list:
    """Load annotations list from disk. Returns [] when no file exists."""
    path = _annotations_path(series_id)
    if not path.exists():
        return []
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError) as e:
        raise HTTPException(status_code=500, detail=f"Cannot read annotations.json: {e}")


def _save_annotations(series_id: str, annotations: list):
    """Atomically write annotations list to disk.

    Writes to .tmp then os.replace() — POSIX atomic; concurrent partial writes
    cannot corrupt the live file (CLAUDE.md constraint: atomic writes via os.replace()).
    """
    path = _annotations_path(series_id)
    tmp = path.with_suffix(".tmp")
    try:
        tmp.write_text(json.dumps(annotations, indent=2), encoding="utf-8")
        os.replace(tmp, path)
    except OSError as e:
        raise HTTPException(status_code=500, detail=f"Failed to write annotations.json: {e}")


@router.get("/series/{series_id}/annotations")
async def get_annotations(series_id: str):
    """Return all annotations for a series. Returns [] when no annotations.json exists."""
    return _load_annotations(series_id)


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

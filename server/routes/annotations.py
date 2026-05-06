import json
import os
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, HTTPException

from server.config import get_settings
from server.routes.series import safe_path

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


@router.post("/series/{series_id}/annotations", status_code=201)
async def create_annotation(series_id: str, payload: dict):
    """Create a new annotation. Server assigns id, created, and modified timestamps."""
    now = datetime.now(timezone.utc).isoformat()
    payload["id"] = str(uuid4())
    payload["created"] = now
    payload["modified"] = now
    annotations = _load_annotations(series_id)
    annotations.append(payload)
    _save_annotations(series_id, annotations)
    return payload


@router.put("/series/{series_id}/annotations/{annotation_id}")
async def update_annotation(series_id: str, annotation_id: str, payload: dict):
    """Update an existing annotation. Preserves created timestamp; updates modified."""
    now = datetime.now(timezone.utc).isoformat()
    annotations = _load_annotations(series_id)
    idx = next((i for i, a in enumerate(annotations) if a["id"] == annotation_id), None)
    if idx is None:
        raise HTTPException(status_code=404, detail=f"Annotation not found: {annotation_id}")
    payload["id"] = annotation_id
    payload["created"] = annotations[idx].get("created", now)
    payload["modified"] = now
    annotations[idx] = payload
    _save_annotations(series_id, annotations)
    return payload


@router.delete("/series/{series_id}/annotations/{annotation_id}", status_code=204)
async def delete_annotation(series_id: str, annotation_id: str):
    """Delete an annotation by id. Returns 204 No Content on success."""
    annotations = _load_annotations(series_id)
    filtered = [a for a in annotations if a["id"] != annotation_id]
    if len(filtered) == len(annotations):
        raise HTTPException(status_code=404, detail=f"Annotation not found: {annotation_id}")
    _save_annotations(series_id, filtered)

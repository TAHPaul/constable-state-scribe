import json
import os

from fastapi import APIRouter, HTTPException

from server.config import get_settings

router = APIRouter(prefix="/api")


@router.get("/project-json")
async def get_project_json():
    settings = get_settings()
    target = settings.image_root / "project.json"
    if not target.exists():
        return {}
    try:
        return json.loads(target.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError) as e:
        raise HTTPException(status_code=500, detail=f"Cannot read project.json: {e}")


@router.put("/project-json")
async def update_project_json(payload: dict):
    settings = get_settings()
    target = settings.image_root / "project.json"
    tmp = target.with_suffix(".tmp")
    # Atomic write: write to .tmp first, then rename (POSIX atomic)
    # Never open(path, "w").write(...) — partial writes corrupt project.json (CLAUDE.md constraint)
    try:
        tmp.write_text(json.dumps(payload, indent=2), encoding="utf-8")
        os.replace(tmp, target)
    except OSError as e:
        raise HTTPException(status_code=500, detail=f"Failed to write project.json: {e}")
    return {"ok": True}

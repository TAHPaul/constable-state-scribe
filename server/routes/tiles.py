"""Session-scoped, local, read-through tile cache.

Museum data-hygiene policy: the network drive (image_root) holds ONLY raw
data + annotations — the server must NEVER write anything under image_root
for caching purposes. The tile cache instead lives on the LOCAL machine
(system temp dir by default), is per-session, and is purged at both server
startup (covers crashed sessions that never reached shutdown) and shutdown.

This module replaces the old CacheControlStaticFiles mount at "/tiles" with
a route that, for cacheable file types, copies the source file into the
local cache on first request and serves straight from the local cache on
every subsequent request — avoiding repeat SMB round-trips for the same
tile within a session.
"""
import logging
import mimetypes
import os
import shutil
import tempfile
import threading
from pathlib import Path

from fastapi import APIRouter, HTTPException
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse

from server.config import get_settings
from server.routes.series import safe_path

router = APIRouter()

logger = logging.getLogger("uvicorn.error")

# Suffixes eligible for local caching. Anything else (e.g. project.json,
# annotations.json — though those aren't served through this route anyway)
# is served straight from the source with no caching.
CACHEABLE_SUFFIXES = {".jpg", ".jpeg", ".png", ".webp", ".dzi", ".xml"}

TILE_CACHE_CONTROL = "private, max-age=86400"


def get_cache_root(settings) -> Path:
    """Where the local tile cache lives: settings.tile_cache_dir override,
    or a fixed subdirectory of the system temp dir by default."""
    if settings.tile_cache_dir is not None:
        return settings.tile_cache_dir
    return Path(tempfile.gettempdir()) / "state-scribe-tile-cache"


def purge_cache(cache_root: Path) -> None:
    """Delete the entire cache tree. Safe to call on a non-existent dir."""
    shutil.rmtree(cache_root, ignore_errors=True)


def ensure_cache_root(settings) -> Path:
    """Validate and create the cache root, refusing to start if it would
    live inside image_root (that would violate the "never write under
    image_root" policy)."""
    cache_root = get_cache_root(settings)
    try:
        image_root_resolved = settings.image_root.resolve()
    except OSError:
        # image_root itself is unreachable — lifespan's exists() check
        # already raises a clearer error for this before we'd get here.
        image_root_resolved = None
    if image_root_resolved is not None and cache_root.resolve().is_relative_to(image_root_resolved):
        raise RuntimeError(
            f"tile_cache_dir resolves inside image_root ({cache_root} is under "
            f"{image_root_resolved}) — the tile cache must never live on the "
            "network image drive. Set tile_cache_dir to a local path, or leave "
            "it unset to use the system temp dir."
        )
    cache_root.mkdir(parents=True, exist_ok=True)
    return cache_root


def _copy_into_cache(source: Path, cache_file: Path) -> None:
    """Copy source into the cache atomically: copy to a uniquely-named tmp
    sibling, then os.replace() into place. shutil.copy2 preserves mtime so
    ETag/Last-Modified stay stable across cache purges."""
    cache_file.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = cache_file.parent / f"{cache_file.name}.{os.getpid()}.{threading.get_ident()}.tmp"
    shutil.copy2(source, tmp_path)
    os.replace(tmp_path, cache_file)


def _lexically_safe(path: str) -> bool:
    """Conservative no-syscall containment check for cache lookups: relative,
    forward-slash-only, no '..' components. Anything odd simply misses the
    cache and goes through the full safe_path() resolution instead."""
    if not path or "\\" in path:
        return False
    p = Path(path)
    return not p.is_absolute() and ".." not in p.parts


@router.get("/tiles/{path:path}")
async def get_tile(path: str):
    settings = get_settings()
    media_type = mimetypes.guess_type(path)[0]
    headers = {"Cache-Control": TILE_CACHE_CONTROL}

    # Cache hit fast path FIRST — it must not touch the network drive at all.
    # safe_path()/is_file() below each stat the SMB mount; on a hit we can
    # answer purely from local disk. The cache tree only ever contains files
    # this server wrote, so a lexical containment check is sufficient here.
    if settings.tile_cache and _lexically_safe(path):
        cache_file = get_cache_root(settings) / path
        if cache_file.is_file():
            return FileResponse(str(cache_file), media_type=media_type, headers=headers)

    source = safe_path(settings.image_root, path)
    if not source.is_file():
        raise HTTPException(status_code=404, detail="Not Found")

    if not settings.tile_cache or source.suffix.lower() not in CACHEABLE_SUFFIXES:
        return FileResponse(str(source), media_type=media_type, headers=headers)

    cache_root = get_cache_root(settings)
    relative = source.relative_to(settings.image_root.resolve())
    cache_file = cache_root / relative

    # No freshness check against the source on a cache hit — that would
    # reintroduce an SMB stat() per request, defeating the point of the
    # cache. Pyramids are immutable within a session, and the whole cache
    # is purged at every startup/shutdown, so a stale hit is not possible.
    if cache_file.exists():
        return FileResponse(str(cache_file), media_type=media_type, headers=headers)

    try:
        await run_in_threadpool(_copy_into_cache, source, cache_file)
    except OSError as exc:
        # A cache failure (disk full, permissions, etc.) must never break
        # tile serving — fall back to serving the source file directly.
        logger.warning("Tile cache write failed for %s: %s — serving source directly", source, exc)
        return FileResponse(str(source), media_type=media_type, headers=headers)

    return FileResponse(str(cache_file), media_type=media_type, headers=headers)

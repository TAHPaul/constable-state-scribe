import logging
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from server.config import get_settings
from server.routes import series, project as project_routes, annotations as annotation_routes, export as export_routes, tiles as tiles_routes
from server.routes.tiles import ensure_cache_root, get_cache_root, purge_cache
from server.static import CacheControlStaticFiles


class _TileAccessLogFilter(logging.Filter):
    """Drops uvicorn access-log lines for tile/thumbnail requests.

    A single OSD viewport can fire dozens of /tiles/ requests; left
    unfiltered they drown out the /api/* lines that are the user's main
    debugging surface. Gated by settings.log_tiles (default off).
    """

    def filter(self, record: logging.LogRecord) -> bool:
        message = record.getMessage()
        return "/tiles/" not in message and "/api/thumbnail/" not in message


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    if not settings.image_root.exists():
        raise RuntimeError(
            f"IMAGE_ROOT does not exist: {settings.image_root}\n"
            "Edit config.toml and set image_root to the absolute path of your HIROX images."
        )
    if not settings.log_tiles:
        access_logger = logging.getLogger("uvicorn.access")
        # Guard against double-add if lifespan ever runs more than once (e.g. reload).
        if not any(isinstance(f, _TileAccessLogFilter) for f in access_logger.filters):
            access_logger.addFilter(_TileAccessLogFilter())

    if settings.tile_cache:
        cache_root = ensure_cache_root(settings)
        # Startup purge: covers crashed sessions that never reached shutdown.
        purge_cache(cache_root)
        cache_root.mkdir(parents=True, exist_ok=True)
        logging.getLogger("uvicorn.error").info(f"Tile cache: {cache_root}")

    yield

    if settings.tile_cache:
        purge_cache(get_cache_root(settings))


app = FastAPI(lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],   # localhost-only tool; no auth, no secrets
    allow_methods=["*"],
    allow_headers=["*"],
)

# API routers MUST be registered before StaticFiles mounts.
# The "/" mount with html=True intercepts everything — including /api/* — if registered first.
app.include_router(series.router)
app.include_router(project_routes.router)
app.include_router(annotation_routes.router)   # must precede app.mount calls
app.include_router(export_routes.router)        # must precede app.mount calls
app.include_router(tiles_routes.router)         # must precede app.mount calls; replaces the old /tiles StaticFiles mount with the read-through local tile cache

app.mount(
    "/",
    CacheControlStaticFiles(
        directory="frontend",
        html=True,
        cache_control="no-cache",  # revalidate each load — no build step, JS must never be stale
    ),
    name="frontend",
)

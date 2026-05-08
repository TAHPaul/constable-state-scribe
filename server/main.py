from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from server.config import get_settings
from server.routes import series, project as project_routes, annotations as annotation_routes, export as export_routes


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    if not settings.image_root.exists():
        raise RuntimeError(
            f"IMAGE_ROOT does not exist: {settings.image_root}\n"
            "Edit config.toml and set image_root to the absolute path of your HIROX images."
        )
    yield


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

settings = get_settings()
# check_dir=False: defer directory existence check to lifespan startup validation.
# Starlette StaticFiles validates the directory on construction — with placeholder
# image_root in config.toml, module import would fail. The lifespan already does
# image_root.exists() and raises a clear RuntimeError, so check_dir=False here
# avoids a duplicate (and less helpful) error on import.
app.mount("/tiles", StaticFiles(directory=str(settings.image_root), check_dir=False), name="tiles")
app.mount("/", StaticFiles(directory="frontend", html=True), name="frontend")

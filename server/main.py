from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from server.config import get_settings


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    if not settings.image_root.exists():
        raise RuntimeError(
            f"IMAGE_ROOT does not exist: {settings.image_root}\n"
            "Edit config.toml and set image_root to the absolute path of your HIROX images."
        )
    app.mount("/tiles", StaticFiles(directory=str(settings.image_root)), name="tiles")
    yield


app = FastAPI(lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],   # localhost-only tool; no auth, no secrets
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---- IMPORTANT: include_router calls MUST come before any app.mount() calls ----
# The StaticFiles mount at "/" with html=True intercepts all unmatched routes.
# Routers registered after that mount are unreachable.
# Plans 2+ will add: app.include_router(series.router) etc. here.

app.mount("/", StaticFiles(directory="frontend", html=True), name="frontend")

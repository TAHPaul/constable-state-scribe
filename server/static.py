"""StaticFiles subclass that stamps a fixed Cache-Control header on responses.

Split out from server/main.py so it can be unit-tested without importing
server.main — importing server.main executes get_settings() at module level,
which reads config.toml from CWD and would fail in a test environment where
image_root is a placeholder / unmounted SMB path.
"""
from starlette.responses import Response
from starlette.staticfiles import StaticFiles
from starlette.types import Scope


class CacheControlStaticFiles(StaticFiles):
    """StaticFiles that adds a Cache-Control header to every response it serves.

    Starlette's StaticFiles/FileResponse already emit ETag/Last-Modified, so
    conditional requests (304s) work out of the box — but without
    Cache-Control the browser revalidates on every load. Each mount passes
    its own cache_control string so callers can pick a policy per directory
    (e.g. immutable tile pyramids vs. always-revalidate frontend assets).
    """

    def __init__(self, *args, cache_control: str, **kwargs):
        super().__init__(*args, **kwargs)
        self.cache_control = cache_control

    async def get_response(self, path: str, scope: Scope) -> Response:
        response = await super().get_response(path, scope)
        # Set unconditionally — a 404 picking up this header is harmless.
        response.headers["Cache-Control"] = self.cache_control
        return response

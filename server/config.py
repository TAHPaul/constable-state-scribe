import tomllib
from pathlib import Path
from functools import lru_cache
from pydantic import BaseModel


class Settings(BaseModel):
    image_root: Path
    port: int = 8000
    log_tiles: bool = False
    tile_cache: bool = True
    tile_cache_dir: Path | None = None


@lru_cache
def get_settings() -> Settings:
    config_path = Path("config.toml")
    with open(config_path, "rb") as f:
        data = tomllib.load(f)
    return Settings(
        image_root=Path(data["image_root"]),
        port=data.get("port", 8000),
        log_tiles=data.get("log_tiles", False),
        tile_cache=data.get("tile_cache", True),
        tile_cache_dir=Path(p) if (p := data.get("tile_cache_dir")) else None,
    )

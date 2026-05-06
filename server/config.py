import tomllib
from pathlib import Path
from functools import lru_cache
from pydantic import BaseModel


class Settings(BaseModel):
    image_root: Path
    port: int = 8000


@lru_cache
def get_settings() -> Settings:
    config_path = Path("config.toml")
    with open(config_path, "rb") as f:
        data = tomllib.load(f)
    return Settings(image_root=Path(data["image_root"]), port=data.get("port", 8000))

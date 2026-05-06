from pydantic import BaseModel


class SeriesInfo(BaseModel):
    id: str
    display: str


class StateInfo(BaseModel):
    id: str
    display: str
    dzi_url: str


class ProjectJson(BaseModel):
    image_root: str = ""
    series_order: dict[str, list[str]] = {}
    metadata: dict = {}

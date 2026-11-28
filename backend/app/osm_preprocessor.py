"""Corridor extraction for large OpenStreetMap PBF files.

Only the requested geographic corridor is written to a cache PBF. The India
source file is streamed by Osmium and is never converted into a NetworkX
graph by this module.
"""

from __future__ import annotations

import hashlib
import json
import math
import os
from pathlib import Path
from typing import Any

import osmium


PROJECT_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_SOURCE_PATHS = (
    PROJECT_ROOT / "data" / "osm" / "india-latest.osm.pbf",
    PROJECT_ROOT / "backend" / "data" / "osm" / "india-latest.osm.pbf",
    Path(__file__).resolve().parent / "data" / "osm" / "india-260903.osm.pbf",
)
CACHE_ROOT = PROJECT_ROOT / "cache"
OSM_REGION_CACHE = CACHE_ROOT / "osm_regions"
ROAD_GRAPH_CACHE = CACHE_ROOT / "road_graphs"
ROUTE_BUFFER_KM = float(os.getenv("ROUTE_BUFFER_KM", "75"))
EARTH_KM_PER_DEGREE = 111.32

DRIVING_HIGHWAYS = {
    "motorway", "motorway_link", "trunk", "trunk_link", "primary",
    "primary_link", "secondary", "secondary_link", "tertiary",
    "tertiary_link", "unclassified", "residential", "living_street",
    "service",
}


class CorridorExtractionError(RuntimeError):
    """Raised when a corridor PBF cannot be created."""


def resolve_source_pbf(pbf_path: str | os.PathLike[str] | None = None) -> Path:
    configured = pbf_path or os.getenv("OSM_PBF_PATH")
    if configured:
        source = Path(configured).resolve()
    else:
        source = next((path.resolve() for path in DEFAULT_SOURCE_PATHS if path.exists()), DEFAULT_SOURCE_PATHS[0].resolve())
    if not source.exists():
        raise CorridorExtractionError(f"India OSM PBF not found: {source}")
    return source


def corridor_bbox(
    pickup_lat: float,
    pickup_lon: float,
    destination_lat: float,
    destination_lon: float,
    buffer_km: float = ROUTE_BUFFER_KM,
) -> tuple[float, float, float, float]:
    """Return (min_lon, min_lat, max_lon, max_lat) with a km buffer."""
    for latitude, longitude in ((pickup_lat, pickup_lon), (destination_lat, destination_lon)):
        if not (-90 <= latitude <= 90 and -180 <= longitude <= 180):
            raise CorridorExtractionError(f"Invalid route coordinate: {(latitude, longitude)}")
    if buffer_km <= 0:
        raise CorridorExtractionError("ROUTE_BUFFER_KM must be greater than zero")
    midpoint_lat = (pickup_lat + destination_lat) / 2
    latitude_buffer = buffer_km / EARTH_KM_PER_DEGREE
    longitude_buffer = buffer_km / max(1.0, EARTH_KM_PER_DEGREE * math.cos(math.radians(midpoint_lat)))
    return (
        round(min(pickup_lon, destination_lon) - longitude_buffer, 5),
        round(min(pickup_lat, destination_lat) - latitude_buffer, 5),
        round(max(pickup_lon, destination_lon) + longitude_buffer, 5),
        round(max(pickup_lat, destination_lat) + latitude_buffer, 5),
    )


def corridor_cache_key(source: Path, bbox: tuple[float, float, float, float]) -> str:
    source_stat = source.stat()
    payload = f"{source.resolve()}|{source_stat.st_size}|{source_stat.st_mtime_ns}|{bbox}"
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()[:24]


def _copy_node(node: Any) -> Any:
    copied = osmium.osm.mutable.Node()
    copied.id = int(node.ref if hasattr(node, "ref") else node.id)
    copied.location = osmium.osm.Location(float(node.lon), float(node.lat))
    copied.version = 1
    copied.visible = True
    return copied


class _CorridorWriter(osmium.SimpleHandler):
    def __init__(self, writer: osmium.SimpleWriter, bbox: tuple[float, float, float, float]) -> None:
        super().__init__()
        self.writer = writer
        self.min_lon, self.min_lat, self.max_lon, self.max_lat = bbox
        self.written_nodes: set[int] = set()
        self.way_count = 0

    def _inside(self, longitude: float, latitude: float) -> bool:
        return self.min_lon <= longitude <= self.max_lon and self.min_lat <= latitude <= self.max_lat

    def node(self, node: Any) -> None:
        if node.location.valid() and self._inside(node.location.lon, node.location.lat):
            self.writer.add_node(node)
            self.written_nodes.add(int(node.id))

    def way(self, way: Any) -> None:
        highway = way.tags.get("highway")
        if highway not in DRIVING_HIGHWAYS:
            return
        locations = [node for node in way.nodes if node.location.valid()]
        if len(locations) < 2 or not any(self._inside(node.lon, node.lat) for node in locations):
            return
        for node in locations:
            node_id = int(node.ref)
            if node_id not in self.written_nodes:
                self.writer.add_node(_copy_node(node))
                self.written_nodes.add(node_id)
        self.writer.add_way(way)
        self.way_count += 1


def extract_route_region(
    pbf_path: str | os.PathLike[str] | None,
    pickup_lat: float,
    pickup_lon: float,
    destination_lat: float,
    destination_lon: float,
    output_path: str | os.PathLike[str] | None = None,
    buffer_km: float = ROUTE_BUFFER_KM,
) -> dict[str, Any]:
    """Stream the source PBF into a cached, bounded driving-road PBF."""
    source = resolve_source_pbf(pbf_path)
    bbox = corridor_bbox(pickup_lat, pickup_lon, destination_lat, destination_lon, buffer_km)
    key = corridor_cache_key(source, bbox)
    output = Path(output_path).resolve() if output_path else OSM_REGION_CACHE / f"{key}.osm.pbf"
    metadata_path = output.with_suffix(".json")
    OSM_REGION_CACHE.mkdir(parents=True, exist_ok=True)
    ROAD_GRAPH_CACHE.mkdir(parents=True, exist_ok=True)
    if output.exists() and metadata_path.exists():
        return {"path": str(output), "bbox": bbox, "cache_key": key, "cached": True, **json.loads(metadata_path.read_text())}

    temporary = output.with_suffix(".tmp.osm.pbf")
    try:
        writer = osmium.SimpleWriter(str(temporary))
        handler = _CorridorWriter(writer, bbox)
        handler.apply_file(str(source), locations=True, idx="flex_mem")
        writer.close()
        if handler.way_count == 0:
            raise CorridorExtractionError("No driving roads found in the requested corridor")
        temporary.replace(output)
        metadata = {"source": str(source), "way_count": handler.way_count, "buffer_km": buffer_km}
        metadata_path.write_text(json.dumps(metadata, indent=2), encoding="utf-8")
        return {"path": str(output), "bbox": bbox, "cache_key": key, "cached": False, **metadata}
    except Exception as exc:
        if temporary.exists():
            temporary.unlink()
        if isinstance(exc, CorridorExtractionError):
            raise
        raise CorridorExtractionError(f"Unable to extract OSM corridor: {exc}") from exc
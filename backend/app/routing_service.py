"""Corridor-scoped OSM road graphs and custom A* route generation."""

from __future__ import annotations

import heapq
import math
import os
import pickle
import threading
from pathlib import Path
from typing import Any, Callable, Iterable, Mapping

import networkx as nx

from app.osm_preprocessor import (
    OSM_REGION_CACHE,
    ROUTE_BUFFER_KM,
    CorridorExtractionError,
    extract_route_region,
)

EARTH_RADIUS_KM = 6371.0088
Graph = nx.MultiDiGraph
EdgeCost = Callable[[Mapping[str, Any]], float]
_graph_cache: dict[str, Graph] = {}
_cache_lock = threading.Lock()


class RoutingError(RuntimeError):
    """Raised when an OSM route cannot be generated."""


def haversine_distance(first: tuple[float, float], second: tuple[float, float]) -> float:
    first_lat, first_lng = map(math.radians, first)
    second_lat, second_lng = map(math.radians, second)
    delta_lat = second_lat - first_lat
    delta_lng = second_lng - first_lng
    value = math.sin(delta_lat / 2) ** 2 + math.cos(first_lat) * math.cos(second_lat) * math.sin(delta_lng / 2) ** 2
    return EARTH_RADIUS_KM * 2 * math.atan2(math.sqrt(value), math.sqrt(1 - value))


def _validate_coordinate(point: tuple[float, float]) -> None:
    latitude, longitude = point
    if not (-90 <= latitude <= 90 and -180 <= longitude <= 180):
        raise RoutingError(f"Invalid coordinate: {point}")


def _float_value(value: Any, default: float = 0.0) -> float:
    try:
        return float(value)
    except (TypeError, ValueError):
        return default


def _load_osmium_graph(corridor_path: Path) -> Graph:
    """Load only a previously extracted corridor PBF into a directed graph."""
    try:
        import osmium
    except ImportError as exc:
        raise RoutingError("osmium is required to load extracted OSM PBF data") from exc

    class CorridorGraphHandler(osmium.SimpleHandler):
        def __init__(self) -> None:
            super().__init__()
            self.graph = nx.MultiDiGraph()

        def way(self, way: Any) -> None:
            highway = way.tags.get("highway")
            if not highway:
                return
            points = [(float(node.lon), float(node.lat)) for node in way.nodes if node.location.valid()]
            node_ids = [int(node.ref) for node in way.nodes if node.location.valid()]
            if len(points) < 2 or len(points) != len(node_ids):
                return
            for node_id, (longitude, latitude) in zip(node_ids, points):
                self.graph.add_node(node_id, latitude=latitude, longitude=longitude)
            oneway = str(way.tags.get("oneway", "")).lower()
            for index, (first_id, second_id) in enumerate(zip(node_ids, node_ids[1:])):
                first_point = points[index]
                second_point = points[index + 1]
                attributes = {
                    "length": haversine_distance((first_point[1], first_point[0]), (second_point[1], second_point[0])) * 1000,
                    "highway": highway,
                    "maxspeed": way.tags.get("maxspeed"),
                    "oneway": way.tags.get("oneway"),
                    "geometry": [list(first_point), list(second_point)],
                }
                if oneway == "-1":
                    self.graph.add_edge(second_id, first_id, **attributes)
                else:
                    self.graph.add_edge(first_id, second_id, **attributes)
                    if oneway not in {"yes", "true", "1"}:
                        self.graph.add_edge(second_id, first_id, **attributes)

    handler = CorridorGraphHandler()
    try:
        handler.apply_file(str(corridor_path), locations=True, idx="flex_mem")
    except Exception as exc:
        raise RoutingError(f"Unable to read extracted corridor PBF: {exc}") from exc
    return handler.graph


def load_road_graph(corridor_path: str | os.PathLike[str]) -> Graph:
    """Load/cache a graph from a corridor PBF, never from the India source."""
    resolved_path = Path(corridor_path).resolve()
    if not resolved_path.exists():
        raise RoutingError(f"Extracted corridor PBF not found: {resolved_path}")
    graph_cache_path = OSM_REGION_CACHE.parent / "road_graphs" / f"{resolved_path.stem}.pickle"
    graph_cache_path.parent.mkdir(parents=True, exist_ok=True)
    cache_key = str(resolved_path)
    with _cache_lock:
        if cache_key in _graph_cache:
            return _graph_cache[cache_key]
    if graph_cache_path.exists():
        with graph_cache_path.open("rb") as file:
            graph = pickle.load(file)
    else:
        graph = _load_osmium_graph(resolved_path)
        with graph_cache_path.open("wb") as file:
            pickle.dump(graph, file, protocol=pickle.HIGHEST_PROTOCOL)
    if graph.number_of_nodes() == 0 or graph.number_of_edges() == 0:
        raise RoutingError("Extracted corridor contains no driving roads")
    with _cache_lock:
        _graph_cache[cache_key] = graph
    return graph


def get_nearest_node(graph: Graph, point: tuple[float, float]) -> Any:
    _validate_coordinate(point)
    candidates = (
        (haversine_distance(point, (data["latitude"], data["longitude"])), node)
        for node, data in graph.nodes(data=True)
        if "latitude" in data and "longitude" in data
    )
    try:
        return min(candidates)[1]
    except ValueError as exc:
        raise RoutingError("No road node exists in the extracted corridor") from exc


def heuristic(graph: Graph, node: Any, destination: Any) -> float:
    first = graph.nodes[node]
    second = graph.nodes[destination]
    return haversine_distance((first["latitude"], first["longitude"]), (second["latitude"], second["longitude"]))


def road_distance_cost(edge: Mapping[str, Any]) -> float:
    return _float_value(edge.get("length"), 0.0) / 1000.0


def _best_edge(graph: Graph, first: Any, second: Any) -> Mapping[str, Any]:
    edges = graph.get_edge_data(first, second)
    if not edges:
        raise RoutingError(f"Missing edge between {first} and {second}")
    return min(edges.values(), key=road_distance_cost)


def astar_search(graph: Graph, start: Any, destination: Any, edge_cost: EdgeCost = road_distance_cost) -> list[Any]:
    """Custom A*: priority is f(n) = g(n) + h(n)."""
    if start not in graph or destination not in graph:
        raise RoutingError("Nearest route node is missing from the extracted graph")
    open_set: list[tuple[float, int, Any]] = [(heuristic(graph, start, destination), 0, start)]
    came_from: dict[Any, Any] = {}
    g_score = {start: 0.0}
    visited: set[Any] = set()
    counter = 1
    while open_set:
        _, _, current = heapq.heappop(open_set)
        if current in visited:
            continue
        if current == destination:
            return reconstruct_path(came_from, current)
        visited.add(current)
        for neighbor in graph.successors(current):
            edge = _best_edge(graph, current, neighbor)
            tentative = g_score[current] + edge_cost(edge)
            if tentative >= g_score.get(neighbor, math.inf):
                continue
            came_from[neighbor] = current
            g_score[neighbor] = tentative
            heapq.heappush(open_set, (tentative + heuristic(graph, neighbor, destination), counter, neighbor))
            counter += 1
    raise RoutingError("No connected road path exists in the extracted corridor")


def reconstruct_path(came_from: Mapping[Any, Any], current: Any) -> list[Any]:
    path = [current]
    while current in came_from:
        current = came_from[current]
        path.append(current)
    return list(reversed(path))


def calculate_route_distance(graph: Graph, path: Iterable[Any]) -> float:
    nodes = list(path)
    return round(sum(road_distance_cost(_best_edge(graph, first, second)) for first, second in zip(nodes, nodes[1:])), 2)


def get_route_geometry(graph: Graph, path: Iterable[Any]) -> dict[str, Any]:
    nodes = list(path)
    coordinates: list[list[float]] = []
    for index, node in enumerate(nodes):
        data = graph.nodes[node]
        if index == 0:
            coordinates.append([float(data["longitude"]), float(data["latitude"])])
        if index + 1 < len(nodes):
            edge_geometry = _best_edge(graph, node, nodes[index + 1]).get("geometry")
            if edge_geometry:
                coordinates.extend(edge_geometry[1:])
            else:
                next_data = graph.nodes[nodes[index + 1]]
                coordinates.append([float(next_data["longitude"]), float(next_data["latitude"])])
    return {"type": "LineString", "coordinates": coordinates}


def generate_route(pickup: tuple[float, float], destination: tuple[float, float], pbf_path: str | os.PathLike[str] | None = None) -> dict[str, Any]:
    """Extract a corridor, graph only that corridor, and retry with wider buffers."""
    _validate_coordinate(pickup)
    _validate_coordinate(destination)
    last_error: Exception | None = None
    for buffer_km in (ROUTE_BUFFER_KM, ROUTE_BUFFER_KM * 1.75, ROUTE_BUFFER_KM * 2.5):
        try:
            extraction = extract_route_region(pbf_path, pickup[0], pickup[1], destination[0], destination[1], buffer_km=buffer_km)
            graph = load_road_graph(extraction["path"])
            start = get_nearest_node(graph, pickup)
            end = get_nearest_node(graph, destination)
            path = astar_search(graph, start, end)
            geometry = get_route_geometry(graph, path)
            return {
                "status": "ok", "method": "A*", "graph_source": "OpenStreetMap",
                "corridor": extraction, "start_node": start, "end_node": end,
                "node_ids": path, "coordinates": geometry["coordinates"],
                "distance_km": calculate_route_distance(graph, path), "geometry": geometry,
                "node_count": graph.number_of_nodes(), "edge_count": graph.number_of_edges(),
            }
        except (CorridorExtractionError, RoutingError, OSError, ValueError) as exc:
            last_error = exc
    raise RoutingError(f"Routing failed after corridor buffer expansion: {last_error}")
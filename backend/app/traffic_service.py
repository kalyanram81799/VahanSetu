import os
import csv
from pathlib import Path
from typing import Any, Dict, Iterable, Tuple
from urllib.parse import urlencode
from urllib.error import HTTPError
from urllib.request import Request, urlopen


TOMTOM_INCIDENTS_URL = "https://api.tomtom.com/traffic/services/5/incidentDetails"
ACCIDENT_ICON_CATEGORIES = {1}
TRAFFIC_ICON_CATEGORIES = {6, 7, 8, 9, 14}
ACCIDENT_DATASET_PATH = Path(__file__).resolve().parents[1] / "data" / "RA2019_A49.csv"

CITY_TO_DATASET_CITY = {
    "Hyderabad": "Hyderabad", "Bengaluru": "Bengaluru", "Mumbai": "Mumbai",
    "Delhi": "Delhi", "Pune": "Pune", "Chennai": "Chennai",
    "Kolkata": "Kolkata", "Ahmedabad": "Ahmedabad", "Vijayawada": "Vijaywada city",
}


def load_accident_risk() -> Dict[str, int]:
    if not ACCIDENT_DATASET_PATH.exists():
        return {}
    with ACCIDENT_DATASET_PATH.open(newline="", encoding="utf-8-sig") as file:
        rows = list(csv.DictReader(file))
    column = "Total - Total number of Accidents"
    values = {
        row["States/UTs"].strip(): int(float(row[column] or 0))
        for row in rows
        if row.get("States/UTs") and row.get(column)
    }
    return values


def get_historical_accident_risk(start_city: str, end_city: str) -> Dict[str, Any]:
    totals = load_accident_risk()
    city_totals = [totals.get(CITY_TO_DATASET_CITY.get(city, ""), 0) for city in (start_city, end_city)]
    highest = max(city_totals, default=0)
    if highest >= 3000:
        level, zone_count = "high", 3
    elif highest >= 1000:
        level, zone_count = "medium", 2
    elif highest:
        level, zone_count = "low", 1
    else:
        level, zone_count = "unknown", 0
    return {
        "status": "ok" if totals else "unavailable",
        "source": "RA2019_A49.csv",
        "accident_risk_level": level,
        "accident_zone_count": zone_count,
        "matched_cities": [city for city in (start_city, end_city) if CITY_TO_DATASET_CITY.get(city) in totals],
    }


def _bbox(points: Iterable[Tuple[float, float]]) -> str:
    coordinates = list(points)
    latitudes = [point[0] for point in coordinates]
    longitudes = [point[1] for point in coordinates]
    return ",".join(str(value) for value in (
        min(longitudes), min(latitudes), max(longitudes), max(latitudes),
    ))


def _small_route_boxes(
    pickup: Tuple[float, float],
    drop: Tuple[float, float],
) -> list[str]:
    midpoint = ((pickup[0] + drop[0]) / 2, (pickup[1] + drop[1]) / 2)
    boxes = []
    for latitude, longitude in (pickup, midpoint, drop):
        boxes.append(_bbox([
            (latitude - 0.35, longitude - 0.35),
            (latitude + 0.35, longitude + 0.35),
        ]))
    return boxes


def get_live_route_incidents(
    pickup: Tuple[float, float],
    drop: Tuple[float, float],
) -> Dict[str, Any]:
    api_key = os.getenv("TOMTOM_API_KEY")
    if not api_key:
        return {
            "status": "unavailable",
            "provider": "tomtom",
            "reason": "TOMTOM_API_KEY is not configured",
            "traffic_incident_count": 0,
            "accident_count": 0,
            "incidents": [],
        }

    import json

    raw_incidents = []
    for box in _small_route_boxes(pickup, drop):
        query = urlencode({
            "key": api_key,
            "bbox": box,
            "fields": "{incidents{type,geometry{type,coordinates},properties{id,iconCategory,events{description},delay,from}}}",
            "language": "en-GB",
            "timeValidityFilter": "present",
        })
        request = Request(f"{TOMTOM_INCIDENTS_URL}?{query}", headers={"Accept": "application/json"})
        try:
            with urlopen(request, timeout=8) as response:
                raw_incidents.extend(json.loads(response.read().decode("utf-8")).get("incidents", []))
        except HTTPError as exc:
            try:
                provider_error = exc.read().decode("utf-8", errors="replace")
            except Exception:
                provider_error = str(exc)
            return {"status": "error", "provider": "tomtom",
                    "reason": f"HTTP {exc.code}: {provider_error[:300]}",
                    "traffic_incident_count": 0, "accident_count": 0, "incidents": []}
        except Exception as exc:
            return {"status": "error", "provider": "tomtom", "reason": str(exc),
                    "traffic_incident_count": 0, "accident_count": 0, "incidents": []}

    unique_incidents = {}
    for item in raw_incidents:
        properties = item.get("properties", {})
        unique_incidents[properties.get("id", repr(item))] = item

    incidents = []
    accident_count = 0
    for item in unique_incidents.values():
        properties = item.get("properties", {})
        category = int(properties.get("iconCategory", 0) or 0)
        is_accident = category in ACCIDENT_ICON_CATEGORIES
        if is_accident:
            accident_count += 1
        incidents.append({
            "id": properties.get("id"),
            "category": category,
            "is_accident": is_accident,
            "description": properties.get("events", [{}])[0].get("description", "Traffic incident"),
            "delay_seconds": properties.get("delay", 0),
            "road": properties.get("from", ""),
        })

    return {
        "status": "ok",
        "provider": "tomtom",
        "traffic_incident_count": len(incidents),
        "accident_count": accident_count,
        "traffic_condition": "severe" if len(incidents) >= 8 else "high" if len(incidents) >= 4 else "medium" if incidents else "low",
        "incidents": incidents,
    }
import os
from typing import Any, Dict, List

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from app.model_service import score_route, train_model
from app.routing_service import RoutingError, generate_route
from app.traffic_service import get_historical_accident_risk, get_live_route_incidents

load_dotenv()

app = FastAPI(title="Return Trip Optimizer ML API", version="1.0.0")

cors_origins = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", "").split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


class RouteRequest(BaseModel):
    route_id: str | None = None
    start_city: str
    end_city: str
    distance_km: float
    fuel_cost: float
    toll_cost: float = 0.0
    payload_tons: float = 0.0
    urgency_level: float = 1.0
    return_trip: bool = False
    traffic_condition: str = "medium"
    weather_condition: str = "clear"
    demand_level: float = 3.0
    return_load_found: bool = False
    traffic_hotspot_count: int = 0
    accident_zone_count: int = 0
    pickup_lat: float | None = None
    pickup_lng: float | None = None
    drop_lat: float | None = None
    drop_lng: float | None = None


class RouteRecommendationRequest(BaseModel):
    routes: List[RouteRequest]


class TrafficAnalysisRequest(BaseModel):
    pickup_lat: float
    pickup_lng: float
    drop_lat: float
    drop_lng: float


@app.get("/health")
def health_check() -> Dict[str, Any]:
    return {"status": "ok", "service": "return-trip-optimizer-ml"}


@app.get("/model/info")
def model_info() -> Dict[str, Any]:
    try:
        metrics = train_model()
        return {"status": "trained", "metrics": metrics}
    except Exception as exc:  # pragma: no cover
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/traffic/route-analysis")
def route_traffic_analysis(payload: TrafficAnalysisRequest) -> Dict[str, Any]:
    result = get_live_route_incidents(
        (payload.pickup_lat, payload.pickup_lng),
        (payload.drop_lat, payload.drop_lng),
    )
    result["historical_accident_dataset"] = "RA2019_A49.csv"
    return result


def enrich_with_osm_route(route_data: Dict[str, Any]) -> Dict[str, Any]:
    coordinates = (
        route_data.get("pickup_lat"), route_data.get("pickup_lng"),
        route_data.get("drop_lat"), route_data.get("drop_lng"),
    )
    if any(value is None for value in coordinates):
        route_data.update({"routing_status": "unavailable", "routing_reason": "Route coordinates are incomplete"})
        return route_data
    try:
        generated = generate_route(
            (float(coordinates[0]), float(coordinates[1])),
            (float(coordinates[2]), float(coordinates[3])),
        )
        route_data.update({
            "distance_km": generated["distance_km"],
            "route_geometry": generated["geometry"],
            "routing_status": generated["status"],
            "routing_method": generated["method"],
            "routing_graph_source": generated["graph_source"],
            "routing_node_count": generated["node_count"],
            "routing_edge_count": generated["edge_count"],
        })
    except (RoutingError, ValueError, TypeError) as exc:
        # Preserve the existing candidate distance and ML flow if local OSM
        # data is unavailable or a corridor has no connected driving route.
        route_data.update({"routing_status": "unavailable", "routing_reason": str(exc)})
    return route_data


@app.post("/model/predict")
def predict_profit(payload: RouteRequest) -> Dict[str, Any]:
    try:
        route_data = enrich_with_osm_route(payload.model_dump())
        result = score_route(route_data)
        result["route"].update({
            "route_geometry": route_data.get("route_geometry"),
            "routing_status": route_data.get("routing_status"),
            "routing_method": route_data.get("routing_method"),
        })
        return result
    except Exception as exc:  # pragma: no cover
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.post("/model/recommend")
def recommend_routes(payload: RouteRecommendationRequest) -> Dict[str, Any]:
    if not payload.routes:
        raise HTTPException(status_code=400, detail="At least one route is required")

    scored_routes = []
    for route in payload.routes:
        route_data = enrich_with_osm_route(route.model_dump())
        historical_risk = get_historical_accident_risk(route.start_city, route.end_city)
        route_data.update({
            "accident_zone_count": historical_risk["accident_zone_count"],
        })
        if None not in (
            route.pickup_lat,
            route.pickup_lng,
            route.drop_lat,
            route.drop_lng,
        ):
            live_traffic = get_live_route_incidents(
                (route.pickup_lat, route.pickup_lng),
                (route.drop_lat, route.drop_lng),
            )
            if live_traffic["status"] == "ok":
                route_data.update({
                    "traffic_condition": live_traffic["traffic_condition"],
                    "traffic_hotspot_count": live_traffic["traffic_incident_count"],
                    "accident_zone_count": live_traffic["accident_count"],
                })
        result = score_route(route_data)
        scored_routes.append({**route_data, **result})

    scored_routes.sort(
        key=lambda route: route["calculated_profit"],
        reverse=True,
    )
    return {
        "status": "ok",
        "recommended_route": scored_routes[0],
        "routes": scored_routes,
    }


@app.get("/")
def root() -> Dict[str, str]:
    return {"message": "Return Trip Optimizer ML backend is running."}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=True)

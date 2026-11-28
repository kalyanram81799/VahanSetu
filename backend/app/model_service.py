import os
from typing import Any, Dict

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestRegressor
from sklearn.impute import SimpleImputer
from sklearn.metrics import mean_absolute_error, r2_score
from sklearn.model_selection import train_test_split
from sklearn.multioutput import MultiOutputRegressor
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder

MODEL_DIR = os.path.join(os.path.dirname(__file__), "..", "models")
DATASET_PATH = os.path.join(os.path.dirname(__file__), "..", "data", "route_training_data.csv")
MODEL_PATH = os.path.join(MODEL_DIR, "route_model_v3.joblib")

DIESEL_COST_PER_KM = 40.0
LOAD_RATE_PER_KM = 85.0
MAINTENANCE_COST_PER_KM = 2.0
COMMISSION_RATE = 0.05
DATASET_RECORDS = 1200

CITY_COORDINATES = {
    "Hyderabad": (17.385, 78.4867), "Bengaluru": (12.9716, 77.5946),
    "Mumbai": (19.076, 72.8777), "Delhi": (28.6139, 77.209),
    "Pune": (18.5204, 73.8567), "Chennai": (13.0827, 80.2707),
    "Kolkata": (22.5726, 88.3639), "Ahmedabad": (23.0225, 72.5714),
}


def ensure_directories() -> None:
    os.makedirs(MODEL_DIR, exist_ok=True)
    os.makedirs(os.path.dirname(DATASET_PATH), exist_ok=True)


def route_distance_km(start: str, end: str) -> float:
    start_lat, start_lng = CITY_COORDINATES[start]
    end_lat, end_lng = CITY_COORDINATES[end]
    lat_km = (end_lat - start_lat) * 111
    lng_km = (end_lng - start_lng) * 102
    return max(120.0, round(float(np.sqrt(lat_km**2 + lng_km**2) * 1.18), 1))


def create_sample_dataset() -> pd.DataFrame:
    """Create deterministic synthetic completed trips with realistic measured outcomes."""
    ensure_directories()
    required = {"actual_revenue", "actual_diesel_expense", "actual_toll_expense",
                "actual_delivery_hours", "actual_final_profit", "traffic_condition",
                "weather_condition", "demand_level", "return_load_found",
                "traffic_hotspot_count", "accident_zone_count"}
    if os.path.exists(DATASET_PATH):
        existing = pd.read_csv(DATASET_PATH)
        if len(existing) >= DATASET_RECORDS and required.issubset(existing.columns):
            return existing

    rng = np.random.default_rng(20260904)
    cities = list(CITY_COORDINATES)
    traffic_levels = ["low", "medium", "high", "severe"]
    weather_levels = ["clear", "cloudy", "rain", "storm"]
    records = []
    for index in range(DATASET_RECORDS):
        start = cities[index % len(cities)]
        end = cities[(index * 3 + 1) % len(cities)]
        if start == end:
            end = cities[(cities.index(start) + 1) % len(cities)]
        distance = route_distance_km(start, end) * float(rng.uniform(0.92, 1.12))
        traffic = rng.choice(traffic_levels, p=[0.25, 0.42, 0.25, 0.08])
        weather = rng.choice(weather_levels, p=[0.55, 0.22, 0.18, 0.05])
        traffic_hotspots = int(rng.poisson({"low": 0.3, "medium": 0.8, "high": 1.5, "severe": 2.2}[traffic]))
        accident_zones = int(rng.poisson({"low": 0.1, "medium": 0.25, "high": 0.55, "severe": 0.9}[traffic]))
        demand = int(rng.integers(1, 6))
        cargo_weight = round(float(rng.uniform(2, 18)), 1)
        urgency = int(rng.integers(1, 5))
        return_load = int(rng.random() < (0.18 + demand * 0.08))
        traffic_factor = {"low": 1.0, "medium": 1.12, "high": 1.28, "severe": 1.5}[traffic]
        weather_factor = {"clear": 1.0, "cloudy": 1.03, "rain": 1.14, "storm": 1.3}[weather]
        actual_revenue = distance * LOAD_RATE_PER_KM * float(rng.uniform(0.96, 1.06))
        diesel = distance * DIESEL_COST_PER_KM * float(rng.uniform(0.96, 1.08))
        toll = distance * float(rng.uniform(1.2, 5.5))
        delivery_hours = (distance / 45) * traffic_factor * weather_factor
        delivery_hours += cargo_weight * 0.08 + urgency * 0.25 + float(rng.normal(0, 0.35))
        final_profit = actual_revenue - diesel - toll - distance * MAINTENANCE_COST_PER_KM
        final_profit -= actual_revenue * COMMISSION_RATE
        final_profit += return_load * distance * 8
        records.append({
            "trip_id": f"TRIP-{index + 1:05d}", "start_city": start, "end_city": end,
            "distance_km": round(distance, 1), "cargo_weight_tons": cargo_weight,
            "urgency_level": urgency, "traffic_condition": traffic,
            "weather_condition": weather, "demand_level": demand,
            "traffic_hotspot_count": min(traffic_hotspots, 4),
            "accident_zone_count": min(accident_zones, 3),
            "return_load_found": return_load, "actual_revenue": round(actual_revenue, 2),
            "actual_diesel_expense": round(diesel, 2), "actual_toll_expense": round(toll, 2),
            "actual_delivery_hours": round(max(2.0, delivery_hours), 2),
            "actual_final_profit": round(final_profit, 2),
        })
    dataset = pd.DataFrame(records)
    dataset.to_csv(DATASET_PATH, index=False)
    return dataset


NUMERIC_FEATURES = ["distance_km", "cargo_weight_tons", "urgency_level", "demand_level",
                    "return_load_found", "traffic_hotspot_count", "accident_zone_count"]
CATEGORICAL_FEATURES = ["start_city", "end_city", "traffic_condition", "weather_condition"]
FEATURE_COLUMNS = NUMERIC_FEATURES + CATEGORICAL_FEATURES


def prepare_features(data: Dict[str, Any] | pd.DataFrame) -> pd.DataFrame:
    frame = data.copy() if isinstance(data, pd.DataFrame) else pd.DataFrame([data])
    return frame[FEATURE_COLUMNS]


def build_model() -> Pipeline:
    preprocessor = ColumnTransformer([
        ("numeric", SimpleImputer(strategy="median"), NUMERIC_FEATURES),
        ("categorical", Pipeline([
            ("imputer", SimpleImputer(strategy="most_frequent")),
            ("encoder", OneHotEncoder(handle_unknown="ignore")),
        ]), CATEGORICAL_FEATURES),
    ])
    forest = RandomForestRegressor(n_estimators=260, max_depth=18,
                                   min_samples_leaf=2, random_state=42, n_jobs=-1)
    return Pipeline([("preprocessor", preprocessor),
                     ("regressor", MultiOutputRegressor(forest))])


def train_model() -> Dict[str, Any]:
    dataset = create_sample_dataset()
    X = prepare_features(dataset)
    y = dataset[["actual_final_profit", "actual_delivery_hours"]]
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)
    model = build_model()
    model.fit(X_train, y_train)
    predictions = model.predict(X_test)
    metrics = {
        "profit_mae": float(mean_absolute_error(y_test["actual_final_profit"], predictions[:, 0])),
        "profit_r2": float(r2_score(y_test["actual_final_profit"], predictions[:, 0])),
        "delivery_hours_mae": float(mean_absolute_error(y_test["actual_delivery_hours"], predictions[:, 1])),
        "delivery_hours_r2": float(r2_score(y_test["actual_delivery_hours"], predictions[:, 1])),
        "samples": int(len(dataset)),
    }
    joblib.dump({"model": model, "metrics": metrics}, MODEL_PATH)
    return metrics


def load_model() -> Dict[str, Any]:
    if not os.path.exists(MODEL_PATH):
        train_model()
    return joblib.load(MODEL_PATH)


def calculate_economics(distance: float, toll_cost: float, return_trip: bool) -> Dict[str, float]:
    diesel = round(distance * DIESEL_COST_PER_KM, 2)
    revenue = round(distance * LOAD_RATE_PER_KM, 2)
    maintenance = round(distance * MAINTENANCE_COST_PER_KM, 2)
    commission = round(revenue * COMMISSION_RATE, 2)
    profit = round(revenue - diesel - toll_cost - maintenance - commission
                   + (return_trip * distance * 8), 2)
    return {"diesel_cost_per_km": DIESEL_COST_PER_KM, "load_rate_per_km": LOAD_RATE_PER_KM,
            "diesel_cost": diesel, "load_revenue": revenue, "toll_cost": toll_cost,
            "maintenance_cost": maintenance, "commission": commission,
            "calculated_profit": profit}


def score_route(payload: Dict[str, Any]) -> Dict[str, Any]:
    bundle = load_model()
    distance = float(payload.get("distance_km", 0))
    return_trip = bool(payload.get("return_trip", False))
    toll_cost = float(payload.get("toll_cost", 0))
    data = {
        "distance_km": distance,
        "cargo_weight_tons": float(payload.get("payload_tons", payload.get("cargo_weight_tons", 6))),
        "urgency_level": float(payload.get("urgency_level", 1)),
        "demand_level": float(payload.get("demand_level", 3)),
        "return_load_found": int(payload.get("return_load_found", return_trip)),
        "traffic_hotspot_count": int(payload.get("traffic_hotspot_count", 0)),
        "accident_zone_count": int(payload.get("accident_zone_count", 0)),
        "start_city": str(payload.get("start_city", "Hyderabad")),
        "end_city": str(payload.get("end_city", "Bengaluru")),
        "traffic_condition": str(payload.get("traffic_condition", "medium")),
        "weather_condition": str(payload.get("weather_condition", "clear")),
    }
    prediction = bundle["model"].predict(prepare_features(data))[0]
    economics = calculate_economics(distance, toll_cost, return_trip)
    return {
        "estimated_profit": round(float(prediction[0]), 2),
        "predicted_delivery_hours": round(float(prediction[1]), 2),
        "calculated_profit": economics["calculated_profit"],
        "status": "ok", "economics": economics,
        "route": {"start_city": data["start_city"], "end_city": data["end_city"],
                  "distance_km": distance, "return_trip": return_trip,
                  "traffic_condition": data["traffic_condition"],
                  "weather_condition": data["weather_condition"],
                  "traffic_hotspot_count": data["traffic_hotspot_count"],
                  "accident_zone_count": data["accident_zone_count"]},
    }

# Return Trip Optimizer ML Backend

This backend provides the machine learning service for the Return Trip Optimizer app.

## Features
- FastAPI API
- Random Forest prediction of final profit and delivery time
- OpenStreetMap driving-road extraction with custom A* pathfinding
- model training pipeline
- health checks and prediction routes
- realistic synthetic completed-trip dataset with 1,200 records

## Install

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
```

OSM routing is optional. The India PBF is not included in Git or downloaded by
the application. Without a PBF, route generation is marked unavailable and the
existing candidate distance and ML flow are preserved.

## Run

```bash
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

## Render deployment

`render.yaml` deploys this folder as the service root and uses `/health` as its
health check. Both runtime datasets are inside `backend/data`: the route
training CSV and `RA2019_A49.csv` for historical accident risk. Keep these files
available in the repository so the Render build includes them.

After deploying the frontend to Vercel, set `CORS_ORIGINS` in the Render
service's environment to the exact frontend origin (for example,
`https://your-project.vercel.app`, without a trailing slash). Separate multiple
origins with commas. The variable is intentionally not set to `*`; if it is
unset, browser cross-origin requests are denied. Add `TOMTOM_API_KEY` in the
Render environment only if live traffic data is needed; do not commit its value.

The Free service should not be given the full-country OSM PBF. No OSM file is
needed for startup, and the backend does not download one. When routing data is
unavailable, the API keeps its existing graceful fallback.

## Endpoints
- GET /health
- GET /
- GET /model/info
- POST /model/predict
- POST /model/recommend
- POST /traffic/route-analysis

## Training data and ML behavior

`data/route_training_data.csv` contains completed-trip outcomes: actual revenue,
diesel expense, toll expense, delivery hours, final profit, traffic, weather,
demand, cargo weight, and whether a return load was found. The dataset is
synthetic but deterministic and complete, so it can be replaced later with
anonymized production trip records without changing the model contract.

The Random Forest learns from route and operating conditions. It predicts
`estimated_profit` and `predicted_delivery_hours`. The API also returns the
transparent accounting result using the business rates: load revenue is
`distance * ₹85/km` and diesel is `distance * ₹40/km`. Route recommendations
are ranked by this calculated profit so the financial decision remains
auditable.

For route safety signals, the frontend defines the three traffic hotspots and
three accident zones shown on the map. A zone is counted for a route when its
center is within 25 km of the pickup, route midpoint, or drop point for a
traffic hotspot, or within 20 km for an accident zone. These counts are sent
to the ML API and shown to the driver; more exposure can lower the learned
profit and delivery-time prediction.

## OSM and A* routing

For candidates with pickup and drop coordinates, `app/main.py` calls
`app/routing_service.py` before the existing TomTom and Random Forest flow.
The preprocessor first calculates a buffered corridor bounding box and uses
the streaming `osmium` binding to write only driving ways and their referenced
nodes to `cache/osm_regions/<key>.osm.pbf`. Only that extracted PBF is then
read into the directed NetworkX graph. The India PBF is never loaded into
NetworkX.

The routing service then finds the nearest road nodes and runs the custom A*
search:

```text
f(n) = g(n) + h(n)
g(n) = accumulated OSM road distance
h(n) = Haversine distance to the destination
```

The returned path is converted to GeoJSON LineString geometry and its road
distance replaces the candidate's old straight-line distance when routing
succeeds. Corridor PBFs are cached by source fingerprint and bounding box in
`cache/osm_regions`; serialized road graphs are cached in `cache/road_graphs`.
The entire India PBF is never retained as one application-wide graph. Missing
PBF, missing osmium, or disconnected corridors preserve the existing distance and
mark `routing_status` as `unavailable`, so the existing ML flow still works.

The responsibilities remain separate:

```text
OpenStreetMap + osmium -> road graph
Custom A*              -> actual road path and distance
TomTom                 -> live traffic and incidents
Random Forest           -> predicted profit and delivery time
Business formulas      -> auditable calculated profit
```

The recommendation remains ranked by the existing `calculated_profit` value.
A* generates the road route; it does not replace the business objective or
the Random Forest.

For local development with an available PBF, the first request for a corridor
performs extraction on demand. Start the API with a custom PBF path in
PowerShell like this:

```powershell
$env:OSM_PBF_PATH = "C:\path\to\india-latest.osm.pbf"
$env:PYTHONPATH = "backend"
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

For faster repeated development routes, preprocess a corridor once:

```powershell
$env:PYTHONPATH = "backend"
.venv-osm\Scripts\python.exe backend\scripts\extract_osm_corridor.py `
  --input backend\app\data\osm\india-260903.osm.pbf `
  --output backend\data\osm\hyderabad-pune.osm.pbf `
  --pickup-lat 17.385 --pickup-lng 78.4867 `
  --destination-lat 18.5204 --destination-lng 73.8567 `
  --buffer-km 75
```

Then set `OSM_PBF_PATH` to the extracted corridor before starting the API.

## Example request

```json
{
  "start_city": "Hyderabad",
  "end_city": "Bengaluru",
  "distance_km": 520,
  "fuel_cost": 3200,
  "toll_cost": 700,
  "payload_tons": 8,
  "urgency_level": 3,
  "return_trip": true
  ,"traffic_condition": "medium"
  ,"weather_condition": "clear"
  ,"demand_level": 4
  ,"return_load_found": true
}
```

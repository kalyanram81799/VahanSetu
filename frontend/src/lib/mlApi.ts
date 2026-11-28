export interface RoutePredictionRequest {
  route_id?: string;
  start_city: string;
  end_city: string;
  distance_km: number;
  fuel_cost: number;
  toll_cost?: number;
  payload_tons?: number;
  urgency_level?: number;
  return_trip?: boolean;
  traffic_condition?: string;
  weather_condition?: string;
  demand_level?: number;
  return_load_found?: boolean;
  traffic_hotspot_count?: number;
  accident_zone_count?: number;
  pickup_lat?: number;
  pickup_lng?: number;
  drop_lat?: number;
  drop_lng?: number;
}

export interface RouteGeometry {
  type: "LineString";
  coordinates: number[][];
}

export interface RoutePredictionResponse {
  estimated_profit: number;
  predicted_delivery_hours: number;
  calculated_profit: number;
  status: string;
  economics: {
    diesel_cost_per_km: number;
    load_rate_per_km: number;
    diesel_cost: number;
    load_revenue: number;
    toll_cost: number;
    maintenance_cost: number;
    commission: number;
  };
  route: {
    start_city: string;
    end_city: string;
    distance_km: number;
    return_trip: boolean;
    traffic_condition?: string;
    traffic_hotspot_count?: number;
    accident_zone_count?: number;
    route_geometry?: RouteGeometry;
    routing_status?: string;
    routing_method?: string;
  };
  route_geometry?: RouteGeometry;
  routing_status?: string;
  routing_method?: string;
}

export const DIESEL_COST_PER_KM = 40;
export const LOAD_RATE_PER_KM = 85;
const ML_API_URL = (
  import.meta.env.VITE_ML_API_URL || "http://localhost:8000"
).replace(/\/+$/, "");

export async function predictRouteProfit(
  payload: RoutePredictionRequest,
): Promise<RoutePredictionResponse> {
  const response = await fetch(`${ML_API_URL}/model/predict`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || "ML prediction failed");
  }

  return (await response.json()) as RoutePredictionResponse;
}

export async function recommendRouteProfits(
  routes: RoutePredictionRequest[],
): Promise<{
  recommended_route: RoutePredictionResponse & RoutePredictionRequest;
  routes: Array<RoutePredictionResponse & RoutePredictionRequest>;
}> {
  const response = await fetch(`${ML_API_URL}/model/recommend`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ routes }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || "ML route recommendation failed");
  }

  return (await response.json()) as {
    recommended_route: RoutePredictionResponse & RoutePredictionRequest;
    routes: Array<RoutePredictionResponse & RoutePredictionRequest>;
  };
}

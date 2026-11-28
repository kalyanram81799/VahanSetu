import unittest
from pathlib import Path
from unittest.mock import patch

from app.main import app, enrich_with_osm_route, health_check
from app.model_service import DATASET_PATH
from app.routing_service import RoutingError
from app.traffic_service import ACCIDENT_DATASET_PATH, load_accident_risk


class DeploymentReadinessTests(unittest.TestCase):
    def test_health_endpoint_is_registered_without_loading_osm_data(self):
        self.assertIn("/health", {route.path for route in app.routes})
        self.assertEqual(
            health_check(),
            {"status": "ok", "service": "return-trip-optimizer-ml"},
        )

    def test_osm_failure_preserves_candidate_distance(self):
        route_data = {
            "pickup_lat": 17.385,
            "pickup_lng": 78.4867,
            "drop_lat": 18.5204,
            "drop_lng": 73.8567,
            "distance_km": 610.0,
        }

        with patch("app.main.generate_route", side_effect=RoutingError("PBF unavailable")):
            result = enrich_with_osm_route(route_data)

        self.assertEqual(result["distance_km"], 610.0)
        self.assertEqual(result["routing_status"], "unavailable")

    def test_runtime_datasets_are_inside_the_backend_root(self):
        backend_root = ACCIDENT_DATASET_PATH.parents[1]
        training_dataset = Path(DATASET_PATH).resolve()
        self.assertTrue(training_dataset.is_file())
        self.assertTrue(ACCIDENT_DATASET_PATH.is_file())
        self.assertEqual(training_dataset.parents[1], backend_root)
        self.assertIn("Hyderabad", load_accident_risk())


if __name__ == "__main__":
    unittest.main()

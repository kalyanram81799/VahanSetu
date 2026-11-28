import unittest

from app.osm_preprocessor import CorridorExtractionError, corridor_bbox


class CorridorPreprocessorTests(unittest.TestCase):
    def test_requested_route_corridors_have_buffer(self):
        routes = [
            ((17.385, 78.4867), (18.5204, 73.8567)),  # Hyderabad-Pune
            ((17.385, 78.4867), (16.5062, 80.648)),  # Hyderabad-Vijayawada
            ((18.5204, 73.8567), (19.076, 72.8777)),  # Pune-Mumbai
            ((30.901, 75.857), (23.0225, 72.5714)),  # Punjab-Gujarat
        ]
        for pickup, destination in routes:
            minimum_lon, minimum_lat, maximum_lon, maximum_lat = corridor_bbox(
                *pickup, *destination, buffer_km=75,
            )
            self.assertLess(minimum_lon, min(pickup[1], destination[1]))
            self.assertLess(minimum_lat, min(pickup[0], destination[0]))
            self.assertGreater(maximum_lon, max(pickup[1], destination[1]))
            self.assertGreater(maximum_lat, max(pickup[0], destination[0]))

    def test_invalid_coordinates_are_rejected(self):
        with self.assertRaises(CorridorExtractionError):
            corridor_bbox(95, 78, 17, 79)

    def test_buffer_must_be_positive(self):
        with self.assertRaises(CorridorExtractionError):
            corridor_bbox(17, 78, 18, 79, buffer_km=0)


if __name__ == "__main__":
    unittest.main()
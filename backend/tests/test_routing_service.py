import unittest

import networkx as nx

from app.routing_service import (
    RoutingError,
    astar_search,
    calculate_route_distance,
    get_nearest_node,
    get_route_geometry,
)


def road_graph() -> nx.MultiDiGraph:
    graph = nx.MultiDiGraph()
    graph.add_node("start", latitude=17.385, longitude=78.4867)
    graph.add_node("middle", latitude=17.400, longitude=78.5000)
    graph.add_node("end", latitude=17.420, longitude=78.5200)
    graph.add_edge("start", "middle", length=1000, geometry=[
        [78.4867, 17.385], [78.5000, 17.400]
    ])
    graph.add_edge("middle", "end", length=1500, geometry=[
        [78.5000, 17.400], [78.5200, 17.420]
    ])
    graph.add_edge("start", "end", length=5000)
    return graph


class RoutingServiceTests(unittest.TestCase):
    def test_astar_uses_lowest_distance_path(self):
        graph = road_graph()
        path = astar_search(graph, "start", "end")
        self.assertEqual(path, ["start", "middle", "end"])
        self.assertEqual(calculate_route_distance(graph, path), 2.5)

    def test_astar_respects_directed_edges(self):
        graph = road_graph()
        self.assertRaises(RoutingError, astar_search, graph, "end", "start")

    def test_nearest_node_and_geometry(self):
        graph = road_graph()
        self.assertEqual(get_nearest_node(graph, (17.401, 78.501)), "middle")
        geometry = get_route_geometry(graph, ["start", "middle", "end"])
        self.assertEqual(geometry["type"], "LineString")
        self.assertEqual(len(geometry["coordinates"]), 3)

    def test_disconnected_graph_fails(self):
        graph = road_graph()
        graph.remove_edge("middle", "end")
        graph.remove_edge("start", "end")
        self.assertRaises(RoutingError, astar_search, graph, "start", "end")


if __name__ == "__main__":
    unittest.main()
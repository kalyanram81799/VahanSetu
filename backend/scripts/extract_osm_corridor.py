"""Extract a buffered OSM PBF corridor for repeated local routing."""

from __future__ import annotations

import argparse
from pathlib import Path

import osmium

from app.osm_preprocessor import extract_route_region


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True, type=Path)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--pickup-lat", required=True, type=float)
    parser.add_argument("--pickup-lng", required=True, type=float)
    parser.add_argument("--destination-lat", required=True, type=float)
    parser.add_argument("--destination-lng", required=True, type=float)
    parser.add_argument("--buffer-km", default=75, type=float)
    args = parser.parse_args()
    result = extract_route_region(
        args.input,
        args.pickup_lat,
        args.pickup_lng,
        args.destination_lat,
        args.destination_lng,
        output_path=args.output,
        buffer_km=args.buffer_km,
    )
    print(result)


if __name__ == "__main__":
    main()
import React, { useEffect, useRef } from "react";
import L from "leaflet";
import { Load } from "../lib/supabase";

// Fix leaflet default icon
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl:
    "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

const INDIA_CENTER: [number, number] = [20.5937, 78.9629];

function makeIcon(color: string, emoji: string) {
  return L.divIcon({
    html: `<div style="background:${color};width:36px;height:36px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);display:flex;align-items:center;justify-content:center;box-shadow:0 4px 14px rgba(0,0,0,0.25);border:3px solid white;">
      <span style="transform:rotate(45deg);font-size:14px;line-height:1">${emoji}</span>
    </div>`,
    className: "",
    iconSize: [36, 36],
    iconAnchor: [18, 36],
    popupAnchor: [0, -38],
  });
}

interface Props {
  loads: Load[];
  selectedLoad: Load | null;
  onSelectLoad: (load: Load) => void;
  driverPosition?: [number, number] | null;
  mode: "driver" | "shipper";
  onMapClick?: (lat: number, lng: number) => void;
  pickupPoint?: [number, number] | null;
  dropPoint?: [number, number] | null;
  highlightedLoadIds?: string[];
  showTrafficHotspots?: boolean;
  showAccidentZones?: boolean;
  showDemandHeatmap?: boolean;
  workHeatZones?: Array<{
    zone: string;
    trips: number;
    center: [number, number];
  }>;
  routeGeometry?: [number, number][];
}

const TRAFFIC_HOTSPOTS: Array<{ center: [number, number]; radius: number }> = [
  { center: [17.385, 78.4867], radius: 18000 },
  { center: [16.5062, 80.648], radius: 14000 },
  { center: [12.9716, 77.5946], radius: 22000 },
];

const ACCIDENT_ZONES: Array<{ center: [number, number]; radius: number }> = [
  { center: [17.2473, 80.1514], radius: 12000 },
  { center: [15.3647, 75.1337], radius: 15000 },
  { center: [19.076, 72.8777], radius: 17000 },
];

export function MapView({
  loads,
  selectedLoad,
  onSelectLoad,
  driverPosition,
  mode,
  onMapClick,
  pickupPoint,
  dropPoint,
  highlightedLoadIds = [],
  showTrafficHotspots = false,
  showAccidentZones = false,
  showDemandHeatmap = false,
  workHeatZones = [],
  routeGeometry,
}: Props) {
  const mapRef = useRef<L.Map | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const markersRef = useRef<L.Layer[]>([]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: INDIA_CENTER,
      zoom: 5,
      zoomControl: true,
    });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "© OpenStreetMap contributors",
      maxZoom: 18,
    }).addTo(map);

    if (onMapClick) {
      map.on("click", (e) => onMapClick(e.latlng.lat, e.latlng.lng));
    }

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markersRef.current.forEach((m) => map.removeLayer(m));
    markersRef.current = [];

    const demandBuckets = new Map<
      string,
      { center: [number, number]; count: number }
    >();
    loads.forEach((load) => {
      const key = `${load.pickup_lat.toFixed(1)}:${load.pickup_lng.toFixed(1)}`;
      const current = demandBuckets.get(key);
      if (current) {
        current.count += 1;
      } else {
        demandBuckets.set(key, {
          center: [load.pickup_lat, load.pickup_lng],
          count: 1,
        });
      }
    });

    if (showTrafficHotspots) {
      TRAFFIC_HOTSPOTS.forEach((spot) => {
        const circle = L.circle(spot.center, {
          radius: spot.radius,
          color: "#f97316",
          fillColor: "#fb923c",
          fillOpacity: 0.22,
          weight: 2,
        }).bindTooltip("Traffic hotspot");
        circle.addTo(map);
        markersRef.current.push(circle);
      });
    }

    if (showAccidentZones) {
      ACCIDENT_ZONES.forEach((spot) => {
        const circle = L.circle(spot.center, {
          radius: spot.radius,
          color: "#dc2626",
          fillColor: "#ef4444",
          fillOpacity: 0.18,
          dashArray: "6,6",
          weight: 2,
        }).bindTooltip("Accident-prone zone");
        circle.addTo(map);
        markersRef.current.push(circle);
      });
    }

    if (showDemandHeatmap) {
      Array.from(demandBuckets.values()).forEach((bucket) => {
        const circle = L.circle(bucket.center, {
          radius: 9000 + bucket.count * 3500,
          color: "#14b8a6",
          fillColor: "#2dd4bf",
          fillOpacity: Math.min(0.12 + bucket.count * 0.05, 0.35),
          weight: 1,
        }).bindTooltip(`Freight demand zone (${bucket.count})`);
        circle.addTo(map);
        markersRef.current.push(circle);
      });
    }

    workHeatZones.forEach((zone) => {
      const circle = L.circle(zone.center, {
        radius: 4500 + zone.trips * 1800,
        color: "#6366f1",
        fillColor: "#818cf8",
        fillOpacity: Math.min(0.12 + zone.trips * 0.03, 0.32),
        weight: 1,
      }).bindTooltip(`Work zone: ${zone.zone} (${zone.trips} trips)`);
      circle.addTo(map);
      markersRef.current.push(circle);
    });

    // Load markers
    loads.forEach((load) => {
      const isHighlighted = highlightedLoadIds.includes(load.id);
      const pickupMarker = L.marker([load.pickup_lat, load.pickup_lng], {
        icon: makeIcon(
          isHighlighted ? "#0f766e" : "#14b8a6",
          isHighlighted ? "🔥" : "📦",
        ),
      })
        .addTo(map)
        .bindPopup(
          `<div style="font-family:DM Sans,sans-serif;min-width:180px">
          <strong style="font-size:15px">${load.cargo_type || "Freight Load"}</strong><br/>
          <span style="font-size:12px;color:#64748b">Tap marker for details</span>
        </div>`,
        )
        .on("click", () => onSelectLoad(load));
      markersRef.current.push(pickupMarker);

      if (selectedLoad?.id === load.id) {
        const dropMarker = L.marker([load.drop_lat, load.drop_lng], {
          icon: makeIcon("#f59e0b", "🏁"),
        }).addTo(map);
        const line = L.polyline(
          routeGeometry ?? [
            [load.pickup_lat, load.pickup_lng],
            [load.drop_lat, load.drop_lng],
          ],
          { color: "#14b8a6", weight: 3, opacity: 0.7, dashArray: "8,4" },
        ).addTo(map);
        markersRef.current.push(dropMarker, line);
        map.fitBounds(
          [
            [load.pickup_lat, load.pickup_lng],
            [load.drop_lat, load.drop_lng],
          ],
          { padding: [50, 50] },
        );
      }
    });

    // Driver marker
    if (driverPosition) {
      const dm = L.marker(driverPosition, {
        icon: makeIcon("#6366f1", "🚛"),
      })
        .addTo(map)
        .bindTooltip("Driver live location", { direction: "top" });
      markersRef.current.push(dm);
      if (!selectedLoad && !pickupPoint && !dropPoint) {
        map.setView(driverPosition, Math.max(map.getZoom(), 8));
      }
    }

    // Shipper: pickup/drop selection
    if (pickupPoint) {
      const pm = L.marker(pickupPoint, { icon: makeIcon("#14b8a6", "📤") })
        .addTo(map)
        .bindPopup("Pickup point")
        .openPopup();
      markersRef.current.push(pm);
    }
    if (dropPoint) {
      const dm = L.marker(dropPoint, { icon: makeIcon("#f43f5e", "📥") })
        .addTo(map)
        .bindPopup("Drop point")
        .openPopup();
      markersRef.current.push(dm);
    }
    if (pickupPoint && dropPoint) {
      const line = L.polyline([pickupPoint, dropPoint], {
        color: "#14b8a6",
        weight: 3,
        dashArray: "8,4",
      }).addTo(map);
      markersRef.current.push(line);
      map.fitBounds([pickupPoint, dropPoint], { padding: [40, 40] });
    }
  }, [
    loads,
    selectedLoad,
    driverPosition,
    pickupPoint,
    dropPoint,
    highlightedLoadIds,
    showTrafficHotspots,
    showAccidentZones,
    showDemandHeatmap,
    workHeatZones,
    routeGeometry,
  ]);

  return (
    <div
      ref={containerRef}
      style={{
        width: "100%",
        height: "100%",
        minHeight: "500px",
        borderRadius: "1rem",
        overflow: "hidden",
      }}
    />
  );
}

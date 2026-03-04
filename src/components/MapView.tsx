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
}

export function MapView({
  loads,
  selectedLoad,
  onSelectLoad,
  driverPosition,
  mode,
  onMapClick,
  pickupPoint,
  dropPoint,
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

    // Load markers
    loads.forEach((load) => {
      const pickupMarker = L.marker([load.pickup_lat, load.pickup_lng], {
        icon: makeIcon("#14b8a6", "📦"),
      })
        .addTo(map)
        .bindPopup(
          `<div style="font-family:DM Sans,sans-serif;min-width:180px">
          <strong style="font-size:15px">Load Available</strong><br/>
          <br/><button onclick="window.__selectLoad('${load.id}')" style="margin-top:8px;background:#14b8a6;color:white;border:none;padding:6px 14px;border-radius:8px;cursor:pointer;font-size:12px">View Details</button>
        </div>`,
        )
        .on("click", () => onSelectLoad(load));
      markersRef.current.push(pickupMarker);

      if (selectedLoad?.id === load.id) {
        const dropMarker = L.marker([load.drop_lat, load.drop_lng], {
          icon: makeIcon("#f59e0b", "🏁"),
        }).addTo(map);
        const line = L.polyline(
          [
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
      }).addTo(map);
      markersRef.current.push(dm);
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
  }, [loads, selectedLoad, driverPosition, pickupPoint, dropPoint]);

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

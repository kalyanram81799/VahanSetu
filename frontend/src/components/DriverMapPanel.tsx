import React, { useMemo, useState } from "react";
import { AlertTriangle, Map, Phone, TrafficCone } from "lucide-react";
import { Load, UserProfile } from "../lib/supabase";
import { MapView } from "./MapView";
import { haversineDistance } from "../lib/locations";

interface Props {
  loads: Load[];
  selectedLoad: Load | null;
  onSelectLoad: (load: Load) => void;
  driverPosition: [number, number] | null;
  shipperProfile?: UserProfile | null;
  predictedDeliveryHours?: number | null;
  routeDistanceKm?: number | null;
  highlightedLoadIds?: string[];
  workHeatZones?: Array<{
    zone: string;
    trips: number;
    center: [number, number];
  }>;
  routeGeometry?: [number, number][];
}

export function DriverMapPanel({
  loads,
  selectedLoad,
  onSelectLoad,
  driverPosition,
  shipperProfile,
  predictedDeliveryHours,
  routeDistanceKm,
  highlightedLoadIds = [],
  workHeatZones = [],
  routeGeometry,
}: Props) {
  const [showTrafficHotspots, setShowTrafficHotspots] = useState(true);
  const [showAccidentZones, setShowAccidentZones] = useState(true);
  const [showDemandHeatmap, setShowDemandHeatmap] = useState(true);

  const mapHeight = useMemo(
    () => (selectedLoad ? "34rem" : "30rem"),
    [selectedLoad],
  );

  return (
    <section className="rounded-[1.75rem] border border-white/20 dark:border-zinc-800 bg-white/75 dark:bg-zinc-950/70 backdrop-blur-xl shadow-lg shadow-black/5 px-5 py-5">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-5">
        <div>
          <h2 className="font-display text-xl font-bold">Live Map Panel</h2>
          <p className="text-sm text-[rgb(var(--muted))] mt-1">
            Driver live location, active route, nearby freight, and overlay
            intelligence.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setShowTrafficHotspots((value) => !value)}
            className={`px-3 py-2 rounded-2xl inline-flex items-center gap-2 ${showTrafficHotspots ? "bg-orange-100 dark:bg-orange-900/20 text-orange-700 dark:text-orange-300" : "bg-zinc-100 dark:bg-zinc-800 text-[rgb(var(--muted))]"}`}
          >
            <TrafficCone className="w-4 h-4" />
            Traffic Hotspots
          </button>
          <button
            type="button"
            onClick={() => setShowAccidentZones((value) => !value)}
            className={`px-3 py-2 rounded-2xl inline-flex items-center gap-2 ${showAccidentZones ? "bg-rose-100 dark:bg-rose-900/20 text-rose-700 dark:text-rose-300" : "bg-zinc-100 dark:bg-zinc-800 text-[rgb(var(--muted))]"}`}
          >
            <AlertTriangle className="w-4 h-4" />
            Accident Zones
          </button>
          <button
            type="button"
            onClick={() => setShowDemandHeatmap((value) => !value)}
            className={`px-3 py-2 rounded-2xl inline-flex items-center gap-2 ${showDemandHeatmap ? "bg-teal-100 dark:bg-teal-900/20 text-teal-700 dark:text-teal-300" : "bg-zinc-100 dark:bg-zinc-800 text-[rgb(var(--muted))]"}`}
          >
            <Map className="w-4 h-4" />
            Freight Demand Heatmap
          </button>
        </div>
      </div>

      <div style={{ height: mapHeight }} className="min-h-[28rem]">
        <MapView
          loads={loads}
          selectedLoad={selectedLoad}
          onSelectLoad={onSelectLoad}
          driverPosition={driverPosition}
          mode="driver"
          highlightedLoadIds={highlightedLoadIds}
          showTrafficHotspots={showTrafficHotspots}
          showAccidentZones={showAccidentZones}
          showDemandHeatmap={showDemandHeatmap}
          workHeatZones={workHeatZones}
          routeGeometry={routeGeometry}
        />
      </div>

      {selectedLoad ? (
        <div className="mt-5 rounded-[1.5rem] bg-zinc-50 dark:bg-zinc-900 px-4 py-4">
          {(() => {
            const distanceKm = haversineDistance(
              [selectedLoad.pickup_lat, selectedLoad.pickup_lng],
              [selectedLoad.drop_lat, selectedLoad.drop_lng],
            );
            const displayDistanceKm = routeDistanceKm ?? distanceKm;
            const price = Number(selectedLoad.price || distanceKm * 85);
            const diesel = distanceKm * 40;
            const toll = price * 0.08;
            const maintenance = distanceKm * 2;
            const commission = price * 0.05;
            const profit = price - diesel - toll - maintenance - commission;
            return (
              <>
                <h3 className="font-semibold">Selected load details</h3>
                <p className="text-sm mt-2">
                  {selectedLoad.pickup_city || "Pickup"} to {selectedLoad.drop_city || "Drop"} · {displayDistanceKm.toFixed(1)} km
                </p>
                <p className="text-sm mt-1">
                  Weight: {selectedLoad.cargo_weight || "Not provided"} tons
                </p>
                <p className="text-sm mt-1 text-orange-600 dark:text-orange-400">
                  Traffic hotspots: {selectedLoad.trafficHotspotCount ?? 0}
                  <span className="mx-2 text-[rgb(var(--muted))]">|</span>
                  Accident zones: {selectedLoad.accidentZoneCount ?? 0}
                </p>
                <p className="text-sm mt-1 text-indigo-600 dark:text-indigo-400">
                  Predicted delivery time: {predictedDeliveryHours != null
                    ? `${predictedDeliveryHours.toFixed(1)} hours`
                    : "Calculating..."}
                </p>
                <p className="text-sm mt-1 inline-flex items-center gap-2">
                  <Phone className="w-4 h-4" />
                  {shipperProfile?.company_name || shipperProfile?.full_name || "Shipper"} · {shipperProfile?.phone || "Phone unavailable"}
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4 text-xs">
                  <p>Price<strong className="block text-sm">₹{Math.round(price).toLocaleString("en-IN")}</strong></p>
                  <p>Diesel<strong className="block text-sm">₹{Math.round(diesel).toLocaleString("en-IN")}</strong></p>
                  <p>Expenses<strong className="block text-sm">₹{Math.round(toll + maintenance + commission).toLocaleString("en-IN")}</strong></p>
                  <p className="text-emerald-600 dark:text-emerald-400">Profit<strong className="block text-sm">₹{Math.round(profit).toLocaleString("en-IN")}</strong></p>
                </div>
              </>
            );
          })()}
        </div>
      ) : null}
    </section>
  );
}

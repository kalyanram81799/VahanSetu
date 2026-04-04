import React, { useMemo, useState } from "react";
import { AlertTriangle, Map, TrafficCone } from "lucide-react";
import { Load } from "../lib/supabase";
import { MapView } from "./MapView";

interface Props {
  loads: Load[];
  selectedLoad: Load | null;
  onSelectLoad: (load: Load) => void;
  driverPosition: [number, number] | null;
  highlightedLoadIds?: string[];
  workHeatZones?: Array<{
    zone: string;
    trips: number;
    center: [number, number];
  }>;
}

export function DriverMapPanel({
  loads,
  selectedLoad,
  onSelectLoad,
  driverPosition,
  highlightedLoadIds = [],
  workHeatZones = [],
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
        />
      </div>
    </section>
  );
}

import React from "react";

export interface HeatZone {
  zone: string;
  trips: number;
  center: [number, number];
}

interface Props {
  zones: HeatZone[];
}

export function DriverHeatmap({ zones }: Props) {
  const maxTrips = Math.max(...zones.map((zone) => zone.trips), 1);

  return (
    <section className="rounded-[1.75rem] border border-white/20 dark:border-zinc-800 bg-white/75 dark:bg-zinc-950/70 backdrop-blur-xl shadow-xl shadow-black/10 px-5 py-5">
      <h2 className="font-display text-xl font-bold">Driver Work Heatmap</h2>
      <p className="text-sm text-[rgb(var(--muted))] mt-1">
        Frequent delivery zones based on your completed trip history.
      </p>

      <div className="space-y-3 mt-5">
        {zones.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-200 dark:border-zinc-800 px-4 py-8 text-center text-sm text-[rgb(var(--muted))]">
            Complete trips to unlock zone-level heatmap insights.
          </div>
        ) : (
          zones.map((zone) => (
            <div
              key={zone.zone}
              className="rounded-2xl bg-zinc-50 dark:bg-zinc-900 px-4 py-3"
            >
              <div className="flex items-center justify-between gap-3 text-sm font-semibold">
                <span>{zone.zone}</span>
                <span>{zone.trips} trips</span>
              </div>
              <div className="h-2 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden mt-2">
                <div
                  className="h-full bg-gradient-to-r from-brand-500 via-cyan-500 to-emerald-500"
                  style={{
                    width: `${Math.max((zone.trips / maxTrips) * 100, 8)}%`,
                  }}
                />
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}

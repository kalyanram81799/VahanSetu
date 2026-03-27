import React from "react";
import { Crown } from "lucide-react";

export interface LeaderboardEntry {
  driverId: string;
  name: string;
  deliveries: number;
  rating: number;
  reliabilityScore: number;
}

interface Props {
  entries: LeaderboardEntry[];
  currentDriverId: string;
}

export function Leaderboard({ entries, currentDriverId }: Props) {
  return (
    <section className="rounded-[1.75rem] border border-white/20 dark:border-zinc-800 bg-white/75 dark:bg-zinc-950/70 backdrop-blur-xl shadow-xl shadow-black/10 px-5 py-5">
      <h2 className="font-display text-xl font-bold">Driver Leaderboard</h2>
      <p className="text-sm text-[rgb(var(--muted))] mt-1">
        Ranked by total deliveries, driver ratings, and reliability score.
      </p>

      <div className="space-y-3 mt-5">
        {entries.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-200 dark:border-zinc-800 px-4 py-8 text-center text-sm text-[rgb(var(--muted))]">
            Leaderboard data not available.
          </div>
        ) : (
          entries.map((entry, index) => {
            const isCurrent = entry.driverId === currentDriverId;
            return (
              <div
                key={entry.driverId}
                className={`rounded-2xl px-4 py-3 border ${isCurrent ? "bg-brand-50/60 dark:bg-brand-900/15 border-brand-300 dark:border-brand-700" : "bg-zinc-50 dark:bg-zinc-900 border-zinc-200/70 dark:border-zinc-800"}`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-zinc-200 dark:bg-zinc-800 flex items-center justify-center text-sm font-bold">
                      {index + 1}
                    </div>
                    <div>
                      <p className="font-semibold inline-flex items-center gap-2">
                        {entry.name}
                        {index === 0 ? (
                          <Crown className="w-4 h-4 text-amber-500" />
                        ) : null}
                        {isCurrent ? (
                          <span className="text-[10px] uppercase tracking-[0.18em] text-brand-600 dark:text-brand-400">
                            You
                          </span>
                        ) : null}
                      </p>
                      <p className="text-xs text-[rgb(var(--muted))] mt-1">
                        Deliveries: {entry.deliveries} • Rating:{" "}
                        {entry.rating.toFixed(1)} • Reliability:{" "}
                        {entry.reliabilityScore.toFixed(0)}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}

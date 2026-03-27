import React from "react";

interface Props {
  totalTripsCompleted: number;
  averageDeliveryTimeHours: number;
  onTimeDeliveryRate: number;
  customerRating: number;
  topCargoType: string;
}

export function DriverPerformanceChart({
  totalTripsCompleted,
  averageDeliveryTimeHours,
  onTimeDeliveryRate,
  customerRating,
  topCargoType,
}: Props) {
  const reliabilityScore = Math.min(
    100,
    onTimeDeliveryRate * 0.7 + customerRating * 20,
  );

  return (
    <section className="rounded-[1.75rem] border border-white/20 dark:border-zinc-800 bg-white/75 dark:bg-zinc-950/70 backdrop-blur-xl shadow-xl shadow-black/10 px-5 py-5">
      <h2 className="font-display text-xl font-bold">
        Driver Performance Dashboard
      </h2>
      <p className="text-sm text-[rgb(var(--muted))] mt-1">
        Delivery reliability, customer experience, and route execution
        efficiency.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3 mt-5">
        <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900 px-4 py-3">
          <p className="text-xs text-[rgb(var(--muted))]">
            Total Trips Completed
          </p>
          <p className="text-xl font-bold mt-1">{totalTripsCompleted}</p>
        </div>
        <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900 px-4 py-3">
          <p className="text-xs text-[rgb(var(--muted))]">Avg Delivery Time</p>
          <p className="text-xl font-bold mt-1">
            {averageDeliveryTimeHours.toFixed(1)}h
          </p>
        </div>
        <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900 px-4 py-3">
          <p className="text-xs text-[rgb(var(--muted))]">On-time Delivery</p>
          <p className="text-xl font-bold mt-1">
            {onTimeDeliveryRate.toFixed(0)}%
          </p>
        </div>
        <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900 px-4 py-3">
          <p className="text-xs text-[rgb(var(--muted))]">Customer Rating</p>
          <p className="text-xl font-bold mt-1">
            {customerRating.toFixed(1)}/5
          </p>
        </div>
        <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900 px-4 py-3">
          <p className="text-xs text-[rgb(var(--muted))]">Top Cargo Type</p>
          <p className="text-lg font-bold mt-1 truncate">{topCargoType}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 mt-4">
        <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900 px-4 py-4">
          <p className="text-xs text-[rgb(var(--muted))] mb-2">
            Reliability Score
          </p>
          <div className="h-4 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-brand-500 to-cyan-500"
              style={{ width: `${reliabilityScore}%` }}
            />
          </div>
          <p className="text-sm font-semibold mt-2">
            {reliabilityScore.toFixed(0)} / 100
          </p>
        </div>

        <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900 px-4 py-4">
          <p className="text-xs text-[rgb(var(--muted))] mb-2">
            Delivery Time Efficiency
          </p>
          <div className="h-4 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-emerald-500 to-lime-500"
              style={{
                width: `${Math.max(20, Math.min(100, 100 - averageDeliveryTimeHours * 6))}%`,
              }}
            />
          </div>
          <p className="text-sm font-semibold mt-2">
            {averageDeliveryTimeHours <= 8
              ? "Strong"
              : averageDeliveryTimeHours <= 12
                ? "Stable"
                : "Needs improvement"}
          </p>
        </div>
      </div>
    </section>
  );
}

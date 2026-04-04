import React from "react";
import { IndianRupee, TrendingUp } from "lucide-react";

interface SeriesPoint {
  label: string;
  value: number;
}

interface Props {
  weeklyEarnings: SeriesPoint[];
  monthlyDeliveries: SeriesPoint[];
  averageEarningsPerTrip: number;
  totalRevenueThisMonth: number;
}

function buildLinePath(points: SeriesPoint[], width: number, height: number) {
  if (points.length === 0) return "";
  const maxValue = Math.max(...points.map((point) => point.value), 1);
  return points
    .map((point, index) => {
      const x = (index / Math.max(points.length - 1, 1)) * width;
      const y = height - (point.value / maxValue) * height;
      return `${index === 0 ? "M" : "L"}${x},${y}`;
    })
    .join(" ");
}

export function EarningsChart({
  weeklyEarnings,
  monthlyDeliveries,
  averageEarningsPerTrip,
  totalRevenueThisMonth,
}: Props) {
  const linePath = buildLinePath(weeklyEarnings, 260, 90);
  const maxMonthly = Math.max(
    ...monthlyDeliveries.map((point) => point.value),
    1,
  );

  return (
    <section className="rounded-[1.75rem] border border-white/20 dark:border-zinc-800 bg-white/75 dark:bg-zinc-950/70 backdrop-blur-xl shadow-lg shadow-black/5 px-5 py-5">
      <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
        <div>
          <h2 className="font-display text-xl font-bold">
            Driver Earnings Analytics
          </h2>
          <p className="text-sm text-[rgb(var(--muted))] mt-1">
            Weekly revenue trend, monthly delivery volume, and trip efficiency.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900 px-4 py-3 min-w-[13rem]">
            <p className="text-xs text-[rgb(var(--muted))]">
              Average earnings per trip
            </p>
            <p className="text-lg font-semibold mt-2 inline-flex items-center gap-1">
              <IndianRupee className="w-4 h-4" />
              {Math.round(averageEarningsPerTrip).toLocaleString("en-IN")}
            </p>
          </div>
          <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900 px-4 py-3 min-w-[13rem]">
            <p className="text-xs text-[rgb(var(--muted))]">
              Total revenue this month
            </p>
            <p className="text-lg font-semibold mt-2 inline-flex items-center gap-1">
              <TrendingUp className="w-4 h-4" />₹
              {Math.round(totalRevenueThisMonth).toLocaleString("en-IN")}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="rounded-[1.5rem] bg-zinc-50 dark:bg-zinc-900 px-4 py-4">
          <p className="text-sm font-semibold">Weekly Earnings</p>
          <svg viewBox="0 0 280 130" className="w-full h-40 mt-4">
            <defs>
              <linearGradient id="earningsGradient" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="#06b6d4" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#06b6d4" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path
              d={`${linePath} L260,90 L0,90 Z`}
              transform="translate(10 20)"
              fill="url(#earningsGradient)"
            />
            <path
              d={linePath}
              transform="translate(10 20)"
              fill="none"
              stroke="#06b6d4"
              strokeWidth="4"
              strokeLinecap="round"
            />
            {weeklyEarnings.map((point, index) => {
              const x =
                (index / Math.max(weeklyEarnings.length - 1, 1)) * 260 + 10;
              const y =
                110 -
                (point.value /
                  Math.max(...weeklyEarnings.map((item) => item.value), 1)) *
                  90;
              return (
                <g key={point.label}>
                  <circle cx={x} cy={y} r="4" fill="#0891b2" />
                  <text
                    x={x}
                    y="125"
                    textAnchor="middle"
                    fontSize="10"
                    fill="#64748b"
                  >
                    {point.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="rounded-[1.5rem] bg-zinc-50 dark:bg-zinc-900 px-4 py-4">
          <p className="text-sm font-semibold">Monthly Deliveries</p>
          <div className="grid grid-cols-6 gap-3 items-end h-40 mt-6">
            {monthlyDeliveries.map((point) => (
              <div
                key={point.label}
                className="flex flex-col items-center gap-2 h-full justify-end"
              >
                <div
                  className="w-full rounded-t-2xl bg-gradient-to-t from-brand-500 to-cyan-400"
                  style={{
                    height: `${Math.max((point.value / maxMonthly) * 100, 8)}%`,
                  }}
                />
                <div className="text-center">
                  <p className="text-xs font-semibold">{point.value}</p>
                  <p className="text-[11px] text-[rgb(var(--muted))]">
                    {point.label}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

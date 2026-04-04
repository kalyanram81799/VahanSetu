import React from "react";

interface SeriesPoint {
  label: string;
  value: number;
}

interface Props {
  cargoTypeDistribution: SeriesPoint[];
  deliveriesPerWeek: SeriesPoint[];
  routeSafetyByLoad: SeriesPoint[];
  acceptedLoads: number;
  totalRecommendations: number;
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

export function DriverAnalytics({
  cargoTypeDistribution,
  deliveriesPerWeek,
  routeSafetyByLoad,
  acceptedLoads,
  totalRecommendations,
}: Props) {
  const cargoTotal = Math.max(
    cargoTypeDistribution.reduce((sum, item) => sum + item.value, 0),
    1,
  );
  const routeSafetyMax = Math.max(
    ...routeSafetyByLoad.map((item) => item.value),
    1,
  );
  const acceptanceRate = totalRecommendations
    ? (acceptedLoads / totalRecommendations) * 100
    : 0;

  const pieColors = [
    "#06b6d4",
    "#22c55e",
    "#8b5cf6",
    "#f59e0b",
    "#ef4444",
    "#14b8a6",
  ];

  let accumulated = 0;
  const pieSegments = cargoTypeDistribution.map((item, index) => {
    const start = accumulated / cargoTotal;
    accumulated += item.value;
    const end = accumulated / cargoTotal;

    const startAngle = start * Math.PI * 2 - Math.PI / 2;
    const endAngle = end * Math.PI * 2 - Math.PI / 2;
    const x1 = 60 + 52 * Math.cos(startAngle);
    const y1 = 60 + 52 * Math.sin(startAngle);
    const x2 = 60 + 52 * Math.cos(endAngle);
    const y2 = 60 + 52 * Math.sin(endAngle);
    const largeArc = end - start > 0.5 ? 1 : 0;
    const path = `M60,60 L${x1},${y1} A52,52 0 ${largeArc},1 ${x2},${y2} Z`;

    return {
      ...item,
      path,
      color: pieColors[index % pieColors.length],
    };
  });

  const deliveriesLine = buildLinePath(deliveriesPerWeek, 260, 90);

  return (
    <section className="rounded-[1.75rem] border border-white/20 dark:border-zinc-800 bg-white/75 dark:bg-zinc-950/70 backdrop-blur-xl shadow-xl shadow-black/10 px-5 py-5">
      <h2 className="font-display text-xl font-bold">
        Driver Analytics Dashboard
      </h2>
      <p className="text-sm text-[rgb(var(--muted))] mt-1">
        Cargo distribution, delivery trends, route safety, and load acceptance
        insights.
      </p>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 mt-5">
        <div className="rounded-[1.4rem] bg-zinc-50 dark:bg-zinc-900 px-4 py-4">
          <p className="text-sm font-semibold">Cargo Type Distribution</p>
          <div className="flex items-center gap-4 mt-4">
            <svg viewBox="0 0 120 120" className="w-32 h-32 shrink-0">
              {pieSegments.map((segment) => (
                <path
                  key={segment.label}
                  d={segment.path}
                  fill={segment.color}
                />
              ))}
            </svg>
            <div className="space-y-1.5 text-xs">
              {pieSegments.map((segment) => (
                <p
                  key={segment.label}
                  className="inline-flex items-center gap-2"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: segment.color }}
                  />
                  {segment.label}: {segment.value}
                </p>
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-[1.4rem] bg-zinc-50 dark:bg-zinc-900 px-4 py-4">
          <p className="text-sm font-semibold">Deliveries per Week</p>
          <svg viewBox="0 0 280 130" className="w-full h-40 mt-3">
            <path
              d={`${deliveriesLine} L260,90 L0,90 Z`}
              transform="translate(10 20)"
              fill="rgba(6,182,212,0.18)"
            />
            <path
              d={deliveriesLine}
              transform="translate(10 20)"
              fill="none"
              stroke="#06b6d4"
              strokeWidth="4"
              strokeLinecap="round"
            />
            {deliveriesPerWeek.map((point, index) => {
              const x =
                (index / Math.max(deliveriesPerWeek.length - 1, 1)) * 260 + 10;
              const y =
                110 -
                (point.value /
                  Math.max(...deliveriesPerWeek.map((item) => item.value), 1)) *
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

        <div className="rounded-[1.4rem] bg-zinc-50 dark:bg-zinc-900 px-4 py-4">
          <p className="text-sm font-semibold">Route Safety Analysis</p>
          <div className="space-y-3 mt-4">
            {routeSafetyByLoad.map((item) => (
              <div key={item.label}>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span>{item.label}</span>
                  <span>{Math.round(item.value)}/100</span>
                </div>
                <div className="h-3 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-500 to-cyan-500"
                    style={{
                      width: `${Math.max((item.value / routeSafetyMax) * 100, 8)}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-[1.4rem] bg-zinc-50 dark:bg-zinc-900 px-4 py-4 flex flex-col items-center justify-center">
          <p className="text-sm font-semibold mb-4">Load Acceptance Rate</p>
          <div className="relative w-36 h-36">
            <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
              <circle
                cx="60"
                cy="60"
                r="46"
                fill="none"
                stroke="#e5e7eb"
                strokeWidth="12"
              />
              <circle
                cx="60"
                cy="60"
                r="46"
                fill="none"
                stroke="#06b6d4"
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={`${(acceptanceRate / 100) * 289} 289`}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <p className="text-2xl font-bold">
                {Math.round(acceptanceRate)}%
              </p>
              <p className="text-[11px] text-[rgb(var(--muted))] mt-1">
                Accepted
              </p>
            </div>
          </div>
          <p className="text-xs text-[rgb(var(--muted))] mt-4">
            {acceptedLoads}/{totalRecommendations} recommended loads accepted
          </p>
        </div>
      </div>
    </section>
  );
}

import React from "react";

interface ExpenseBreakdown {
  fuel: number;
  toll: number;
  maintenance: number;
  commission: number;
}

interface TrendPoint {
  label: string;
  value: number;
}

interface Props {
  totalEarnings: number;
  totalExpenses: number;
  netProfit: number;
  breakdown: ExpenseBreakdown;
  weeklyProfitTrend: TrendPoint[];
}

function buildLinePath(points: TrendPoint[], width: number, height: number) {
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

export function DriverFinancialAnalytics({
  totalEarnings,
  totalExpenses,
  netProfit,
  breakdown,
  weeklyProfitTrend,
}: Props) {
  const linePath = buildLinePath(weeklyProfitTrend, 260, 90);
  const expenseTotal = Math.max(totalExpenses, 1);
  const slices = [
    { label: "Fuel", value: breakdown.fuel, color: "#06b6d4" },
    { label: "Toll", value: breakdown.toll, color: "#f59e0b" },
    { label: "Maintenance", value: breakdown.maintenance, color: "#ef4444" },
    { label: "Commission", value: breakdown.commission, color: "#8b5cf6" },
  ];

  let cumulative = 0;
  const pieSegments = slices.map((slice) => {
    const start = cumulative / expenseTotal;
    cumulative += slice.value;
    const end = cumulative / expenseTotal;
    const startAngle = start * Math.PI * 2 - Math.PI / 2;
    const endAngle = end * Math.PI * 2 - Math.PI / 2;
    const x1 = 60 + 54 * Math.cos(startAngle);
    const y1 = 60 + 54 * Math.sin(startAngle);
    const x2 = 60 + 54 * Math.cos(endAngle);
    const y2 = 60 + 54 * Math.sin(endAngle);
    const largeArc = end - start > 0.5 ? 1 : 0;
    const path = `M60,60 L${x1},${y1} A54,54 0 ${largeArc},1 ${x2},${y2} Z`;
    return { ...slice, path };
  });

  return (
    <section className="rounded-[1.75rem] border border-white/20 dark:border-zinc-800 bg-white/75 dark:bg-zinc-950/70 backdrop-blur-xl shadow-xl shadow-black/10 px-5 py-5">
      <h2 className="font-display text-xl font-bold">Financial Analytics</h2>
      <p className="text-sm text-[rgb(var(--muted))] mt-1">
        Earnings vs expenses, expense breakdown, and weekly profit movement.
      </p>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 mt-5">
        <div className="rounded-[1.4rem] bg-zinc-50 dark:bg-zinc-900 px-4 py-4">
          <p className="text-xs text-[rgb(var(--muted))]">Total Earnings</p>
          <p className="text-2xl font-bold mt-1">
            ₹{Math.round(totalEarnings).toLocaleString("en-IN")}
          </p>
          <p className="text-xs text-[rgb(var(--muted))] mt-3">Net Profit</p>
          <p className="text-lg font-semibold text-emerald-600 dark:text-emerald-400 mt-1">
            ₹{Math.round(netProfit).toLocaleString("en-IN")}
          </p>
        </div>

        <div className="rounded-[1.4rem] bg-zinc-50 dark:bg-zinc-900 px-4 py-4">
          <p className="text-xs text-[rgb(var(--muted))] mb-3">
            Earnings vs Expenses
          </p>
          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span>Earnings</span>
                <span>
                  ₹{Math.round(totalEarnings).toLocaleString("en-IN")}
                </span>
              </div>
              <div className="h-3 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                <div
                  className="h-full bg-emerald-500"
                  style={{ width: "100%" }}
                />
              </div>
            </div>
            <div>
              <div className="flex items-center justify-between text-xs mb-1">
                <span>Expenses</span>
                <span>
                  ₹{Math.round(totalExpenses).toLocaleString("en-IN")}
                </span>
              </div>
              <div className="h-3 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
                <div
                  className="h-full bg-rose-500"
                  style={{
                    width: `${Math.min((totalExpenses / Math.max(totalEarnings, 1)) * 100, 100)}%`,
                  }}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-[1.4rem] bg-zinc-50 dark:bg-zinc-900 px-4 py-4">
          <p className="text-xs text-[rgb(var(--muted))] mb-3">
            Expense Breakdown
          </p>
          <div className="flex items-center gap-4">
            <svg viewBox="0 0 120 120" className="w-28 h-28 shrink-0">
              {pieSegments.map((segment) => (
                <path
                  key={segment.label}
                  d={segment.path}
                  fill={segment.color}
                />
              ))}
            </svg>
            <div className="space-y-1.5 text-xs">
              {slices.map((slice) => (
                <p key={slice.label} className="inline-flex items-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: slice.color }}
                  />
                  {slice.label}: ₹
                  {Math.round(slice.value).toLocaleString("en-IN")}
                </p>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-[1.4rem] bg-zinc-50 dark:bg-zinc-900 px-4 py-4 mt-4">
        <p className="text-xs text-[rgb(var(--muted))]">Weekly Profit Trend</p>
        <svg viewBox="0 0 280 130" className="w-full h-40 mt-3">
          <path
            d={`${linePath} L260,90 L0,90 Z`}
            transform="translate(10 20)"
            fill="rgba(16,185,129,0.18)"
          />
          <path
            d={linePath}
            transform="translate(10 20)"
            fill="none"
            stroke="#10b981"
            strokeWidth="4"
            strokeLinecap="round"
          />
          {weeklyProfitTrend.map((point, index) => {
            const x =
              (index / Math.max(weeklyProfitTrend.length - 1, 1)) * 260 + 10;
            const y =
              110 -
              (point.value /
                Math.max(...weeklyProfitTrend.map((item) => item.value), 1)) *
                90;
            return (
              <g key={point.label}>
                <circle cx={x} cy={y} r="4" fill="#059669" />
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
    </section>
  );
}

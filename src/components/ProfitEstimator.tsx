import React from "react";
import { CarFront, Fuel, IndianRupee, Route, Settings } from "lucide-react";

export interface ProfitBreakdown {
  distanceKm: number;
  payment: number;
  fuelCost: number;
  tollCost: number;
  maintenanceCost: number;
  commission: number;
  totalExpense: number;
  netProfit: number;
}

interface Props {
  breakdown: ProfitBreakdown;
}

function Row({
  label,
  value,
  icon,
}: {
  label: string;
  value: number;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900 px-4 py-3 flex items-center justify-between gap-4">
      <p className="text-sm text-[rgb(var(--muted))] inline-flex items-center gap-2">
        {icon}
        {label}
      </p>
      <p className="font-semibold">
        ₹{Math.round(value).toLocaleString("en-IN")}
      </p>
    </div>
  );
}

export function ProfitEstimator({ breakdown }: Props) {
  return (
    <section className="rounded-[1.75rem] border border-white/20 dark:border-zinc-800 bg-white/75 dark:bg-zinc-950/70 backdrop-blur-xl shadow-xl shadow-black/10 px-5 py-5">
      <div className="flex items-start justify-between gap-3 mb-5">
        <div>
          <h2 className="font-display text-xl font-bold">
            Load Profit Estimator
          </h2>
          <p className="text-sm text-[rgb(var(--muted))] mt-1">
            Fuel cost = (Distance / Truck mileage) × Fuel price, maintenance =
            Distance × ₹2/km, commission = 5% of payment.
          </p>
        </div>
        <span className="text-xs font-semibold px-3 py-1.5 rounded-full bg-brand-50 dark:bg-brand-900/20 text-brand-600 dark:text-brand-400">
          {breakdown.distanceKm.toFixed(1)} km trip
        </span>
      </div>

      <div className="space-y-3">
        <Row
          label="Estimated Payment"
          value={breakdown.payment}
          icon={<IndianRupee className="w-4 h-4" />}
        />
        <Row
          label="Estimated Fuel Cost"
          value={breakdown.fuelCost}
          icon={<Fuel className="w-4 h-4" />}
        />
        <Row
          label="Toll Charges"
          value={breakdown.tollCost}
          icon={<Route className="w-4 h-4" />}
        />
        <Row
          label="Platform Commission (5%)"
          value={breakdown.commission}
          icon={<CarFront className="w-4 h-4" />}
        />
        <Row
          label="Maintenance Cost"
          value={breakdown.maintenanceCost}
          icon={<Settings className="w-4 h-4" />}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-5">
        <div className="rounded-2xl bg-zinc-100 dark:bg-zinc-900 px-4 py-3">
          <p className="text-xs text-[rgb(var(--muted))]">Total Expense</p>
          <p className="text-xl font-bold mt-1">
            ₹{Math.round(breakdown.totalExpense).toLocaleString("en-IN")}
          </p>
        </div>
        <div className="rounded-2xl bg-emerald-100 dark:bg-emerald-900/25 px-4 py-3">
          <p className="text-xs text-emerald-700 dark:text-emerald-300">
            Estimated Net Profit
          </p>
          <p className="text-xl font-bold mt-1 text-emerald-700 dark:text-emerald-300">
            ₹{Math.round(breakdown.netProfit).toLocaleString("en-IN")}
          </p>
        </div>
      </div>
    </section>
  );
}

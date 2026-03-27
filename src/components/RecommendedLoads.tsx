import React from "react";
import { Compass, Gauge, ShieldCheck, Sparkles, Truck } from "lucide-react";
import { useTranslation } from "react-i18next";
import { DriverLoadCard } from "./NearbyLoads";

interface Props {
  loads: DriverLoadCard[];
  onViewDetails: (load: DriverLoadCard) => void;
  onAcceptLoad: (load: DriverLoadCard) => void;
  accepting: boolean;
  hasActiveLoad: boolean;
  title?: string;
}

export function RecommendedLoads({
  loads,
  onViewDetails,
  onAcceptLoad,
  accepting,
  hasActiveLoad,
  title,
}: Props) {
  const { t } = useTranslation();
  const resolvedTitle = title ?? t("tabRecommendedLoads");
  return (
    <section className="rounded-[1.75rem] border border-white/20 dark:border-zinc-800 bg-white/75 dark:bg-zinc-950/70 backdrop-blur-xl shadow-lg shadow-black/5 px-5 py-5">
      <div className="flex items-start justify-between gap-3 mb-5">
        <div>
          <h2 className="font-display text-xl font-bold">{resolvedTitle}</h2>
          <p className="text-sm text-[rgb(var(--muted))] mt-1">
            {t("recommendedLoadsSubtitle")}
          </p>
        </div>
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-50 dark:bg-amber-900/10 text-amber-700 dark:text-amber-300 text-xs font-semibold">
          <Sparkles className="w-4 h-4" />
          {t("aiIntelligence")}
        </div>
      </div>

      <div className="space-y-3">
        {loads.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-zinc-200 dark:border-zinc-800 px-5 py-10 text-center text-sm text-[rgb(var(--muted))]">
            {t("recommendationsWillAppear")}
          </div>
        ) : (
          loads.map((load) => (
            <article
              key={load.id}
              className="rounded-[1.5rem] border border-zinc-200/80 dark:border-zinc-800 bg-white/80 dark:bg-zinc-900/60 px-4 py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
            >
              <div className="min-w-0">
                <p className="font-semibold text-[rgb(var(--text))]">
                  {load.cargoTypeLabel}
                </p>
                <p className="text-sm text-[rgb(var(--muted))] mt-1">
                  {load.pickup_city ||
                    `${load.pickup_lat.toFixed(3)}, ${load.pickup_lng.toFixed(3)}`}{" "}
                  to{" "}
                  {load.drop_city ||
                    `${load.drop_lat.toFixed(3)}, ${load.drop_lng.toFixed(3)}`}
                </p>
                <div className="flex flex-wrap items-center gap-3 mt-3 text-xs font-semibold text-[rgb(var(--muted))]">
                  <span className="inline-flex items-center gap-1.5">
                    <Compass className="w-4 h-4" />
                    {load.distanceKm.toFixed(1)} km
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Truck className="w-4 h-4" />
                    {load.truckTypeLabel}
                  </span>
                  <span>{load.cargoWeightLabel}</span>
                  <span className="inline-flex items-center gap-1.5 text-brand-600 dark:text-brand-400">
                    <Gauge className="w-4 h-4" />
                    Efficiency {Math.round(load.efficiencyScore)}/100
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                    <ShieldCheck className="w-4 h-4" />
                    Safety {Math.round(load.safetyScore)}/100
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 lg:justify-end shrink-0">
                <button
                  type="button"
                  onClick={() => onViewDetails(load)}
                  className="px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-sm font-semibold"
                >
                  {t("viewDetails")}
                </button>
                <button
                  type="button"
                  onClick={() => onAcceptLoad(load)}
                  disabled={accepting || hasActiveLoad}
                  className="px-3 py-2 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {hasActiveLoad ? t("busy") : t("acceptLoad")}
                </button>
              </div>
            </article>
          ))
        )}
      </div>
    </section>
  );
}

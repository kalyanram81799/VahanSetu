import React from "react";
import { useTranslation } from "react-i18next";
import {
  ArrowRight,
  BadgeCheck,
  Eye,
  Gauge,
  MapPin,
  Package,
  Phone,
  Route,
  ShieldCheck,
  Truck,
} from "lucide-react";
import { Load } from "../lib/supabase";

export interface DriverLoadCard extends Load {
  distanceKm: number;
  efficiencyScore: number;
  safetyScore: number;
  demandLevel: number;
  recommendationScore: number;
  trafficHotspotCount: number;
  accidentZoneCount: number;
  liveTrafficIncidentCount?: number;
  liveAccidentCount?: number;
  liveTrafficCondition?: string;
  cargoTypeLabel: string;
  cargoWeightLabel: string;
  truckTypeLabel: string;
}

export interface ShipperInsight {
  shipperId: string;
  companyName: string;
  phone: string;
  location: string;
  loadsPosted: number;
  completionRate: number;
  badges: string[];
}

interface Props {
  loads: DriverLoadCard[];
  selectedLoadId?: string | null;
  onViewDetails: (load: DriverLoadCard) => void;
  onAcceptLoad: (load: DriverLoadCard) => void;
  accepting: boolean;
  hasActiveLoad: boolean;
  canAcceptLoad?: (load: DriverLoadCard) => boolean;
  title?: string;
  emptyMessage?: string;
  shipperInsights?: Record<string, ShipperInsight>;
}

export function NearbyLoads({
  loads,
  selectedLoadId,
  onViewDetails,
  onAcceptLoad,
  accepting,
  hasActiveLoad,
  canAcceptLoad,
  title,
  emptyMessage,
  shipperInsights = {},
}: Props) {
  const { t } = useTranslation();
  const resolvedTitle = title ?? t("tabNearbyLoads");
  const resolvedEmpty = emptyMessage ?? t("nearbyLoadsEmpty");
  return (
    <section className="rounded-[1.75rem] border border-white/20 dark:border-zinc-800 bg-white/75 dark:bg-zinc-950/70 backdrop-blur-xl shadow-lg shadow-black/5 px-5 py-5">
      <div className="flex items-center justify-between gap-3 mb-5">
        <div>
          <h2 className="font-display text-xl font-bold">{resolvedTitle}</h2>
          <p className="text-sm text-[rgb(var(--muted))] mt-1">
            {t("aiRankedFreight")}
          </p>
        </div>
        <span className="text-xs font-semibold px-3 py-1.5 rounded-full bg-brand-50 dark:bg-brand-900/20 text-brand-600 dark:text-brand-400">
          {t("nAvailable", { count: loads.length })}
        </span>
      </div>

      {loads.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-zinc-200 dark:border-zinc-800 px-5 py-10 text-center text-sm text-[rgb(var(--muted))]">
          {resolvedEmpty}
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {loads.map((load) => (
            <article
              key={load.id}
              className={`rounded-[1.5rem] border px-4 py-4 transition-all duration-200 ${
                selectedLoadId === load.id
                  ? "border-brand-500 bg-brand-50/60 dark:bg-brand-900/10 shadow-lg shadow-brand-500/10"
                  : "border-zinc-200/80 dark:border-zinc-800 bg-white/80 dark:bg-zinc-900/70"
              }`}
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-[rgb(var(--text))]">
                    {load.cargoTypeLabel}
                  </p>
                  <p className="text-xs text-[rgb(var(--muted))] mt-1">
                    Load #{load.id.slice(0, 8)}
                  </p>
                </div>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-900/25 text-emerald-700 dark:text-emerald-300">
                  {load.distanceKm.toFixed(1)} km away
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 mt-4 text-sm">
                <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900 px-3 py-3">
                  <div className="flex items-center gap-2 text-[rgb(var(--muted))] text-xs mb-1">
                    <Package className="w-4 h-4" />
                    {t("cargoWeight")}
                  </div>
                  <p className="font-semibold">{load.cargoWeightLabel}</p>
                </div>
                <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900 px-3 py-3">
                  <div className="flex items-center gap-2 text-[rgb(var(--muted))] text-xs mb-1">
                    <Truck className="w-4 h-4" />
                    {t("truckType")}
                  </div>
                  <p className="font-semibold">{load.truckTypeLabel}</p>
                </div>
                <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900 px-3 py-3 col-span-2">
                  <div className="flex items-center gap-2 text-[rgb(var(--muted))] text-xs mb-1">
                    <MapPin className="w-4 h-4" />
                    {t("pickup")}
                  </div>
                  <p className="font-semibold">
                    {load.pickup_city ||
                      `${load.pickup_lat.toFixed(3)}, ${load.pickup_lng.toFixed(3)}`}
                  </p>
                </div>
                <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900 px-3 py-3 col-span-2">
                  <div className="flex items-center gap-2 text-[rgb(var(--muted))] text-xs mb-1">
                    <Route className="w-4 h-4" />
                    {t("drop")}
                  </div>
                  <p className="font-semibold">
                    {load.drop_city ||
                      `${load.drop_lat.toFixed(3)}, ${load.drop_lng.toFixed(3)}`}
                  </p>
                </div>
                <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900 px-3 py-3">
                  <div className="flex items-center gap-2 text-[rgb(var(--muted))] text-xs mb-1">
                    <Gauge className="w-4 h-4" />
                    {t("efficiencyScore")}
                  </div>
                  <p className="font-semibold">
                    {Math.round(load.efficiencyScore)}/100
                  </p>
                </div>
                <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-900 px-3 py-3">
                  <div className="flex items-center gap-2 text-[rgb(var(--muted))] text-xs mb-1">
                    <ShieldCheck className="w-4 h-4" />
                    {t("safetyScore")}
                  </div>
                  <p className="font-semibold">
                    {Math.round(load.safetyScore)}/100
                  </p>
                </div>
                <div className="rounded-2xl bg-orange-50 dark:bg-orange-900/20 px-3 py-3">
                  <p className="text-xs text-orange-700 dark:text-orange-300">Traffic hotspots</p>
                  <p className="font-semibold text-orange-700 dark:text-orange-300">{load.liveTrafficIncidentCount ?? load.trafficHotspotCount}</p>
                </div>
                <div className="rounded-2xl bg-rose-50 dark:bg-rose-900/20 px-3 py-3">
                  <p className="text-xs text-rose-700 dark:text-rose-300">Accident zones</p>
                  <p className="font-semibold text-rose-700 dark:text-rose-300">{load.liveAccidentCount ?? load.accidentZoneCount}</p>
                </div>
              </div>

              {shipperInsights[load.shipper_id] ? (
                <div className="mt-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900 px-3 py-3 border border-zinc-200/60 dark:border-zinc-800">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs text-[rgb(var(--muted))]">
                        {t("shipperLabel")}
                      </p>
                      <p className="font-semibold text-sm">
                        {shipperInsights[load.shipper_id].companyName}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      {shipperInsights[load.shipper_id].badges.map((badge) => (
                        <span
                          key={`${load.id}-${badge}`}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-semibold bg-emerald-100 dark:bg-emerald-900/25 text-emerald-700 dark:text-emerald-300"
                        >
                          <BadgeCheck className="w-3.5 h-3.5" />
                          {badge}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3 text-xs text-[rgb(var(--muted))]">
                    <p className="inline-flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5" />
                      {shipperInsights[load.shipper_id].phone ||
                        t("phoneUnavailable")}
                    </p>
                    <p className="inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5" />
                      {shipperInsights[load.shipper_id].location ||
                        t("locationUnavailable")}
                    </p>
                  </div>
                </div>
              ) : null}

              <div className="mt-4 flex items-center justify-between gap-3">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[rgb(var(--muted))]">
                  Freight demand: {Math.round(load.demandLevel)}/100
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onViewDetails(load)}
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-sm font-semibold"
                  >
                    <Eye className="w-4 h-4" />
                    {t("viewDetails")}
                  </button>
                  <button
                    type="button"
                    onClick={() => onAcceptLoad(load)}
                    disabled={
                      accepting ||
                      (canAcceptLoad ? !canAcceptLoad(load) : hasActiveLoad)
                    }
                    className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <ArrowRight className="w-4 h-4" />
                    {canAcceptLoad
                      ? canAcceptLoad(load)
                        ? t("acceptLoad")
                        : t("busy")
                      : hasActiveLoad
                        ? t("busy")
                        : t("acceptLoad")}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

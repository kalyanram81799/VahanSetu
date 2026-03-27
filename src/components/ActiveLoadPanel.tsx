import React from "react";
import { CircleDot, Package, Phone, Route, Truck } from "lucide-react";
import { Load, UserProfile } from "../lib/supabase";
import { useTranslation } from "react-i18next";

interface Props {
  load: Load | null;
  shipperProfile: UserProfile | null;
  onAcceptLoad: () => void;
  onStartTrip: () => void;
  onCancelLoad: () => void;
  onMarkDelivered: () => void;
  processing: boolean;
}

const STATUSES = ["available", "assigned", "in_transit", "delivered"] as const;

export function ActiveLoadPanel({
  load,
  shipperProfile,
  onAcceptLoad,
  onStartTrip,
  onCancelLoad,
  onMarkDelivered,
  processing,
}: Props) {
  const { t } = useTranslation();

  if (!load) {
    return (
      <section className="rounded-[1.75rem] border border-white/20 dark:border-zinc-800 bg-white/75 dark:bg-zinc-950/70 backdrop-blur-xl shadow-lg shadow-black/5 px-5 py-10 text-center">
        <Truck className="w-10 h-10 mx-auto text-[rgb(var(--muted))]" />
        <h2 className="font-display text-xl font-bold mt-4">
          {t("noActiveLoad")}
        </h2>
        <p className="text-sm text-[rgb(var(--muted))] mt-2">
          {t("noActiveLoadDesc")}
        </p>
      </section>
    );
  }

  const currentStep = STATUSES.indexOf(load.status);

  return (
    <section className="rounded-[1.75rem] border border-white/20 dark:border-zinc-800 bg-white/75 dark:bg-zinc-950/70 backdrop-blur-xl shadow-lg shadow-black/5 px-5 py-5">
      <div className="flex items-start justify-between gap-4 mb-5">
        <div>
          <h2 className="font-display text-xl font-bold">
            {t("activeLoadPanel")}
          </h2>
          <p className="text-sm text-[rgb(var(--muted))] mt-1">
            {t("activeLoadPanelDesc")}
          </p>
        </div>
        <span className="text-xs font-semibold px-3 py-1.5 rounded-full bg-brand-50 dark:bg-brand-900/20 text-brand-600 dark:text-brand-400 capitalize">
          {load.status.replace("_", " ")}
        </span>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <div className="rounded-[1.5rem] bg-zinc-50 dark:bg-zinc-900 px-4 py-4 space-y-4">
          <div>
            <p className="text-xs text-[rgb(var(--muted))] mb-1">
              {t("pickupLocation")}
            </p>
            <p className="font-semibold">
              {load.pickup_city ||
                `${load.pickup_lat.toFixed(3)}, ${load.pickup_lng.toFixed(3)}`}
            </p>
          </div>
          <div>
            <p className="text-xs text-[rgb(var(--muted))] mb-1">
              {t("dropLocation")}
            </p>
            <p className="font-semibold">
              {load.drop_city ||
                `${load.drop_lat.toFixed(3)}, ${load.drop_lng.toFixed(3)}`}
            </p>
          </div>
          <div>
            <p className="text-xs text-[rgb(var(--muted))] mb-1">
              {t("cargoDetails")}
            </p>
            <p className="text-sm font-semibold inline-flex items-center gap-2">
              <Package className="w-4 h-4" />
              {load.cargo_type || t("generalFreight")}
            </p>
            <p className="text-xs text-[rgb(var(--muted))] mt-1">
              {load.cargo_weight
                ? `${load.cargo_weight} tons`
                : t("weightPending")}
            </p>
          </div>
        </div>

        <div className="rounded-[1.5rem] bg-zinc-50 dark:bg-zinc-900 px-4 py-4">
          <p className="text-xs text-[rgb(var(--muted))] mb-2">
            {t("customerInformation")}
          </p>
          <p className="font-semibold">
            {shipperProfile?.company_name ||
              shipperProfile?.full_name ||
              load.customer_name ||
              "Shipper"}
          </p>
          <p className="text-sm text-[rgb(var(--muted))] mt-2 inline-flex items-center gap-2">
            <Phone className="w-4 h-4" />
            {shipperProfile?.phone ||
              load.customer_phone ||
              t("phoneNotAvailable")}
          </p>
          {shipperProfile?.gst_number ? (
            <p className="text-sm text-[rgb(var(--muted))] mt-1">
              GSTIN: {shipperProfile.gst_number}
            </p>
          ) : null}

          <div className="mt-6">
            <p className="text-xs text-[rgb(var(--muted))] mb-3">
              {t("deliveryStatus")}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {STATUSES.map((status, index) => {
                const complete = index <= currentStep;
                return (
                  <React.Fragment key={status}>
                    <div className="inline-flex items-center gap-2">
                      <span
                        className={`w-8 h-8 rounded-full flex items-center justify-center ${complete ? "bg-brand-500 text-white" : "bg-zinc-200 dark:bg-zinc-800 text-[rgb(var(--muted))]"}`}
                      >
                        <CircleDot className="w-4 h-4" />
                      </span>
                      <span
                        className={`text-xs font-semibold uppercase tracking-[0.18em] ${complete ? "text-brand-600 dark:text-brand-400" : "text-[rgb(var(--muted))]"}`}
                      >
                        {status.replace("_", " ")}
                      </span>
                    </div>
                    {index < STATUSES.length - 1 ? (
                      <Route className="w-4 h-4 text-[rgb(var(--muted))]" />
                    ) : null}
                  </React.Fragment>
                );
              })}
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onAcceptLoad}
              disabled={processing || load.status !== "assigned"}
              className="px-4 py-3 rounded-2xl bg-brand-500 hover:bg-brand-600 text-white text-sm font-semibold disabled:opacity-50"
            >
              Accept Load
            </button>
            <button
              type="button"
              onClick={onStartTrip}
              disabled={
                processing ||
                (load.status !== "assigned" && load.status !== "available")
              }
              className="px-4 py-3 rounded-2xl bg-indigo-500 hover:bg-indigo-600 text-white text-sm font-semibold disabled:opacity-50"
            >
              Start Trip
            </button>
            <button
              type="button"
              onClick={onCancelLoad}
              disabled={processing}
              className="px-4 py-3 rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-sm font-semibold disabled:opacity-50"
            >
              {t("cancel")} Load
            </button>
            <button
              type="button"
              onClick={onMarkDelivered}
              disabled={processing || load.status !== "in_transit"}
              className="px-4 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-semibold disabled:opacity-50"
            >
              {t("markAsDelivered")}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

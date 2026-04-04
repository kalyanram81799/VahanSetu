import React from "react";
import { DriverCandidate } from "../lib/supabase";

interface Props {
  driver: DriverCandidate;
  disabled?: boolean;
  onRecruit: (driver: DriverCandidate) => void;
}

export function DriverRecruitmentCard({ driver, disabled, onRecruit }: Props) {
  const locationText =
    driver.preferred_locations ||
    (driver.current_lat != null && driver.current_lng != null
      ? `${Number(driver.current_lat).toFixed(3)}, ${Number(driver.current_lng).toFixed(3)}`
      : "Location unavailable");

  return (
    <div className="glass-card flex flex-col md:flex-row md:items-center md:justify-between gap-4">
      <div>
        <h3 className="font-display text-lg font-semibold">
          {driver.full_name}
        </h3>
        <p className="text-sm text-[rgb(var(--muted))] mt-1">
          Truck: {driver.truck_type || "N/A"}
        </p>
        <p className="text-sm text-[rgb(var(--muted))]">
          Rating: {driver.rating.toFixed(1)}/5
        </p>
        <p className="text-sm text-[rgb(var(--muted))]">
          Location: {locationText}
        </p>
        <p className="text-sm text-[rgb(var(--muted))]">
          Phone: {driver.phone || "N/A"}
        </p>
        {driver.license_number ? (
          <p className="text-sm text-[rgb(var(--muted))]">
            License: {driver.license_number}
          </p>
        ) : null}
        <p className="text-xs mt-2 inline-flex items-center px-2 py-1 rounded-full bg-zinc-100 dark:bg-zinc-800">
          {driver.availability_status}
        </p>
      </div>

      <button
        className="btn-primary whitespace-nowrap"
        disabled={disabled}
        onClick={() => onRecruit(driver)}
      >
        Recruit Driver
      </button>
    </div>
  );
}

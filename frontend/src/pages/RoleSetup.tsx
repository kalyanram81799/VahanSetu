import React, { useState } from "react";
import { supabase, UserProfile } from "../lib/supabase";
import { Spinner } from "../components/Spinner";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";

interface Props {
  profile: UserProfile;
  onComplete: () => void;
}

// Indian Driving Licence format: XX-00-YYYYYY (state-rto-sequence)
// e.g. MH-12-123456 or DL-01-987654
const DL_REGEX = /^[A-Z]{2}-\d{2}-[A-Z0-9]{6,7}$/;

function StepIndicator({
  steps,
  current,
}: {
  steps: string[];
  current: number;
}) {
  return (
    <div className="flex items-center gap-2 mb-8">
      {steps.map((label, idx) => (
        <React.Fragment key={label}>
          <div className="flex flex-col items-center gap-1">
            <div
              className={`w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold transition-all duration-300 ${
                idx < current
                  ? "bg-emerald-500 text-white"
                  : idx === current
                    ? "bg-brand-500 text-white shadow-md shadow-brand-500/40 ring-4 ring-brand-200 dark:ring-brand-900"
                    : "bg-zinc-200 dark:bg-zinc-700 text-zinc-400"
              }`}
            >
              {idx < current ? "✓" : idx + 1}
            </div>
            <span
              className={`text-xs font-medium hidden sm:block ${
                idx === current
                  ? "text-brand-600 dark:text-brand-400"
                  : "text-zinc-400"
              }`}
            >
              {label}
            </span>
          </div>
          {idx < steps.length - 1 && (
            <div
              className={`flex-1 h-1 rounded-full transition-all duration-500 mt-[-18px] ${
                idx < current
                  ? "bg-emerald-500"
                  : "bg-zinc-200 dark:bg-zinc-700"
              }`}
            />
          )}
        </React.Fragment>
      ))}
    </div>
  );
}

async function createAuditLog(
  action: string,
  targetUserId: string,
  targetUserName: string,
  details: string,
) {
  await supabase.from("audit_logs").insert({
    admin_id: "system",
    admin_name: "System",
    action,
    target_user_id: targetUserId,
    target_user_name: targetUserName,
    details,
  });
}

export function RoleSetup({ profile, onComplete }: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const isDriver = profile.role === "driver";
  const isAdmin = profile.role === "admin";
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  /* ── DRIVER STATE ── */
  const [driverStep, setDriverStep] = useState(0);
  // Step 0: Truck Details
  const [truckType, setTruckType] = useState("");
  const [truckCapacity, setTruckCapacity] = useState("");
  const [truckNumber, setTruckNumber] = useState("");
  // Step 1: License
  const [licenseNumber, setLicenseNumber] = useState("");
  const [licenseError, setLicenseError] = useState("");
  const [experienceYears, setExperienceYears] = useState("");
  // Step 2: Preferred Locations
  const [locationInput, setLocationInput] = useState("");
  const [preferredLocations, setPreferredLocations] = useState<string[]>([]);
  const [preferredRoutes, setPreferredRoutes] = useState("");

  /* ── SHIPPER STATE ── */
  const [shipperStep, setShipperStep] = useState(0);
  const [companyName, setCompanyName] = useState("");
  const [gstNumber, setGstNumber] = useState("");
  const [cargoTypes, setCargoTypes] = useState("");
  const [businessAddress, setBusinessAddress] = useState("");

  function handleBackToHome() {
    localStorage.removeItem("user");
    window.dispatchEvent(new Event("auth-change"));
    navigate("/", { replace: true });
  }

  // Admin — no setup needed
  if (isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-zinc-50 to-zinc-100 dark:from-zinc-950 dark:to-zinc-900 p-6">
        <div className="w-full max-w-lg animate-slide-up">
          <div className="glass-card p-8 text-center">
            <div className="text-5xl mb-4">🛠️</div>
            <h1 className="font-display text-3xl font-bold mb-2">
              {t("adminAccountReady")}
            </h1>
            <p className="text-[rgb(var(--muted))] mb-6">
              {t("adminAccountReadyDesc")}
            </p>
            <button onClick={onComplete} className="btn-primary w-full">
              {t("goToDashboard")} →
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ── DRIVER HELPERS ── */
  function validateDriverStep0() {
    if (!truckType) {
      setError(t("selectTruckType"));
      return false;
    }
    if (!truckCapacity) {
      setError(t("selectTruckCapacity"));
      return false;
    }
    if (!truckNumber.trim()) {
      setError(t("enterTruckRegistration"));
      return false;
    }
    setError("");
    return true;
  }

  function validateDriverStep1() {
    if (!licenseNumber.trim()) {
      setLicenseError(t("enterDrivingLicense"));
      return false;
    }
    if (!DL_REGEX.test(licenseNumber.trim())) {
      setLicenseError(t("invalidLicenseFormat"));
      return false;
    }
    if (!experienceYears) {
      setError(t("selectExperienceYears"));
      return false;
    }
    setLicenseError("");
    setError("");
    return true;
  }

  function addLocation() {
    const loc = locationInput.trim();
    if (!loc) return;
    if (preferredLocations.includes(loc)) {
      setError(t("locationAlreadyAdded"));
      return;
    }
    setPreferredLocations((prev) => [...prev, loc]);
    setLocationInput("");
    setError("");
  }

  async function submitDriverProfile() {
    setLoading(true);
    setError("");
    const updates = {
      truck_type: truckType,
      truck_capacity: truckCapacity,
      truck_number: truckNumber.trim().toUpperCase(),
      license_number: licenseNumber.trim().toUpperCase(),
      experience_years: experienceYears,
      preferred_routes: preferredRoutes,
      preferred_locations: JSON.stringify(preferredLocations),
      license_status: "pending",
      license_submitted: true,
      license_submitted_at: new Date().toISOString(),
      approval_status: "pending_review",
    };
    const { error: updateErr } = await supabase
      .from("users")
      .update(updates)
      .eq("id", profile.id);
    if (updateErr) {
      setError(updateErr.message);
      setLoading(false);
      return;
    }
    await createAuditLog(
      "license_submitted",
      profile.id,
      profile.full_name,
      `Driver ${profile.full_name} submitted licence ${licenseNumber.trim().toUpperCase()} for approval. Awaiting admin review.`,
    );
    const storedUser = localStorage.getItem("user");
    if (storedUser)
      localStorage.setItem(
        "user",
        JSON.stringify({ ...JSON.parse(storedUser), ...updates }),
      );
    setLoading(false);
    onComplete();
  }

  /* ── SHIPPER HELPERS ── */
  function validateShipperStep0() {
    if (!companyName.trim()) {
      setError(t("enterCompanyName"));
      return false;
    }
    setError("");
    return true;
  }

  function validateShipperStep1() {
    if (!cargoTypes) {
      setError(t("selectPrimaryCargoType"));
      return false;
    }
    if (!businessAddress.trim()) {
      setError(t("enterBusinessAddress"));
      return false;
    }
    setError("");
    return true;
  }

  async function submitShipperProfile() {
    setLoading(true);
    setError("");
    const updates = {
      company_name: companyName.trim(),
      gst_number: gstNumber.trim().toUpperCase(),
      cargo_types: cargoTypes,
      business_address: businessAddress.trim(),
      approval_status: "pending_review",
    };
    const { error: updateErr } = await supabase
      .from("users")
      .update(updates)
      .eq("id", profile.id);
    if (updateErr) {
      setError(updateErr.message);
      setLoading(false);
      return;
    }
    await createAuditLog(
      "shipper_registered",
      profile.id,
      profile.full_name,
      `Shipper ${profile.full_name} registered company "${companyName.trim()}" and is pending admin approval.`,
    );
    const storedUser = localStorage.getItem("user");
    if (storedUser)
      localStorage.setItem(
        "user",
        JSON.stringify({ ...JSON.parse(storedUser), ...updates }),
      );
    setLoading(false);
    onComplete();
  }

  /* ═══════════════════════════════════
     DRIVER RENDER
  ═══════════════════════════════════ */
  if (isDriver) {
    const driverSteps = [
      t("truckDetails"),
      t("drivingLicense"),
      t("preferredLocations"),
    ];
    return (
      <div className="min-h-screen bg-gradient-to-br from-zinc-50 to-zinc-100 dark:from-zinc-950 dark:to-zinc-900 p-4 sm:p-6">
        <nav className="max-w-2xl mx-auto flex items-center justify-between mb-6 py-3 px-4 bg-white/70 dark:bg-zinc-900/70 rounded-2xl backdrop-blur border border-zinc-200 dark:border-zinc-800">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <span className="text-xl">🚛</span>
            <span className="text-brand-600 dark:text-brand-400 font-display">
              {t("appName")}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleBackToHome}
              className="px-4 sm:px-6 py-2.5 sm:py-3 text-sm sm:text-lg font-semibold rounded-xl bg-brand-500 text-white shadow-lg shadow-brand-500/30 hover:bg-brand-600 transition-all"
            >
              ← {t("backToHome")}
            </button>
            <span className="text-xs text-[rgb(var(--muted))]">
              {t("driverProfileSetup")}
            </span>
          </div>
        </nav>
        <div className="w-full max-w-2xl mx-auto animate-slide-up">
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-brand-500 shadow-lg shadow-brand-500/40 mb-4">
              <span className="text-3xl">🚛</span>
            </div>
            <h1 className="font-display text-3xl font-bold mb-2">
              {t("driverProfileSetup")}
            </h1>
            <p className="text-[rgb(var(--muted))]">
              {t("driverProfileSetupDesc")}
            </p>
          </div>
          <StepIndicator steps={driverSteps} current={driverStep} />
          <div className="glass-card">
            {/* Step 0: Truck Details */}
            {driverStep === 0 && (
              <div className="space-y-6">
                <div>
                  <h2 className="font-display text-xl font-bold flex items-center gap-2 mb-1">
                    <span className="w-7 h-7 rounded-lg bg-brand-100 dark:bg-brand-900/30 flex items-center justify-center text-brand-600 text-sm">
                      1
                    </span>
                    {t("truckDetails")}
                  </h2>
                  <p className="text-sm text-[rgb(var(--muted))] mb-5">
                    {t("tellUsAboutVehicle")}
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-2">
                      {t("truckType")} <span className="text-red-400">*</span>
                    </label>
                    <select
                      value={truckType}
                      onChange={(e) => {
                        setTruckType(e.target.value);
                        setError("");
                      }}
                      className="input-field"
                    >
                      <option value="">{t("selectType")}</option>
                      {[
                        "Mini Truck",
                        "Light Commercial Vehicle",
                        "Medium Truck",
                        "Heavy Truck",
                        "Trailer",
                        "Container Truck",
                        "Tanker",
                        "Refrigerated Truck",
                        "Flatbed Truck",
                        "Tipper",
                      ].map((t) => (
                        <option key={t}>{t}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-2">
                      {t("capacityTonnes")}{" "}
                      <span className="text-red-400">*</span>
                    </label>
                    <select
                      value={truckCapacity}
                      onChange={(e) => {
                        setTruckCapacity(e.target.value);
                        setError("");
                      }}
                      className="input-field"
                    >
                      <option value="">{t("selectCapacity")}</option>
                      {[
                        "Less than 1 Tonne",
                        "1 - 3 Tonnes",
                        "3 - 5 Tonnes",
                        "5 - 10 Tonnes",
                        "10 - 15 Tonnes",
                        "15 - 20 Tonnes",
                        "20 - 30 Tonnes",
                        "30+ Tonnes",
                      ].map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-sm font-medium mb-2">
                      Truck Registration Number{" "}
                      <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="text"
                      value={truckNumber}
                      onChange={(e) => {
                        setTruckNumber(e.target.value.toUpperCase());
                        setError("");
                      }}
                      placeholder="MH 12 AB 1234"
                      className="input-field font-mono"
                    />
                  </div>
                </div>
                {error && (
                  <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 text-sm px-4 py-3 rounded-xl flex gap-2">
                    <span>⚠️</span>
                    {error}
                  </div>
                )}
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      if (validateDriverStep0()) setDriverStep(1);
                    }}
                    className="btn-primary px-8"
                  >
                    {t("nextDrivingLicense")} →
                  </button>
                </div>
              </div>
            )}

            {/* Step 1: Driving Licence */}
            {driverStep === 1 && (
              <div className="space-y-6">
                <div>
                  <h2 className="font-display text-xl font-bold flex items-center gap-2 mb-1">
                    <span className="w-7 h-7 rounded-lg bg-brand-100 dark:bg-brand-900/30 flex items-center justify-center text-brand-600 text-sm">
                      2
                    </span>
                    Driving Licence
                  </h2>
                  <p className="text-sm text-[rgb(var(--muted))] mb-5">
                    Your licence will be verified by our admin team before you
                    can accept loads
                  </p>
                </div>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium mb-2">
                      Driving Licence Number{" "}
                      <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="text"
                      value={licenseNumber}
                      onChange={(e) => {
                        setLicenseNumber(e.target.value.toUpperCase());
                        setLicenseError("");
                        setError("");
                      }}
                      placeholder="MH-12-123456"
                      className={`input-field font-mono tracking-wider ${licenseError ? "border-red-400" : ""}`}
                    />
                    {licenseError && (
                      <p className="text-xs text-red-500 mt-1">
                        ⚠️ {licenseError}
                      </p>
                    )}
                    {licenseNumber &&
                      !licenseError &&
                      DL_REGEX.test(licenseNumber) && (
                        <p className="text-xs text-emerald-500 mt-1">
                          ✓ Valid DL format
                        </p>
                      )}
                    <p className="text-xs text-[rgb(var(--muted))] mt-1">
                      Format:{" "}
                      <span className="font-mono font-semibold">
                        XX-00-YYYYYY
                      </span>{" "}
                      — e.g. MH-12-123456, DL-01-987654
                    </p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-2">
                      Years of Driving Experience{" "}
                      <span className="text-red-400">*</span>
                    </label>
                    <select
                      value={experienceYears}
                      onChange={(e) => {
                        setExperienceYears(e.target.value);
                        setError("");
                      }}
                      className="input-field"
                    >
                      <option value="">Select experience</option>
                      {[
                        "Less than 1 year",
                        "1 - 2 years",
                        "2 - 5 years",
                        "5 - 10 years",
                        "10 - 15 years",
                        "15+ years",
                      ].map((y) => (
                        <option key={y}>{y}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-2xl p-4 flex gap-3">
                  <span className="text-2xl">⏳</span>
                  <div>
                    <p className="text-sm font-semibold text-amber-700 dark:text-amber-300">
                      Admin Verification Required
                    </p>
                    <p className="text-xs text-amber-600/80 dark:text-amber-400/70 mt-0.5">
                      After submission, your licence will be reviewed by our
                      admin team within 24 hours. You will be notified once
                      approved.
                    </p>
                  </div>
                </div>
                {error && (
                  <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 text-sm px-4 py-3 rounded-xl flex gap-2">
                    <span>⚠️</span>
                    {error}
                  </div>
                )}
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setError("");
                      setDriverStep(0);
                    }}
                    className="btn-secondary px-6"
                  >
                    ← Back
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (validateDriverStep1()) setDriverStep(2);
                    }}
                    className="btn-primary flex-1"
                  >
                    Next: Preferred Locations →
                  </button>
                </div>
              </div>
            )}

            {/* Step 2: Preferred Locations */}
            {driverStep === 2 && (
              <div className="space-y-6">
                <div>
                  <h2 className="font-display text-xl font-bold flex items-center gap-2 mb-1">
                    <span className="w-7 h-7 rounded-lg bg-brand-100 dark:bg-brand-900/30 flex items-center justify-center text-brand-600 text-sm">
                      3
                    </span>
                    Preferred Locations
                  </h2>
                  <p className="text-sm text-[rgb(var(--muted))] mb-5">
                    Add cities or regions you prefer driving to — helps us
                    recommend better loads
                  </p>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2">
                    Add a Location
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={locationInput}
                      onChange={(e) => {
                        setLocationInput(e.target.value);
                        setError("");
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addLocation();
                        }
                      }}
                      placeholder="e.g. Ongole, Mumbai, Delhi"
                      className="input-field flex-1"
                    />
                    <button
                      type="button"
                      onClick={addLocation}
                      className="btn-primary px-4 text-lg font-bold shrink-0"
                      title="Add location"
                    >
                      +
                    </button>
                  </div>
                  <p className="text-xs text-[rgb(var(--muted))] mt-1">
                    Press{" "}
                    <kbd className="bg-zinc-100 dark:bg-zinc-800 px-1 rounded text-xs">
                      Enter
                    </kbd>{" "}
                    or click + to add multiple
                  </p>
                </div>
                {preferredLocations.length > 0 ? (
                  <div>
                    <p className="text-sm font-medium mb-2">
                      Selected Locations ({preferredLocations.length})
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {preferredLocations.map((loc) => (
                        <span
                          key={loc}
                          className="inline-flex items-center gap-1.5 bg-brand-100 dark:bg-brand-900/40 text-brand-700 dark:text-brand-300 text-sm font-medium px-3 py-1.5 rounded-full"
                        >
                          📍 {loc}
                          <button
                            type="button"
                            onClick={() =>
                              setPreferredLocations((prev) =>
                                prev.filter((l) => l !== loc),
                              )
                            }
                            className="ml-0.5 text-brand-500 hover:text-red-500 font-bold text-base leading-none"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="border-2 border-dashed border-zinc-200 dark:border-zinc-700 rounded-2xl p-6 text-center text-[rgb(var(--muted))] text-sm">
                    No locations added yet. You can skip and add them later from
                    your profile.
                  </div>
                )}
                <div>
                  <label className="block text-sm font-medium mb-2">
                    Preferred Route (optional)
                  </label>
                  <input
                    type="text"
                    value={preferredRoutes}
                    onChange={(e) => setPreferredRoutes(e.target.value)}
                    placeholder="e.g. Mumbai → Delhi via NH48"
                    className="input-field"
                  />
                </div>
                {error && (
                  <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 text-sm px-4 py-3 rounded-xl flex gap-2">
                    <span>⚠️</span>
                    {error}
                  </div>
                )}
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setError("");
                      setDriverStep(1);
                    }}
                    className="btn-secondary px-6"
                  >
                    ← Back
                  </button>
                  <button
                    type="button"
                    onClick={submitDriverProfile}
                    disabled={loading}
                    className="btn-primary flex-1 flex items-center justify-center gap-2"
                  >
                    {loading && <Spinner size="sm" />}
                    {loading ? "Submitting..." : "Submit for Approval →"}
                  </button>
                </div>
                <p className="text-center text-xs text-[rgb(var(--muted))]">
                  Your profile will be reviewed. Dashboard access will be
                  enabled after licence verification.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  /* ═══════════════════════════════════
     SHIPPER RENDER
  ═══════════════════════════════════ */
  const shipperSteps = [t("businessDetails"), t("cargoAndAddress")];
  return (
    <div className="min-h-screen bg-gradient-to-br from-zinc-50 to-zinc-100 dark:from-zinc-950 dark:to-zinc-900 p-4 sm:p-6">
      <nav className="max-w-2xl mx-auto flex items-center justify-between mb-6 py-3 px-4 bg-white/70 dark:bg-zinc-900/70 rounded-2xl backdrop-blur border border-zinc-200 dark:border-zinc-800">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <span className="text-xl">📦</span>
          <span className="text-brand-600 dark:text-brand-400 font-display">
            {t("appName")}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleBackToHome}
            className="px-4 sm:px-6 py-2.5 sm:py-3 text-sm sm:text-lg font-semibold rounded-xl bg-brand-500 text-white shadow-lg shadow-brand-500/30 hover:bg-brand-600 transition-all"
          >
            ← {t("backToHome")}
          </button>
          <span className="text-xs text-[rgb(var(--muted))]">
            {t("shipperProfileSetup")}
          </span>
        </div>
      </nav>
      <div className="w-full max-w-2xl mx-auto animate-slide-up">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-brand-500 shadow-lg shadow-brand-500/40 mb-4">
            <span className="text-3xl">📦</span>
          </div>
          <h1 className="font-display text-3xl font-bold mb-2">
            {t("shipperProfileSetup")}
          </h1>
          <p className="text-[rgb(var(--muted))]">
            {t("shipperProfileSetupDesc")}
          </p>
        </div>
        <StepIndicator steps={shipperSteps} current={shipperStep} />
        <div className="glass-card">
          {/* Shipper Step 0 */}
          {shipperStep === 0 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-xl font-bold flex items-center gap-2 mb-1">
                  <span className="w-7 h-7 rounded-lg bg-brand-100 dark:bg-brand-900/30 flex items-center justify-center text-brand-600 text-sm">
                    1
                  </span>
                  Business Details
                </h2>
                <p className="text-sm text-[rgb(var(--muted))] mb-5">
                  Tell us about your company
                </p>
              </div>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-2">
                    Company / Business Name{" "}
                    <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={companyName}
                    onChange={(e) => {
                      setCompanyName(e.target.value);
                      setError("");
                    }}
                    placeholder="Sharma Traders Pvt. Ltd."
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2">
                    GST Number (optional)
                  </label>
                  <input
                    type="text"
                    value={gstNumber}
                    onChange={(e) => setGstNumber(e.target.value.toUpperCase())}
                    placeholder="27AAPFU0939F1ZV"
                    className="input-field font-mono"
                  />
                </div>
              </div>
              {error && (
                <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 text-sm px-4 py-3 rounded-xl flex gap-2">
                  <span>⚠️</span>
                  {error}
                </div>
              )}
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    if (validateShipperStep0()) setShipperStep(1);
                  }}
                  className="btn-primary px-8"
                >
                  Next: Cargo & Address →
                </button>
              </div>
            </div>
          )}
          {/* Shipper Step 1 */}
          {shipperStep === 1 && (
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-xl font-bold flex items-center gap-2 mb-1">
                  <span className="w-7 h-7 rounded-lg bg-brand-100 dark:bg-brand-900/30 flex items-center justify-center text-brand-600 text-sm">
                    2
                  </span>
                  Cargo & Address
                </h2>
                <p className="text-sm text-[rgb(var(--muted))] mb-5">
                  Help drivers understand your shipment needs
                </p>
              </div>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-2">
                    Primary Cargo Type <span className="text-red-400">*</span>
                  </label>
                  <select
                    value={cargoTypes}
                    onChange={(e) => {
                      setCargoTypes(e.target.value);
                      setError("");
                    }}
                    className="input-field"
                  >
                    <option value="">Select cargo type</option>
                    {[
                      "General Goods",
                      "FMCG / Groceries",
                      "Agri / Farm Produce",
                      "Electronics",
                      "Furniture",
                      "Chemicals",
                      "Construction Material",
                      "Pharmaceuticals",
                      "Textiles / Garments",
                      "Automobile Parts",
                      "Liquids / Beverages",
                      "Refrigerated / Cold Chain",
                      "Hazardous Material",
                      "Other",
                    ].map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2">
                    Business Address <span className="text-red-400">*</span>
                  </label>
                  <textarea
                    value={businessAddress}
                    onChange={(e) => {
                      setBusinessAddress(e.target.value);
                      setError("");
                    }}
                    placeholder="123, MG Road, Mumbai, Maharashtra - 400001"
                    className="input-field resize-none"
                    rows={3}
                  />
                </div>
              </div>
              <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-2xl p-4 flex gap-3">
                <span className="text-2xl">⏳</span>
                <div>
                  <p className="text-sm font-semibold text-amber-700 dark:text-amber-300">
                    Admin Approval Required
                  </p>
                  <p className="text-xs text-amber-600/80 dark:text-amber-400/70 mt-0.5">
                    Your shipper account will be reviewed and activated within
                    24 hours.
                  </p>
                </div>
              </div>
              {error && (
                <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 text-sm px-4 py-3 rounded-xl flex gap-2">
                  <span>⚠️</span>
                  {error}
                </div>
              )}
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setError("");
                    setShipperStep(0);
                  }}
                  className="btn-secondary px-6"
                >
                  ← Back
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (validateShipperStep1()) submitShipperProfile();
                  }}
                  disabled={loading}
                  className="btn-primary flex-1 flex items-center justify-center gap-2"
                >
                  {loading && <Spinner size="sm" />}
                  {loading ? "Submitting..." : "Submit for Approval →"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

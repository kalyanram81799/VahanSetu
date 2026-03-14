import React, { useState } from "react";
import { supabase, UserProfile } from "../lib/supabase";
import { Spinner } from "../components/Spinner";

interface Props {
  profile: UserProfile;
  onComplete: () => void;
}

export function RoleSetup({ profile, onComplete }: Props) {
  const isDriver = profile.role === "driver";
  const isAdmin = profile.role === "admin";
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Admins do not need additional profile info
  if (isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-zinc-50 to-zinc-100 dark:from-zinc-950 dark:to-zinc-900 p-6">
        <div className="w-full max-w-lg animate-slide-up">
          <div className="glass-card p-8 text-center">
            <h1 className="font-display text-3xl font-bold mb-2">
              Admin Account
            </h1>
            <p className="text-[rgb(var(--muted))] mb-6">
              Your admin account is ready. Continue to the dashboard.
            </p>
            <button onClick={onComplete} className="btn-primary w-full">
              Continue →
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Driver fields
  const [truckType, setTruckType] = useState("");
  const [truckCapacity, setTruckCapacity] = useState("");
  const [truckNumber, setTruckNumber] = useState("");
  const [licenseNumber, setLicenseNumber] = useState("");
  const [experienceYears, setExperienceYears] = useState("");
  const [preferredRoutes, setPreferredRoutes] = useState("");

  // Shipper fields
  const [companyName, setCompanyName] = useState("");
  const [gstNumber, setGstNumber] = useState("");
  const [cargoTypes, setCargoTypes] = useState("");
  const [businessAddress, setBusinessAddress] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");

    const updates: Record<string, string> = isDriver
      ? {
          truck_type: truckType,
          truck_capacity: truckCapacity,
          truck_number: truckNumber,
          license_number: licenseNumber,
          experience_years: experienceYears,
          preferred_routes: preferredRoutes,
        }
      : {
          company_name: companyName,
          gst_number: gstNumber,
          cargo_types: cargoTypes,
          business_address: businessAddress,
        };

    const { error } = await supabase
      .from("users")
      .update(updates)
      .eq("id", profile.id);
    if (error) {
      setError(error.message);
      console.error(error);
    } else {
      // Update localStorage with the new data
      const storedUser = localStorage.getItem("user");
      if (storedUser) {
        const userData = JSON.parse(storedUser);
        const updatedUser = { ...userData, ...updates };
        localStorage.setItem("user", JSON.stringify(updatedUser));
      }
      onComplete();
    }
    setLoading(false);
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-zinc-50 to-zinc-100 dark:from-zinc-950 dark:to-zinc-900 p-6">
      <div className="w-full max-w-2xl animate-slide-up">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-brand-500 shadow-lg shadow-brand-500/40 mb-4">
            <span className="text-3xl">{isDriver ? "🚛" : "📦"}</span>
          </div>
          <h1 className="font-display text-3xl font-bold mb-2">
            {isDriver ? "Driver Profile Setup" : "Shipper Profile Setup"}
          </h1>
          <p className="text-[rgb(var(--muted))]">
            {isDriver
              ? "Tell us about your truck and experience to get matched with the right loads"
              : "Tell us about your business to start posting loads"}
          </p>
        </div>

        <div className="glass-card">
          <form onSubmit={handleSubmit} className="space-y-6">
            {isDriver ? (
              <>
                {/* Truck Details Section */}
                <div>
                  <h3 className="font-display font-bold text-lg mb-4 flex items-center gap-2">
                    <span className="w-7 h-7 rounded-lg bg-brand-100 dark:bg-brand-900/30 flex items-center justify-center text-brand-600 dark:text-brand-400 text-sm">
                      1
                    </span>
                    Truck Details
                  </h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium mb-2">
                        Truck Type <span className="text-red-400">*</span>
                      </label>
                      <select
                        value={truckType}
                        onChange={(e) => setTruckType(e.target.value)}
                        className="input-field"
                        required
                      >
                        <option value="">Select type</option>
                        <option>Mini Truck</option>
                        <option>Light Commercial Vehicle</option>
                        <option>Medium Truck</option>
                        <option>Heavy Truck</option>
                        <option>Trailer</option>
                        <option>Container Truck</option>
                        <option>Tanker</option>
                        <option>Refrigerated Truck</option>
                        <option>Flatbed Truck</option>
                        <option>Tipper</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-2">
                        Capacity (Tonnes){" "}
                        <span className="text-red-400">*</span>
                      </label>
                      <select
                        value={truckCapacity}
                        onChange={(e) => setTruckCapacity(e.target.value)}
                        className="input-field"
                        required
                      >
                        <option value="">Select capacity</option>
                        <option>Less than 1 Tonne</option>
                        <option>1 - 3 Tonnes</option>
                        <option>3 - 5 Tonnes</option>
                        <option>5 - 10 Tonnes</option>
                        <option>10 - 15 Tonnes</option>
                        <option>15 - 20 Tonnes</option>
                        <option>20 - 30 Tonnes</option>
                        <option>30+ Tonnes</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-2">
                        Truck Number <span className="text-red-400">*</span>
                      </label>
                      <input
                        type="text"
                        value={truckNumber}
                        onChange={(e) =>
                          setTruckNumber(e.target.value.toUpperCase())
                        }
                        placeholder="MH12AB1234"
                        className="input-field font-mono"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-2">
                        Driving License No.{" "}
                        <span className="text-red-400">*</span>
                      </label>
                      <input
                        type="text"
                        value={licenseNumber}
                        onChange={(e) =>
                          setLicenseNumber(e.target.value.toUpperCase())
                        }
                        placeholder="MH0120200012345"
                        className="input-field font-mono"
                        required
                      />
                    </div>
                  </div>
                </div>

                {/* Experience Section */}
                <div>
                  <h3 className="font-display font-bold text-lg mb-4 flex items-center gap-2">
                    <span className="w-7 h-7 rounded-lg bg-brand-100 dark:bg-brand-900/30 flex items-center justify-center text-brand-600 dark:text-brand-400 text-sm">
                      2
                    </span>
                    Experience & Routes
                  </h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium mb-2">
                        Years of Experience{" "}
                        <span className="text-red-400">*</span>
                      </label>
                      <select
                        value={experienceYears}
                        onChange={(e) => setExperienceYears(e.target.value)}
                        className="input-field"
                        required
                      >
                        <option value="">Select experience</option>
                        <option>Less than 1 year</option>
                        <option>1 - 2 years</option>
                        <option>2 - 5 years</option>
                        <option>5 - 10 years</option>
                        <option>10 - 15 years</option>
                        <option>15+ years</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-2">
                        Preferred Routes
                      </label>
                      <input
                        type="text"
                        value={preferredRoutes}
                        onChange={(e) => setPreferredRoutes(e.target.value)}
                        placeholder="e.g. Mumbai - Delhi"
                        className="input-field"
                      />
                    </div>
                  </div>
                </div>

                {/* Info banner */}
                <div className="bg-brand-50 dark:bg-brand-900/20 border border-brand-200 dark:border-brand-800 rounded-2xl p-4 flex gap-3">
                  <span className="text-2xl">ℹ️</span>
                  <div>
                    <p className="text-sm font-semibold text-brand-700 dark:text-brand-300">
                      Your details help shippers trust you
                    </p>
                    <p className="text-xs text-brand-600/70 dark:text-brand-400/70 mt-0.5">
                      License and truck details are verified before you can
                      accept loads.
                    </p>
                  </div>
                </div>
              </>
            ) : (
              <>
                {/* Shipper Details */}
                <div>
                  <h3 className="font-display font-bold text-lg mb-4 flex items-center gap-2">
                    <span className="w-7 h-7 rounded-lg bg-brand-100 dark:bg-brand-900/30 flex items-center justify-center text-brand-600 dark:text-brand-400 text-sm">
                      1
                    </span>
                    Business Details
                  </h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="col-span-2">
                      <label className="block text-sm font-medium mb-2">
                        Company / Business Name{" "}
                        <span className="text-red-400">*</span>
                      </label>
                      <input
                        type="text"
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        placeholder="Sharma Traders Pvt. Ltd."
                        className="input-field"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-2">
                        GST Number
                      </label>
                      <input
                        type="text"
                        value={gstNumber}
                        onChange={(e) =>
                          setGstNumber(e.target.value.toUpperCase())
                        }
                        placeholder="27AAPFU0939F1ZV"
                        className="input-field font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-2">
                        Primary Cargo Type{" "}
                        <span className="text-red-400">*</span>
                      </label>
                      <select
                        value={cargoTypes}
                        onChange={(e) => setCargoTypes(e.target.value)}
                        className="input-field"
                        required
                      >
                        <option value="">Select cargo type</option>
                        <option>General Goods</option>
                        <option>FMCG / Groceries</option>
                        <option>Agri / Farm Produce</option>
                        <option>Electronics</option>
                        <option>Furniture</option>
                        <option>Chemicals</option>
                        <option>Construction Material</option>
                        <option>Pharmaceuticals</option>
                        <option>Textiles / Garments</option>
                        <option>Automobile Parts</option>
                        <option>Liquids / Beverages</option>
                        <option>Refrigerated / Cold Chain</option>
                        <option>Hazardous Material</option>
                        <option>Other</option>
                      </select>
                    </div>
                    <div className="col-span-2">
                      <label className="block text-sm font-medium mb-2">
                        Business Address <span className="text-red-400">*</span>
                      </label>
                      <textarea
                        value={businessAddress}
                        onChange={(e) => setBusinessAddress(e.target.value)}
                        placeholder="123, MG Road, Mumbai, Maharashtra - 400001"
                        className="input-field resize-none"
                        rows={3}
                        required
                      />
                    </div>
                  </div>
                </div>

                {/* Info banner */}
                <div className="bg-brand-50 dark:bg-brand-900/20 border border-brand-200 dark:border-brand-800 rounded-2xl p-4 flex gap-3">
                  <span className="text-2xl">ℹ️</span>
                  <div>
                    <p className="text-sm font-semibold text-brand-700 dark:text-brand-300">
                      Your details help drivers trust your loads
                    </p>
                    <p className="text-xs text-brand-600/70 dark:text-brand-400/70 mt-0.5">
                      Business details are shown to drivers when they accept
                      your loads.
                    </p>
                  </div>
                </div>
              </>
            )}

            {error && (
              <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 text-sm px-4 py-3 rounded-xl">
                {error}
              </div>
            )}

            <div className="flex gap-3">
              <button
                type="button"
                onClick={onComplete}
                className="btn-secondary px-6"
              >
                Skip for now
              </button>
              <button
                type="submit"
                className="btn-primary flex-1 flex items-center justify-center gap-2"
                disabled={loading}
              >
                {loading ? <Spinner size="sm" /> : null}
                {loading
                  ? "Saving..."
                  : `Complete ${isDriver ? "Driver" : "Shipper"} Profile →`}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

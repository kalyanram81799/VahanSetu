import React, { useState, useEffect } from "react";
import { supabase, UserProfile } from "../lib/supabase";
import { Spinner } from "../components/Spinner";
import { ToastContainer } from "../components/ToastContainer";
import { useToast } from "../hooks/useToast";
import { useTranslation } from "react-i18next";

interface Props {
  profile: UserProfile;
  onUpdate: () => void; // parent should refresh cached profile
}

export function ProfilePage({ profile, onUpdate }: Props) {
  console.log("ProfilePage rendering, profile=", profile);
  const isDriver = profile.role === "driver";
  const { toasts, toast, removeToast } = useToast();
  const { t } = useTranslation();

  // core fields
  if (!profile) {
    return <div className="p-6">{t("loadingProfile")}</div>;
  }

  const [fullName, setFullName] = useState(profile.full_name || "");
  const [phone, setPhone] = useState(profile.phone || "");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);

  // driver-specific
  const [truckType, setTruckType] = useState(profile.truck_type || "");
  const [truckCapacity, setTruckCapacity] = useState(
    profile.truck_capacity || "",
  );
  const [truckNumber, setTruckNumber] = useState(profile.truck_number || "");
  const [licenseNumber, setLicenseNumber] = useState(
    profile.license_number || "",
  );
  const [experienceYears, setExperienceYears] = useState(
    profile.experience_years || "",
  );
  const [preferredRoutes, setPreferredRoutes] = useState(
    profile.preferred_routes || "",
  );

  // shipper-specific
  const [companyName, setCompanyName] = useState(profile.company_name || "");
  const [gstNumber, setGstNumber] = useState(profile.gst_number || "");
  const [cargoTypes, setCargoTypes] = useState(profile.cargo_types || "");
  const [businessAddress, setBusinessAddress] = useState(
    profile.business_address || "",
  );

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    // keep state in sync if profile prop changes
    setFullName(profile.full_name || "");
    setPhone(profile.phone || "");
    setTruckType(profile.truck_type || "");
    setTruckCapacity(profile.truck_capacity || "");
    setTruckNumber(profile.truck_number || "");
    setLicenseNumber(profile.license_number || "");
    setExperienceYears(profile.experience_years || "");
    setPreferredRoutes(profile.preferred_routes || "");
    setCompanyName(profile.company_name || "");
    setGstNumber(profile.gst_number || "");
    setCargoTypes(profile.cargo_types || "");
    setBusinessAddress(profile.business_address || "");
  }, [profile]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");

    const updates: Record<string, any> = {
      full_name: fullName,
      phone,
    };

    if (password) updates.password = password;

    if (isDriver) {
      updates.truck_type = truckType;
      updates.truck_capacity = truckCapacity;
      updates.truck_number = truckNumber;
      updates.license_number = licenseNumber;
      updates.experience_years = experienceYears;
      updates.preferred_routes = preferredRoutes;
    } else {
      updates.company_name = companyName;
      updates.gst_number = gstNumber;
      updates.cargo_types = cargoTypes;
      updates.business_address = businessAddress;
    }

    const { error: dbError } = await supabase
      .from("users")
      .update(updates)
      .eq("id", profile.id);
    if (dbError) {
      setError(dbError.message);
      toast("Failed to update profile: " + dbError.message, "error");
      console.error(dbError);
    } else {
      // update localStorage copy so useAuth picks it up
      const stored = localStorage.getItem("user");
      if (stored) {
        try {
          const storedObj = JSON.parse(stored);
          const merged = { ...storedObj, ...updates };
          localStorage.setItem("user", JSON.stringify(merged));
          // dispatch event so other hooks can react
          window.dispatchEvent(new CustomEvent("auth-change"));
        } catch (err) {
          console.error("error parsing stored user during profile update", err);
        }
      }
      toast("Profile updated successfully", "success");
      onUpdate();
    }

    setLoading(false);
  }

  return (
    <div className="p-6 overflow-y-auto">
      <div className="max-w-2xl mx-auto">
        <h2 className="font-display text-2xl font-bold mb-4">
          {t("profilePageTitle")}
        </h2>
        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <label className="block text-sm font-medium mb-2">
              {t("fullName")}
            </label>
            <input
              className="input-field"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">
              {t("phoneNumberLabel")}
            </label>
            <input
              className="input-field"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-2">
              {t("newPasswordLabel")}
            </label>
            <div className="relative">
              <input
                type={showPass ? "text" : "password"}
                className="input-field pr-12"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShowPass((s) => !s)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xl select-none"
              >
                {showPass ? "🙈" : "👁️"}
              </button>
            </div>
          </div>

          {isDriver ? (
            <>
              <h3 className="font-display font-bold text-lg mt-6">
                {t("truckAndLicense")}
              </h3>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-2">
                    {t("truckType")}
                  </label>
                  <input
                    className="input-field"
                    value={truckType}
                    onChange={(e) => setTruckType(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2">
                    {t("capacityTonnes")}
                  </label>
                  <input
                    className="input-field"
                    value={truckCapacity}
                    onChange={(e) => setTruckCapacity(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2">
                    {t("truckNumber")}
                  </label>
                  <input
                    className="input-field font-mono"
                    value={truckNumber}
                    onChange={(e) =>
                      setTruckNumber(e.target.value.toUpperCase())
                    }
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2">
                    {t("licenseNumberLabel")}
                  </label>
                  <input
                    className="input-field font-mono"
                    value={licenseNumber}
                    onChange={(e) =>
                      setLicenseNumber(e.target.value.toUpperCase())
                    }
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2">
                    {t("yearsOfExperience")}
                  </label>
                  <input
                    className="input-field"
                    value={experienceYears}
                    onChange={(e) => setExperienceYears(e.target.value)}
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-sm font-medium mb-2">
                    {t("preferredRoutes")}
                  </label>
                  <input
                    className="input-field"
                    value={preferredRoutes}
                    onChange={(e) => setPreferredRoutes(e.target.value)}
                  />
                </div>
              </div>
            </>
          ) : (
            <>
              <h3 className="font-display font-bold text-lg mt-6">
                {t("businessDetails")}
              </h3>
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2">
                  <label className="block text-sm font-medium mb-2">
                    {t("companyBusinessName")}
                  </label>
                  <input
                    className="input-field"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2">
                    {t("gstNumber")}
                  </label>
                  <input
                    className="input-field font-mono"
                    value={gstNumber}
                    onChange={(e) => setGstNumber(e.target.value.toUpperCase())}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-2">
                    {t("primaryCargoType")}
                  </label>
                  <input
                    className="input-field"
                    value={cargoTypes}
                    onChange={(e) => setCargoTypes(e.target.value)}
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-sm font-medium mb-2">
                    {t("businessAddressLabel")}
                  </label>
                  <textarea
                    className="input-field resize-none"
                    rows={3}
                    value={businessAddress}
                    onChange={(e) => setBusinessAddress(e.target.value)}
                  />
                </div>
              </div>
            </>
          )}

          {error && (
            <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 text-sm px-4 py-3 rounded-xl">
              {error}
            </div>
          )}

          <button
            type="submit"
            className="btn-primary flex items-center justify-center gap-2 w-full"
            disabled={loading}
          >
            {loading ? <Spinner size="sm" /> : null}
            {loading ? t("saving") : t("saveChanges")}
          </button>
        </form>
        <ToastContainer toasts={toasts} remove={removeToast} />
      </div>
    </div>
  );
}

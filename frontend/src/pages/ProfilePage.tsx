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

    let authEmailChanged = false;
    let previousAuthEmail: string | null = null;
    let profileSaved = false;

    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData.user) {
        throw new Error(authError?.message || "No authenticated user found.");
      }

      const normalizePhone = (value: string) => {
        const digits = value.replace(/\D/g, "");
        return digits.length === 12 && digits.startsWith("91")
          ? digits.slice(2)
          : digits;
      };
      const loginPhone = normalizePhone(phone);
      if (loginPhone.length !== 10) {
        throw new Error("Enter a valid 10-digit phone number.");
      }

      const currentLoginPhone = normalizePhone(profile.phone || "");
      const requestedAuthEmail = `${loginPhone}@phone-auth.invalid`;
      if (loginPhone !== currentLoginPhone) {
        previousAuthEmail = authData.user.email ?? null;
        if (!previousAuthEmail) {
          throw new Error("The authenticated account does not have an email.");
        }

        if (previousAuthEmail !== requestedAuthEmail) {
          if (previousAuthEmail !== `${currentLoginPhone}@phone-auth.invalid`) {
            throw new Error(
              "Your profile phone and authenticated login do not match. Contact support before changing the phone number.",
            );
          }

          const { data: updatedAuth, error: updateEmailError } =
            await supabase.auth.updateUser({ email: requestedAuthEmail });
          if (updateEmailError) throw updateEmailError;

          if (updatedAuth.user?.email !== requestedAuthEmail) {
            throw new Error(
              "Supabase requires email confirmation to change the login phone. The profile phone was not changed. Disable email-change confirmation for this synthetic email setup, then try again.",
            );
          }
          authEmailChanged = true;
        }
      }

      const updates: Record<string, string> = {
        full_name: fullName,
        phone: loginPhone,
      };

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

      const { data: updatedProfile, error: dbError } = await supabase.rpc(
        "update_own_user_profile",
        { p_profile: updates },
      );

      if (dbError) throw dbError;
      if (!updatedProfile) {
        throw new Error("The authenticated profile could not be updated.");
      }
      profileSaved = true;

      if (password) {
        const { error: updateAuthError } = await supabase.auth.updateUser({
          password,
        });
        if (updateAuthError) {
          throw updateAuthError;
        }
      }

      setPhone(loginPhone);
      setPassword("");
      toast("Profile updated successfully", "success");
      await onUpdate();
    } catch (err) {
      let message =
        err instanceof Error ? err.message : "Unable to update profile.";
      if (authEmailChanged && previousAuthEmail && !profileSaved) {
        const { data: rollbackAuth, error: rollbackError } =
          await supabase.auth.updateUser({ email: previousAuthEmail });
        if (rollbackError || rollbackAuth.user?.email !== previousAuthEmail) {
          const rollbackMessage =
            rollbackError?.message ||
            "The previous login email could not be restored immediately.";
          message = `${message} The Auth email may now differ from the saved profile phone: ${rollbackMessage}`;
          console.error("Auth email rollback failed:", rollbackError || message);
        }
      }
      if (profileSaved) {
        try {
          await onUpdate();
        } catch (refreshError) {
          console.error("Profile refresh failed after update:", refreshError);
        }
      }
      setError(message);
      toast("Failed to update profile: " + message, "error");
      console.error("Profile update error:", err);
    } finally {
      setLoading(false);
    }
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

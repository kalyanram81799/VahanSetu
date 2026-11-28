import React, { useState } from "react";
import { supabase } from "../lib/supabase";
import { Spinner } from "../components/Spinner";
import { DarkToggle } from "../components/DarkToggle";
import { useTheme } from "../hooks/useTheme";
import { useTranslation } from "react-i18next";
import { LanguageSelector } from "../components/LanguageSelector";

interface Props {
  onGoSignup: () => void;
}

export function Login({ onGoSignup }: Props) {
  const { t } = useTranslation();
  const [role, setRole] = useState<"driver" | "shipper" | "admin" | "">("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPass, setShowPass] = useState(false);
  const { dark, toggle } = useTheme();

  function normalizePhone(value: string) {
    const digits = value.replace(/\D/g, "");
    return digits.length === 12 && digits.startsWith("91")
      ? digits.slice(2)
      : digits;
  }

  function validatePhone(value: string) {
    return normalizePhone(value).length === 10;
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    if (!role) {
      setError(t("loginSelectRole"));
      return;
    }
    if (!phone.trim() || !password) return;
    const normalizedPhone = normalizePhone(phone);
    if (normalizedPhone.length !== 10) {
      setError(t("invalidPhone"));
      return;
    }

    setLoading(true);
    setError("");

    let hasAuthenticatedSession = false;
    const signOutAndSetError = async (message: string) => {
      try {
        const { error: signOutError } = await supabase.auth.signOut();
        if (signOutError) {
          console.error("Unable to sign out after login denial:", signOutError);
        }
      } catch (signOutError) {
        console.error("Unable to sign out after login denial:", signOutError);
      }
      setError(message);
    };

    try {
      const { data: authData, error: authError } =
        await supabase.auth.signInWithPassword({
          email: `${normalizedPhone}@phone-auth.invalid`,
          password,
        });

      if (authError || !authData.user) {
        setError(t("wrongPhoneOrPassword"));
        return;
      }
      hasAuthenticatedSession = true;

      const { data: userData, error: profileError } = await supabase
        .from("users")
        .select(
          "id, role, full_name, phone, approval_status, license_status, admin_message",
        )
        .eq("auth_user_id", authData.user.id)
        .maybeSingle();

      if (profileError) {
        console.error("Login profile query error:", profileError);
        await signOutAndSetError(t("somethingWentWrong"));
        return;
      }

      if (!userData) {
        await signOutAndSetError(t("somethingWentWrong"));
        return;
      }

      if (userData.role !== role) {
        await signOutAndSetError(t("wrongPhoneOrPassword"));
        return;
      }

      // Check account approval status
      const status = userData.approval_status;
      if (status === "pending_review") {
        await signOutAndSetError(t("accountPendingApprovalMessage"));
        return;
      }
      if (status === "rejected") {
        const msg = userData.admin_message
          ? ` ${t("reason")} ${userData.admin_message}`
          : "";
        await signOutAndSetError(
          `${t("accountRejectedMessage")}${msg} ${t("contactSupport")}`,
        );
        return;
      }
      if (status === "disabled") {
        const msg = userData.admin_message
          ? ` ${t("reason")} ${userData.admin_message}`
          : "";
        await signOutAndSetError(
          `${t("accountDisabledMessage")}${msg} ${t("contactSupport")}`,
        );
        return;
      }

      // Driver dashboard access is allowed only after license approval
      if (role === "driver" && userData.license_status !== "approved") {
        if (userData.license_status === "rejected") {
          const msg = userData.admin_message
            ? ` ${t("reason")} ${userData.admin_message}`
            : ` ${t("resubmitLicenseDetails")}`;
          await signOutAndSetError(`${t("licenseRejectedMessage")}${msg}`);
        } else {
          await signOutAndSetError(t("licensePendingDashboardBlocked"));
        }
        return;
      }
    } catch (err) {
      if (hasAuthenticatedSession) {
        await signOutAndSetError(t("somethingWentWrong"));
      } else {
        setError(t("somethingWentWrong"));
      }
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex bg-gradient-to-br from-zinc-50 to-zinc-100 dark:from-zinc-950 dark:to-zinc-900">
      {/* Left panel */}
      <div className="hidden lg:flex lg:w-1/2 relative bg-brand-600 dark:bg-brand-800 flex-col items-center justify-center p-12 overflow-hidden">
        <div className="absolute inset-0 opacity-20">
          <div className="absolute top-20 left-10 w-72 h-72 bg-white rounded-full blur-3xl" />
          <div className="absolute bottom-20 right-10 w-96 h-96 bg-brand-300 rounded-full blur-3xl" />
        </div>
        <div className="relative text-white text-center">
          <img
            src="/load_system_removed%20(1).png"
            alt="Vahana Setu logistics truck"
            className="mx-auto mb-6 w-full max-w-lg rounded-3xl object-cover shadow-2xl shadow-black/20"
          />
          <h1 className="font-display text-5xl font-bold mb-4">Vahana Setu</h1>
          <p className="text-brand-100 text-lg max-w-sm leading-relaxed">
            Eliminate empty return trips. Connect loads to drivers across India
            in real-time.
          </p>
          <div className="mt-12 grid grid-cols-3 gap-6">
            {[
              { icon: "🗺️", label: "Live Maps" },
              { icon: "⚡", label: "Realtime" },
              { icon: "💰", label: "Earn More" },
            ].map((f) => (
              <div key={f.label} className="text-center">
                <div className="text-3xl mb-2">{f.icon}</div>
                <p className="text-brand-200 text-sm font-medium">{f.label}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right form */}
      <div className="flex-1 flex flex-col items-center justify-center p-6">
        <div className="absolute top-2 left-6">
          <LanguageSelector compact />
        </div>
        <div className="absolute top-6 right-6">
          <DarkToggle dark={dark} toggle={toggle} />
        </div>

        <div className="w-full max-w-md">
          {/* Mobile logo */}
          <div className="lg:hidden text-center mb-8">
            <img
              src="/load_system_removed%20(1).png"
              alt="Vahana Setu logistics truck"
              className="mx-auto mb-3 h-20 w-full rounded-2xl object-cover shadow-lg"
            />
            <h1 className="font-display text-3xl font-bold">{t("appName")}</h1>
          </div>

          <div className="glass-card">
            <h2 className="font-display text-2xl font-bold mb-1">
              {t("welcomeBack")}
            </h2>
            <p className="text-sm text-[rgb(var(--muted))] mb-6">
              {t("signInToAccount")}
            </p>

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-2">
                  {t("iAm")}
                </label>
                <div className="grid grid-cols-3 gap-3">
                  {[
                    { id: "driver", label: t("driver"), emoji: "🚛" },
                    { id: "shipper", label: t("shipper"), emoji: "📦" },
                    { id: "admin", label: t("admin"), emoji: "🛠️" },
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setRole(item.id as "driver" | "shipper" | "admin");
                        setError("");
                      }}
                      className={`p-4 rounded-2xl border-2 text-left transition-all duration-200 ${
                        role === item.id
                          ? "border-brand-500 bg-brand-50 dark:bg-brand-900/20 shadow-md shadow-brand-500/10"
                          : "border-zinc-200 dark:border-zinc-700 hover:border-zinc-300 dark:hover:border-zinc-600"
                      }`}
                    >
                      <div className="text-2xl mb-1">{item.emoji}</div>
                      <div className="font-semibold text-sm">{item.label}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">
                  {t("phoneNumber")}
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    setError("");
                  }}
                  placeholder={t("phonePlaceholder")}
                  className="input-field"
                  required
                  disabled={loading}
                  autoComplete="tel"
                  maxLength={15}
                />
                {phone && !validatePhone(phone) && (
                  <p className="text-xs text-red-500 mt-1">
                    ⚠️ {t("enterExact10Digits")}
                  </p>
                )}
                {phone && validatePhone(phone) && (
                  <p className="text-xs text-emerald-500 mt-1">
                    ✓ {t("validPhoneNumber")}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">
                  {t("password")}
                </label>
                <div className="relative">
                  <input
                    type={showPass ? "text" : "password"}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setError("");
                    }}
                    placeholder="••••••••"
                    className="input-field pr-12"
                    required
                    disabled={loading}
                    autoComplete="current-password"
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

              {error && (
                <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 text-sm px-4 py-3 rounded-xl flex items-start gap-2">
                  <span className="mt-0.5">⚠️</span> {error}
                </div>
              )}

              <button
                type="submit"
                className="btn-primary w-full flex items-center justify-center gap-2"
                disabled={loading || !role || !phone.trim() || !password}
              >
                {loading ? <Spinner size="sm" /> : null}
                {loading ? t("signingIn") : `${t("signIn")} →`}
              </button>
            </form>

            <div className="mt-6 pt-6 border-t border-zinc-100 dark:border-zinc-800 text-center">
              <p className="text-sm text-[rgb(var(--muted))]">
                {t("dontHaveAccount")}
              </p>
              <button
                onClick={onGoSignup}
                className="mt-1 text-brand-500 hover:text-brand-600 font-semibold text-sm transition-colors"
              >
                {t("createAccount")} →
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

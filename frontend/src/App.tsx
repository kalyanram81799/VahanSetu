import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "./hooks/useAuth";
import { Login } from "./pages/Login";
import { Signup } from "./pages/Signup";
import { RoleSetup } from "./pages/RoleSetup";
import { DriverDashboard } from "./pages/DriverDashboard";
import { ShipperDashboard } from "./pages/ShipperDashboard";
import { AdminDashboard } from "./pages/AdminDashboard";
import { Spinner } from "./components/Spinner";

type AuthPage = "login" | "signup";

function App() {
  const { t } = useTranslation();
  const { user, profile, profileComplete, loading, logout, refetchProfile } =
    useAuth();
  const [authPage, setAuthPage] = useState<AuthPage>("login");
  const [signupRecoveryPending, setSignupRecoveryPending] = useState(false);

  if (authPage === "signup" && signupRecoveryPending) {
    return (
      <Signup
        onGoLogin={() => setAuthPage("login")}
        onProfileCreated={refetchProfile}
        onRecoveryStateChange={setSignupRecoveryPending}
      />
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[rgb(var(--bg))]">
        <div className="text-center">
          <div className="flex justify-center mb-4">
            <Spinner size="lg" />
          </div>
          <p className="text-sm text-[rgb(var(--muted))]">{t("loadingApp")}</p>
        </div>
      </div>
    );
  }

  // Not logged in
  if (!user) {
    if (authPage === "signup")
      return (
        <Signup
          onGoLogin={() => setAuthPage("login")}
          onProfileCreated={refetchProfile}
          onRecoveryStateChange={setSignupRecoveryPending}
        />
      );
    return <Login onGoSignup={() => setAuthPage("signup")} />;
  }

  // Logged in but profile still loading
  if (!profile) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[rgb(var(--bg))]">
        <div className="text-center">
          <div className="flex justify-center mb-4">
            <Spinner size="lg" />
          </div>
          <p className="text-sm text-[rgb(var(--muted))]">
            {t("loadingProfile")}
          </p>
        </div>
      </div>
    );
  }

  // Profile exists but extended details not filled yet
  if (!profileComplete) {
    return <RoleSetup profile={profile} onComplete={refetchProfile} />;
  }

  // Driver route guard: access only when license is approved
  if (profile.role === "driver" && profile.license_status !== "approved") {
    const isRejected = profile.license_status === "rejected";
    return (
      <div className="min-h-screen flex items-center justify-center bg-[rgb(var(--bg))] p-6">
        <div className="max-w-md w-full glass-card text-center space-y-4">
          <div className="text-5xl">{isRejected ? "❌" : "⏳"}</div>
          <h1 className="font-display text-2xl font-bold">
            {isRejected ? t("licenseRejected") : t("licensePending")}
          </h1>
          <p className="text-sm text-[rgb(var(--muted))]">
            {isRejected
              ? t("licenseRejectedDetails")
              : t("licensePendingDashboardBlocked")}
          </p>
          {profile.admin_message && (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700 p-3 text-sm text-amber-700 dark:text-amber-300">
              {t("adminNote")}: {profile.admin_message}
            </div>
          )}
          <button onClick={logout} className="btn-secondary w-full">
            {t("backToSignIn")}
          </button>
        </div>
      </div>
    );
  }

  // Pending or rejected — show blocking screen (non-admins only)
  if (
    profile.role !== "admin" &&
    (profile.approval_status === "pending_review" ||
      profile.approval_status === "rejected" ||
      profile.approval_status === "disabled")
  ) {
    const isPending = profile.approval_status === "pending_review";
    const isRejected = profile.approval_status === "rejected";
    return (
      <div className="min-h-screen flex items-center justify-center bg-[rgb(var(--bg))] p-6">
        <div className="max-w-md w-full glass-card text-center space-y-4">
          <div className="text-5xl">
            {isPending ? "⏳" : isRejected ? "❌" : "⏸"}
          </div>
          <h1 className="font-display text-2xl font-bold">
            {isPending
              ? t("awaitingAdminApproval")
              : isRejected
                ? t("accountRejected")
                : t("accountDisabled")}
          </h1>
          <p className="text-sm text-[rgb(var(--muted))]">
            {isPending
              ? t("profileUnderReview")
              : isRejected
                ? t("accountNotApproved")
                : t("accountTemporarilyDisabled")}
          </p>
          {profile.admin_message && (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700 p-3 text-sm text-amber-700 dark:text-amber-300">
              {t("adminNote")}: {profile.admin_message}
            </div>
          )}
          <button onClick={logout} className="btn-secondary w-full">
            {t("logout")}
          </button>
        </div>
      </div>
    );
  }

  // All good — show dashboard
  if (profile.role === "admin") {
    return <AdminDashboard profile={profile} onLogout={logout} />;
  }

  if (profile.role === "driver")
    return (
      <DriverDashboard
        profile={profile}
        onLogout={logout}
        onProfileUpdate={refetchProfile}
      />
    );

  return (
    <ShipperDashboard
      profile={profile}
      onLogout={logout}
      onProfileUpdate={refetchProfile}
    />
  );
}

export default App;

import React, { useState } from "react";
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
  const { user, profile, profileComplete, loading, logout, refetchProfile } =
    useAuth();
  const [authPage, setAuthPage] = useState<AuthPage>("login");

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[rgb(var(--bg))]">
        <div className="text-center">
          <div className="flex justify-center mb-4">
            <Spinner size="lg" />
          </div>
          <p className="text-sm text-[rgb(var(--muted))]">
            Loading Vahan Setu...
          </p>
        </div>
      </div>
    );
  }

  // Not logged in
  if (!user) {
    if (authPage === "signup")
      return <Signup onGoLogin={() => setAuthPage("login")} />;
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
            Loading your profile...
          </p>
        </div>
      </div>
    );
  }

  // Profile exists but extended details not filled yet
  if (!profileComplete) {
    return <RoleSetup profile={profile} onComplete={refetchProfile} />;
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

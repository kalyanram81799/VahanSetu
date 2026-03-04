import React, { useState } from "react";
import { supabase } from "../lib/supabase";
import { Spinner } from "../components/Spinner";
import { DarkToggle } from "../components/DarkToggle";
import { useTheme } from "../hooks/useTheme";

interface Props {
  onGoSignup: () => void;
}

export function Login({ onGoSignup }: Props) {
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPass, setShowPass] = useState(false);
  const { dark, toggle } = useTheme();

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    if (!phone.trim() || !password) return;
    setLoading(true);
    setError("");

    try {
      // Query user by phone and password
      const { data: userData, error } = await supabase
        .from("users")
        .select("*")
        .eq("phone", phone.trim())
        .eq("password", password)
        .maybeSingle();

      if (error) {
        console.error("Login query error:", error);
        setError("Something went wrong. Please try again.");
        setLoading(false);
        return;
      }

      if (!userData) {
        setError("Wrong phone number or password. Please check and try again.");
        setLoading(false);
        return;
      }

      // Store user session in localStorage
      localStorage.setItem("user", JSON.stringify(userData));

      // Dispatch custom event to trigger auth refresh
      window.dispatchEvent(new CustomEvent("auth-change"));

      console.log("Login successful for user:", userData.id);
      // useAuth will detect the localStorage change and update
    } catch (err) {
      setError("Something went wrong. Please try again.");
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
          <div className="text-7xl mb-6">🚛</div>
          <h1 className="font-display text-5xl font-bold mb-4">
            Vahana Mithra
          </h1>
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
        <div className="absolute top-6 right-6">
          <DarkToggle dark={dark} toggle={toggle} />
        </div>

        <div className="w-full max-w-md">
          {/* Mobile logo */}
          <div className="lg:hidden text-center mb-8">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-brand-500 shadow-lg mb-3">
              <span className="text-2xl">🚛</span>
            </div>
            <h1 className="font-display text-3xl font-bold">ReturnRoute</h1>
          </div>

          <div className="glass-card">
            <h2 className="font-display text-2xl font-bold mb-1">
              Welcome back
            </h2>
            <p className="text-sm text-[rgb(var(--muted))] mb-6">
              Sign in to your account
            </p>

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-2">
                  Phone Number
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    setError("");
                  }}
                  placeholder="+91 98765 43210"
                  className="input-field"
                  required
                  disabled={loading}
                  autoComplete="tel"
                />
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">
                  Password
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
                disabled={loading || !phone.trim() || !password}
              >
                {loading ? <Spinner size="sm" /> : null}
                {loading ? "Signing in..." : "Sign In →"}
              </button>
            </form>

            <div className="mt-6 pt-6 border-t border-zinc-100 dark:border-zinc-800 text-center">
              <p className="text-sm text-[rgb(var(--muted))]">
                Don't have an account?
              </p>
              <button
                onClick={onGoSignup}
                className="mt-1 text-brand-500 hover:text-brand-600 font-semibold text-sm transition-colors"
              >
                Create Account →
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

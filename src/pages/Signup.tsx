import React, { useState } from "react";
import { supabase } from "../lib/supabase";
import { Spinner } from "../components/Spinner";
import { DarkToggle } from "../components/DarkToggle";
import { useTheme } from "../hooks/useTheme";

type Role = "driver" | "shipper" | "admin";

interface Props {
  onGoLogin: () => void;
}

export function Signup({ onGoLogin }: Props) {
  const [step, setStep] = useState<1 | 2>(1);
  const [role, setRole] = useState<Role | null>(null);
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [adminCode, setAdminCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const { dark, toggle } = useTheme();

  function handleStep1(e: React.FormEvent) {
    e.preventDefault();
    if (!role) {
      setError("Please select a role.");
      return;
    }
    if (!fullName.trim()) {
      setError("Please enter your full name.");
      return;
    }
    if (!phone.trim()) {
      setError("Please enter your phone number.");
      return;
    }
    setError("");
    setStep(2);
  }

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    if (role === "admin") {
      const adminSecret = import.meta.env.VITE_ADMIN_SECRET || "";
      if (!adminCode || adminCode !== adminSecret) {
        setError("Invalid admin access code.");
        return;
      }
    }

    setLoading(true);
    setError("");

    try {
      // Generate a unique ID for the user
      const userId = crypto.randomUUID();

      // Check if phone number already exists
      const { data: existingUser } = await supabase
        .from("users")
        .select("id")
        .eq("phone", phone.trim())
        .maybeSingle();

      if (existingUser) {
        setError(
          "This phone number is already registered. Please sign in instead.",
        );
        setLoading(false);
        return;
      }

      // Insert user data directly
      const { error: insertError } = await supabase.from("users").insert({
        id: userId,
        role,
        full_name: fullName.trim(),
        phone: phone.trim(),
        // Store password in plain text (not recommended for production)
        password: password, // Note: This is insecure, but as requested
        created_at: new Date().toISOString(),
      });

      if (insertError) {
        console.error("Insert error:", insertError);
        setError("Failed to create account. Please try again.");
        setLoading(false);
        return;
      }

      // Store user session in localStorage
      const userData = {
        id: userId,
        role,
        full_name: fullName.trim(),
        phone: phone.trim(),
        created_at: new Date().toISOString(),
      };

      localStorage.setItem("user", JSON.stringify(userData));

      // Dispatch custom event to trigger auth refresh
      window.dispatchEvent(new CustomEvent("auth-change"));

      // Success - redirect will happen via useAuth
      console.log("Account created successfully");
    } catch (err) {
      console.error("Unexpected signup error:", err);
      setError("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex bg-gradient-to-br from-zinc-50 to-zinc-100 dark:from-zinc-950 dark:to-zinc-900">
      {/* Left decorative panel */}
      <div className="hidden lg:flex lg:w-1/2 relative bg-brand-600 dark:bg-brand-800 flex-col items-center justify-center p-12 overflow-hidden">
        <div className="absolute inset-0 opacity-20">
          <div className="absolute top-20 left-10 w-72 h-72 bg-white rounded-full blur-3xl" />
          <div className="absolute bottom-20 right-10 w-96 h-96 bg-brand-300 rounded-full blur-3xl" />
        </div>
        <div className="relative text-white text-center">
          <div className="text-7xl mb-6">🚛</div>
          <h1 className="font-display text-5xl font-bold mb-4">
            Join Vahan Setu
          </h1>
          <p className="text-brand-100 text-lg max-w-sm leading-relaxed">
            Whether you're a driver looking for loads or a shipper moving cargo
            — we connect you instantly.
          </p>
          <div className="mt-12 space-y-4">
            {[
              {
                icon: "🚛",
                title: "Drivers",
                desc: "Find loads for your return trips",
              },
              {
                icon: "📦",
                title: "Shippers",
                desc: "Post loads, get matched fast",
              },
            ].map((f) => (
              <div
                key={f.title}
                className="flex items-center gap-4 text-left bg-white/10 rounded-2xl p-4"
              >
                <span className="text-3xl">{f.icon}</span>
                <div>
                  <p className="font-bold">{f.title}</p>
                  <p className="text-brand-200 text-sm">{f.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right form */}
      <div className="flex-1 flex flex-col items-center justify-center p-6 overflow-y-auto">
        <div className="absolute top-6 right-6">
          <DarkToggle dark={dark} toggle={toggle} />
        </div>
        <div className="w-full max-w-md py-8">
          {/* Mobile logo */}
          <div className="lg:hidden text-center mb-6">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-brand-500 shadow-lg mb-2">
              <span className="text-xl">🚛</span>
            </div>
            <h1 className="font-display text-2xl font-bold">Vahan Setu</h1>
          </div>

          {/* Step indicator */}
          <div className="flex items-center gap-3 mb-6">
            {[1, 2].map((s) => (
              <React.Fragment key={s}>
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold transition-all duration-300 ${
                    step >= s
                      ? "bg-brand-500 text-white shadow-md shadow-brand-500/40"
                      : "bg-zinc-200 dark:bg-zinc-700 text-[rgb(var(--muted))]"
                  }`}
                >
                  {s}
                </div>
                {s < 2 && (
                  <div
                    className={`flex-1 h-1 rounded-full transition-all duration-500 ${step > s ? "bg-brand-500" : "bg-zinc-200 dark:bg-zinc-700"}`}
                  />
                )}
              </React.Fragment>
            ))}
            <span className="text-sm text-[rgb(var(--muted))] ml-1">
              Step {step} of 2
            </span>
          </div>

          <div className="glass-card">
            {/* STEP 1 */}
            {step === 1 && (
              <>
                <h2 className="font-display text-2xl font-bold mb-1">
                  Create account
                </h2>
                <p className="text-sm text-[rgb(var(--muted))] mb-6">
                  Tell us who you are to get started
                </p>
                <form onSubmit={handleStep1} className="space-y-5">
                  <div>
                    <label className="block text-sm font-medium mb-3">
                      I am a... <span className="text-red-400">*</span>
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      {[
                        {
                          id: "driver" as Role,
                          icon: "🚛",
                          title: "Driver",
                          desc: "Find loads for return trips",
                        },
                        {
                          id: "shipper" as Role,
                          icon: "📦",
                          title: "Shipper",
                          desc: "Post loads, track delivery",
                        },
                        {
                          id: "admin" as Role,
                          icon: "🛠️",
                          title: "Admin",
                          desc: "Manage users and ratings",
                        },
                      ].map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => {
                            setRole(r.id);
                            setError("");
                          }}
                          className={`p-4 rounded-2xl border-2 text-left transition-all duration-200 ${
                            role === r.id
                              ? "border-brand-500 bg-brand-50 dark:bg-brand-900/20 shadow-md shadow-brand-500/10"
                              : "border-zinc-200 dark:border-zinc-700 hover:border-zinc-300 dark:hover:border-zinc-600"
                          }`}
                        >
                          <div className="text-2xl mb-1">{r.icon}</div>
                          <div className="font-semibold text-sm">{r.title}</div>
                          <div className="text-xs text-[rgb(var(--muted))] mt-0.5">
                            {r.desc}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-2">
                      Full Name <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Rajesh Kumar"
                      className="input-field"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium mb-2">
                      Phone Number <span className="text-red-400">*</span>
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="input-field"
                    />
                  </div>

                  {error && (
                    <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 text-sm px-4 py-3 rounded-xl flex items-start gap-2">
                      <span className="mt-0.5">⚠️</span> {error}
                    </div>
                  )}

                  <button type="submit" className="btn-primary w-full">
                    Continue →
                  </button>
                </form>
              </>
            )}

            {/* STEP 2 */}
            {step === 2 && (
              <>
                <div className="flex items-center gap-3 mb-1">
                  <span className="text-2xl">
                    {role === "driver"
                      ? "🚛"
                      : role === "shipper"
                        ? "📦"
                        : "🛠️"}
                  </span>
                  <h2 className="font-display text-2xl font-bold">
                    {role === "driver"
                      ? "Driver Account"
                      : role === "shipper"
                        ? "Shipper Account"
                        : "Admin Account"}
                  </h2>
                </div>
                <p className="text-sm text-[rgb(var(--muted))] mb-6">
                  {role === "admin"
                    ? "Admin accounts are used to manage users and ratings"
                    : "Set your password"}
                </p>

                {/* Summary of step 1 */}
                <div className="bg-zinc-50 dark:bg-zinc-800/50 rounded-2xl p-4 mb-5 flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold">{fullName}</p>
                    <p className="text-xs text-[rgb(var(--muted))]">{phone}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setStep(1);
                      setError("");
                    }}
                    className="text-xs text-brand-500 font-medium hover:text-brand-600"
                  >
                    Edit
                  </button>
                </div>

                <form onSubmit={handleSignup} className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium mb-2">
                      Password <span className="text-red-400">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type={showPass ? "text" : "password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Minimum 6 characters"
                        className="input-field pr-12"
                        disabled={loading}
                        autoComplete="new-password"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPass((s) => !s)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-xl select-none"
                      >
                        {showPass ? "🙈" : "👁️"}
                      </button>
                    </div>
                    {password && password.length < 6 && (
                      <p className="text-xs text-amber-500 mt-1">
                        ⚠️ At least 6 characters required
                      </p>
                    )}
                    {password && password.length >= 6 && (
                      <p className="text-xs text-emerald-500 mt-1">
                        ✓ Password looks good
                      </p>
                    )}
                  </div>

                  {role === "admin" && (
                    <div>
                      <label className="block text-sm font-medium mb-2">
                        Admin access code{" "}
                        <span className="text-red-400">*</span>
                      </label>
                      <input
                        type="text"
                        value={adminCode}
                        onChange={(e) => setAdminCode(e.target.value)}
                        placeholder="Enter secret code"
                        className="input-field"
                        disabled={loading}
                      />
                      <p className="text-xs text-[rgb(var(--muted))] mt-1">
                        This code is set in the app environment and is required
                        to create an admin account.
                      </p>
                    </div>
                  )}

                  {error && (
                    <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 text-sm px-4 py-3 rounded-xl flex items-start gap-2">
                      <span className="mt-0.5">⚠️</span>
                      <div>
                        {error}
                        {error.includes("already registered") && (
                          <button
                            type="button"
                            onClick={onGoLogin}
                            className="block mt-1 text-brand-500 font-semibold hover:underline"
                          >
                            Go to Sign In →
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="flex gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setStep(1);
                        setError("");
                      }}
                      className="btn-secondary flex-1"
                      disabled={loading}
                    >
                      ← Back
                    </button>
                    <button
                      type="submit"
                      className="btn-primary flex-1 flex items-center justify-center gap-2"
                      disabled={loading || password.length < 6}
                    >
                      {loading ? <Spinner size="sm" /> : null}
                      {loading ? "Creating..." : "Create Account"}
                    </button>
                  </div>
                </form>
              </>
            )}

            <div className="mt-6 pt-6 border-t border-zinc-100 dark:border-zinc-800 text-center">
              <p className="text-sm text-[rgb(var(--muted))]">
                Already have an account?
              </p>
              <button
                onClick={onGoLogin}
                className="mt-1 text-brand-500 hover:text-brand-600 font-semibold text-sm transition-colors"
              >
                Sign In →
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

import React, { useEffect, useState } from "react";
import { supabase, Rating, UserProfile } from "../lib/supabase";
import { Sidebar } from "../components/Sidebar";
import { DarkToggle } from "../components/DarkToggle";
import { useTheme } from "../hooks/useTheme";
import { useToast } from "../hooks/useToast";
import { ToastContainer } from "../components/ToastContainer";

const TABS = [
  { id: "users", label: "Users", icon: "👥" },
  { id: "settings", label: "Settings", icon: "⚙️" },
];

export function AdminDashboard({
  profile,
  onLogout,
}: {
  profile: UserProfile;
  onLogout: () => void;
}) {
  const { dark, toggle } = useTheme();
  const { toasts, toast, removeToast } = useToast();
  const [tab, setTab] = useState("users");
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [ratingSummary, setRatingSummary] = useState<
    Record<string, { avg: number; count: number }>
  >({});
  const [filterRole, setFilterRole] = useState<"all" | "driver" | "shipper">(
    "all",
  );
  const [search, setSearch] = useState("");

  useEffect(() => {
    fetchUsers();
  }, []);

  async function fetchUsers() {
    setLoading(true);
    const { data, error } = await supabase
      .from("users")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      toast("Failed to load users: " + error.message, "error");
      setLoading(false);
      return;
    }

    setUsers(data || []);
    fetchRatingSummary();
    setLoading(false);
  }

  async function fetchRatingSummary() {
    const { data, error } = await supabase
      .from("ratings")
      .select("driver_id, rating");

    if (error) {
      console.warn("Failed to load ratings summary", error);
      return;
    }

    const summary: Record<string, { avg: number; count: number }> = {};
    (data || []).forEach((r: any) => {
      const prev = summary[r.driver_id] || { avg: 0, count: 0 };
      summary[r.driver_id] = {
        count: prev.count + 1,
        avg: prev.avg + r.rating,
      };
    });

    Object.keys(summary).forEach((driverId) => {
      const entry = summary[driverId];
      summary[driverId] = {
        count: entry.count,
        avg: Math.round((entry.avg / entry.count) * 10) / 10,
      };
    });

    setRatingSummary(summary);
  }

  async function deleteUser(userId: string) {
    if (!window.confirm("Delete this user? This cannot be undone.")) return;
    setDeleting(userId);
    const { error } = await supabase.from("users").delete().eq("id", userId);
    if (error) {
      toast("Failed to delete user: " + error.message, "error");
    } else {
      toast("User deleted", "success");
      setUsers((prev) => prev.filter((u) => u.id !== userId));
    }
    setDeleting(null);
  }

  const filteredUsers = users
    .filter((u) => (filterRole === "all" ? true : u.role === filterRole))
    .filter((u) => {
      if (!search.trim()) return true;
      const q = search.trim().toLowerCase();
      return (
        u.full_name.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q)
      );
    });

  return (
    <div className="flex h-screen overflow-hidden bg-[rgb(var(--bg))]">
      <Sidebar
        profile={profile}
        activeTab={tab}
        tabs={TABS}
        onTabChange={setTab}
        onLogout={onLogout}
        darkToggle={<DarkToggle dark={dark} toggle={toggle} />}
      />

      <main className="flex-1 overflow-hidden flex flex-col">
        <header className="h-16 flex items-center px-6 border-b border-zinc-100 dark:border-zinc-800 bg-[rgb(var(--surface))]/80 backdrop-blur-xl">
          <h1 className="font-display text-xl font-bold">Admin Dashboard</h1>
          <div className="ml-4 text-sm text-[rgb(var(--muted))]">
            Manage drivers, shippers and ratings
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-6">
          {tab === "users" && (
            <div className="max-w-4xl mx-auto">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-4">
                <div className="flex items-center gap-2">
                  <button
                    className={`px-3 py-1 rounded-full text-sm font-semibold ${
                      filterRole === "all"
                        ? "bg-brand-500 text-white"
                        : "bg-zinc-100 dark:bg-zinc-900/50"
                    }`}
                    onClick={() => setFilterRole("all")}
                  >
                    All
                  </button>
                  <button
                    className={`px-3 py-1 rounded-full text-sm font-semibold ${
                      filterRole === "driver"
                        ? "bg-brand-500 text-white"
                        : "bg-zinc-100 dark:bg-zinc-900/50"
                    }`}
                    onClick={() => setFilterRole("driver")}
                  >
                    Drivers
                  </button>
                  <button
                    className={`px-3 py-1 rounded-full text-sm font-semibold ${
                      filterRole === "shipper"
                        ? "bg-brand-500 text-white"
                        : "bg-zinc-100 dark:bg-zinc-900/50"
                    }`}
                    onClick={() => setFilterRole("shipper")}
                  >
                    Shippers
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search name, phone, role..."
                    className="input-field"
                  />
                  <button
                    onClick={fetchUsers}
                    className="btn-secondary text-sm"
                    disabled={loading}
                  >
                    Refresh
                  </button>
                </div>
              </div>

              <div className="grid gap-4">
                {loading ? (
                  <div className="text-center py-20">
                    <div className="text-sm text-[rgb(var(--muted))]">
                      Loading users…
                    </div>
                  </div>
                ) : filteredUsers.length === 0 ? (
                  <div className="text-center py-20">
                    <div className="text-sm text-[rgb(var(--muted))]">
                      No users found
                    </div>
                  </div>
                ) : (
                  filteredUsers.map((user) => {
                    const rating = ratingSummary[user.id];
                    return (
                      <div
                        key={user.id}
                        className="glass-card flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
                      >
                        <div>
                          <p className="font-semibold">{user.full_name}</p>
                          <p className="text-xs text-[rgb(var(--muted))]">
                            {user.phone}
                          </p>
                          <p className="text-xs mt-1">
                            <span className="font-semibold">Role:</span>{" "}
                            {user.role}
                          </p>
                          {rating && (
                            <p className="text-xs text-[rgb(var(--muted))] mt-1">
                              Rating: {rating.avg.toFixed(1)} ({rating.count})
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          {user.role !== "admin" && (
                            <button
                              onClick={() => deleteUser(user.id)}
                              disabled={deleting === user.id}
                              className="btn-secondary text-sm"
                            >
                              {deleting === user.id ? "Deleting…" : "Delete"}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {tab === "settings" && (
            <div className="max-w-4xl mx-auto">
              <div className="glass-card p-6">
                <h2 className="font-display text-2xl font-bold mb-3">
                  Settings
                </h2>
                <p className="text-sm text-[rgb(var(--muted))]">
                  Admin settings are handled in the database.
                </p>
                <p className="text-sm text-[rgb(var(--muted))] mt-4">
                  To create a new admin account, sign up with the admin access
                  code set in your environment variables.
                </p>
              </div>
            </div>
          )}
        </div>
      </main>

      <ToastContainer toasts={toasts} remove={removeToast} />
    </div>
  );
}

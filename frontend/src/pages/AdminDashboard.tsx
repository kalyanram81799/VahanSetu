import React, { useEffect, useState, useMemo } from "react";
import {
  supabase,
  UserProfile,
  AuditLog,
  ProfileRatingSummary,
} from "../lib/supabase";
import { Sidebar } from "../components/Sidebar";
import { DarkToggle } from "../components/DarkToggle";
import { useTheme } from "../hooks/useTheme";
import { useToast } from "../hooks/useToast";
import { ToastContainer } from "../components/ToastContainer";
import { useTranslation } from "react-i18next";

type ApprovalStatus = "active" | "pending_review" | "disabled" | "rejected";

function StatusBadge({ status }: { status?: string }) {
  const { t } = useTranslation();
  const map: Record<string, { labelKey: string; cls: string }> = {
    active: {
      labelKey: "statusActive",
      cls: "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300",
    },
    pending_review: {
      labelKey: "statusPending",
      cls: "bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300",
    },
    rejected: {
      labelKey: "statusRejected",
      cls: "bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-300",
    },
    disabled: {
      labelKey: "statusDisabled",
      cls: "bg-zinc-200 dark:bg-zinc-700 text-zinc-600 dark:text-zinc-300",
    },
  };
  const s = status || "active";
  const { labelKey, cls } = map[s] || map.active;
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${cls}`}
    >
      {t(labelKey)}
    </span>
  );
}

function LicenseBadge({ status }: { status?: string }) {
  const { t } = useTranslation();
  if (!status) return null;
  const map: Record<string, { labelKey: string; prefix: string; cls: string }> =
    {
      pending: {
        labelKey: "dlPending",
        prefix: "⏳ ",
        cls: "bg-amber-50 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-700",
      },
      approved: {
        labelKey: "dlApproved",
        prefix: "✓ ",
        cls: "bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-700",
      },
      rejected: {
        labelKey: "dlRejected",
        prefix: "✗ ",
        cls: "bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-700",
      },
    };
  const { labelKey, prefix, cls } = map[status] || map.pending;
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-medium ${cls}`}
    >
      {prefix}
      {t(labelKey)}
    </span>
  );
}

export function AdminDashboard({
  profile,
  onLogout,
}: {
  profile: UserProfile;
  onLogout: () => void;
}) {
  const { dark, toggle } = useTheme();
  const { toasts, toast, removeToast } = useToast();
  const { t } = useTranslation();

  const TABS = useMemo(
    () => [
      { id: "overview", label: t("overview"), icon: "📊" },
      { id: "drivers", label: t("drivers"), icon: "🚛" },
      { id: "shippers", label: t("shippers"), icon: "📦" },
      { id: "audit", label: t("auditLog"), icon: "📋" },
      { id: "settings", label: t("settings"), icon: "⚙️" },
    ],
    [t],
  );
  const [tab, setTab] = useState("overview");
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [ratingSummary, setRatingSummary] = useState<
    Record<string, { avg: number; count: number }>
  >({});
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [search, setSearch] = useState("");
  const [rejectMessageMap, setRejectMessageMap] = useState<
    Record<string, string>
  >({});

  useEffect(() => {
    fetchUsers();
    fetchAuditLogs();
  }, []);

  useEffect(() => {
    const channel = supabase
      .channel("admin_driver_license_updates")
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "users" },
        (payload) => {
          const newRow = payload.new as UserProfile;
          const oldRow = payload.old as Partial<UserProfile>;

          setUsers((prev) =>
            prev.some((u) => u.id === newRow.id)
              ? prev.map((u) => (u.id === newRow.id ? newRow : u))
              : [newRow, ...prev],
          );

          if (
            newRow.role === "driver" &&
            newRow.license_status === "pending" &&
            oldRow.license_status !== "pending"
          ) {
            toast(
              `Driver ${newRow.full_name} submitted license ${newRow.license_number || "N/A"} for approval`,
              "info",
            );
            fetchAuditLogs();
          }
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [toast]);

  async function fetchUsers() {
    setLoading(true);
    const { data, error } = await supabase
      .from("users")
      .select(
        "id, role, full_name, phone, created_at, approval_status, license_status, admin_message, truck_type, truck_capacity, truck_number, license_number, experience_years, preferred_locations, company_name, gst_number, cargo_types, business_address",
      )
      .order("created_at", { ascending: false });
    if (error) {
      toast("Failed to load users: " + error.message, "error");
      setLoading(false);
      return;
    }
    setUsers(data || []);
    await fetchRatingSummary(
      (data || []).filter((user) => user.role === "driver").map((user) => user.id),
    );
    setLoading(false);
  }

  async function fetchRatingSummary(driverIds: string[]) {
    if (driverIds.length === 0) {
      setRatingSummary({});
      return;
    }

    const { data, error } = await supabase.rpc(
      "get_profile_rating_summaries",
      { p_driver_ids: driverIds },
    );
    if (error) {
      toast("Failed to load rating summaries: " + error.message, "error");
      return;
    }

    const summary: Record<string, { avg: number; count: number }> = {};
    ((data || []) as ProfileRatingSummary[]).forEach((row) => {
      summary[row.profile_id] = {
        count: Number(row.rating_count),
        avg: Number(row.average_rating),
      };
    });
    setRatingSummary(summary);
  }

  async function fetchAuditLogs() {
    const { data } = await supabase
      .from("audit_logs")
      .select(
        "id, admin_id, admin_name, action, target_user_id, target_user_name, details, created_at",
      )
      .order("created_at", { ascending: false })
      .limit(100);
    setAuditLogs(data || []);
  }

  async function updateUserStatus(
    user: UserProfile,
    newStatus: ApprovalStatus,
    message?: string,
  ) {
    setActionLoading(user.id + "_" + newStatus);
    const updates: Partial<UserProfile> = { approval_status: newStatus };
    if (message) updates.admin_message = message;
    if (newStatus === "active" && user.role === "driver")
      updates.license_status = "approved";
    if (newStatus === "rejected" && user.role === "driver")
      updates.license_status = "rejected";

    const { error } = await supabase.rpc("admin_set_user_approval", {
      p_user_id: user.id,
      p_status: newStatus,
      p_admin_message: message || null,
    });
    if (error) {
      toast("Failed to update user: " + error.message, "error");
      setActionLoading(null);
      return;
    }

    setUsers((prev) =>
      prev.map((u) => (u.id === user.id ? { ...u, ...updates } : u)),
    );

    const actionLabel =
      newStatus === "active"
        ? "approved"
        : newStatus === "rejected"
          ? "rejected"
          : newStatus === "disabled"
            ? "disabled"
            : "re-enabled";

    await fetchAuditLogs();
    toast(`${user.full_name} has been ${actionLabel}.`, "success");
    setActionLoading(null);
  }

  async function deleteUser(user: UserProfile) {
    if (!window.confirm(`Delete ${user.full_name}? This cannot be undone.`))
      return;
    setActionLoading(user.id + "_delete");
    const { data, error } = await supabase.functions.invoke("admin-delete-user", {
      body: { targetProfileId: user.id },
    });
    if (error) {
      toast("Failed to delete: " + error.message, "error");
      setActionLoading(null);
      return;
    }
    if (!data?.success || !data.authDeleted) {
      toast("The deletion service returned an unexpected response.", "error");
      setActionLoading(null);
      return;
    }

    await fetchAuditLogs();
    if (data.profileRemoved === true) {
      setUsers((prev) => prev.filter((u) => u.id !== user.id));
    } else {
      await fetchUsers();
    }

    if (data.profileRemoved !== true) {
      toast(
        data.warning ||
          `The Auth account for ${user.full_name} was deleted, but profile removal could not be verified.`,
        "error",
      );
    } else if (data.auditFinalized === false) {
      toast(
        `${user.full_name} deleted, but the audit log could not be finalized.`,
        "error",
      );
    } else {
      toast(`${user.full_name} deleted.`, "success");
    }
    setActionLoading(null);
  }

  const drivers = useMemo(
    () => users.filter((u) => u.role === "driver"),
    [users],
  );
  const shippers = useMemo(
    () => users.filter((u) => u.role === "shipper"),
    [users],
  );

  const filteredDrivers = useMemo(() => {
    const q = search.toLowerCase();
    return drivers.filter(
      (u) => !q || u.full_name.toLowerCase().includes(q) || u.phone.includes(q),
    );
  }, [drivers, search]);

  const pendingLicenseDrivers = useMemo(
    () =>
      filteredDrivers.filter(
        (u) =>
          u.license_status === "pending" ||
          u.approval_status === "pending_review",
      ),
    [filteredDrivers],
  );

  const filteredShippers = useMemo(() => {
    const q = search.toLowerCase();
    return shippers.filter(
      (u) =>
        !q ||
        u.full_name.toLowerCase().includes(q) ||
        (u.company_name || "").toLowerCase().includes(q),
    );
  }, [shippers, search]);

  const pendingCount = users.filter(
    (u) => u.approval_status === "pending_review",
  ).length;
  const activeCount = users.filter(
    (u) => u.approval_status === "active" || !u.approval_status,
  ).length;
  const disabledCount = users.filter(
    (u) => u.approval_status === "disabled",
  ).length;

  function UserActionButtons({ user }: { user: UserProfile }) {
    if (user.role === "admin") return null;
    const status = user.approval_status || "active";
    const isLoading = (s: string) => actionLoading === user.id + "_" + s;

    return (
      <div className="flex flex-col items-start gap-2">
        {user.role === "driver" ? (
          <p className="text-xs font-mono text-[rgb(var(--muted))]">
            {t("dlLabel")} {user.license_number || "N/A"}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          {/* Approve / Re-enable */}
          {(status === "pending_review" ||
            status === "rejected" ||
            status === "disabled") && (
            <button
              onClick={() => updateUserStatus(user, "active")}
              disabled={!!actionLoading}
              className="text-xs px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white font-semibold transition-all disabled:opacity-50 flex items-center gap-1"
            >
              {isLoading("active")
                ? "..."
                : status === "pending_review"
                  ? `✓ ${t("approveBtn")}`
                  : `↩ ${t("reEnableBtn")}`}
            </button>
          )}
          {/* Reject */}
          {status === "pending_review" && (
            <div className="flex gap-1 items-center">
              <input
                type="text"
                value={rejectMessageMap[user.id] || ""}
                onChange={(e) =>
                  setRejectMessageMap((m) => ({
                    ...m,
                    [user.id]: e.target.value,
                  }))
                }
                placeholder={t("reasonOptional")}
                className="text-xs border border-zinc-200 dark:border-zinc-700 rounded-lg px-2 py-1.5 bg-transparent w-36 focus:outline-none focus:border-brand-400"
              />
              <button
                onClick={() =>
                  updateUserStatus(user, "rejected", rejectMessageMap[user.id])
                }
                disabled={!!actionLoading}
                className="text-xs px-3 py-1.5 rounded-xl bg-red-500 hover:bg-red-600 text-white font-semibold transition-all disabled:opacity-50"
              >
                {isLoading("rejected") ? "..." : `✗ ${t("rejectBtn")}`}
              </button>
            </div>
          )}
          {/* Disable (active users) */}
          {status === "active" && (
            <div className="flex gap-1 items-center">
              <input
                type="text"
                value={rejectMessageMap[user.id] || ""}
                onChange={(e) =>
                  setRejectMessageMap((m) => ({
                    ...m,
                    [user.id]: e.target.value,
                  }))
                }
                placeholder={t("reasonOptional")}
                className="text-xs border border-zinc-200 dark:border-zinc-700 rounded-lg px-2 py-1.5 bg-transparent w-36 focus:outline-none focus:border-brand-400"
              />
              <button
                onClick={() =>
                  updateUserStatus(user, "disabled", rejectMessageMap[user.id])
                }
                disabled={!!actionLoading}
                className="text-xs px-3 py-1.5 rounded-xl bg-zinc-500 hover:bg-zinc-600 text-white font-semibold transition-all disabled:opacity-50"
              >
                {isLoading("disabled") ? "..." : `⏸ ${t("disableBtn")}`}
              </button>
            </div>
          )}
          {/* Delete */}
          <button
            onClick={() => deleteUser(user)}
            disabled={!!actionLoading}
            className="text-xs px-3 py-1.5 rounded-xl border border-red-200 dark:border-red-800 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 font-semibold transition-all disabled:opacity-50"
          >
            {isLoading("delete") ? "..." : `🗑 ${t("deleteBtn")}`}
          </button>
        </div>
      </div>
    );
  }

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
        {/* Header */}
        <header className="h-16 flex items-center px-6 border-b border-zinc-100 dark:border-zinc-800 bg-[rgb(var(--surface))]/80 backdrop-blur-xl gap-4">
          <div>
            <h1 className="font-display text-xl font-bold">
              {t("adminDashboardTitle")}
            </h1>
            <p className="text-xs text-[rgb(var(--muted))]">
              {t("adminDashboardSubtitle")}
            </p>
          </div>
          {pendingCount > 0 && (
            <span className="ml-2 inline-flex items-center gap-1 bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 text-xs font-bold px-3 py-1 rounded-full">
              ⏳ {t("nPendingCount", { count: pendingCount })}
            </span>
          )}
          <div className="ml-auto flex items-center gap-2">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("searchUsersPlaceholder")}
              className="input-field text-sm py-1.5 w-48"
            />
            <button
              onClick={() => {
                fetchUsers();
                fetchAuditLogs();
              }}
              className="btn-secondary text-sm py-1.5"
              disabled={loading}
            >
              {loading ? "..." : `↻ ${t("refresh")}`}
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-6">
          {/* OVERVIEW */}
          {tab === "overview" && (
            <div className="max-w-5xl mx-auto space-y-6">
              {/* Stats row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {[
                  {
                    label: t("totalDrivers"),
                    value: drivers.length,
                    icon: "🚛",
                    color:
                      "bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800",
                  },
                  {
                    label: t("totalShippers"),
                    value: shippers.length,
                    icon: "📦",
                    color:
                      "bg-purple-50 dark:bg-purple-900/20 border-purple-200 dark:border-purple-800",
                  },
                  {
                    label: t("pendingReview"),
                    value: pendingCount,
                    icon: "⏳",
                    color:
                      "bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800",
                  },
                  {
                    label: t("activeUsers"),
                    value: activeCount,
                    icon: "✅",
                    color:
                      "bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-800",
                  },
                ].map((s) => (
                  <div
                    key={s.label}
                    className={`rounded-2xl border p-4 ${s.color} backdrop-blur`}
                  >
                    <div className="text-2xl mb-1">{s.icon}</div>
                    <div className="font-display text-2xl font-bold">
                      {s.value}
                    </div>
                    <div className="text-xs text-[rgb(var(--muted))] mt-0.5">
                      {s.label}
                    </div>
                  </div>
                ))}
              </div>

              {/* Pending approvals quick view */}
              {pendingCount > 0 && (
                <div>
                  <h2 className="font-display text-lg font-bold mb-3 flex items-center gap-2">
                    <span className="text-amber-500">⏳</span>{" "}
                    {t("pendingApprovals")}
                  </h2>
                  <div className="grid gap-3">
                    {users
                      .filter((u) => u.approval_status === "pending_review")
                      .map((user) => (
                        <div
                          key={user.id}
                          className="glass-card border border-amber-200 dark:border-amber-800 flex flex-col sm:flex-row sm:items-center gap-4"
                        >
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-1">
                              <span className="text-lg">
                                {user.role === "driver" ? "🚛" : "📦"}
                              </span>
                              <span className="font-semibold">
                                {user.full_name}
                              </span>
                              <StatusBadge status={user.approval_status} />
                              {user.role === "driver" && (
                                <LicenseBadge status={user.license_status} />
                              )}
                            </div>
                            <p className="text-xs text-[rgb(var(--muted))]">
                              {user.phone} · {user.role}
                            </p>
                            {user.role === "driver" && user.license_number && (
                              <p className="text-xs mt-1 font-mono">
                                {t("dlLabel")}{" "}
                                <span className="font-semibold">
                                  {user.license_number}
                                </span>
                              </p>
                            )}
                            {user.role === "shipper" && user.company_name && (
                              <p className="text-xs mt-1">
                                {t("companyLabel")}{" "}
                                <span className="font-semibold">
                                  {user.company_name}
                                </span>
                              </p>
                            )}
                          </div>
                          <UserActionButtons user={user} />
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {/* Recent audit */}
              <div>
                <h2 className="font-display text-lg font-bold mb-3">
                  {t("recentActivity")}
                </h2>
                <div className="glass-card divide-y divide-zinc-100 dark:divide-zinc-800">
                  {auditLogs.slice(0, 5).map((log) => (
                    <div key={log.id} className="py-3 flex items-start gap-3">
                      <span className="text-lg mt-0.5">
                        {log.action.includes("approved") ||
                        log.action === "user_active"
                          ? "✅"
                          : log.action.includes("reject")
                            ? "❌"
                            : log.action.includes("disabled")
                              ? "⏸"
                              : log.action.includes("deleted")
                                ? "🗑"
                                : "📋"}
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">
                          {log.details}
                        </p>
                        <p className="text-xs text-[rgb(var(--muted))]">
                          {new Date(log.created_at).toLocaleString()}
                        </p>
                      </div>
                    </div>
                  ))}
                  {auditLogs.length === 0 && (
                    <p className="py-6 text-center text-sm text-[rgb(var(--muted))]">
                      {t("noActivityYet")}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* DRIVERS */}
          {tab === "drivers" && (
            <div className="max-w-4xl mx-auto">
              <h2 className="font-display text-lg font-bold mb-4">
                {t("driverManagementCount", { count: filteredDrivers.length })}
              </h2>
              {pendingLicenseDrivers.length > 0 && (
                <div className="mb-4 rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/10 p-4">
                  <p className="text-sm font-semibold text-amber-700 dark:text-amber-300">
                    {t("pendingLicenseApprovalsCount", {
                      count: pendingLicenseDrivers.length,
                    })}
                  </p>
                  <p className="text-xs text-amber-700/80 dark:text-amber-300/80 mt-1">
                    {t("driversRequireApproval")}
                  </p>
                </div>
              )}
              {loading ? (
                <div className="text-center py-20 text-sm text-[rgb(var(--muted))]">
                  {t("loading")}
                </div>
              ) : filteredDrivers.length === 0 ? (
                <div className="text-center py-20 text-sm text-[rgb(var(--muted))]">
                  {t("noDriversFound")}
                </div>
              ) : (
                <div className="grid gap-4">
                  {filteredDrivers.map((user) => {
                    const rating = ratingSummary[user.id];
                    return (
                      <div
                        key={user.id}
                        className="glass-card hover:shadow-xl transition-shadow"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start gap-4">
                          <div className="flex-1">
                            <div className="flex flex-wrap items-center gap-2 mb-1">
                              <span className="text-lg">🚛</span>
                              <span className="font-semibold text-base">
                                {user.full_name}
                              </span>
                              <StatusBadge status={user.approval_status} />
                              <LicenseBadge status={user.license_status} />
                            </div>
                            <div className="grid grid-cols-2 gap-1 text-xs text-[rgb(var(--muted))] mt-2">
                              <span>📱 {user.phone}</span>
                              {user.truck_type && (
                                <span>🚛 {user.truck_type}</span>
                              )}
                              {user.license_number && (
                                <span className="font-mono">
                                  DL: {user.license_number}
                                </span>
                              )}
                              {user.truck_number && (
                                <span className="font-mono">
                                  {user.truck_number}
                                </span>
                              )}
                              {user.experience_years && (
                                <span>⏱ {user.experience_years}</span>
                              )}
                              {rating && (
                                <span>
                                  ⭐ {rating.avg.toFixed(1)} ({rating.count}{" "}
                                  ratings)
                                </span>
                              )}
                            </div>
                            {user.preferred_locations &&
                              (() => {
                                try {
                                  const locs: string[] = JSON.parse(
                                    user.preferred_locations as string,
                                  );
                                  return locs.length > 0 ? (
                                    <div className="mt-2 flex flex-wrap gap-1">
                                      {locs.map((l) => (
                                        <span
                                          key={l}
                                          className="text-xs bg-brand-100 dark:bg-brand-900/30 text-brand-700 dark:text-brand-300 px-2 py-0.5 rounded-full"
                                        >
                                          📍 {l}
                                        </span>
                                      ))}
                                    </div>
                                  ) : null;
                                } catch {
                                  return null;
                                }
                              })()}
                            {user.admin_message && (
                              <p className="text-xs text-amber-600 dark:text-amber-400 mt-1">
                                {t("notePrefix")} {user.admin_message}
                              </p>
                            )}
                          </div>
                          <UserActionButtons user={user} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* SHIPPERS */}
          {tab === "shippers" && (
            <div className="max-w-4xl mx-auto">
              <h2 className="font-display text-lg font-bold mb-4">
                {t("shipperManagementCount", {
                  count: filteredShippers.length,
                })}
              </h2>
              {loading ? (
                <div className="text-center py-20 text-sm text-[rgb(var(--muted))]">
                  {t("loading")}
                </div>
              ) : filteredShippers.length === 0 ? (
                <div className="text-center py-20 text-sm text-[rgb(var(--muted))]">
                  {t("noShippersFound")}
                </div>
              ) : (
                <div className="grid gap-4">
                  {filteredShippers.map((user) => (
                    <div
                      key={user.id}
                      className="glass-card hover:shadow-xl transition-shadow"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start gap-4">
                        <div className="flex-1">
                          <div className="flex flex-wrap items-center gap-2 mb-1">
                            <span className="text-lg">📦</span>
                            <span className="font-semibold text-base">
                              {user.full_name}
                            </span>
                            <StatusBadge status={user.approval_status} />
                          </div>
                          <div className="grid grid-cols-2 gap-1 text-xs text-[rgb(var(--muted))] mt-2">
                            <span>📱 {user.phone}</span>
                            {user.company_name && (
                              <span>🏢 {user.company_name}</span>
                            )}
                            {user.gst_number && (
                              <span className="font-mono">
                                GST: {user.gst_number}
                              </span>
                            )}
                            {user.cargo_types && (
                              <span>📦 {user.cargo_types}</span>
                            )}
                          </div>
                          {user.business_address && (
                            <p className="text-xs text-[rgb(var(--muted))] mt-1">
                              📍 {user.business_address}
                            </p>
                          )}
                          {user.admin_message && (
                            <p className="text-xs text-amber-600 dark:text-amber-400 mt-1">
                              {t("notePrefix")} {user.admin_message}
                            </p>
                          )}
                        </div>
                        <UserActionButtons user={user} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* AUDIT LOG */}
          {tab === "audit" && (
            <div className="max-w-4xl mx-auto">
              <h2 className="font-display text-lg font-bold mb-4">
                {t("auditLogCount", { count: auditLogs.length })}
              </h2>
              <div className="glass-card overflow-hidden">
                {auditLogs.length === 0 ? (
                  <p className="py-12 text-center text-sm text-[rgb(var(--muted))]">
                    {t("noAuditEntries")}
                  </p>
                ) : (
                  <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {auditLogs.map((log) => (
                      <div
                        key={log.id}
                        className="flex items-start gap-3 px-4 py-3 hover:bg-zinc-50 dark:hover:bg-zinc-800/30 transition-colors"
                      >
                        <span className="text-lg mt-0.5 shrink-0">
                          {log.action === "user_active"
                            ? "✅"
                            : log.action === "user_rejected"
                              ? "❌"
                              : log.action === "user_disabled"
                                ? "⏸"
                                : log.action === "user_deleted"
                                  ? "🗑"
                                  : log.action === "license_submitted"
                                    ? "📄"
                                    : log.action === "shipper_registered"
                                      ? "📦"
                                      : "📋"}
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm">{log.details}</p>
                          <div className="flex flex-wrap gap-3 mt-1">
                            <span className="text-xs text-[rgb(var(--muted))]">
                              by {log.admin_name}
                            </span>
                            <span className="text-xs text-[rgb(var(--muted))]">
                              {new Date(log.created_at).toLocaleString()}
                            </span>
                            <span className="text-xs font-mono bg-zinc-100 dark:bg-zinc-800 px-1.5 rounded">
                              {log.action}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SETTINGS */}
          {tab === "settings" && (
            <div className="max-w-2xl mx-auto">
              <div className="glass-card">
                <h2 className="font-display text-2xl font-bold mb-3">
                  {t("settings")}
                </h2>
                <p className="text-sm text-[rgb(var(--muted))]">
                  {t("adminSettingsDesc")}
                </p>
                <div className="mt-6 space-y-3">
                  <div className="flex items-center gap-3 p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/50">
                    <span className="text-lg">🔑</span>
                    <div>
                      <p className="text-sm font-medium">
                        {t("adminAccessCodeLabel")}
                      </p>
                      <p className="text-xs text-[rgb(var(--muted))]">
                        {t("adminAccessCodeEnvDesc")}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/50">
                    <span className="text-lg">🗄️</span>
                    <div>
                      <p className="text-sm font-medium">
                        {t("databaseLabel")}
                      </p>
                      <p className="text-xs text-[rgb(var(--muted))]">
                        {t("databaseDesc")}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>

      <ToastContainer toasts={toasts} remove={removeToast} />
    </div>
  );
}

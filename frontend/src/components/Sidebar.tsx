import React from "react";
import { UserProfile } from "../lib/supabase";
import { LifeBuoy, LogOut, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { LanguageSelector } from "./LanguageSelector";

interface Props {
  profile: UserProfile;
  activeTab: string;
  tabs: { id: string; label: string; icon: React.ReactNode }[];
  onTabChange: (id: string) => void;
  onLogout: () => void;
  darkToggle?: React.ReactNode;
  isOpen?: boolean;
  onClose?: () => void;
}

export function Sidebar({
  profile,
  activeTab,
  tabs,
  onTabChange,
  onLogout,
  darkToggle,
  isOpen = true,
  onClose,
}: Props) {
  const { t } = useTranslation();
  return (
    <>
      <div
        className={`fixed inset-0 z-30 bg-zinc-950/45 backdrop-blur-sm transition-opacity md:hidden ${
          isOpen ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
        onClick={onClose}
      />
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-72 flex-shrink-0 flex-col border-r border-white/15 bg-white/80 backdrop-blur-2xl dark:bg-zinc-950/80 dark:border-zinc-800/80 shadow-2xl shadow-black/10 transition-transform duration-300 md:sticky md:translate-x-0 ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        } md:flex h-screen overflow-y-auto`}
      >
        <div className="p-6 border-b border-zinc-100 dark:border-zinc-800">
          <div className="flex items-start justify-between gap-3 mb-1">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-brand-500 via-cyan-500 to-emerald-500 flex items-center justify-center shadow-lg shadow-brand-500/30">
                <span className="text-white text-sm font-bold">VS</span>
              </div>
              <div>
                <span className="font-display font-bold text-lg block">
                  {t("appName")}
                </span>
                <p className="text-xs text-[rgb(var(--muted))] mt-1">
                  {t("returnTripOptimizer")}
                </p>
              </div>
            </div>
            {onClose ? (
              <button
                type="button"
                onClick={onClose}
                className="md:hidden w-9 h-9 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-[rgb(var(--muted))] flex items-center justify-center"
                aria-label="Close sidebar"
              >
                <X className="w-4 h-4" />
              </button>
            ) : null}
          </div>
          <p className="text-xs text-[rgb(var(--muted))] mt-3 uppercase tracking-[0.24em]">
            {profile.role === "driver"
              ? t("driverControl")
              : profile.role === "shipper"
                ? t("shipperWorkspace")
                : t("adminConsole")}
          </p>
        </div>

        <div className="flex-1 p-4 flex flex-col gap-1">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              className={`sidebar-link ${activeTab === tab.id ? "active" : ""}`}
              onClick={() => {
                onTabChange(tab.id);
                onClose?.();
              }}
            >
              <span className="text-base">{tab.icon}</span>
              <span className="text-sm">{tab.label}</span>
            </button>
          ))}
        </div>

        <div className="p-4 border-t border-zinc-100 dark:border-zinc-800 space-y-3">
          <div className="rounded-2xl bg-gradient-to-br from-zinc-900 to-zinc-700 text-white px-4 py-4 shadow-lg dark:from-zinc-800 dark:to-zinc-950">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <LifeBuoy className="w-4 h-4" />
              {t("support247")}
            </div>
            <p className="text-xs text-zinc-300 mt-2">1800-000-0000</p>
          </div>
          <LanguageSelector compact />
          <div className="flex items-center justify-between px-2">
            <div>
              <p className="text-sm font-semibold truncate max-w-[120px]">
                {profile.full_name || "User"}
              </p>
              <p className="text-xs text-[rgb(var(--muted))]">
                {profile.phone || ""}
              </p>
            </div>
            {darkToggle}
          </div>
          <button
            onClick={onLogout}
            className="w-full text-left sidebar-link text-red-500 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20"
          >
            <LogOut className="w-4 h-4" />
            <span className="text-sm">{t("signOut")}</span>
          </button>
        </div>
      </aside>
    </>
  );
}

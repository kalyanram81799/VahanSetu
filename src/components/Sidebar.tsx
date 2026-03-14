import React from "react";
import { UserProfile } from "../lib/supabase";

interface Props {
  profile: UserProfile;
  activeTab: string;
  tabs: { id: string; label: string; icon: string }[];
  onTabChange: (id: string) => void;
  onLogout: () => void;
  darkToggle: React.ReactNode;
}

export function Sidebar({
  profile,
  activeTab,
  tabs,
  onTabChange,
  onLogout,
  darkToggle,
}: Props) {
  return (
    <aside className="w-64 flex-shrink-0 flex flex-col glass border-r border-zinc-200 dark:border-zinc-800 h-screen sticky top-0 overflow-y-auto">
      <div className="p-6 border-b border-zinc-100 dark:border-zinc-800">
        <div className="flex items-center gap-3 mb-1">
          <div className="w-8 h-8 rounded-lg bg-brand-500 flex items-center justify-center">
            <span className="text-white text-sm font-bold">R</span>
          </div>
          <span className="font-display font-bold text-lg">Vahan Setu</span>
        </div>
        <p className="text-xs text-[rgb(var(--muted))] mt-2">
          {profile.role === "driver"
            ? "🚛 Driver"
            : profile.role === "shipper"
              ? "📦 Shipper"
              : "🛠️ Admin"}
        </p>
      </div>

      <div className="flex-1 p-4 flex flex-col gap-1">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            className={`sidebar-link ${activeTab === tab.id ? "active" : ""}`}
            onClick={() => onTabChange(tab.id)}
          >
            <span className="text-xl">{tab.icon}</span>
            <span className="text-sm">{tab.label}</span>
          </button>
        ))}
      </div>

      <div className="p-4 border-t border-zinc-100 dark:border-zinc-800 space-y-3">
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
          <span>→</span>
          <span className="text-sm">Sign Out</span>
        </button>
      </div>
    </aside>
  );
}

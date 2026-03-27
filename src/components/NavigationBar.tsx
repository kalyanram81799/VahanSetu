import React from "react";
import { UserProfile } from "../lib/supabase";
import { DarkToggle } from "./DarkToggle";
import { useTheme } from "../hooks/useTheme";

interface NavItem {
  id: string;
  label: string;
  icon: string;
}

interface Props {
  profile: UserProfile;
  activeTab?: string;
  tabs?: NavItem[];
  title?: string;
  subtitle?: string;
  onTabChange?: (id: string) => void;
  onLogout?: () => void;
  /** Show back arrow and call this callback */
  onBack?: () => void;
  /** Step indicator for multi-step flows: { current, total, labels } */
  steps?: { current: number; total: number; labels?: string[] };
}

export function NavigationBar({
  profile,
  activeTab,
  tabs,
  title,
  subtitle,
  onTabChange,
  onLogout,
  onBack,
  steps,
}: Props) {
  const { dark, toggle } = useTheme();

  const roleEmoji =
    profile.role === "driver" ? "🚛" : profile.role === "shipper" ? "📦" : "🛠️";
  const roleLabel =
    profile.role.charAt(0).toUpperCase() + profile.role.slice(1);

  return (
    <header className="sticky top-0 z-30 w-full bg-white/80 dark:bg-zinc-900/80 backdrop-blur-xl border-b border-zinc-100 dark:border-zinc-800 shadow-sm">
      <div className="flex items-center h-14 px-4 gap-3">
        {/* Back arrow */}
        {onBack && (
          <button
            onClick={onBack}
            className="w-8 h-8 flex items-center justify-center rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors text-xl"
            aria-label="Go back"
          >
            ←
          </button>
        )}

        {/* App brand or page title */}
        {!onBack && (
          <div className="flex items-center gap-2 mr-2">
            <span className="text-xl">{roleEmoji}</span>
            <span className="font-display font-bold text-brand-600 dark:text-brand-400 text-base hidden sm:block">
              Vahan Setu
            </span>
          </div>
        )}

        {/* Title / subtitle */}
        {(title || subtitle) && (
          <div className="flex-1 min-w-0">
            {title && (
              <p className="font-display font-bold text-sm truncate">{title}</p>
            )}
            {subtitle && (
              <p className="text-xs text-[rgb(var(--muted))] truncate">
                {subtitle}
              </p>
            )}
          </div>
        )}

        {/* Tab navigation (horizontal scroll) */}
        {tabs && onTabChange && (
          <nav className="flex-1 flex items-center gap-1 overflow-x-auto scrollbar-none">
            {tabs.map((t) => (
              <button
                key={t.id}
                onClick={() => onTabChange(t.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm font-medium whitespace-nowrap transition-all duration-150 ${
                  activeTab === t.id
                    ? "bg-brand-500 text-white shadow-md shadow-brand-500/30"
                    : "text-[rgb(var(--muted))] hover:bg-zinc-100 dark:hover:bg-zinc-800"
                }`}
              >
                <span>{t.icon}</span>
                <span className="hidden sm:inline">{t.label}</span>
              </button>
            ))}
          </nav>
        )}

        {/* Step indicator (compact) */}
        {steps && (
          <div className="flex items-center gap-1.5 mr-2">
            {Array.from({ length: steps.total }).map((_, i) => (
              <div
                key={i}
                className={`h-2 rounded-full transition-all duration-300 ${
                  i < steps.current
                    ? "bg-emerald-500 w-4"
                    : i === steps.current
                      ? "bg-brand-500 w-6"
                      : "bg-zinc-300 dark:bg-zinc-700 w-2"
                }`}
              />
            ))}
            <span className="text-xs text-[rgb(var(--muted))] ml-1">
              {steps.current + 1}/{steps.total}
            </span>
          </div>
        )}

        {/* Right side: dark toggle + user hint + logout */}
        <div className="flex items-center gap-2 ml-auto shrink-0">
          <DarkToggle dark={dark} toggle={toggle} />
          <span className="hidden md:block text-xs text-[rgb(var(--muted))] max-w-[100px] truncate">
            {profile.full_name}
          </span>
          <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-[rgb(var(--muted))]">
            {roleLabel}
          </span>
          {onLogout && (
            <button
              onClick={onLogout}
              className="text-xs px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-red-50 dark:hover:bg-red-900/20 hover:text-red-500 transition-colors font-medium"
            >
              Logout
            </button>
          )}
        </div>
      </div>
    </header>
  );
}

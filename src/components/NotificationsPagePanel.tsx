import React from "react";
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  CheckCircle2,
  Info,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { NotificationItem } from "./NotificationBell";

interface Props {
  title: string;
  notifications: NotificationItem[];
  onMarkAllRead: () => void;
}

export function NotificationsPagePanel({
  title,
  notifications,
  onMarkAllRead,
}: Props) {
  return (
    <section className="rounded-[1.75rem] border border-white/20 dark:border-zinc-800 bg-white/80 dark:bg-zinc-950/70 backdrop-blur-xl shadow-lg shadow-black/5 px-5 py-5">
      <Header
        title={title}
        count={notifications.length}
        onMarkAllRead={onMarkAllRead}
      />
      {notifications.length === 0 ? (
        <div className="px-5 py-16 text-center text-sm text-[rgb(var(--muted))]">
          No notifications yet.
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {notifications.map((item) => (
            <article
              key={item.id}
              className={`rounded-2xl border px-4 py-4 ${
                item.unread
                  ? "border-brand-200 dark:border-brand-900/40 bg-brand-50/50 dark:bg-brand-900/10"
                  : "border-zinc-200 dark:border-zinc-800 bg-white/60 dark:bg-zinc-900/60"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <span className="mt-0.5">
                    {item.tone === "success" ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    ) : item.tone === "warning" ? (
                      <AlertTriangle className="w-4 h-4 text-amber-500" />
                    ) : (
                      <Info className="w-4 h-4 text-sky-500" />
                    )}
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold">{item.title}</h3>
                    <p className="text-xs text-[rgb(var(--muted))] mt-1 leading-5">
                      {item.message}
                    </p>
                  </div>
                </div>
                <span
                  className={`mt-1 w-2.5 h-2.5 rounded-full ${
                    item.tone === "success"
                      ? "bg-emerald-500"
                      : item.tone === "warning"
                        ? "bg-amber-500"
                        : "bg-sky-500"
                  }`}
                />
              </div>
              <p className="text-[11px] text-[rgb(var(--muted))] mt-3">
                {new Date(item.createdAt).toLocaleString("en-IN", {
                  day: "2-digit",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </p>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

function Header({
  title,
  count,
  onMarkAllRead,
}: {
  title: string;
  count: number;
  onMarkAllRead: () => void;
}) {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 border-b border-zinc-100 dark:border-zinc-800 pb-4">
      <div>
        <p className="text-sm font-semibold inline-flex items-center gap-2">
          <Bell className="w-4 h-4" />
          {title}
        </p>
        <p className="text-xs text-[rgb(var(--muted))] mt-1">
          {count} total notifications
        </p>
      </div>
      <button
        type="button"
        onClick={onMarkAllRead}
        className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold"
      >
        <CheckCheck className="w-4 h-4" />
        {t("markAllRead")}
      </button>
    </div>
  );
}

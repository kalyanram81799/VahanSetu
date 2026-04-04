import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Bell,
  BellRing,
  CheckCheck,
  CheckCircle2,
  Info,
} from "lucide-react";
import { useTranslation } from "react-i18next";

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  createdAt: string;
  tone?: "info" | "success" | "warning";
  unread?: boolean;
}

interface Props {
  notifications: NotificationItem[];
  onMarkAllRead: () => void;
  onOpenPage?: () => void;
}

export function NotificationBell({
  notifications,
  onMarkAllRead,
  onOpenPage,
}: Props) {
  const [open, setOpen] = useState(false);
  const { t } = useTranslation();
  const unreadCount = useMemo(
    () => notifications.filter((item) => item.unread).length,
    [notifications],
  );

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          if (onOpenPage) {
            onOpenPage();
            return;
          }
          setOpen((value) => !value);
        }}
        className="relative w-11 h-11 rounded-2xl bg-white/80 dark:bg-zinc-900/80 border border-white/20 dark:border-zinc-800 text-[rgb(var(--text))] flex items-center justify-center shadow-lg shadow-black/5"
        aria-label="Notifications"
      >
        {unreadCount > 0 ? (
          <BellRing className="w-5 h-5" />
        ) : (
          <Bell className="w-5 h-5" />
        )}
        {unreadCount > 0 ? (
          <span className="absolute -top-1 -right-1 min-w-[1.2rem] h-5 px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
            {unreadCount}
          </span>
        ) : null}
      </button>

      {open && !onOpenPage ? (
        <div className="absolute right-0 mt-3 w-[22rem] max-w-[calc(100vw-2rem)] rounded-3xl border border-white/20 dark:border-zinc-800 bg-white/95 dark:bg-zinc-950/95 backdrop-blur-2xl shadow-2xl shadow-black/10 overflow-hidden z-50">
          <div className="px-5 py-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold">{t("notifications")}</p>
              <p className="text-xs text-[rgb(var(--muted))] mt-1">
                {t("notificationsSubtitle")}
              </p>
            </div>
            <button
              type="button"
              onClick={onMarkAllRead}
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 dark:text-brand-400"
            >
              <CheckCheck className="w-4 h-4" />
              {t("markAllRead")}
            </button>
          </div>
          <div className="max-h-96 overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="px-5 py-10 text-center text-sm text-[rgb(var(--muted))]">
                {t("noNotificationsYet")}
              </div>
            ) : (
              notifications.map((item) => (
                <div
                  key={item.id}
                  className={`px-5 py-4 border-b border-zinc-100 dark:border-zinc-900 ${
                    item.unread ? "bg-brand-50/60 dark:bg-brand-900/10" : ""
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
                        <p className="text-sm font-semibold">{item.title}</p>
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
                  <p className="text-[11px] text-[rgb(var(--muted))] mt-2">
                    {new Date(item.createdAt).toLocaleTimeString("en-IN", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

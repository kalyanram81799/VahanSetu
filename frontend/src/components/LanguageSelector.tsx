import React from "react";
import { useTranslation } from "react-i18next";

interface Props {
  className?: string;
  compact?: boolean;
}

export function LanguageSelector({ className = "", compact = false }: Props) {
  const { i18n, t } = useTranslation();

  async function handleLanguageChange(language: string) {
    await i18n.changeLanguage(language);
    localStorage.setItem("app-language", language);
  }

  return (
    <div className={className}>
      {!compact && (
        <label className="block text-xs text-[rgb(var(--muted))] mb-1">
          {t("language")}
        </label>
      )}
      <select
        value={i18n.language?.slice(0, 2) || "en"}
        onChange={(e) => handleLanguageChange(e.target.value)}
        className="text-sm bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2.5 py-1.5"
      >
        <option value="en">{t("english")}</option>
        <option value="hi">{t("hindi")}</option>
        <option value="te">{t("telugu")}</option>
      </select>
    </div>
  );
}

import React from "react";
import { BrainCircuit, Lightbulb, Sparkles } from "lucide-react";
import { useTranslation } from "react-i18next";

interface Props {
  suggestions: string[];
  title?: string;
}

export function AIAdvisor({ suggestions, title }: Props) {
  const { t } = useTranslation();
  const displayTitle = title ?? t("aiDriverAssistant");
  return (
    <section className="rounded-[1.75rem] border border-white/20 dark:border-zinc-800 bg-white/75 dark:bg-zinc-950/70 backdrop-blur-xl shadow-xl shadow-black/10 px-5 py-5">
      <div className="flex items-start justify-between gap-3 mb-4">
        <div>
          <h2 className="font-display text-xl font-bold inline-flex items-center gap-2">
            <BrainCircuit className="w-5 h-5 text-brand-500" />
            {displayTitle}
          </h2>
          <p className="text-sm text-[rgb(var(--muted))] mt-1">
            {t("aiSuggestionsHint")}
          </p>
        </div>
        <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-brand-50 dark:bg-brand-900/20 text-brand-600 dark:text-brand-400 text-xs font-semibold">
          <Sparkles className="w-4 h-4" />
          {t("aiActive")}
        </span>
      </div>

      <div className="space-y-3">
        {suggestions.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-200 dark:border-zinc-800 px-4 py-8 text-center text-sm text-[rgb(var(--muted))]">
            {t("aiWaiting")}
          </div>
        ) : (
          suggestions.map((suggestion, index) => (
            <div
              key={`${suggestion}-${index}`}
              className="rounded-2xl bg-zinc-50 dark:bg-zinc-900 px-4 py-3 text-sm font-medium inline-flex items-start gap-2 w-full"
            >
              <Lightbulb className="w-4 h-4 mt-0.5 text-amber-500" />
              <span>{suggestion}</span>
            </div>
          ))
        )}
      </div>
    </section>
  );
}

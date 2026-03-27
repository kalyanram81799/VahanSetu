import React from "react";
import { Gauge, PackageCheck, ShieldCheck, Star, Truck } from "lucide-react";
import { useTranslation } from "react-i18next";

interface CardData {
  label: string;
  value: string;
  trend: string;
  tone: string;
  icon: React.ReactNode;
}

interface Props {
  activeLoadCount: number;
  totalDeliveries: number;
  driverRating: number;
  loadEfficiencyScore: number;
  routeSafetyScore: number;
  trends: {
    active: string;
    deliveries: string;
    rating: string;
    efficiency: string;
    safety: string;
  };
}

export function DriverStatsCards({
  activeLoadCount,
  totalDeliveries,
  driverRating,
  loadEfficiencyScore,
  routeSafetyScore,
  trends,
}: Props) {
  const { t } = useTranslation();
  const cards: CardData[] = [
    {
      label: t("activeLoadCard"),
      value: String(activeLoadCount),
      trend: trends.active,
      tone: "from-sky-500/20 to-brand-500/10 text-sky-600 dark:text-sky-300",
      icon: <Truck className="w-5 h-5" />,
    },
    {
      label: t("totalDeliveries"),
      value: String(totalDeliveries),
      trend: trends.deliveries,
      tone: "from-emerald-500/20 to-teal-500/10 text-emerald-600 dark:text-emerald-300",
      icon: <PackageCheck className="w-5 h-5" />,
    },
    {
      label: t("driverRating"),
      value: driverRating.toFixed(1),
      trend: trends.rating,
      tone: "from-amber-500/20 to-orange-500/10 text-amber-600 dark:text-amber-300",
      icon: <Star className="w-5 h-5" />,
    },
    {
      label: t("loadEfficiencyScore"),
      value: `${Math.round(loadEfficiencyScore)}`,
      trend: trends.efficiency,
      tone: "from-violet-500/20 to-indigo-500/10 text-violet-600 dark:text-violet-300",
      icon: <Gauge className="w-5 h-5" />,
    },
    {
      label: t("routeSafetyScore"),
      value: `${Math.round(routeSafetyScore)}`,
      trend: trends.safety,
      tone: "from-cyan-500/20 to-emerald-500/10 text-cyan-600 dark:text-cyan-300",
      icon: <ShieldCheck className="w-5 h-5" />,
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4 md:gap-5">
      {cards.map((card) => (
        <div
          key={card.label}
          className="rounded-[1.6rem] border border-white/20 dark:border-zinc-800 bg-white/75 dark:bg-zinc-950/70 backdrop-blur-xl shadow-lg shadow-black/5 px-5 py-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm text-[rgb(var(--muted))]">{card.label}</p>
              <p className="font-display text-3xl font-bold mt-3 text-[rgb(var(--text))]">
                {card.value}
              </p>
            </div>
            <div
              className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${card.tone} flex items-center justify-center`}
            >
              {card.icon}
            </div>
          </div>
          <p className="mt-4 text-xs font-semibold text-[rgb(var(--muted))]">
            {card.trend}
          </p>
        </div>
      ))}
    </div>
  );
}

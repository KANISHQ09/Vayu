"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useMemo, useState } from "react";
import { ErrorState, PageHeader, Segmented, Skeleton } from "@/components/ui";
import { useAsync } from "@/lib/useAsync";
import { api } from "@/lib/api";
import { formatNumber } from "@/lib/aqi";
import type { MessageKey } from "@/lib/i18n";
import { useStore } from "@/lib/store";

const CATEGORIES: { value: string; label: MessageKey }[] = [
  { value: "all", label: "all" },
  { value: "transport", label: "transport" },
  { value: "cooking", label: "cooking_c" },
  { value: "heating", label: "heating" },
  { value: "waste", label: "waste" },
  { value: "shopping", label: "shopping" },
  { value: "community", label: "community" },
];
const EFFORT: MessageKey[] = ["easy", "medium", "hard"];

export default function Alternatives() {
  const { t, loc, household, language } = useStore();
  const [category, setCategory] = useState("all");
  const result = useAsync(() => api.alternatives(household!, language), [household, language]);
  const items = useMemo(
    () => (result.data?.items ?? []).filter((item) => category === "all" || item.category === category),
    [result.data, category],
  );
  const f = (value: number, digits = 0) => formatNumber(value, language, digits);

  if (result.error) return <ErrorState onRetry={result.retry} />;
  if (!result.data)
    return (
      <div className="grid gap-3 md:grid-cols-2">
        <Skeleton className="h-52" />
        <Skeleton className="h-52" />
        <Skeleton className="h-52" />
        <Skeleton className="h-52" />
      </div>
    );

  return (
    <>
      <PageHeader title={t("altTitle")} subtitle={t("altSub")} />
      <div className="mb-5">
        <Segmented
          label={t("altTitle")}
          value={category}
          onChange={setCategory}
          options={CATEGORIES.map((item) => ({ value: item.value, label: t(item.label) }))}
        />
      </div>

      {items.length === 0 && <p className="card p-8 text-center text-soft">{t("noneFound")}</p>}
      <motion.ul layout className="grid gap-3 md:grid-cols-2">
        <AnimatePresence mode="popLayout">
          {items.map((item, index) => (
            <motion.li
              layout
              key={item.id}
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={{ duration: 0.25, delay: Math.min(index * 0.025, 0.2) }}
              className="card flex flex-col p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold sm:text-lg">{loc(item.title)}</h2>
                  <p className="mt-1 text-sm text-soft">{loc(item.detail)}</p>
                </div>
                <div className="shrink-0 text-right" title={t("score")}>
                  <p className="font-display text-2xl font-semibold tabular-nums">{item.score}</p>
                  <p className="text-[11px] text-faint">{t("score")}</p>
                </div>
              </div>

              <dl className="mt-4 grid grid-cols-3 gap-2 text-sm">
                <div>
                  <dt className="text-xs text-faint">{loc("PM2.5")}</dt>
                  <dd className="font-semibold tabular-nums">{loc(`${f(item.monthly.pm25_g)} g`)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-faint">{loc("CO₂e")}</dt>
                  <dd className="font-semibold tabular-nums">
                    {loc(
                      item.monthly.co2e_kg < 0
                        ? `+${f(Math.abs(item.monthly.co2e_kg))} kg`
                        : `${f(item.monthly.co2e_kg)} kg`,
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-faint">{item.monthly.inr < 0 ? t("costsMore") : t("saves")}</dt>
                  <dd className="font-semibold tabular-nums">₹{f(Math.abs(item.monthly.inr))}</dd>
                </div>
              </dl>
              <p className="mt-1 text-xs text-faint">
                {t("perMonth")}
                {item.monthly.co2e_kg < 0 ? ` · + = ${t("co2Up")}` : ""}
              </p>

              <div className="mt-3 flex flex-wrap gap-1.5">
                <span className="chip">
                  {t("upfront")} {item.upfront_inr ? `₹${f(item.upfront_inr)}` : t("free")}
                </span>
                {item.payback_months !== null && (
                  <span className="chip">
                    {t("payback")} {f(item.payback_months, 1)} {t("months")}
                  </span>
                )}
                <span className="chip">{t(EFFORT[item.effort - 1])}</span>
                {!item.within_budget && <span className="chip border-dawn/60">{t("overBudget")}</span>}
              </div>

              <details className="mt-3 text-xs text-soft">
                <summary className="cursor-pointer font-medium">{t("howScored")}</summary>
                <p className="mt-1.5 tabular-nums">
                  {t("scoreImpact")} {item.score_parts.impact} × 50% · {t("scoreCost")} {item.score_parts.cost_fit} ×
                  30% · {t("scoreEffort")} {item.score_parts.effort} × 20%
                </p>
              </details>
            </motion.li>
          ))}
        </AnimatePresence>
      </motion.ul>
    </>
  );
}

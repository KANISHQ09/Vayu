"use client";

import { motion } from "framer-motion";
import { formatNumber } from "@/lib/aqi";
import type { MessageKey } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import type { Alternative } from "@/lib/types";

const EFFORT: MessageKey[] = ["easy", "medium", "hard"];

/** One ranked switch with its monthly savings, cost and how its score was reached. */
export function AlternativeCard({ item, index }: { item: Alternative; index: number }) {
  const { t, loc, language } = useStore();
  const f = (value: number, digits = 0) => formatNumber(value, language, digits);
  return (
    <motion.li
      layout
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
              item.monthly.co2e_kg < 0 ? `+${f(Math.abs(item.monthly.co2e_kg))} kg` : `${f(item.monthly.co2e_kg)} kg`,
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
          {t("scoreImpact")} {item.score_parts.impact} × 50% · {t("scoreCost")} {item.score_parts.cost_fit} × 30% ·{" "}
          {t("scoreEffort")} {item.score_parts.effort} × 20%
        </p>
      </details>
    </motion.li>
  );
}

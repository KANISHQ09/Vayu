"use client";

import { ArrowRight, Leaf } from "lucide-react";
import Link from "next/link";
import { formatNumber } from "@/lib/aqi";
import { useStore } from "@/lib/store";
import type { Plan } from "@/lib/types";

/** Sums up what today's routine changes and names the single best switch for this household. */
export function RoutineSummary({ plan }: { plan: Plan }) {
  const { t, loc, language } = useStore();
  const number = (value: number) => formatNumber(value, language, 0);
  const { before_24h: before, after_24h: after, impact } = plan.summary;
  const swap = plan.best_swap;

  return (
    <section aria-labelledby="routine-title" className="card mb-6 grid gap-5 p-5 md:grid-cols-2">
      <div>
        <h2 id="routine-title" className="flex items-center gap-2 font-semibold sm:text-lg">
          <Leaf size={17} className="text-clear" aria-hidden /> {t("routineTitle")}
        </h2>
        <p className="mt-3 font-display text-3xl font-semibold tabular-nums">
          {loc(`${number(before.central)} → ${number(after.central)} µg/m³`)}
        </p>
        <p className="mt-1 text-sm text-soft">
          {t("routineExposure")} · {t("labRange")} {number(after.low)}–{number(after.high)}
        </p>
        {impact.emissions && impact.emissions.co2e_kg > 0 && (
          <p className="mt-2 text-sm font-medium">
            {t("routineEmissions")} {loc(`${impact.emissions.co2e_kg} kg CO₂e`)}
          </p>
        )}
      </div>
      {swap && (
        <div className="md:border-l md:border-line md:pl-5">
          <p className="text-xs font-semibold text-faint">{t("bestSwap")}</p>
          <h3 className="mt-1 font-semibold">{loc(swap.title)}</h3>
          <p className="mt-1 text-sm text-soft">
            {t("swapAvoids")} {loc(`${number(swap.monthly.pm25_g)} g PM2.5`)} ·{" "}
            {loc(`${number(swap.monthly.co2e_kg)} kg CO₂e`)} {t("perMonth")}
          </p>
          <Link
            href="/app/alternatives"
            className="mt-2 inline-flex min-h-9 items-center gap-1 rounded-full text-sm font-semibold hover:underline"
          >
            {t("seeAllSwaps")} <ArrowRight size={15} aria-hidden />
          </Link>
        </div>
      )}
    </section>
  );
}

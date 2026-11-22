"use client";

import { motion } from "framer-motion";
import { ArrowRight, Sparkles } from "lucide-react";
import { AqiDial } from "@/components/AqiDial";
import { SmogField } from "@/components/SmogField";
import { CountUp } from "@/components/ui";
import { smogDensity } from "@/lib/aqi";
import { useStore } from "@/lib/store";
import type { AirNow, Plan } from "@/lib/types";

function ExposureCard({ plan }: { plan: Plan }) {
  const { t, loc } = useStore();
  const before = plan.summary.before_24h.central;
  const after = plan.summary.after_24h.central;
  const percent = plan.summary.impact.percent;
  return (
    <div className="rounded-xl2 border border-line bg-panel/85 p-5 backdrop-blur-md sm:p-6">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <Sparkles size={15} className="text-dawn" aria-hidden />
        {t("ifYouFollow")}
      </p>
      <div className="mt-4 flex items-end gap-5">
        <div>
          <p className="text-xs text-faint">{t("exposureNow")}</p>
          <CountUp value={before} className="font-display text-3xl font-semibold text-soft" />
        </div>
        <ArrowRight className="mb-2 text-faint" size={18} aria-hidden />
        <div>
          <p className="text-xs text-faint">{t("exposureAfter")}</p>
          <CountUp value={after} className="font-display text-5xl font-semibold leading-none" />
        </div>
        <p className="mb-1 ml-auto text-right">
          <span className="font-display text-2xl font-semibold">{Math.round(percent.central)}%</span>
          <br />
          <span className="text-xs text-faint">
            {Math.round(percent.low)}–{Math.round(percent.high)}%
          </span>
        </p>
      </div>
      <p className="mt-1 text-xs text-faint">{t("perDay")}</p>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-raised">
        <motion.div
          className="h-full rounded-full bg-clear"
          initial={{ width: "100%" }}
          animate={{ width: `${(after / before) * 100}%` }}
          transition={{ duration: 1.2, delay: 0.3, ease: [0.16, 1, 0.3, 1] }}
        />
      </div>
      <p className="mt-4 text-sm text-soft">{loc(plan.narrative)}</p>
    </div>
  );
}

/** Current air for the city beside what today's plan could change. */
export function TodayHero({ air, plan }: { air: AirNow; plan: Plan }) {
  const { t, loc, language, scale } = useStore();
  const reading = air.aqi[scale];
  return (
    <section className="grain relative overflow-hidden rounded-xl3 border border-line bg-panel">
      <SmogField density={smogDensity(air.current.pm25)} />
      <div className="relative grid gap-6 p-5 sm:p-8 md:grid-cols-[1fr_1.05fr] md:items-center">
        <div>
          <h1 className="text-sm font-medium text-soft">
            {t("todayGreeting")} <span className="text-ink">{air.city.name[language]}</span>
          </h1>
          <div className="mt-3">
            <AqiDial aqi={reading.aqi} scale={scale} />
          </div>
          <div className="mt-1 flex flex-wrap justify-center gap-1.5">
            <span className="chip bg-panel/70">{loc(`PM2.5 ${Math.round(air.current.pm25)} µg/m³`)}</span>
            <span className="chip bg-panel/70">
              {t("confidence")} {Math.round(air.confidence * 100)}%
            </span>
            <span className="chip bg-panel/70">{air.source === "demo" ? t("demoData") : t("modelEstimate")}</span>
          </div>
        </div>

        <ExposureCard plan={plan} />
      </div>
    </section>
  );
}

"use client";

import { motion } from "framer-motion";
import { ArrowRight, Droplets, Layers, Sparkles, Thermometer, Wind } from "lucide-react";
import Link from "next/link";
import { AqiDial } from "@/components/AqiDial";
import { LineChart } from "@/components/LineChart";
import { SmogField } from "@/components/SmogField";
import { CountUp, ErrorState, Notice, Reveal, Skeleton } from "@/components/ui";
import { formatDay, formatHour, smogDensity } from "@/lib/aqi";
import { useDay } from "@/lib/day";
import { useStore } from "@/lib/store";

export default function Today() {
  const { t, loc, language, scale } = useStore();
  const { plan, air, forecast, error, cached, reload } = useDay();

  if (error) return <ErrorState onRetry={reload} />;
  if (!plan || !air || !forecast) {
    return (
      <div className="space-y-4" aria-label={t("loading")}>
        <Skeleton className="h-96" />
        <Skeleton className="h-72" />
      </div>
    );
  }

  const reading = air.aqi[scale];
  const labels = forecast.hours.map((hour) => `${formatDay(hour.time, language)} ${formatHour(hour.time, language)}`);
  const before = plan.summary.before_24h.central;
  const after = plan.summary.after_24h.central;
  const percent = plan.summary.impact.percent;
  const nowHour = Number(air.current.time.slice(11, 13));
  const upcoming = [
    ...plan.items.filter((item) => item.sort_hour >= nowHour),
    ...plan.items.filter((item) => item.sort_hour < nowHour),
  ].slice(0, 3);
  const weather = [
    { icon: Thermometer, label: t("temp"), value: air.current.temperature, unit: "°C" },
    { icon: Droplets, label: t("feelsLike"), value: air.current.humidity, unit: "%" },
    { icon: Wind, label: t("wind"), value: air.current.wind, unit: "km/h" },
    { icon: Layers, label: t("mixing"), value: air.current.mixing_height, unit: "m" },
  ];

  return (
    <div className="space-y-4">
      {cached && <Notice>{t("showingCached")}</Notice>}
      {air.source === "demo" && <Notice>{t("sampleWarning")}</Notice>}
      {air.stale && <Notice>{t("staleWarning")}</Notice>}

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
        </div>
      </section>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {weather.map((item) => (
          <div key={item.label} className="card flex items-center gap-3 p-4">
            <dt className="flex min-w-0 items-center gap-2 text-xs text-faint">
              <item.icon size={16} className="shrink-0" aria-hidden />
              <span className="truncate">{item.label}</span>
            </dt>
            <dd className="ml-auto whitespace-nowrap font-semibold tabular-nums">
              {item.value === null ? "–" : loc(`${Math.round(item.value)} ${item.unit}`)}
            </dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-4 lg:grid-cols-[1.7fr_1fr]">
        <Reveal className="card p-5">
          <h2 className="font-display text-xl font-semibold">{t("forecastTitle")}</h2>
          <p className="mb-3 text-sm text-soft">{t("forecastSub")}</p>
          <LineChart
            title={t("forecastTitle")}
            labels={labels}
            tickEvery={12}
            series={[
              {
                name: loc("PM2.5"),
                values: forecast.hours.map((hour) => hour.pm25),
                color: "var(--series-1)",
                area: true,
              },
            ]}
          />
        </Reveal>
        <Reveal delay={0.05} className="card flex flex-col p-5">
          <h2 className="font-display text-xl font-semibold">{t("upNext")}</h2>
          <ul className="mt-3 flex-1 divide-y divide-line">
            {upcoming.map((item) => (
              <li key={item.id} className="py-3">
                <p className="text-xs font-medium text-faint">{item.time_window.replace("-", " – ")}</p>
                <p className="mt-0.5 text-sm font-semibold">{loc(item.title)}</p>
              </li>
            ))}
          </ul>
          <Link href="/app/plan" className="btn-primary mt-3 w-full">
            {t("seeFullPlan")} <ArrowRight size={15} aria-hidden />
          </Link>
        </Reveal>
      </div>
      <p className="px-1 text-xs text-faint">{plan.disclaimer}</p>
    </div>
  );
}

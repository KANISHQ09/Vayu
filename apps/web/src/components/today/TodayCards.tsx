"use client";

import { ArrowRight, Droplets, Layers, Thermometer, Wind } from "lucide-react";
import Link from "next/link";
import { LineChart } from "@/components/LineChart";
import { Reveal } from "@/components/ui";
import { formatDay, formatHour } from "@/lib/aqi";
import { useStore } from "@/lib/store";
import type { AirForecast, AirNow, Plan } from "@/lib/types";

export function WeatherStrip({ air }: { air: AirNow }) {
  const { t, loc } = useStore();
  const weather = [
    { icon: Thermometer, label: t("temp"), value: air.current.temperature, unit: "°C" },
    { icon: Droplets, label: t("feelsLike"), value: air.current.humidity, unit: "%" },
    { icon: Wind, label: t("wind"), value: air.current.wind, unit: "km/h" },
    { icon: Layers, label: t("mixing"), value: air.current.mixing_height, unit: "m" },
  ];
  return (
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
  );
}

export function ForecastCard({ forecast }: { forecast: AirForecast }) {
  const { t, loc, language } = useStore();
  const labels = forecast.hours.map((hour) => `${formatDay(hour.time, language)} ${formatHour(hour.time, language)}`);
  return (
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
  );
}

export function UpNextCard({ air, plan }: { air: AirNow; plan: Plan }) {
  const { t, loc } = useStore();
  const nowHour = Number(air.current.time.slice(11, 13));
  const upcoming = [
    ...plan.items.filter((item) => item.sort_hour >= nowHour),
    ...plan.items.filter((item) => item.sort_hour < nowHour),
  ].slice(0, 3);
  return (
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
  );
}

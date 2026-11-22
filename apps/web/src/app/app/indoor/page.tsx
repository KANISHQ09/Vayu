"use client";

import { motion } from "framer-motion";
import { CheckCircle2, CircleAlert, X } from "lucide-react";
import { useEffect, useState } from "react";
import { LineChart } from "@/components/LineChart";
import { SmogField } from "@/components/SmogField";
import { CountUp, ErrorState, Notice, PageHeader, Reveal, Skeleton } from "@/components/ui";
import { api } from "@/lib/api";
import { formatHour, smogDensity } from "@/lib/aqi";
import type { MessageKey } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import type { IndoorResult } from "@/lib/types";

const hoursFor = (language: string) =>
  Array.from({ length: 24 }, (_, hour) => formatHour(`2026-01-01T${String(hour).padStart(2, "0")}:00`, language));
const MYTHS: [MessageKey, MessageKey][] = [
  ["myth1", "myth1b"],
  ["myth2", "myth2b"],
  ["myth3", "myth3b"],
];

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (value: boolean) => void }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border border-line px-3.5 py-2 text-left text-sm font-medium transition hover:border-faint"
    >
      {label}
      <span
        className={`flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${on ? "justify-end bg-clear" : "justify-start bg-raised"}`}
      >
        <motion.span
          layout
          transition={{ type: "spring", stiffness: 600, damping: 32 }}
          className="h-5 w-5 rounded-full bg-panel shadow"
        />
      </span>
    </button>
  );
}

export default function IndoorLab() {
  const { t, loc, household, language } = useStore();
  const [minutes, setMinutes] = useState(30);
  const [sealed, setSealed] = useState(false);
  const [purifier, setPurifier] = useState(false);
  const [vented, setVented] = useState(false);
  const [result, setResult] = useState<IndoorResult | null>(null);
  const [error, setError] = useState(false);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!household) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      api
        .indoor(household, language, {
          windows_open_minutes: minutes,
          sealed,
          purifier_on: purifier,
          cooking_vented: vented,
        })
        .then((value) => {
          if (!cancelled) {
            setResult(value);
            setError(false);
          }
        })
        .catch(() => {
          if (!cancelled) setError(true);
        });
    }, 120);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [household, language, minutes, sealed, purifier, vented, nonce]);

  if (error && !result) return <ErrorState onRetry={() => setNonce((value) => value + 1)} />;
  if (!result || !household)
    return (
      <div className="space-y-4">
        <Skeleton className="h-16" />
        <Skeleton className="h-96" />
      </div>
    );

  const check = result.purifier;
  return (
    <>
      <PageHeader title={t("indoorTitle")} subtitle={t("indoorSub")} />
      {result.air_source === "demo" && <Notice>{t("sampleWarning")}</Notice>}

      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <section className="card space-y-2.5 p-4 sm:p-5">
          <div className="rounded-xl border border-line p-3.5">
            <label htmlFor="window" className="flex justify-between gap-2 text-sm font-medium">
              {t("windowMinutes")}
              <output className="tabular-nums">
                {minutes} {t("minutes")}
              </output>
            </label>
            <input
              id="window"
              type="range"
              min={0}
              max={120}
              step={5}
              value={minutes}
              onChange={(event) => setMinutes(Number(event.target.value))}
              className="mt-1 h-9 w-full accent-[rgb(var(--clear))]"
            />
          </div>
          <Toggle label={t("sealGaps")} on={sealed} onChange={setSealed} />
          <Toggle
            label={household.has_purifier ? t("runPurifier") : t("runDiy")}
            on={purifier}
            onChange={setPurifier}
          />
          <Toggle label={t("ventCooking")} on={vented} onChange={setVented} />
        </section>

        <section className="grain relative overflow-hidden rounded-xl2 border border-line bg-panel">
          <SmogField density={smogDensity(result.indoor_24h.central)} />
          <div className="relative grid h-full grid-cols-2 items-end gap-4 p-5 sm:p-7">
            <div>
              <p className="text-sm font-medium text-soft">{t("indoorAvg")}</p>
              <p className="mt-1 flex items-baseline gap-1.5">
                <CountUp
                  value={result.indoor_24h.central}
                  className="font-display text-6xl font-semibold leading-none sm:text-7xl"
                />
                <span className="text-sm text-soft">{loc("µg/m³")}</span>
              </p>
              <p className="mt-2 text-xs text-faint">
                {t("range")}: {Math.round(result.indoor_24h.low)} – {Math.round(result.indoor_24h.high)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-sm text-soft">{t("outdoorAvg")}</p>
              <p className="font-display text-3xl font-semibold tabular-nums">{result.outdoor_24h}</p>
              <p className="mt-2 text-xs text-faint">
                {result.indoor_share_percent}% {t("ofOutdoor")}
              </p>
            </div>
          </div>
        </section>
      </div>

      <Reveal className="card mt-4 p-5">
        <h2 className="mb-3 font-display text-xl font-semibold">{t("indoorChart")}</h2>
        <LineChart
          title={t("indoorChart")}
          labels={hoursFor(language)}
          tickEvery={3}
          series={[
            { name: t("outdoorLine"), values: result.hourly_outdoor, color: "var(--series-1)" },
            { name: t("yourUsual"), values: result.hourly_baseline, color: "var(--series-3)" },
            { name: t("thisSetup"), values: result.hourly_indoor, color: "var(--series-2)", area: false },
          ]}
        />
      </Reveal>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <Reveal className="card p-5">
          <h2 className="font-display text-xl font-semibold">{t("purifierCheck")}</h2>
          {household.has_purifier ? (
            <>
              <p className="mt-3 flex items-center gap-2 text-sm font-semibold">
                {check.adequate ? (
                  <CheckCircle2 size={18} className="text-clear" aria-hidden />
                ) : (
                  <CircleAlert size={18} className="text-dawn" aria-hidden />
                )}
                {check.adequate ? t("adequate") : t("notAdequate")}
              </p>
              <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-faint">{t("effective")}</dt>
                  <dd className="font-semibold tabular-nums">{loc(`${check.effective_cadr_m3h} m³/h`)}</dd>
                </div>
                <div>
                  <dt className="text-faint">{t("target")}</dt>
                  <dd className="font-semibold tabular-nums">{loc(`${check.target_cadr_m3h} m³/h`)}</dd>
                </div>
                <div>
                  <dt className="text-faint">{t("filterHealth")}</dt>
                  <dd className="font-semibold tabular-nums">{check.filter_health_percent}%</dd>
                </div>
                <div>
                  <dt className="text-faint">{t("cleanChanges")}</dt>
                  <dd className="font-semibold tabular-nums">{check.clean_air_changes}</dd>
                </div>
              </dl>
            </>
          ) : (
            <p className="mt-3 text-sm text-soft">{t("purifierNone")}</p>
          )}
        </Reveal>
        <Reveal delay={0.05} className="card p-5">
          <h2 className="font-display text-xl font-semibold">{t("mythTitle")}</h2>
          <ul className="mt-3 space-y-3">
            {MYTHS.map(([myth, fact]) => (
              <li key={myth} className="flex gap-2.5 text-sm">
                <X size={16} className="mt-0.5 shrink-0 text-dawn" aria-hidden />
                <span>
                  <strong className="font-semibold">{t(myth)}</strong>
                  <br />
                  <span className="text-soft">{t(fact)}</span>
                </span>
              </li>
            ))}
          </ul>
        </Reveal>
      </div>
    </>
  );
}

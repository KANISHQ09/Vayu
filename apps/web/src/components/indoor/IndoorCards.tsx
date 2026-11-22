"use client";

import { CheckCircle2, CircleAlert, X } from "lucide-react";
import { SmogField } from "@/components/SmogField";
import { CountUp, Reveal } from "@/components/ui";
import { smogDensity } from "@/lib/aqi";
import type { MessageKey } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import type { IndoorResult } from "@/lib/types";

const MYTHS: [MessageKey, MessageKey][] = [
  ["myth1", "myth1b"],
  ["myth2", "myth2b"],
  ["myth3", "myth3b"],
];

export function IndoorReadout({ result }: { result: IndoorResult }) {
  const { t, loc } = useStore();
  return (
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
  );
}

export function PurifierCard({ check, hasPurifier }: { check: IndoorResult["purifier"]; hasPurifier: boolean }) {
  const { t, loc } = useStore();
  return (
    <Reveal className="card p-5">
      <h2 className="font-display text-xl font-semibold">{t("purifierCheck")}</h2>
      {hasPurifier ? (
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
  );
}

export function MythCard() {
  const { t } = useStore();
  return (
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
  );
}

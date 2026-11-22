"use client";

import { useState } from "react";
import { IndoorControls, type IndoorSettings } from "@/components/indoor/IndoorControls";
import { IndoorReadout, MythCard, PurifierCard } from "@/components/indoor/IndoorCards";
import { LineChart } from "@/components/LineChart";
import { ErrorState, Notice, PageHeader, Reveal, Skeleton } from "@/components/ui";
import { api } from "@/lib/api";
import { formatHour } from "@/lib/aqi";
import { useStore } from "@/lib/store";
import { useAsync } from "@/lib/useAsync";

const DEBOUNCE_MS = 120;
const hoursFor = (language: string) =>
  Array.from({ length: 24 }, (_, hour) => formatHour(`2026-01-01T${String(hour).padStart(2, "0")}:00`, language));

export default function IndoorLab() {
  const { t, household, language } = useStore();
  const [settings, setSettings] = useState<IndoorSettings>({
    minutes: 30,
    sealed: false,
    purifier: false,
    vented: false,
  });
  const lab = useAsync(
    () =>
      api.indoor(household!, language, {
        windows_open_minutes: settings.minutes,
        sealed: settings.sealed,
        purifier_on: settings.purifier,
        cooking_vented: settings.vented,
      }),
    [household, language, settings],
    { delayMs: DEBOUNCE_MS, enabled: Boolean(household) },
  );
  const result = lab.data;

  if (lab.error && !result) return <ErrorState onRetry={lab.retry} />;
  if (!result || !household)
    return (
      <div className="space-y-4">
        <Skeleton className="h-16" />
        <Skeleton className="h-96" />
      </div>
    );

  return (
    <>
      <PageHeader title={t("indoorTitle")} subtitle={t("indoorSub")} />
      {result.air_source === "demo" && <Notice>{t("sampleWarning")}</Notice>}

      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <IndoorControls
          settings={settings}
          onChange={(patch) => setSettings((previous) => ({ ...previous, ...patch }))}
          hasPurifier={household.has_purifier}
        />
        <IndoorReadout result={result} />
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
        <PurifierCard check={result.purifier} hasPurifier={household.has_purifier} />
        <MythCard />
      </div>
    </>
  );
}

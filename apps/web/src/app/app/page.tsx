"use client";

import { ForecastCard, UpNextCard, WeatherStrip } from "@/components/today/TodayCards";
import { TodayHero } from "@/components/today/TodayHero";
import { ErrorState, Notice, Skeleton } from "@/components/ui";
import { useDay } from "@/lib/day";
import { useStore } from "@/lib/store";

export default function Today() {
  const { t } = useStore();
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

  return (
    <div className="space-y-4">
      {cached && <Notice>{t("showingCached")}</Notice>}
      {air.source === "demo" && <Notice>{t("sampleWarning")}</Notice>}
      {air.stale && <Notice>{t("staleWarning")}</Notice>}
      <TodayHero air={air} plan={plan} />
      <WeatherStrip air={air} />
      <div className="grid gap-4 lg:grid-cols-[1.7fr_1fr]">
        <ForecastCard forecast={forecast} />
        <UpNextCard air={air} plan={plan} />
      </div>
      <p className="px-1 text-xs text-faint">{plan.disclaimer}</p>
    </div>
  );
}

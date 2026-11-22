"use client";

import { Check, Copy } from "lucide-react";
import { useMemo } from "react";
import { EmptyJournal, JournalStats, WeekChart } from "@/components/journal/JournalParts";
import { PageHeader } from "@/components/ui";
import { useStore } from "@/lib/store";
import { useClipboard } from "@/lib/useClipboard";

function lastSevenDays() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return Array.from({ length: 7 }, (_, index) => parts.format(new Date(Date.now() - (6 - index) * 86_400_000)));
}

export default function Journal() {
  const { t, journal } = useStore();
  const { copied, copy } = useClipboard();
  const entries = useMemo(() => Object.values(journal).sort((a, b) => a.date.localeCompare(b.date)), [journal]);
  const week = useMemo(
    () =>
      lastSevenDays().map((date) => ({ date, percent: journal[date]?.percent ?? 0, logged: Boolean(journal[date]) })),
    [journal],
  );

  if (entries.length === 0) {
    return (
      <>
        <PageHeader title={t("journalTitle")} subtitle={t("journalSub")} />
        <EmptyJournal />
      </>
    );
  }

  const average = entries.reduce((sum, day) => sum + day.percent, 0) / entries.length;
  const co2 = entries.reduce((sum, day) => sum + day.co2e_kg, 0);
  const pm = entries.reduce((sum, day) => sum + day.pm25_g, 0);
  const stats = [
    { label: t("daysTracked"), value: entries.length, digits: 0, unit: "" },
    { label: t("avgCut"), value: average, digits: 0, unit: "%" },
    { label: t("co2Saved"), value: co2, digits: 1, unit: "kg" },
    { label: t("pmSaved"), value: pm, digits: 1, unit: "g" },
  ];
  const summary = `${t("shareLine")} ${Math.round(average)}% (${entries.length} ${t("daysTracked").toLowerCase()}). ${t("brand")}`;

  return (
    <>
      <PageHeader
        title={t("journalTitle")}
        subtitle={t("journalSub")}
        action={
          <button className="btn-ghost" onClick={() => copy(summary)}>
            {copied ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}
            {copied ? t("copied") : t("copySummary")}
          </button>
        }
      />
      <JournalStats stats={stats} />
      <WeekChart week={week} />
    </>
  );
}

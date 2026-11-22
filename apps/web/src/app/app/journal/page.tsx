"use client";

import { motion } from "framer-motion";
import { BookHeart, Check, Copy } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { CountUp, PageHeader, Reveal } from "@/components/ui";
import { formatDay } from "@/lib/aqi";
import { useStore } from "@/lib/store";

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
  const { t, loc, journal, language } = useStore();
  const [copied, setCopied] = useState(false);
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
        <div className="card grid place-items-center gap-4 px-6 py-16 text-center">
          <motion.span
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="grid h-14 w-14 place-items-center rounded-2xl bg-raised"
          >
            <BookHeart size={24} aria-hidden />
          </motion.span>
          <p className="max-w-sm text-soft">{t("emptyJournal")}</p>
          <Link href="/app/plan" className="btn-primary">
            {t("goToPlan")}
          </Link>
        </div>
      </>
    );
  }

  const average = entries.reduce((sum, day) => sum + day.percent, 0) / entries.length;
  const co2 = entries.reduce((sum, day) => sum + day.co2e_kg, 0);
  const pm = entries.reduce((sum, day) => sum + day.pm25_g, 0);
  const peak = Math.max(...week.map((day) => day.percent), 10);
  const stats = [
    { label: t("daysTracked"), value: entries.length, digits: 0, unit: "" },
    { label: t("avgCut"), value: average, digits: 0, unit: "%" },
    { label: t("co2Saved"), value: co2, digits: 1, unit: "kg" },
    { label: t("pmSaved"), value: pm, digits: 1, unit: "g" },
  ];

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(
        `${t("shareLine")} ${Math.round(average)}% (${entries.length} ${t("daysTracked").toLowerCase()}). ${t("brand")}`,
      );
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <>
      <PageHeader
        title={t("journalTitle")}
        subtitle={t("journalSub")}
        action={
          <button className="btn-ghost" onClick={copy}>
            {copied ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}
            {copied ? t("copied") : t("copySummary")}
          </button>
        }
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((stat, index) => (
          <Reveal key={stat.label} delay={index * 0.05} className="card p-5">
            <p className="text-xs text-faint">{stat.label}</p>
            <p className="mt-1 font-display text-4xl font-semibold">
              <CountUp value={stat.value} digits={stat.digits} />
              <span className="ml-1 font-sans text-sm font-medium text-soft">{loc(stat.unit)}</span>
            </p>
          </Reveal>
        ))}
      </div>
      <Reveal className="card mt-4 p-5">
        <h2 className="font-display text-xl font-semibold">{t("last7")}</h2>
        <div
          className="mt-6 flex h-52 items-end justify-between gap-2"
          role="img"
          aria-label={week.map((day) => `${day.date}: ${day.percent}%`).join(", ")}
        >
          {week.map((day, index) => (
            <div
              key={day.date}
              className="group flex h-full flex-1 flex-col items-center justify-end gap-1.5"
              title={`${day.date}: ${Math.round(day.percent)}%`}
            >
              {day.logged && <span className="text-xs font-semibold tabular-nums">{Math.round(day.percent)}%</span>}
              <motion.div
                className="w-full max-w-6 rounded-t bg-[var(--series-2)]"
                initial={{ height: 0 }}
                animate={{ height: day.logged ? `${Math.max(4, (day.percent / peak) * 78)}%` : "2px" }}
                transition={{ delay: index * 0.05, duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                style={day.logged ? undefined : { background: "rgb(var(--line))" }}
              />
              <span className="text-xs text-faint">{formatDay(day.date, language)}</span>
            </div>
          ))}
        </div>
      </Reveal>
    </>
  );
}

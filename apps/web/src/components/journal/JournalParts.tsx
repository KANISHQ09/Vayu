"use client";

import { motion } from "framer-motion";
import { BookHeart } from "lucide-react";
import Link from "next/link";
import { CountUp, Reveal } from "@/components/ui";
import { formatDay } from "@/lib/aqi";
import { useStore } from "@/lib/store";

export interface WeekDay {
  date: string;
  percent: number;
  logged: boolean;
}

export interface JournalStat {
  label: string;
  value: number;
  digits: number;
  unit: string;
}

export function EmptyJournal() {
  const { t } = useStore();
  return (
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
  );
}

export function JournalStats({ stats }: { stats: JournalStat[] }) {
  const { loc } = useStore();
  return (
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
  );
}

export function WeekChart({ week }: { week: WeekDay[] }) {
  const { t, language } = useStore();
  const peak = Math.max(...week.map((day) => day.percent), 10);
  return (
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
  );
}

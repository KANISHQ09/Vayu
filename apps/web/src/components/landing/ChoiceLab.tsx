"use client";

import { motion } from "framer-motion";
import { Check } from "lucide-react";
import { useState } from "react";
import { SmogField } from "@/components/SmogField";
import { CountUp, Reveal } from "@/components/ui";
import { api } from "@/lib/api";
import { smogDensity } from "@/lib/aqi";
import { SAMPLE_HOUSEHOLD, useStore } from "@/lib/store";
import type { Language, Summary } from "@/lib/types";
import { useAsync } from "@/lib/useAsync";

const CHOICES: { id: string; label: Record<Language, string> }[] = [
  { id: "PURIFIER_BEDROOM_NIGHT", label: { en: "Purifier on all night", hi: "रात भर प्यूरीफ़ायर" } },
  { id: "EXERCISE_INDOORS", label: { en: "Play indoors today", hi: "आज घर के अंदर खेलें" } },
  { id: "CAR_RECIRCULATE", label: { en: "Car AC on recirculate", hi: "कार का AC रीसर्कुलेट पर" } },
  { id: "NO_INCENSE", label: { en: "Skip the incense", hi: "अगरबत्ती न जलाएँ" } },
  { id: "COOK_EXHAUST", label: { en: "Vent while cooking", hi: "पकाते समय हवा बाहर" } },
  { id: "SEAL_GAPS", label: { en: "Seal window gaps", hi: "खिड़की की दरारें बंद" } },
];

function LabChoices({ selected, toggle }: { selected: string[]; toggle: (id: string) => void }) {
  const { language, loc } = useStore();
  return (
    <div className="mt-7 grid gap-2 sm:grid-cols-2">
      {CHOICES.map((choice) => {
        const on = selected.includes(choice.id);
        return (
          <motion.button
            key={choice.id}
            whileTap={{ scale: 0.97 }}
            aria-pressed={on}
            onClick={() => toggle(choice.id)}
            className={`flex min-h-12 items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-sm font-medium backdrop-blur-sm transition ${on ? "border-ink bg-ink text-canvas" : "border-line bg-panel/70 text-ink hover:border-faint"}`}
          >
            <span
              className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border ${on ? "border-canvas" : "border-faint"}`}
            >
              {on && <Check size={12} aria-hidden />}
            </span>
            {loc(choice.label[language])}
          </motion.button>
        );
      })}
    </div>
  );
}

function labFigures(summary: Summary | null) {
  return {
    after: summary?.after_24h.central ?? 0,
    before: summary?.before_24h.central ?? 0,
    percent: summary?.impact.percent.central ?? 0,
  };
}

function LabResult({ summary, failed }: { summary: Summary | null; failed: boolean }) {
  const { t, loc } = useStore();
  const { after, before, percent } = labFigures(summary);
  return (
    <div className="rounded-xl3 border border-line bg-panel/85 p-7 backdrop-blur-md sm:p-9">
      <p className="sr-only" role="status">
        {summary
          ? `${t("labExposure")}: ${Math.round(after)} ${loc("µg/m³")}, ${Math.round(percent)}% ${t("labLess")}`
          : ""}
      </p>
      <p className="text-sm font-medium text-soft">{t("labExposure")}</p>
      {failed ? (
        <p className="mt-6 text-soft">{t("labEngineDown")}</p>
      ) : (
        <>
          <p className="mt-3 flex items-baseline gap-2">
            <CountUp
              value={after}
              className="font-display text-7xl font-semibold leading-none tracking-tight sm:text-8xl"
            />
            <span className="text-soft">{loc("µg/m³")}</span>
          </p>
          <p className="mt-2 text-sm text-soft">
            {t("labFrom")} <span className="tabular-nums">{Math.round(before)}</span> {loc("µg/m³")}
          </p>
          <div className="mt-6 h-2.5 overflow-hidden rounded-full bg-raised">
            <motion.div
              className="h-full rounded-full bg-clear"
              animate={{ width: `${before ? Math.min(100, (after / before) * 100) : 100}%` }}
              transition={{ type: "spring", stiffness: 90, damping: 20 }}
            />
          </div>
          <div className="mt-5 flex items-end justify-between gap-4">
            <p>
              <span className="font-display text-3xl font-semibold tabular-nums">{Math.round(percent)}%</span>{" "}
              <span className="text-sm text-soft">{t("labLess")}</span>
            </p>
            {summary && (
              <p className="text-right text-xs text-faint">
                {t("labRange")}
                <br />
                <span className="tabular-nums">
                  {Math.round(summary.impact.percent.low)}–{Math.round(summary.impact.percent.high)}%
                </span>
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/** Interactive demo: toggling a habit re-runs the real engine for a sample family. */
export function ChoiceLab() {
  const { t, language } = useStore();
  const [selected, setSelected] = useState<string[]>(["PURIFIER_BEDROOM_NIGHT"]);
  const lab = useAsync(() => api.combined(SAMPLE_HOUSEHOLD, selected, language), [selected, language]);
  const summary = lab.data;
  const toggle = (id: string) =>
    setSelected((list) => (list.includes(id) ? list.filter((item) => item !== id) : [...list, id]));

  return (
    <section id="lab" className="relative overflow-hidden border-y border-line bg-panel">
      <SmogField density={summary ? smogDensity(summary.after_24h.central * 1.5) : 0.6} />
      <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 py-20 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:py-28">
        <Reveal>
          <p className="eyebrow">{t("labEyebrow")}</p>
          <h2 className="mt-3 font-display text-4xl font-semibold tracking-tight sm:text-5xl">{t("labTitle")}</h2>
          <p className="mt-4 max-w-lg text-soft">{t("labBody")}</p>
          <LabChoices selected={selected} toggle={toggle} />
        </Reveal>

        <Reveal delay={0.1}>
          <LabResult summary={summary} failed={lab.error} />
        </Reveal>
      </div>
    </section>
  );
}

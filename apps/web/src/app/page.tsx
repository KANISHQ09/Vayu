"use client";

import { motion, useScroll, useTransform } from "framer-motion";
import {
  ArrowRight,
  BadgeIndianRupee,
  Check,
  Clock3,
  FlaskConical,
  Languages,
  Lock,
  Scale as ScaleIcon,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { SmogField } from "@/components/SmogField";
import { CountUp, Logo, Reveal, Segmented } from "@/components/ui";
import { useAsync } from "@/lib/useAsync";
import { api } from "@/lib/api";
import { bandFor, smogDensity } from "@/lib/aqi";
import type { MessageKey } from "@/lib/i18n";
import { SAMPLE_HOUSEHOLD, useStore } from "@/lib/store";
import type { Language, Summary } from "@/lib/types";

const CHOICES: { id: string; label: Record<Language, string> }[] = [
  { id: "PURIFIER_BEDROOM_NIGHT", label: { en: "Purifier on all night", hi: "रात भर प्यूरीफ़ायर" } },
  { id: "EXERCISE_INDOORS", label: { en: "Play indoors today", hi: "आज घर के अंदर खेलें" } },
  { id: "CAR_RECIRCULATE", label: { en: "Car AC on recirculate", hi: "कार का AC रीसर्कुलेट पर" } },
  { id: "NO_INCENSE", label: { en: "Skip the incense", hi: "अगरबत्ती न जलाएँ" } },
  { id: "COOK_EXHAUST", label: { en: "Vent while cooking", hi: "पकाते समय हवा बाहर" } },
  { id: "SEAL_GAPS", label: { en: "Seal window gaps", hi: "खिड़की की दरारें बंद" } },
];

function ChoiceLab() {
  const { t, language, loc } = useStore();
  const [selected, setSelected] = useState<string[]>(["PURIFIER_BEDROOM_NIGHT"]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .combined(SAMPLE_HOUSEHOLD, selected, language)
      .then((result) => {
        if (!cancelled) {
          setSummary(result);
          setFailed(false);
        }
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [selected, language]);

  const toggle = (id: string) =>
    setSelected((list) => (list.includes(id) ? list.filter((item) => item !== id) : [...list, id]));
  const after = summary?.after_24h.central ?? 0;
  const before = summary?.before_24h.central ?? 0;
  const percent = summary?.impact.percent.central ?? 0;

  return (
    <section id="lab" className="relative overflow-hidden border-y border-line bg-panel">
      <SmogField density={summary ? smogDensity(after * 1.5) : 0.6} />
      <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 py-20 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:py-28">
        <Reveal>
          <p className="eyebrow">{t("labEyebrow")}</p>
          <h2 className="mt-3 font-display text-4xl font-semibold tracking-tight sm:text-5xl">{t("labTitle")}</h2>
          <p className="mt-4 max-w-lg text-soft">{t("labBody")}</p>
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
        </Reveal>

        <Reveal delay={0.1}>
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
        </Reveal>
      </div>
    </section>
  );
}

export default function Landing() {
  const { t, loc, language, update, household, ready } = useStore();
  const air = useAsync(() => api.airNow(household?.city ?? "delhi"), [household?.city]);
  const heroRef = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: heroRef, offset: ["start start", "end start"] });
  const lift = useTransform(scrollYProgress, [0, 1], [0, -70]);
  const fade = useTransform(scrollYProgress, [0, 0.8], [1, 0]);
  const density = air.data ? smogDensity(air.data.current.pm25) : 0.8;
  const reading = air.data?.aqi.cpcb;
  const band = useMemo(() => (reading ? bandFor(reading.aqi, "cpcb") : null), [reading]);
  const href = ready && household ? "/app" : "/onboarding";

  const how: [MessageKey, MessageKey][] = [
    ["how1Title", "how1Body"],
    ["how2Title", "how2Body"],
    ["how3Title", "how3Body"],
    ["how4Title", "how4Body"],
  ];
  const features = [
    { icon: Clock3, title: "feat1Title", body: "feat1Body", wide: true },
    { icon: FlaskConical, title: "feat2Title", body: "feat2Body", wide: false },
    { icon: BadgeIndianRupee, title: "feat3Title", body: "feat3Body", wide: false },
    { icon: ScaleIcon, title: "feat4Title", body: "feat4Body", wide: false },
    { icon: Languages, title: "feat5Title", body: "feat5Body", wide: false },
    { icon: Users, title: "feat7Title", body: "feat7Body", wide: false },
    { icon: Lock, title: "feat6Title", body: "feat6Body", wide: false },
  ] as const;

  return (
    <main id="main" tabIndex={-1}>
      <section ref={heroRef} className="grain relative flex min-h-[100svh] flex-col overflow-hidden">
        <SmogField density={density} />
        <nav className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <Logo />
          <div className="flex items-center gap-2">
            <Segmented
              label={t("language")}
              value={language}
              onChange={(value) => update({ language: value })}
              options={[
                { value: "en", label: "EN" },
                { value: "hi", label: "हिं" },
              ]}
            />
            <Link href={href} className="btn-primary hidden sm:inline-flex">
              {t("openApp")}
            </Link>
          </div>
        </nav>

        <motion.div
          style={{ y: lift, opacity: fade }}
          className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 pb-24 pt-10 sm:px-6"
        >
          <motion.div
            key={language}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          >
            <p className="eyebrow">{t("heroEyebrow")}</p>
            <h1 className="mt-4 max-w-4xl font-display text-5xl font-semibold leading-[1.04] tracking-tight sm:text-7xl">
              {t("heroTitle")}
            </h1>
            <p className="mt-6 max-w-xl text-lg text-soft">{t("heroBody")}</p>
          </motion.div>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href={href} className="btn-primary group">
              {ready && household ? t("openApp") : t("start")}{" "}
              <ArrowRight size={16} className="transition group-hover:translate-x-0.5" aria-hidden />
            </Link>
            <a href="#lab" className="btn-ghost backdrop-blur-sm">
              {t("seeHow")}
            </a>
          </div>
          {air.data && reading && band && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
              className="mt-10 inline-flex w-fit flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl border border-line bg-panel/75 px-4 py-3 backdrop-blur-md"
            >
              <span className="flex items-center gap-2 text-xs font-semibold text-soft">
                <span
                  className="live-dot h-2 w-2 rounded-full"
                  style={{ background: air.data.source === "demo" ? "rgb(var(--faint))" : "#2f9e5b" }}
                />
                {air.data.source === "demo" ? t("demoData") : t("modelEstimate")}
              </span>
              <span className="font-medium">{air.data.city.name[language]}</span>
              <span className="font-display text-2xl font-semibold tabular-nums">
                {loc("AQI")} {reading.aqi}
              </span>
              <span className="flex items-center gap-1.5 text-sm">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: band.fill }} />
                {t(band.key as MessageKey)}
              </span>
            </motion.div>
          )}
        </motion.div>
      </section>

      <ChoiceLab />

      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6 lg:py-28">
        <Reveal>
          <p className="eyebrow">{t("howEyebrow")}</p>
          <h2 className="mt-3 max-w-2xl font-display text-4xl font-semibold tracking-tight sm:text-5xl">
            {t("howTitle")}
          </h2>
        </Reveal>
        <ol className="mt-12 grid gap-px overflow-hidden rounded-xl2 border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
          {how.map(([title, body], index) => (
            <li key={title} className="list-none bg-panel p-6">
              <Reveal delay={index * 0.07}>
                <span className="font-display text-3xl font-semibold text-dawn">{index + 1}</span>
                <h3 className="mt-5 font-semibold">{t(title)}</h3>
                <p className="mt-1.5 text-sm text-soft">{t(body)}</p>
              </Reveal>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6 lg:pb-28">
        <Reveal>
          <p className="eyebrow">{t("featEyebrow")}</p>
          <h2 className="mt-3 max-w-2xl font-display text-4xl font-semibold tracking-tight sm:text-5xl">
            {t("featTitle")}
          </h2>
        </Reveal>
        <div className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((feature, index) => (
            <Reveal key={feature.title} delay={index * 0.05} className={feature.wide ? "lg:col-span-2" : ""}>
              <motion.article whileHover={{ y: -3 }} className="card h-full p-6">
                <feature.icon size={22} className="text-clear" aria-hidden />
                <h3 className="mt-4 font-semibold">{t(feature.title)}</h3>
                <p className="mt-1.5 text-sm text-soft">{t(feature.body)}</p>
              </motion.article>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="px-4 pb-20 sm:px-6">
        <Reveal className="grain relative mx-auto max-w-6xl overflow-hidden rounded-xl3 bg-ink px-6 py-16 text-center text-canvas sm:py-20">
          <h2 className="mx-auto max-w-3xl font-display text-4xl font-semibold tracking-tight sm:text-5xl">
            {t("ctaTitle")}
          </h2>
          <p className="mt-3 opacity-75">{t("ctaBody")}</p>
          <Link href={href} className="btn mt-7 bg-canvas text-ink hover:opacity-90">
            {t("start")} <ArrowRight size={16} aria-hidden />
          </Link>
        </Reveal>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-7 text-xs text-faint sm:px-6">
          <Logo />
          <div className="sm:text-right">
            <p>{t("footerNote")}</p>
            <p className="mt-0.5">{t("footerData")}</p>
          </div>
        </div>
      </footer>
    </main>
  );
}

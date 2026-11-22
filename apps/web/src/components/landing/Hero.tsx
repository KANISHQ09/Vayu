"use client";

import { motion, useScroll, useTransform } from "framer-motion";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useRef } from "react";
import { SmogField } from "@/components/SmogField";
import { LanguageSwitch, Logo } from "@/components/ui";
import { api } from "@/lib/api";
import { bandFor, smogDensity } from "@/lib/aqi";
import type { MessageKey } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import type { AirNow } from "@/lib/types";
import { useAsync } from "@/lib/useAsync";

function LiveAirBadge({ data }: { data: AirNow }) {
  const { t, loc, language } = useStore();
  const reading = data.aqi.cpcb;
  const band = bandFor(reading.aqi, "cpcb");
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.3 }}
      className="mt-10 inline-flex w-fit flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl border border-line bg-panel/75 px-4 py-3 backdrop-blur-md"
    >
      <span className="flex items-center gap-2 text-xs font-semibold text-soft">
        <span
          className="live-dot h-2 w-2 rounded-full"
          style={{ background: data.source === "demo" ? "rgb(var(--faint))" : "#2f9e5b" }}
        />
        {data.source === "demo" ? t("demoData") : t("modelEstimate")}
      </span>
      <span className="font-medium">{data.city.name[language]}</span>
      <span className="font-display text-2xl font-semibold tabular-nums">
        {loc("AQI")} {reading.aqi}
      </span>
      <span className="flex items-center gap-1.5 text-sm">
        <span className="h-2.5 w-2.5 rounded-full" style={{ background: band.fill }} />
        {t(band.key as MessageKey)}
      </span>
    </motion.div>
  );
}

/** Full-height opening section whose smog follows the city's live air. */
export function Hero({ href }: { href: string }) {
  const { t, household, ready } = useStore();
  const air = useAsync(() => api.airNow(household?.city ?? "delhi"), [household?.city]);
  const heroRef = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: heroRef, offset: ["start start", "end start"] });
  const lift = useTransform(scrollYProgress, [0, 1], [0, -70]);
  const fade = useTransform(scrollYProgress, [0, 0.8], [1, 0]);
  const density = air.data ? smogDensity(air.data.current.pm25) : 0.8;

  return (
    <section ref={heroRef} className="grain relative flex min-h-[100svh] flex-col overflow-hidden">
      <SmogField density={density} />
      <nav className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <Logo />
        <div className="flex items-center gap-2">
          <LanguageSwitch />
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
          key={t("heroTitle")}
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
        {air.data && <LiveAirBadge data={air.data} />}
      </motion.div>
    </section>
  );
}

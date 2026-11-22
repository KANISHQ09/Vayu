"use client";

import { motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { CityStep } from "@/components/onboarding/CityStep";
import { FamilyStep } from "@/components/onboarding/FamilyStep";
import { HomeStep } from "@/components/onboarding/HomeStep";
import { BudgetStep, DailyStep } from "@/components/onboarding/RoutineSteps";
import type { StepProps } from "@/components/onboarding/types";
import { SmogField } from "@/components/SmogField";
import { LanguageSwitch, Logo } from "@/components/ui";
import { api } from "@/lib/api";
import { FALLBACK_CITIES } from "@/lib/geo";
import type { MessageKey } from "@/lib/i18n";
import { SAMPLE_HOUSEHOLD, useStore } from "@/lib/store";
import type { Household } from "@/lib/types";
import { useAsync } from "@/lib/useAsync";

const BLANK: Household = {
  ...SAMPLE_HOUSEHOLD,
  members: [{ age_band: "adult", conditions: [], pregnant: false }],
  has_purifier: false,
  filter_age_months: 3,
  uses_incense: false,
  commute_mode: "none",
  commute_km: 8,
  budget: "under500",
  heating: "none",
};
const STEPS: [MessageKey, MessageKey][] = [
  ["stepPlace", "stepPlaceHint"],
  ["stepFamily", "stepFamilyHint"],
  ["stepHome", "stepHomeHint"],
  ["stepDaily", "stepDailyHint"],
  ["stepBudget", "stepBudgetHint"],
];

function Progress({ step }: { step: number }) {
  const { t } = useStore();
  const label = `${t("obStep")} ${step + 1} ${t("obOf")} ${STEPS.length}`;
  return (
    <div
      className="mt-6"
      role="progressbar"
      aria-valuemin={1}
      aria-valuemax={STEPS.length}
      aria-valuenow={step + 1}
      aria-valuetext={label}
      aria-label={t("obTitle")}
    >
      <div className="flex gap-1.5">
        {STEPS.map(([key], index) => (
          <div key={key} className="h-1 flex-1 overflow-hidden rounded-full bg-line">
            <motion.div
              className="h-full bg-ink"
              initial={false}
              animate={{ width: index <= step ? "100%" : "0%" }}
              transition={{ duration: 0.4 }}
            />
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs font-medium text-faint">{label}</p>
    </div>
  );
}

interface StepNavProps {
  step: number;
  canFinish: boolean;
  onMove: (delta: number) => void;
  onFinish: () => void;
}

function StepNav({ step, canFinish, onMove, onFinish }: StepNavProps) {
  const { t } = useStore();
  return (
    <footer className="sticky bottom-3 flex items-center justify-between gap-3">
      <button
        type="button"
        className="btn-ghost bg-panel/80 backdrop-blur-sm"
        disabled={step === 0}
        onClick={() => onMove(-1)}
      >
        <ArrowLeft size={16} aria-hidden /> {t("back")}
      </button>
      {step < STEPS.length - 1 ? (
        <button type="button" className="btn-primary" onClick={() => onMove(1)}>
          {t("next")} <ArrowRight size={16} aria-hidden />
        </button>
      ) : (
        <button type="button" className="btn-primary" disabled={!canFinish} onClick={onFinish}>
          {t("finish")} <ArrowRight size={16} aria-hidden />
        </button>
      )}
    </footer>
  );
}

export default function Onboarding() {
  const router = useRouter();
  const { t, update, household, ready } = useStore();
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState(1);
  const [draft, setDraft] = useState<Household>(BLANK);
  const [consent, setConsent] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstStep = useRef(true);
  const cities = useAsync(api.cities, []);

  useEffect(() => {
    if (ready && household) {
      setDraft(household);
      setConsent(true);
    }
  }, [ready, household]);

  useEffect(() => {
    if (firstStep.current) {
      firstStep.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [step]);

  const set = useCallback<StepProps["set"]>((key, value) => {
    setDraft((previous) => ({ ...previous, [key]: value }));
  }, []);
  const go = (delta: number) => {
    setDirection(delta);
    setStep((value) => value + delta);
  };
  const finish = (value: Household) => {
    update({ household: value });
    router.push("/app");
  };

  const shared = { draft, set };
  const screens: ReactNode[] = [
    <CityStep key="city" {...shared} cities={cities.data ?? FALLBACK_CITIES} />,
    <FamilyStep key="family" {...shared} />,
    <HomeStep key="home" {...shared} />,
    <DailyStep key="daily" {...shared} />,
    <BudgetStep key="budget" {...shared} consent={consent} onConsent={setConsent} />,
  ];

  return (
    <main id="main" tabIndex={-1} className="grain relative min-h-[100svh] overflow-hidden">
      <SmogField density={Math.max(0.12, 0.8 - step * 0.16)} />
      <div className="relative mx-auto flex min-h-[100svh] max-w-xl flex-col px-4 py-4 sm:px-6">
        <header className="flex items-center justify-between gap-2">
          <Logo />
          <LanguageSwitch />
        </header>

        <Progress step={step} />

        <div className="my-5 flex-1">
          <motion.section
            key={step}
            initial={{ opacity: 0, x: direction * 28 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="rounded-xl3 border border-line bg-panel/90 p-5 backdrop-blur-md sm:p-7"
          >
            <h1 ref={headingRef} tabIndex={-1} className="font-display text-3xl font-semibold tracking-tight">
              {t(STEPS[step][0])}
            </h1>
            <p className="mb-5 mt-1 text-sm text-soft">{t(STEPS[step][1])}</p>
            {screens[step]}
          </motion.section>
          {step === 0 && (
            <button
              type="button"
              onClick={() => finish(SAMPLE_HOUSEHOLD)}
              className="btn-ghost mt-3 w-full bg-panel/60 backdrop-blur-sm"
            >
              <Sparkles size={15} aria-hidden /> {t("useSample")}
            </button>
          )}
        </div>

        <StepNav step={step} canFinish={consent} onMove={go} onFinish={() => finish(draft)} />
      </div>
    </main>
  );
}

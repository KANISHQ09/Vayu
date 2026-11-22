"use client";

import { motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Plus, Sparkles, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { SmogField } from "@/components/SmogField";
import { Logo, Segmented, useAsync } from "@/components/ui";
import type { MessageKey } from "@/lib/i18n";
import { SAMPLE_HOUSEHOLD, useStore } from "@/lib/store";
import type { AgeBand, Budget, CommuteMode, Condition, Household, Language } from "@/lib/types";

const BLANK: Household = {
  ...SAMPLE_HOUSEHOLD,
  members: [{ age_band: "adult", conditions: [], pregnant: false }],
  has_purifier: false, filter_age_months: 3, uses_incense: false, commute_mode: "none", commute_km: 8, budget: "under500", heating: "none",
};
const AGES: AgeBand[] = ["infant", "child", "teen", "adult", "elder"];
const CONDITIONS: Condition[] = ["asthma", "copd", "cardiac", "allergy"];
const MODES: CommuteMode[] = ["none", "walk", "cycle", "bus", "metro", "motorbike", "auto", "petrol_car", "diesel_car", "ev"];
const BUDGETS: Budget[] = ["free", "under500", "under5000", "flexible"];
const STEPS: [MessageKey, MessageKey][] = [["stepPlace", "stepPlaceHint"], ["stepFamily", "stepFamilyHint"], ["stepHome", "stepHomeHint"], ["stepDaily", "stepDailyHint"], ["stepBudget", "stepBudgetHint"]];

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <fieldset className="mt-5 first:mt-0"><legend className="mb-2 text-sm font-semibold">{label}</legend>{children}</fieldset>;
}

function Choices<T extends string>({ value, options, onChange, columns = "grid-cols-2 sm:grid-cols-3" }: { value: T; options: { value: T; label: string }[]; onChange: (value: T) => void; columns?: string }) {
  return (
    <div className={`grid gap-2 ${columns}`}>
      {options.map((option) => (
        <button key={option.value} type="button" aria-pressed={value === option.value} onClick={() => onChange(option.value)} className={`choice ${value === option.value ? "choice-on" : ""}`}>{option.label}</button>
      ))}
    </div>
  );
}

function Slider({ value, min, max, step = 1, suffix, onChange, label }: { value: number; min: number; max: number; step?: number; suffix: string; onChange: (value: number) => void; label: string }) {
  const { loc } = useStore();
  return (
    <div className="flex items-center gap-4">
      <input aria-label={label} type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} className="h-11 flex-1 accent-[rgb(var(--clear))]" />
      <output className="w-24 text-right text-sm font-semibold tabular-nums">{value} {loc(suffix)}</output>
    </div>
  );
}

export default function Onboarding() {
  const router = useRouter();
  const { t, language, update, household, ready } = useStore();
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState(1);
  const [draft, setDraft] = useState<Household>(BLANK);
  const [consent, setConsent] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstStep = useRef(true);
  const cities = useAsync<{ id: string; name: Record<Language, string> }[]>(() => fetch("/api/v1/cities").then((response) => {
    if (!response.ok) throw new Error("unavailable");
    return response.json();
  }), []);

  useEffect(() => {
    if (ready && household) { setDraft(household); setConsent(true); }
  }, [ready, household]);

  useEffect(() => {
    if (firstStep.current) { firstStep.current = false; return; }
    headingRef.current?.focus();
  }, [step]);

  const set = <K extends keyof Household>(key: K, value: Household[K]) => setDraft((previous) => ({ ...previous, [key]: value }));
  const setMember = (index: number, patch: Partial<Household["members"][number]>) =>
    set("members", draft.members.map((member, position) => position === index ? { ...member, ...patch } : member));
  const go = (delta: number) => { setDirection(delta); setStep((value) => value + delta); };
  const finish = (value: Household) => { update({ household: value }); router.push("/app"); };
  const yesNo = [{ value: "yes" as const, label: t("yes") }, { value: "no" as const, label: t("no") }];
  const fallbackCities = [{ id: "delhi", name: { en: "Delhi-NCR", hi: "दिल्ली-एनसीआर" } }, { id: "lucknow", name: { en: "Lucknow", hi: "लखनऊ" } }, { id: "bhopal", name: { en: "Bhopal", hi: "भोपाल" } }, { id: "patna", name: { en: "Patna", hi: "पटना" } }];

  const screens: ReactNode[] = [
    <Choices key="city" columns="grid-cols-2" value={draft.city} onChange={(value) => set("city", value)}
      options={(cities.data ?? fallbackCities).map((city) => ({ value: city.id, label: city.name[language] }))} />,
    <div key="family" className="space-y-3">
      {draft.members.map((member, index) => (
        <motion.div layout key={index} initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="rounded-xl border border-line p-3">
          <div className="flex items-center gap-2">
            <select aria-label={`${t("personAge")} ${index + 1}`} value={member.age_band} onChange={(event) => setMember(index, { age_band: event.target.value as AgeBand, pregnant: false })} className="min-h-11 flex-1 rounded-lg border border-line bg-panel px-3 text-sm font-medium">
              {AGES.map((age) => <option key={age} value={age}>{t(age)}</option>)}
            </select>
            {draft.members.length > 1 && <button type="button" aria-label={`${t("remove")} ${index + 1}`} onClick={() => set("members", draft.members.filter((_, position) => position !== index))} className="grid h-11 w-11 place-items-center rounded-lg text-faint hover:bg-raised hover:text-ink"><Trash2 size={16} aria-hidden /></button>}
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {CONDITIONS.map((condition) => {
              const on = member.conditions.includes(condition);
              return <button key={condition} type="button" aria-pressed={on} onClick={() => setMember(index, { conditions: on ? member.conditions.filter((item) => item !== condition) : [...member.conditions, condition] })} className={`min-h-9 rounded-full border px-3 text-xs font-medium transition ${on ? "border-ink bg-ink text-canvas" : "border-line text-soft"}`}>{t(condition)}</button>;
            })}
            {member.age_band === "adult" && <button type="button" aria-pressed={member.pregnant} onClick={() => setMember(index, { pregnant: !member.pregnant })} className={`min-h-9 rounded-full border px-3 text-xs font-medium transition ${member.pregnant ? "border-ink bg-ink text-canvas" : "border-line text-soft"}`}>{t("pregnant")}</button>}
          </div>
        </motion.div>
      ))}
      {draft.members.length < 12 && <button type="button" className="btn-ghost w-full" onClick={() => set("members", [...draft.members, { age_band: "adult", conditions: [], pregnant: false }])}><Plus size={16} aria-hidden /> {t("addMember")}</button>}
    </div>,
    <div key="home">
      <Field label={t("homeType")}><Choices value={draft.home_type} onChange={(value) => set("home_type", value)} options={(["apartment", "independent", "informal"] as const).map((value) => ({ value, label: t(value) }))} /></Field>
      <Field label={t("roomSize")}><Slider label={t("roomSize")} value={draft.room_m2} min={6} max={40} suffix="m²" onChange={(value) => set("room_m2", value)} /></Field>
      <Field label={t("purifierQ")}><Choices columns="grid-cols-2" value={draft.has_purifier ? "yes" : "no"} onChange={(value) => set("has_purifier", value === "yes")} options={yesNo} /></Field>
      {draft.has_purifier && <>
        <Field label={t("cadr")}><Slider label={t("cadr")} value={draft.purifier_cadr} min={50} max={800} step={10} suffix="m³/h" onChange={(value) => set("purifier_cadr", value)} /></Field>
        <Field label={t("filterAge")}><Slider label={t("filterAge")} value={draft.filter_age_months} min={0} max={24} suffix={t("months")} onChange={(value) => set("filter_age_months", value)} /></Field>
      </>}
      <Field label={t("cooking")}><Choices columns="grid-cols-2 sm:grid-cols-4" value={draft.cooking_fuel} onChange={(value) => set("cooking_fuel", value)} options={(["lpg", "png", "induction", "biomass"] as const).map((value) => ({ value, label: t(value) }))} /></Field>
      <Field label={t("heatingQ")}><Choices columns="grid-cols-2 sm:grid-cols-4" value={draft.heating} onChange={(value) => set("heating", value)} options={[{ value: "none" as const, label: t("hNone") }, { value: "electric" as const, label: t("hElectric") }, { value: "gas" as const, label: t("hGas") }, { value: "coal_wood" as const, label: t("hCoal") }]} /></Field>
      <Field label={t("burnQ")}>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" aria-pressed={draft.uses_incense} onClick={() => set("uses_incense", !draft.uses_incense)} className={`choice ${draft.uses_incense ? "choice-on" : ""}`}>{t("incense")}</button>
          <button type="button" aria-pressed={draft.uses_coil} onClick={() => set("uses_coil", !draft.uses_coil)} className={`choice ${draft.uses_coil ? "choice-on" : ""}`}>{t("coil")}</button>
        </div>
      </Field>
    </div>,
    <div key="daily">
      <Field label={t("commuteQ")}><Choices value={draft.commute_mode} onChange={(value) => set("commute_mode", value)} options={MODES.map((value) => ({ value, label: t(`m_${value}` as MessageKey) }))} /></Field>
      {draft.commute_mode !== "none" && <Field label={t("commuteKm")}><Slider label={t("commuteKm")} value={draft.commute_km} min={1} max={40} suffix="km" onChange={(value) => set("commute_km", value)} /></Field>}
      <Field label={t("outdoorQ")}><Choices columns="grid-cols-2" value={draft.outdoor_routine ? "yes" : "no"} onChange={(value) => set("outdoor_routine", value === "yes")} options={yesNo} /></Field>
    </div>,
    <div key="budget">
      <Choices columns="grid-cols-2" value={draft.budget} onChange={(value) => set("budget", value)} options={BUDGETS.map((value) => ({ value, label: t(`b_${value}` as MessageKey) }))} />
      <label className="mt-6 flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3.5 text-sm text-soft">
        <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-[rgb(var(--clear))]" />
        {t("consent")}
      </label>
    </div>,
  ];

  return (
    <main id="main" tabIndex={-1} className="grain relative min-h-[100svh] overflow-hidden">
      <SmogField density={Math.max(0.12, 0.8 - step * 0.16)} />
      <div className="relative mx-auto flex min-h-[100svh] max-w-xl flex-col px-4 py-4 sm:px-6">
        <header className="flex items-center justify-between gap-2">
          <Logo />
          <Segmented label={t("language")} value={language} onChange={(value) => update({ language: value })} options={[{ value: "en", label: "EN" }, { value: "hi", label: "हिं" }]} />
        </header>

        <div className="mt-6" role="progressbar" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={step + 1} aria-valuetext={`${t("obStep")} ${step + 1} ${t("obOf")} ${STEPS.length}`} aria-label={t("obTitle")}>
          <div className="flex gap-1.5">{STEPS.map((_, index) => (
            <div key={index} className="h-1 flex-1 overflow-hidden rounded-full bg-line">
              <motion.div className="h-full bg-ink" initial={false} animate={{ width: index <= step ? "100%" : "0%" }} transition={{ duration: 0.4 }} />
            </div>
          ))}</div>
          <p className="mt-2 text-xs font-medium text-faint">{t("obStep")} {step + 1} {t("obOf")} {STEPS.length}</p>
        </div>

        <div className="my-5 flex-1">
          <motion.section key={step} initial={{ opacity: 0, x: direction * 28 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="rounded-xl3 border border-line bg-panel/90 p-5 backdrop-blur-md sm:p-7">
            <h1 ref={headingRef} tabIndex={-1} className="font-display text-3xl font-semibold tracking-tight">{t(STEPS[step][0])}</h1>
            <p className="mb-5 mt-1 text-sm text-soft">{t(STEPS[step][1])}</p>
            {screens[step]}
          </motion.section>
          {step === 0 && (
            <button type="button" onClick={() => { update({ household: SAMPLE_HOUSEHOLD }); router.push("/app"); }} className="btn-ghost mt-3 w-full bg-panel/60 backdrop-blur-sm"><Sparkles size={15} aria-hidden /> {t("useSample")}</button>
          )}
        </div>

        <footer className="sticky bottom-3 flex items-center justify-between gap-3">
          <button type="button" className="btn-ghost bg-panel/80 backdrop-blur-sm" disabled={step === 0} onClick={() => go(-1)}><ArrowLeft size={16} aria-hidden /> {t("back")}</button>
          {step < STEPS.length - 1
            ? <button type="button" className="btn-primary" onClick={() => go(1)}>{t("next")} <ArrowRight size={16} aria-hidden /></button>
            : <button type="button" className="btn-primary" disabled={!consent} onClick={() => finish(draft)}>{t("finish")} <ArrowRight size={16} aria-hidden /></button>}
        </footer>
      </div>
    </main>
  );
}

"use client";

import { motion } from "framer-motion";
import { Building2, Check, Copy, GraduationCap, Share2, ShieldCheck, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { CountUp, ErrorState, Notice, PageHeader, Reveal, Skeleton } from "@/components/ui";
import { api } from "@/lib/api";
import { bandFor } from "@/lib/aqi";
import type { MessageKey } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import type { CommunityAdvisory, GroupType, PledgeId } from "@/lib/types";

const GROUPS: { value: GroupType; label: MessageKey; icon: typeof Users }[] = [
  { value: "rwa", label: "groupRwa", icon: Building2 },
  { value: "school", label: "groupSchool", icon: GraduationCap },
  { value: "workplace", label: "groupWork", icon: Users },
];
const PLEDGES: { value: PledgeId; label: MessageKey }[] = [
  { value: "ALT_NO_BURN_LEAVES", label: "pledgeBurn" },
  { value: "ALT_NO_IDLE", label: "pledgeIdle" },
  { value: "ALT_COMPOST", label: "pledgeCompost" },
  { value: "ALT_LOCAL_BUY", label: "pledgeErrands" },
];

export default function Community() {
  const { t, loc, household, language } = useStore();
  const [group, setGroup] = useState<GroupType>("rwa");
  const [households, setHouseholds] = useState(100);
  const [participation, setParticipation] = useState(50);
  const [pledges, setPledges] = useState<PledgeId[]>(["ALT_NO_BURN_LEAVES", "ALT_NO_IDLE"]);
  const [result, setResult] = useState<CommunityAdvisory | null>(null);
  const [error, setError] = useState(false);
  const [copied, setCopied] = useState(false);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!household) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      api
        .community({
          city: household.city,
          group_type: group,
          households,
          participation_percent: participation,
          pledges,
          language,
        })
        .then((value) => {
          if (!cancelled) {
            setResult(value);
            setError(false);
          }
        })
        .catch(() => {
          if (!cancelled) setError(true);
        });
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [household, group, households, participation, pledges, language, nonce]);

  if (error && !result) return <ErrorState onRetry={() => setNonce((value) => value + 1)} />;
  if (!result)
    return (
      <div className="space-y-4">
        <Skeleton className="h-16" />
        <Skeleton className="h-80" />
      </div>
    );

  const shareText = loc(result.share_text);
  const togglePledge = (id: PledgeId) =>
    setPledges((list) => (list.includes(id) ? list.filter((item) => item !== id) : [...list, id]));
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <>
      <PageHeader title={t("commTitle")} subtitle={t("commSub")} />
      {!result.air_available && <Notice>{t("sampleWarning")}</Notice>}

      <fieldset className="mb-4">
        <legend className="mb-2 text-sm font-semibold">{t("commGroup")}</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {GROUPS.map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={group === item.value}
              onClick={() => setGroup(item.value)}
              className={`choice ${group === item.value ? "choice-on" : ""}`}
            >
              <item.icon size={17} aria-hidden /> {t(item.label)}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 lg:grid-cols-2">
        <Reveal className="card flex flex-col p-5">
          <p className="eyebrow">{t("commAdvisory")}</p>
          <h2 className="mt-1 font-display text-2xl font-semibold">{loc(result.title)}</h2>
          <p className="mt-2 flex items-center gap-2 text-sm font-semibold">
            {result.aqi !== null && (
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ background: bandFor(result.aqi, "cpcb").fill }}
                aria-hidden
              />
            )}
            {loc(result.headline)}
          </p>
          <ul className="mt-4 flex-1 space-y-2.5">
            {result.steps.map((step) => (
              <li key={step} className="flex gap-2.5 text-sm text-soft">
                <Check size={16} className="mt-0.5 shrink-0 text-clear" aria-hidden />
                {loc(step)}
              </li>
            ))}
          </ul>
          <div className="mt-5 flex flex-wrap gap-2">
            <a
              href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
              target="_blank"
              rel="noreferrer"
              className="btn-primary"
            >
              <Share2 size={15} aria-hidden /> {t("commShare")}
            </a>
            <button type="button" className="btn-ghost" onClick={copy}>
              {copied ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}
              {copied ? t("copied") : t("commCopy")}
            </button>
          </div>
          <p className="sr-only" role="status">
            {copied ? t("copied") : ""}
          </p>
        </Reveal>

        <Reveal delay={0.05} className="card p-5">
          <p className="eyebrow">{t("commPledge")}</p>
          <h2 className="mt-1 font-display text-2xl font-semibold">{t("commResult")}</h2>

          <label htmlFor="households" className="mt-4 flex justify-between gap-2 text-sm font-medium">
            {t("commHouseholds")}
            <output htmlFor="households" className="tabular-nums">
              {households}
            </output>
          </label>
          <input
            id="households"
            type="range"
            min={10}
            max={2000}
            step={10}
            value={households}
            onChange={(event) => setHouseholds(Number(event.target.value))}
            className="h-9 w-full accent-[rgb(var(--clear))]"
          />
          <label htmlFor="participation" className="mt-1 flex justify-between gap-2 text-sm font-medium">
            {t("commParticipation")}
            <output htmlFor="participation" className="tabular-nums">
              {participation}%
            </output>
          </label>
          <input
            id="participation"
            type="range"
            min={10}
            max={100}
            step={5}
            value={participation}
            onChange={(event) => setParticipation(Number(event.target.value))}
            className="h-9 w-full accent-[rgb(var(--clear))]"
          />

          <fieldset className="mt-3">
            <legend className="mb-2 text-sm font-semibold">{t("commPledges")}</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {PLEDGES.map((pledge) => {
                const on = pledges.includes(pledge.value);
                return (
                  <motion.button
                    key={pledge.value}
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    aria-pressed={on}
                    onClick={() => togglePledge(pledge.value)}
                    className={`choice justify-start text-left ${on ? "choice-on" : ""}`}
                  >
                    <span
                      className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border ${on ? "border-canvas" : "border-faint"}`}
                    >
                      {on && <Check size={12} aria-hidden />}
                    </span>
                    {t(pledge.label)}
                  </motion.button>
                );
              })}
            </div>
          </fieldset>

          {pledges.length === 0 ? (
            <p className="mt-4 text-sm text-soft">{t("commNoPledge")}</p>
          ) : (
            <dl className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-raised/60 p-4">
              <div>
                <dt className="text-xs text-soft">{t("commPm")}</dt>
                <dd className="font-display text-3xl font-semibold">
                  <CountUp value={result.impact.pm25_kg_month} digits={1} />{" "}
                  <span className="font-sans text-sm font-medium text-soft">{loc("kg")}</span>
                </dd>
              </div>
              <div>
                <dt className="text-xs text-soft">{t("commCo2")}</dt>
                <dd className="font-display text-3xl font-semibold">
                  <CountUp value={result.impact.co2e_kg_month} />{" "}
                  <span className="font-sans text-sm font-medium text-soft">{loc("kg")}</span>
                </dd>
              </div>
            </dl>
          )}
          <p className="sr-only" role="status">
            {pledges.length
              ? `${t("commPm")}: ${result.impact.pm25_kg_month} ${loc("kg")}. ${t("commCo2")}: ${result.impact.co2e_kg_month} ${loc("kg")}.`
              : ""}
          </p>
          <p className="mt-2 text-xs text-faint">
            {result.impact.adopting_households} {t("commAdopting")}. {result.impact.assumptions.join(". ")}.
          </p>
        </Reveal>
      </div>
      <p className="mt-4 flex items-start gap-2 px-1 text-xs text-faint">
        <ShieldCheck size={14} className="mt-px shrink-0" aria-hidden />
        {t("commPrivacy")}
      </p>
    </>
  );
}

"use client";

import { motion } from "framer-motion";
import { Check } from "lucide-react";
import { CountUp, Reveal } from "@/components/ui";
import type { MessageKey } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import type { CommunityAdvisory, PledgeId } from "@/lib/types";

const PLEDGES: { value: PledgeId; label: MessageKey }[] = [
  { value: "ALT_NO_BURN_LEAVES", label: "pledgeBurn" },
  { value: "ALT_NO_IDLE", label: "pledgeIdle" },
  { value: "ALT_COMPOST", label: "pledgeCompost" },
  { value: "ALT_LOCAL_BUY", label: "pledgeErrands" },
];

interface RangeFieldProps {
  id: string;
  label: string;
  shown: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}

function RangeField({ id, label, shown, value, min, max, step, onChange }: RangeFieldProps) {
  return (
    <>
      <label htmlFor={id} className="mt-3 flex justify-between gap-2 text-sm font-medium">
        {label}
        <output htmlFor={id} className="tabular-nums">
          {shown}
        </output>
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-9 w-full accent-[rgb(var(--clear))]"
      />
    </>
  );
}

function PledgePicker({ pledges, togglePledge }: { pledges: PledgeId[]; togglePledge: (id: PledgeId) => void }) {
  const { t } = useStore();
  return (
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
  );
}

function CollectiveImpact({ result, pledges }: { result: CommunityAdvisory; pledges: PledgeId[] }) {
  const { t, loc } = useStore();
  return (
    <>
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
    </>
  );
}

interface PledgePanelProps {
  result: CommunityAdvisory;
  households: number;
  setHouseholds: (value: number) => void;
  participation: number;
  setParticipation: (value: number) => void;
  pledges: PledgeId[];
  togglePledge: (id: PledgeId) => void;
}

/** Group size, participation and pledges, with the collective impact they add up to. */
export function PledgePanel({
  result,
  households,
  setHouseholds,
  participation,
  setParticipation,
  pledges,
  togglePledge,
}: PledgePanelProps) {
  const { t } = useStore();
  return (
    <Reveal delay={0.05} className="card p-5">
      <p className="eyebrow">{t("commPledge")}</p>
      <h2 className="mt-1 font-display text-2xl font-semibold">{t("commResult")}</h2>
      <RangeField
        id="households"
        label={t("commHouseholds")}
        shown={String(households)}
        value={households}
        min={10}
        max={2000}
        step={10}
        onChange={setHouseholds}
      />
      <RangeField
        id="participation"
        label={t("commParticipation")}
        shown={`${participation}%`}
        value={participation}
        min={10}
        max={100}
        step={5}
        onChange={setParticipation}
      />
      <PledgePicker pledges={pledges} togglePledge={togglePledge} />
      <CollectiveImpact result={result} pledges={pledges} />
    </Reveal>
  );
}

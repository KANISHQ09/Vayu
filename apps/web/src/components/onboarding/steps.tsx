"use client";

import { motion } from "framer-motion";
import { LocateFixed, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { nearestCity } from "@/lib/geo";
import type { MessageKey } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import type { AgeBand, Budget, City, CommuteMode, Condition, Household, Member } from "@/lib/types";
import { Choices, Field, Slider, Toggle } from "./fields";

const AGES: AgeBand[] = ["infant", "child", "teen", "adult", "elder"];
const CONDITIONS: Condition[] = ["asthma", "copd", "cardiac", "allergy"];
const MODES: CommuteMode[] = [
  "none",
  "walk",
  "cycle",
  "bus",
  "metro",
  "motorbike",
  "auto",
  "petrol_car",
  "diesel_car",
  "ev",
];
const BUDGETS: Budget[] = ["free", "under500", "under5000", "flexible"];
const MAX_MEMBERS = 12;
const LOCATION_TIMEOUT_MS = 8000;
const LOCATION_MAX_AGE_MS = 600_000;
const NEW_MEMBER: Member = { age_band: "adult", conditions: [], pregnant: false };

export interface StepProps {
  draft: Household;
  set: <K extends keyof Household>(key: K, value: Household[K]) => void;
}

type LocationStatus = "idle" | "locating" | "found" | "far" | "denied";
const LOCATION_MESSAGE: Partial<Record<LocationStatus, MessageKey>> = {
  locating: "locating",
  far: "locationFar",
  denied: "locationDenied",
};

export function CityStep({ draft, set, cities }: StepProps & { cities: City[] }) {
  const { t, language } = useStore();
  const [status, setStatus] = useState<LocationStatus>("idle");
  const [foundName, setFoundName] = useState("");

  const locate = () => {
    if (!("geolocation" in navigator)) {
      setStatus("denied");
      return;
    }
    setStatus("locating");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const city = nearestCity(coords.latitude, coords.longitude, cities);
        if (!city) {
          setStatus("far");
          return;
        }
        set("city", city.id);
        setFoundName(city.name[language]);
        setStatus("found");
      },
      () => setStatus("denied"),
      { enableHighAccuracy: false, timeout: LOCATION_TIMEOUT_MS, maximumAge: LOCATION_MAX_AGE_MS },
    );
  };

  const messageKey = LOCATION_MESSAGE[status];
  return (
    <>
      <button type="button" className="btn-ghost mb-1 w-full" disabled={status === "locating"} onClick={locate}>
        <LocateFixed size={16} aria-hidden /> {t("useLocation")}
      </button>
      <p className="mb-3 min-h-5 text-xs text-soft" role="status">
        {status === "found" ? `${t("locationFound")} ${foundName}` : messageKey ? t(messageKey) : t("locationPrivacy")}
      </p>
      <Choices
        columns="grid-cols-2 sm:grid-cols-3"
        value={draft.city}
        onChange={(value) => set("city", value)}
        options={cities.map((city) => ({ value: city.id, label: city.name[language] }))}
      />
    </>
  );
}

function MemberCard({
  member,
  index,
  removable,
  onChange,
  onRemove,
}: {
  member: Member;
  index: number;
  removable: boolean;
  onChange: (patch: Partial<Member>) => void;
  onRemove: () => void;
}) {
  const { t } = useStore();
  const pill = (on: boolean) =>
    `min-h-9 rounded-full border px-3 text-xs font-medium transition ${
      on ? "border-ink bg-ink text-canvas" : "border-line text-soft"
    }`;
  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      className="rounded-xl border border-line p-3"
    >
      <div className="flex items-center gap-2">
        <select
          aria-label={`${t("personAge")} ${index + 1}`}
          value={member.age_band}
          onChange={(event) => onChange({ age_band: event.target.value as AgeBand, pregnant: false })}
          className="min-h-11 flex-1 rounded-lg border border-line bg-panel px-3 text-sm font-medium"
        >
          {AGES.map((age) => (
            <option key={age} value={age}>
              {t(age)}
            </option>
          ))}
        </select>
        {removable && (
          <button
            type="button"
            aria-label={`${t("remove")} ${index + 1}`}
            onClick={onRemove}
            className="grid h-11 w-11 place-items-center rounded-lg text-faint hover:bg-raised hover:text-ink"
          >
            <Trash2 size={16} aria-hidden />
          </button>
        )}
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {CONDITIONS.map((condition) => {
          const on = member.conditions.includes(condition);
          const conditions = on
            ? member.conditions.filter((item) => item !== condition)
            : [...member.conditions, condition];
          return (
            <button
              key={condition}
              type="button"
              aria-pressed={on}
              onClick={() => onChange({ conditions })}
              className={pill(on)}
            >
              {t(condition)}
            </button>
          );
        })}
        {member.age_band === "adult" && (
          <button
            type="button"
            aria-pressed={member.pregnant}
            onClick={() => onChange({ pregnant: !member.pregnant })}
            className={pill(member.pregnant)}
          >
            {t("pregnant")}
          </button>
        )}
      </div>
    </motion.div>
  );
}

export function FamilyStep({ draft, set }: StepProps) {
  const { t } = useStore();
  const patchMember = (index: number, patch: Partial<Member>) =>
    set(
      "members",
      draft.members.map((member, position) => (position === index ? { ...member, ...patch } : member)),
    );
  return (
    <div className="space-y-3">
      {draft.members.map((member, index) => (
        <MemberCard
          key={index}
          member={member}
          index={index}
          removable={draft.members.length > 1}
          onChange={(patch) => patchMember(index, patch)}
          onRemove={() =>
            set(
              "members",
              draft.members.filter((_, position) => position !== index),
            )
          }
        />
      ))}
      {draft.members.length < MAX_MEMBERS && (
        <button
          type="button"
          className="btn-ghost w-full"
          onClick={() => set("members", [...draft.members, NEW_MEMBER])}
        >
          <Plus size={16} aria-hidden /> {t("addMember")}
        </button>
      )}
    </div>
  );
}

export function HomeStep({ draft, set }: StepProps) {
  const { t } = useStore();
  const yesNo = [
    { value: "yes" as const, label: t("yes") },
    { value: "no" as const, label: t("no") },
  ];
  return (
    <div>
      <Field label={t("homeType")}>
        <Choices
          value={draft.home_type}
          onChange={(value) => set("home_type", value)}
          options={(["apartment", "independent", "informal"] as const).map((value) => ({ value, label: t(value) }))}
        />
      </Field>
      <Field label={t("roomSize")}>
        <Slider
          label={t("roomSize")}
          value={draft.room_m2}
          min={6}
          max={40}
          suffix="m²"
          onChange={(value) => set("room_m2", value)}
        />
      </Field>
      <Field label={t("purifierQ")}>
        <Choices
          columns="grid-cols-2"
          value={draft.has_purifier ? "yes" : "no"}
          onChange={(value) => set("has_purifier", value === "yes")}
          options={yesNo}
        />
      </Field>
      {draft.has_purifier && (
        <>
          <Field label={t("cadr")}>
            <Slider
              label={t("cadr")}
              value={draft.purifier_cadr}
              min={50}
              max={800}
              step={10}
              suffix="m³/h"
              onChange={(value) => set("purifier_cadr", value)}
            />
          </Field>
          <Field label={t("filterAge")}>
            <Slider
              label={t("filterAge")}
              value={draft.filter_age_months}
              min={0}
              max={24}
              suffix={t("months")}
              onChange={(value) => set("filter_age_months", value)}
            />
          </Field>
        </>
      )}
      <Field label={t("cooking")}>
        <Choices
          columns="grid-cols-2 sm:grid-cols-4"
          value={draft.cooking_fuel}
          onChange={(value) => set("cooking_fuel", value)}
          options={(["lpg", "png", "induction", "biomass"] as const).map((value) => ({ value, label: t(value) }))}
        />
      </Field>
      <Field label={t("heatingQ")}>
        <Choices
          columns="grid-cols-2 sm:grid-cols-4"
          value={draft.heating}
          onChange={(value) => set("heating", value)}
          options={[
            { value: "none" as const, label: t("hNone") },
            { value: "electric" as const, label: t("hElectric") },
            { value: "gas" as const, label: t("hGas") },
            { value: "coal_wood" as const, label: t("hCoal") },
          ]}
        />
      </Field>
      <Field label={t("burnQ")}>
        <div className="grid grid-cols-2 gap-2">
          <Toggle
            on={draft.uses_incense}
            label={t("incense")}
            onClick={() => set("uses_incense", !draft.uses_incense)}
          />
          <Toggle on={draft.uses_coil} label={t("coil")} onClick={() => set("uses_coil", !draft.uses_coil)} />
        </div>
      </Field>
    </div>
  );
}

export function DailyStep({ draft, set }: StepProps) {
  const { t } = useStore();
  const yesNo = [
    { value: "yes" as const, label: t("yes") },
    { value: "no" as const, label: t("no") },
  ];
  return (
    <div>
      <Field label={t("commuteQ")}>
        <Choices
          value={draft.commute_mode}
          onChange={(value) => set("commute_mode", value)}
          options={MODES.map((value) => ({ value, label: t(`m_${value}` as MessageKey) }))}
        />
      </Field>
      {draft.commute_mode !== "none" && (
        <Field label={t("commuteKm")}>
          <Slider
            label={t("commuteKm")}
            value={draft.commute_km}
            min={1}
            max={40}
            suffix="km"
            onChange={(value) => set("commute_km", value)}
          />
        </Field>
      )}
      <Field label={t("outdoorQ")}>
        <Choices
          columns="grid-cols-2"
          value={draft.outdoor_routine ? "yes" : "no"}
          onChange={(value) => set("outdoor_routine", value === "yes")}
          options={yesNo}
        />
      </Field>
    </div>
  );
}

export function BudgetStep({
  draft,
  set,
  consent,
  onConsent,
}: StepProps & { consent: boolean; onConsent: (value: boolean) => void }) {
  const { t } = useStore();
  return (
    <div>
      <Choices
        columns="grid-cols-2"
        value={draft.budget}
        onChange={(value) => set("budget", value)}
        options={BUDGETS.map((value) => ({ value, label: t(`b_${value}` as MessageKey) }))}
      />
      <label className="mt-6 flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3.5 text-sm text-soft">
        <input
          type="checkbox"
          checked={consent}
          onChange={(event) => onConsent(event.target.checked)}
          className="mt-0.5 h-5 w-5 shrink-0 accent-[rgb(var(--clear))]"
        />
        {t("consent")}
      </label>
    </div>
  );
}

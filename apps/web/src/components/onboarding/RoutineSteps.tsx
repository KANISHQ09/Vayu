"use client";

import type { MessageKey } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import type { Budget, CommuteMode } from "@/lib/types";
import { Choices, Field, Slider, useYesNo } from "./fields";
import type { StepProps } from "./types";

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

export function DailyStep({ draft, set }: StepProps) {
  const { t } = useStore();
  const yesNo = useYesNo();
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

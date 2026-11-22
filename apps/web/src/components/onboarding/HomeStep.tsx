"use client";

import { useStore } from "@/lib/store";
import { Choices, Field, Slider, Toggle, useYesNo } from "./fields";
import type { StepProps } from "./types";

function PurifierFields({ draft, set }: StepProps) {
  const { t } = useStore();
  return (
    <>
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
    </>
  );
}

function EnergyFields({ draft, set }: StepProps) {
  const { t } = useStore();
  return (
    <>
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
    </>
  );
}

export function HomeStep({ draft, set }: StepProps) {
  const { t } = useStore();
  const yesNo = useYesNo();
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
      <PurifierFields draft={draft} set={set} />
      <EnergyFields draft={draft} set={set} />
    </div>
  );
}

"use client";

import { motion } from "framer-motion";
import { useStore } from "@/lib/store";

export interface IndoorSettings {
  minutes: number;
  sealed: boolean;
  purifier: boolean;
  vented: boolean;
}

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (value: boolean) => void }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border border-line px-3.5 py-2 text-left text-sm font-medium transition hover:border-faint"
    >
      {label}
      <span
        className={`flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${on ? "justify-end bg-clear" : "justify-start bg-raised"}`}
      >
        <motion.span
          layout
          transition={{ type: "spring", stiffness: 600, damping: 32 }}
          className="h-5 w-5 rounded-full bg-panel shadow"
        />
      </span>
    </button>
  );
}

interface ControlsProps {
  settings: IndoorSettings;
  onChange: (patch: Partial<IndoorSettings>) => void;
  hasPurifier: boolean;
}

/** The what-if controls for the Indoor Air Lab. */
export function IndoorControls({ settings, onChange, hasPurifier }: ControlsProps) {
  const { t } = useStore();
  const { minutes, sealed, purifier, vented } = settings;
  return (
    <section className="card space-y-2.5 p-4 sm:p-5">
      <div className="rounded-xl border border-line p-3.5">
        <label htmlFor="window" className="flex justify-between gap-2 text-sm font-medium">
          {t("windowMinutes")}
          <output className="tabular-nums">
            {minutes} {t("minutes")}
          </output>
        </label>
        <input
          id="window"
          type="range"
          min={0}
          max={120}
          step={5}
          value={minutes}
          onChange={(event) => onChange({ minutes: Number(event.target.value) })}
          className="mt-1 h-9 w-full accent-[rgb(var(--clear))]"
        />
      </div>
      <Toggle label={t("sealGaps")} on={sealed} onChange={(value) => onChange({ sealed: value })} />
      <Toggle
        label={hasPurifier ? t("runPurifier") : t("runDiy")}
        on={purifier}
        onChange={(value) => onChange({ purifier: value })}
      />
      <Toggle label={t("ventCooking")} on={vented} onChange={(value) => onChange({ vented: value })} />
    </section>
  );
}

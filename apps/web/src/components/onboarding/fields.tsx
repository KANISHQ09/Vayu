"use client";

import type { ReactNode } from "react";
import { useStore } from "@/lib/store";

export interface Option<T extends string> {
  value: T;
  label: string;
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <fieldset className="mt-5 first:mt-0">
      <legend className="mb-2 text-sm font-semibold">{label}</legend>
      {children}
    </fieldset>
  );
}

interface ChoicesProps<T extends string> {
  value: T;
  options: Option<T>[];
  onChange: (value: T) => void;
  columns?: string;
}

export function Choices<T extends string>({
  value,
  options,
  onChange,
  columns = "grid-cols-2 sm:grid-cols-3",
}: ChoicesProps<T>) {
  return (
    <div className={`grid gap-2 ${columns}`}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={`choice ${value === option.value ? "choice-on" : ""}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

interface SliderProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix: string;
  onChange: (value: number) => void;
  label: string;
}

export function Slider({ value, min, max, step = 1, suffix, onChange, label }: SliderProps) {
  const { loc } = useStore();
  return (
    <div className="flex items-center gap-4">
      <input
        aria-label={label}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-11 flex-1 accent-[rgb(var(--clear))]"
      />
      <output className="w-24 text-right text-sm font-semibold tabular-nums">
        {value} {loc(suffix)}
      </output>
    </div>
  );
}

export function Toggle({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={`choice ${on ? "choice-on" : ""}`}>
      {label}
    </button>
  );
}

/** Localised yes and no options for two-way questions. */
export function useYesNo() {
  const { t } = useStore();
  return [
    { value: "yes" as const, label: t("yes") },
    { value: "no" as const, label: t("no") },
  ];
}

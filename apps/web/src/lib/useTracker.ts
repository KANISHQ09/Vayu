"use client";

import { useCallback } from "react";
import { api } from "./api";
import { useDay } from "./day";
import { useStore } from "./store";

/** Tracks completed plan steps and records their combined, engine-computed impact. */
export function useTracker() {
  const { household, language, done, journal, update } = useStore();
  const { plan } = useDay();
  const date = plan?.date ?? "";
  const completed = done[date] ?? [];

  const toggle = useCallback(
    async (actionId: string) => {
      if (!household || !date) return;
      const current = done[date] ?? [];
      const next = current.includes(actionId) ? current.filter((id) => id !== actionId) : [...current, actionId];
      update({ done: { ...done, [date]: next } });

      const measurable = next.filter((id) => plan?.items.find((item) => item.action_id === id && !item.info_only));
      if (next.length === 0 || measurable.length === 0) {
        const rest = { ...journal };
        delete rest[date];
        update({ journal: rest });
        return;
      }
      try {
        const result = await api.combined(household, measurable, language);
        update({
          journal: {
            ...journal,
            [date]: {
              date,
              actions: next.length,
              percent: result.impact.percent.central,
              avoided_24h: result.impact.delta_24h_pm25.central,
              co2e_kg: result.impact.emissions?.co2e_kg ?? 0,
              pm25_g: result.impact.emissions?.pm25_g ?? 0,
            },
          },
        });
      } catch {
        // The tick is saved. The journal entry refreshes the next time a step changes online.
      }
    },
    [household, language, date, done, journal, plan, update],
  );

  return { completed, toggle };
}

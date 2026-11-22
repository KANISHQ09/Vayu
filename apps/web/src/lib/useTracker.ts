"use client";

import { useCallback } from "react";
import { api } from "./api";
import { useDay } from "./day";
import { useStore } from "./store";
import type { JournalDay, Plan, Summary } from "./types";

function toggled(list: string[], id: string) {
  return list.includes(id) ? list.filter((item) => item !== id) : [...list, id];
}

function measurableIds(ids: string[], plan: Plan | null) {
  return ids.filter((id) => plan?.items.some((item) => item.action_id === id && !item.info_only));
}

function journalEntry(date: string, actions: number, { impact }: Summary): JournalDay {
  return {
    date,
    actions,
    percent: impact.percent.central,
    avoided_24h: impact.delta_24h_pm25.central,
    co2e_kg: impact.emissions?.co2e_kg ?? 0,
    pm25_g: impact.emissions?.pm25_g ?? 0,
  };
}

/** Tracks completed plan steps and records their combined, engine-computed impact. */
export function useTracker() {
  const { household, language, done, journal, update } = useStore();
  const { plan } = useDay();
  const date = plan?.date ?? "";
  const completed = done[date] ?? [];

  const toggle = useCallback(
    async (actionId: string) => {
      if (!household || !date) return;
      const next = toggled(done[date] ?? [], actionId);
      update({ done: { ...done, [date]: next } });

      const measurable = measurableIds(next, plan);
      if (measurable.length === 0) {
        const rest = { ...journal };
        delete rest[date];
        update({ journal: rest });
        return;
      }
      try {
        const result = await api.combined(household, measurable, language);
        update({ journal: { ...journal, [date]: journalEntry(date, next.length, result) } });
      } catch {
        // The tick is saved. The journal entry refreshes the next time a step changes online.
      }
    },
    [household, language, date, done, journal, plan, update],
  );

  return { completed, toggle };
}

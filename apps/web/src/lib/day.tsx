"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "./api";
import { isRecord, readRecord } from "./storage";
import { useStore } from "./store";
import type { AirForecast, AirNow, Plan } from "./types";

const CACHE_KEY = "vayu.lastPlan";

interface CachedDay {
  plan: Plan;
  air: AirNow;
  forecast: AirForecast;
}

/** Returns the last saved day for this language, if it is complete. */
function readCachedDay(language: string): CachedDay | null {
  const saved = readRecord(CACHE_KEY);
  if (!saved || saved.language !== language) return null;
  const { plan, air, forecast } = saved;
  return isRecord(plan) && isRecord(air) && isRecord(forecast)
    ? ({ plan, air, forecast } as unknown as CachedDay)
    : null;
}

interface DayData {
  plan: Plan | null;
  air: AirNow | null;
  forecast: AirForecast | null;
  error: boolean;
  cached: boolean;
  reload: () => void;
}
const DayContext = createContext<DayData | null>(null);

export function useDay() {
  const value = useContext(DayContext);
  if (!value) throw new Error("useDay must be used inside DayProvider");
  return value;
}

export function clearDayCache() {
  try {
    window.localStorage.removeItem(CACHE_KEY);
  } catch {
    /* Storage may be blocked. */
  }
}

export function DayProvider({ children }: { children: ReactNode }) {
  const { household, language } = useStore();
  const [state, setState] = useState<Omit<DayData, "reload">>({
    plan: null,
    air: null,
    forecast: null,
    error: false,
    cached: false,
  });
  const [nonce, setNonce] = useState(0);
  const reload = useCallback(() => setNonce((value) => value + 1), []);

  useEffect(() => {
    if (!household) return;
    let cancelled = false;
    setState((previous) => ({ ...previous, error: false }));
    Promise.all([api.plan(household, language), api.airNow(household.city), api.forecast(household.city)])
      .then(([plan, air, forecast]) => {
        if (cancelled) return;
        setState({ plan, air, forecast, error: false, cached: false });
        try {
          window.localStorage.setItem(CACHE_KEY, JSON.stringify({ plan, air, forecast, language }));
        } catch {
          /* Storage may be blocked. */
        }
      })
      .catch(() => {
        if (cancelled) return;
        const saved = readCachedDay(language);
        if (saved) {
          setState({ ...saved, error: false, cached: true });
          return;
        }
        setState((previous) => ({ ...previous, error: true }));
      });
    return () => {
      cancelled = true;
    };
  }, [household, language, nonce]);

  const value = useMemo(() => ({ ...state, reload }), [state, reload]);
  return <DayContext.Provider value={value}>{children}</DayContext.Provider>;
}

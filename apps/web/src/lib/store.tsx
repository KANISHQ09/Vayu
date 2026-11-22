"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { dictionary, type MessageKey } from "./i18n";
import { toHindi } from "./localize";
import type { Household, JournalDay, Language, Scale, ThemeChoice } from "./types";

const STORAGE_KEY = "vayu.v1";

export const SAMPLE_HOUSEHOLD: Household = {
  city: "delhi",
  members: [
    { age_band: "adult", conditions: [], pregnant: false },
    { age_band: "adult", conditions: [], pregnant: false },
    { age_band: "child", conditions: ["asthma"], pregnant: false },
    { age_band: "elder", conditions: [], pregnant: false },
  ],
  home_type: "apartment",
  room_m2: 14,
  has_purifier: true,
  purifier_cadr: 250,
  filter_age_months: 7,
  cooking_fuel: "lpg",
  heating: "electric",
  uses_incense: true,
  uses_coil: false,
  commute_mode: "petrol_car",
  commute_km: 9,
  outdoor_routine: true,
  budget: "under5000",
};

interface Persisted {
  household: Household | null;
  language: Language;
  scale: Scale;
  theme: ThemeChoice;
  hideCigarettes: boolean;
  done: Record<string, string[]>;
  journal: Record<string, JournalDay>;
}

const initial: Persisted = {
  household: null,
  language: "en",
  scale: "cpcb",
  theme: "system",
  hideCigarettes: false,
  done: {},
  journal: {},
};

interface Store extends Persisted {
  ready: boolean;
  update: (patch: Partial<Persisted>) => void;
  reset: () => void;
  t: (key: MessageKey) => string;
  /** Shows dynamic text and units in the active language. */
  loc: (text: string) => string;
}

const Context = createContext<Store | null>(null);

function readStorage(): Persisted {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? { ...initial, ...JSON.parse(raw) } : initial;
  } catch {
    return initial;
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Persisted>(initial);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setState(readStorage());
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage can be blocked. The app still works for this session.
    }
  }, [state, ready]);

  useEffect(() => {
    document.documentElement.lang = state.language;
    if (state.theme === "system") document.documentElement.removeAttribute("data-theme");
    else document.documentElement.setAttribute("data-theme", state.theme);
  }, [state.language, state.theme]);

  useEffect(() => {
    // Next.js can restore its metadata title after hydration, so keep it in the active language.
    const title = state.language === "hi" ? "वायु" : "Vayu";
    const apply = () => {
      if (document.title !== title) document.title = title;
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [state.language]);

  const update = useCallback((patch: Partial<Persisted>) => setState((previous) => ({ ...previous, ...patch })), []);
  const reset = useCallback(() => {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Nothing stored.
    }
    setState(initial);
  }, []);
  const loc = useCallback((text: string) => (state.language === "hi" ? toHindi(text) : text), [state.language]);
  const t = useCallback(
    (key: MessageKey) => loc(dictionary[state.language][key] ?? dictionary.en[key]),
    [state.language, loc],
  );

  const value = useMemo(() => ({ ...state, ready, update, reset, t, loc }), [state, ready, update, reset, t, loc]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useStore() {
  const value = useContext(Context);
  if (!value) throw new Error("useStore must be used inside StoreProvider");
  return value;
}

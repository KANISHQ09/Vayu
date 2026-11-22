"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface AsyncOptions {
  /** Wait this long after the last change before loading, for sliders and toggles. */
  delayMs?: number;
  /** Skip loading until required data, such as the household, is available. */
  enabled?: boolean;
}

/** Runs `load` on mount and whenever the serialised `deps` change, ignoring stale responses. */
export function useAsync<T>(
  load: () => Promise<T>,
  deps: readonly unknown[],
  { delayMs = 0, enabled = true }: AsyncOptions = {},
) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const latestLoad = useRef(load);
  const key = JSON.stringify(deps);

  useEffect(() => {
    latestLoad.current = load;
  });

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const run = () => {
      latestLoad
        .current()
        .then((value) => {
          if (cancelled) return;
          setData(value);
          setError(false);
        })
        .catch(() => {
          if (!cancelled) setError(true);
        });
    };
    const timer = delayMs > 0 ? window.setTimeout(run, delayMs) : undefined;
    if (delayMs <= 0) run();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [key, attempt, delayMs, enabled]);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  return { data, error, retry };
}

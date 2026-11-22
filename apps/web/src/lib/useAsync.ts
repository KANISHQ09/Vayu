"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Runs `load` on mount and whenever the serialised `deps` change, ignoring stale responses. */
export function useAsync<T>(load: () => Promise<T>, deps: readonly unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const latestLoad = useRef(load);
  const key = JSON.stringify(deps);

  useEffect(() => {
    latestLoad.current = load;
  });

  useEffect(() => {
    let cancelled = false;
    setError(false);
    latestLoad
      .current()
      .then((value) => {
        if (!cancelled) setData(value);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [key, attempt]);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  return { data, error, retry };
}

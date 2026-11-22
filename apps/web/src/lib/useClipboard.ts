"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const COPIED_MS = 1800;

/** Copies text and reports a short-lived `copied` state for button feedback. */
export function useClipboard() {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const copy = useCallback(async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), COPIED_MS);
    } catch {
      setCopied(false);
    }
  }, []);

  return { copied, copy };
}

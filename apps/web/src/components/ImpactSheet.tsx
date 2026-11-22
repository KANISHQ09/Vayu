"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ExternalLink, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { formatNumber } from "@/lib/aqi";
import { useStore } from "@/lib/store";
import type { PlanItem, Range } from "@/lib/types";

function Stat({ label, range, unit, digits = 0 }: { label: string; range: Range; unit: string; digits?: number }) {
  const { t, language, loc } = useStore();
  const f = (value: number) => formatNumber(value, language, digits);
  return (
    <div className="rounded-xl bg-raised/60 p-3.5">
      <p className="text-xs text-soft">{label}</p>
      <p className="mt-1 font-display text-2xl font-semibold tabular-nums">
        {f(range.central)} <span className="font-sans text-sm font-medium text-soft">{loc(unit)}</span>
      </p>
      <p className="mt-0.5 text-xs text-faint">
        {t("range")}: {f(range.low)} – {f(range.high)}
      </p>
    </div>
  );
}

export function ImpactSheet({ item, onClose }: { item: PlanItem | null; onClose: () => void }) {
  const { t, loc, hideCigarettes } = useStore();
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!item) return;
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = [
        ...dialogRef.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), summary"),
      ];
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      opener?.focus();
    };
  }, [item, onClose]);

  return (
    <AnimatePresence>
      {item && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <button
            aria-label={t("close")}
            className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"
            onClick={onClose}
            tabIndex={-1}
          />
          <motion.section
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={loc(item.title)}
            className="relative max-h-[88vh] w-full max-w-xl overflow-y-auto rounded-t-xl3 border border-line bg-panel p-5 sm:rounded-xl3 sm:p-7"
            initial={{ y: 60, opacity: 0.6 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 60, opacity: 0 }}
            transition={{ type: "spring", stiffness: 340, damping: 32 }}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="eyebrow">{item.time_window.replace("-", " – ")}</p>
                <h2 className="mt-1 font-display text-2xl font-semibold leading-tight">{loc(item.title)}</h2>
              </div>
              <button
                ref={closeRef}
                onClick={onClose}
                aria-label={t("close")}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-raised"
              >
                <X size={18} aria-hidden />
              </button>
            </div>

            <h3 className="mt-5 text-sm font-semibold">{t("howTo")}</h3>
            <p className="mt-1 text-soft">{loc(item.how)}</p>
            <h3 className="mt-4 text-sm font-semibold">{t("why")}</h3>
            <p className="mt-1 text-soft">{loc(item.why)}</p>

            <h3 className="mt-5 text-sm font-semibold">{t("impactTitle")}</h3>
            {item.impact ? (
              <>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  <Stat label={t("exposureCut")} range={item.impact.percent} unit="%" />
                  <Stat label={loc("PM2.5")} range={item.impact.delta_24h_pm25} unit="µg/m³" digits={1} />
                  <Stat label={t("inhaled")} range={item.impact.dose_avoided_ug} unit="µg" />
                  {!hideCigarettes && (
                    <Stat
                      label={t("cigarettes")}
                      range={item.impact.cig_equiv_saved}
                      unit={t("perDayShort")}
                      digits={2}
                    />
                  )}
                </div>
                {!hideCigarettes && <p className="mt-2 text-xs text-faint">{loc(item.impact.cig_caveat)}</p>}
                {item.impact.emissions && (
                  <p className="mt-3 rounded-xl border border-line px-3.5 py-2.5 text-sm">
                    <strong>{t("emissions")}:</strong>{" "}
                    {loc(`${item.impact.emissions.pm25_g} g PM2.5 · ${item.impact.emissions.co2e_kg} kg CO₂e`)}{" "}
                    {t("perDayShort")}
                  </p>
                )}
                <details className="mt-3 text-sm text-soft">
                  <summary className="cursor-pointer font-medium">{t("assumptions")}</summary>
                  <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
                    {item.impact.assumptions.map((line) => (
                      <li key={line}>{loc(line)}</li>
                    ))}
                  </ul>
                </details>
              </>
            ) : (
              <p className="mt-1 text-soft">{t("noExposure")}</p>
            )}

            <h3 className="mt-5 text-sm font-semibold">{t("sources")}</h3>
            <ul className="mt-1.5 space-y-1">
              {item.sources.map((source) => (
                <li key={source.id}>
                  <a
                    href={source.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-sm text-soft underline-offset-2 hover:text-ink hover:underline"
                  >
                    {source.publisher}: {source.title} <ExternalLink size={12} aria-hidden />
                  </a>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs text-faint">
              {t("rules")}: {item.rule_ids.join(", ")}
            </p>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

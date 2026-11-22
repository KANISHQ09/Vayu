"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronRight } from "lucide-react";
import { useCallback, useState } from "react";
import { ImpactSheet } from "@/components/ImpactSheet";
import { RoutineSummary } from "@/components/RoutineSummary";
import { ErrorState, Notice, PageHeader, Skeleton } from "@/components/ui";
import { useDay } from "@/lib/day";
import type { MessageKey } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import { useTracker } from "@/lib/useTracker";
import type { PlanItem } from "@/lib/types";

const EFFORT: MessageKey[] = ["easy", "medium", "hard"];

export default function PlanPage() {
  const { t, loc } = useStore();
  const { plan, error, cached, reload } = useDay();
  const { completed, toggle } = useTracker();
  const [open, setOpen] = useState<PlanItem | null>(null);
  const close = useCallback(() => setOpen(null), []);

  if (error) return <ErrorState onRetry={reload} />;
  if (!plan)
    return (
      <div className="space-y-3">
        <Skeleton className="h-14" />
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
      </div>
    );

  const progress = plan.items.length
    ? completed.filter((id) => plan.items.some((item) => item.action_id === id)).length / plan.items.length
    : 0;

  return (
    <>
      <PageHeader
        title={t("planTitle")}
        subtitle={t("planSub")}
        action={
          <p className="text-sm font-semibold tabular-nums">
            {Math.round(progress * plan.items.length)}/{plan.items.length} {t("done")}
          </p>
        }
      />
      {cached && <Notice>{t("showingCached")}</Notice>}
      {plan.air.source === "demo" && <Notice>{t("sampleWarning")}</Notice>}
      <div className="mb-6 h-1.5 overflow-hidden rounded-full bg-raised">
        <motion.div
          className="h-full rounded-full bg-clear"
          animate={{ width: `${progress * 100}%` }}
          transition={{ type: "spring", stiffness: 120, damping: 22 }}
        />
      </div>

      <RoutineSummary plan={plan} />

      <ol className="relative space-y-3 before:absolute before:bottom-6 before:left-[21px] before:top-6 before:w-px before:bg-line">
        {plan.items.map((item, index) => {
          const isDone = completed.includes(item.action_id);
          return (
            <motion.li
              key={item.id}
              className="relative flex gap-3"
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: index * 0.045, duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            >
              <button
                aria-pressed={isDone}
                aria-label={loc(item.title)}
                onClick={() => toggle(item.action_id)}
                className={`relative z-10 mt-3 grid h-11 w-11 shrink-0 place-items-center rounded-full border-2 transition ${isDone ? "border-clear bg-clear text-canvas" : "border-line bg-panel hover:border-faint"}`}
              >
                <AnimatePresence>
                  {isDone && (
                    <motion.span
                      initial={{ scale: 0, rotate: -40 }}
                      animate={{ scale: 1, rotate: 0 }}
                      exit={{ scale: 0 }}
                      transition={{ type: "spring", stiffness: 500, damping: 22 }}
                    >
                      <Check size={18} strokeWidth={3} aria-hidden />
                    </motion.span>
                  )}
                </AnimatePresence>
              </button>
              <article className={`card min-w-0 flex-1 p-4 transition sm:p-5 ${isDone ? "opacity-65" : ""}`}>
                <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-faint">{item.time_window.replace("-", " – ")}</p>
                    <h2 className={`mt-0.5 font-semibold sm:text-lg ${isDone ? "line-through decoration-faint" : ""}`}>
                      {loc(item.title)}
                    </h2>
                  </div>
                  {item.impact && (
                    <p className="text-right">
                      <span className="font-display text-2xl font-semibold tabular-nums">
                        −{Math.round(item.impact.percent.central)}%
                      </span>
                    </p>
                  )}
                </div>
                <p className="mt-1.5 text-sm text-soft">{loc(item.how)}</p>
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <span className="chip">{t(item.cost_band as MessageKey)}</span>
                  <span className="chip">{t(EFFORT[item.effort - 1])}</span>
                  <button
                    onClick={() => setOpen(item)}
                    className="ml-auto inline-flex min-h-9 items-center gap-1 rounded-full px-2 text-sm font-semibold hover:bg-raised"
                  >
                    {t("whyImpact")} <ChevronRight size={15} aria-hidden />
                  </button>
                </div>
              </article>
            </motion.li>
          );
        })}
      </ol>
      <p className="mt-6 text-xs text-faint">{plan.disclaimer}</p>
      <ImpactSheet item={open} onClose={close} />
    </>
  );
}

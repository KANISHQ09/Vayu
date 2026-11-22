"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronRight } from "lucide-react";
import type { MessageKey } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import type { PlanItem } from "@/lib/types";

const EFFORT: MessageKey[] = ["easy", "medium", "hard"];

interface PlanStepProps {
  item: PlanItem;
  index: number;
  isDone: boolean;
  onToggle: (actionId: string) => void;
  onOpen: (item: PlanItem) => void;
}

/** One timed action in the daily plan, with a completion toggle and a link to its impact. */
export function PlanStep({ item, index, isDone, onToggle, onOpen }: PlanStepProps) {
  const { t, loc } = useStore();
  return (
    <motion.li
      className="relative flex gap-3"
      initial={{ opacity: 0, x: -12 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: index * 0.045, duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
    >
      <button
        aria-pressed={isDone}
        aria-label={loc(item.title)}
        onClick={() => onToggle(item.action_id)}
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
            onClick={() => onOpen(item)}
            className="ml-auto inline-flex min-h-9 items-center gap-1 rounded-full px-2 text-sm font-semibold hover:bg-raised"
          >
            {t("whyImpact")} <ChevronRight size={15} aria-hidden />
          </button>
        </div>
      </article>
    </motion.li>
  );
}

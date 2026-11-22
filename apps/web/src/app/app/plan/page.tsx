"use client";

import { motion } from "framer-motion";
import { useCallback, useState } from "react";
import { ImpactSheet } from "@/components/ImpactSheet";
import { PlanStep } from "@/components/plan/PlanStep";
import { RoutineSummary } from "@/components/RoutineSummary";
import { ErrorState, Notice, PageHeader, Skeleton } from "@/components/ui";
import { useDay } from "@/lib/day";
import { useStore } from "@/lib/store";
import type { PlanItem } from "@/lib/types";
import { useTracker } from "@/lib/useTracker";

export default function PlanPage() {
  const { t } = useStore();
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
        {plan.items.map((item, index) => (
          <PlanStep
            key={item.id}
            item={item}
            index={index}
            isDone={completed.includes(item.action_id)}
            onToggle={toggle}
            onOpen={setOpen}
          />
        ))}
      </ol>
      <p className="mt-6 text-xs text-faint">{plan.disclaimer}</p>
      <ImpactSheet item={open} onClose={close} />
    </>
  );
}

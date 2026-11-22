"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useMemo, useState } from "react";
import { AlternativeCard } from "@/components/alternatives/AlternativeCard";
import { ErrorState, PageHeader, Segmented, Skeleton } from "@/components/ui";
import { api } from "@/lib/api";
import type { MessageKey } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import { useAsync } from "@/lib/useAsync";

const CATEGORIES: { value: string; label: MessageKey }[] = [
  { value: "all", label: "all" },
  { value: "transport", label: "transport" },
  { value: "cooking", label: "cooking_c" },
  { value: "heating", label: "heating" },
  { value: "waste", label: "waste" },
  { value: "shopping", label: "shopping" },
  { value: "community", label: "community" },
];

export default function Alternatives() {
  const { t, household, language } = useStore();
  const [category, setCategory] = useState("all");
  const result = useAsync(() => api.alternatives(household!, language), [household, language]);
  const items = useMemo(
    () => (result.data?.items ?? []).filter((item) => category === "all" || item.category === category),
    [result.data, category],
  );

  if (result.error) return <ErrorState onRetry={result.retry} />;
  if (!result.data)
    return (
      <div className="grid gap-3 md:grid-cols-2">
        <Skeleton className="h-52" />
        <Skeleton className="h-52" />
        <Skeleton className="h-52" />
        <Skeleton className="h-52" />
      </div>
    );

  return (
    <>
      <PageHeader title={t("altTitle")} subtitle={t("altSub")} />
      <div className="mb-5">
        <Segmented
          label={t("altTitle")}
          value={category}
          onChange={setCategory}
          options={CATEGORIES.map((item) => ({ value: item.value, label: t(item.label) }))}
        />
      </div>

      {items.length === 0 && <p className="card p-8 text-center text-soft">{t("noneFound")}</p>}
      <motion.ul layout className="grid gap-3 md:grid-cols-2">
        <AnimatePresence mode="popLayout">
          {items.map((item, index) => (
            <AlternativeCard key={item.id} item={item} index={index} />
          ))}
        </AnimatePresence>
      </motion.ul>
    </>
  );
}

"use client";

import { Building2, GraduationCap, ShieldCheck, Users } from "lucide-react";
import { useState } from "react";
import { AdvisoryCard } from "@/components/community/AdvisoryCard";
import { PledgePanel } from "@/components/community/PledgePanel";
import { ErrorState, Notice, PageHeader, Skeleton } from "@/components/ui";
import { api } from "@/lib/api";
import type { MessageKey } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import type { GroupType, PledgeId } from "@/lib/types";
import { useAsync } from "@/lib/useAsync";

const DEBOUNCE_MS = 180;
const GROUPS: { value: GroupType; label: MessageKey; icon: typeof Users }[] = [
  { value: "rwa", label: "groupRwa", icon: Building2 },
  { value: "school", label: "groupSchool", icon: GraduationCap },
  { value: "workplace", label: "groupWork", icon: Users },
];

function GroupPicker({ group, onChange }: { group: GroupType; onChange: (value: GroupType) => void }) {
  const { t } = useStore();
  return (
    <fieldset className="mb-4">
      <legend className="mb-2 text-sm font-semibold">{t("commGroup")}</legend>
      <div className="grid gap-2 sm:grid-cols-3">
        {GROUPS.map((item) => (
          <button
            key={item.value}
            type="button"
            aria-pressed={group === item.value}
            onClick={() => onChange(item.value)}
            className={`choice ${group === item.value ? "choice-on" : ""}`}
          >
            <item.icon size={17} aria-hidden /> {t(item.label)}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export default function Community() {
  const { t, household, language } = useStore();
  const [group, setGroup] = useState<GroupType>("rwa");
  const [households, setHouseholds] = useState(100);
  const [participation, setParticipation] = useState(50);
  const [pledges, setPledges] = useState<PledgeId[]>(["ALT_NO_BURN_LEAVES", "ALT_NO_IDLE"]);
  const advisory = useAsync(
    () =>
      api.community({
        city: household!.city,
        group_type: group,
        households,
        participation_percent: participation,
        pledges,
        language,
      }),
    [household, group, households, participation, pledges, language],
    { delayMs: DEBOUNCE_MS, enabled: Boolean(household) },
  );
  const result = advisory.data;

  if (advisory.error && !result) return <ErrorState onRetry={advisory.retry} />;
  if (!result)
    return (
      <div className="space-y-4">
        <Skeleton className="h-16" />
        <Skeleton className="h-80" />
      </div>
    );

  const togglePledge = (id: PledgeId) =>
    setPledges((list) => (list.includes(id) ? list.filter((item) => item !== id) : [...list, id]));

  return (
    <>
      <PageHeader title={t("commTitle")} subtitle={t("commSub")} />
      {!result.air_available && <Notice>{t("sampleWarning")}</Notice>}
      <GroupPicker group={group} onChange={setGroup} />

      <div className="grid gap-4 lg:grid-cols-2">
        <AdvisoryCard result={result} />
        <PledgePanel
          result={result}
          households={households}
          setHouseholds={setHouseholds}
          participation={participation}
          setParticipation={setParticipation}
          pledges={pledges}
          togglePledge={togglePledge}
        />
      </div>
      <p className="mt-4 flex items-start gap-2 px-1 text-xs text-faint">
        <ShieldCheck size={14} className="mt-px shrink-0" aria-hidden />
        {t("commPrivacy")}
      </p>
    </>
  );
}

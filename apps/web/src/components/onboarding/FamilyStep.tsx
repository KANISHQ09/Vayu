"use client";

import { motion } from "framer-motion";
import { Plus, Trash2 } from "lucide-react";
import { useStore } from "@/lib/store";
import type { AgeBand, Condition, Member } from "@/lib/types";
import type { StepProps } from "./types";

const AGES: AgeBand[] = ["infant", "child", "teen", "adult", "elder"];
const CONDITIONS: Condition[] = ["asthma", "copd", "cardiac", "allergy"];
const MAX_MEMBERS = 12;
const NEW_MEMBER: Member = { age_band: "adult", conditions: [], pregnant: false };

const pill = (on: boolean) =>
  `min-h-9 rounded-full border px-3 text-xs font-medium transition ${
    on ? "border-ink bg-ink text-canvas" : "border-line text-soft"
  }`;

function MemberCard({
  member,
  index,
  removable,
  onChange,
  onRemove,
}: {
  member: Member;
  index: number;
  removable: boolean;
  onChange: (patch: Partial<Member>) => void;
  onRemove: () => void;
}) {
  const { t } = useStore();
  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      className="rounded-xl border border-line p-3"
    >
      <div className="flex items-center gap-2">
        <select
          aria-label={`${t("personAge")} ${index + 1}`}
          value={member.age_band}
          onChange={(event) => onChange({ age_band: event.target.value as AgeBand, pregnant: false })}
          className="min-h-11 flex-1 rounded-lg border border-line bg-panel px-3 text-sm font-medium"
        >
          {AGES.map((age) => (
            <option key={age} value={age}>
              {t(age)}
            </option>
          ))}
        </select>
        {removable && (
          <button
            type="button"
            aria-label={`${t("remove")} ${index + 1}`}
            onClick={onRemove}
            className="grid h-11 w-11 place-items-center rounded-lg text-faint hover:bg-raised hover:text-ink"
          >
            <Trash2 size={16} aria-hidden />
          </button>
        )}
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {CONDITIONS.map((condition) => {
          const on = member.conditions.includes(condition);
          const conditions = on
            ? member.conditions.filter((item) => item !== condition)
            : [...member.conditions, condition];
          return (
            <button
              key={condition}
              type="button"
              aria-pressed={on}
              onClick={() => onChange({ conditions })}
              className={pill(on)}
            >
              {t(condition)}
            </button>
          );
        })}
        {member.age_band === "adult" && (
          <button
            type="button"
            aria-pressed={member.pregnant}
            onClick={() => onChange({ pregnant: !member.pregnant })}
            className={pill(member.pregnant)}
          >
            {t("pregnant")}
          </button>
        )}
      </div>
    </motion.div>
  );
}

export function FamilyStep({ draft, set }: StepProps) {
  const { t } = useStore();
  const patchMember = (index: number, patch: Partial<Member>) =>
    set(
      "members",
      draft.members.map((member, position) => (position === index ? { ...member, ...patch } : member)),
    );
  return (
    <div className="space-y-3">
      {draft.members.map((member, index) => (
        <MemberCard
          key={index}
          member={member}
          index={index}
          removable={draft.members.length > 1}
          onChange={(patch) => patchMember(index, patch)}
          onRemove={() =>
            set(
              "members",
              draft.members.filter((_, position) => position !== index),
            )
          }
        />
      ))}
      {draft.members.length < MAX_MEMBERS && (
        <button
          type="button"
          className="btn-ghost w-full"
          onClick={() => set("members", [...draft.members, NEW_MEMBER])}
        >
          <Plus size={16} aria-hidden /> {t("addMember")}
        </button>
      )}
    </div>
  );
}

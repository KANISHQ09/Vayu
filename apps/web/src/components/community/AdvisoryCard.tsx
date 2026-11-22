"use client";

import { Check, Copy, Share2 } from "lucide-react";
import { Reveal } from "@/components/ui";
import { bandFor } from "@/lib/aqi";
import { useStore } from "@/lib/store";
import type { CommunityAdvisory } from "@/lib/types";
import { useClipboard } from "@/lib/useClipboard";

/** Today's group advisory, ready to share on WhatsApp or copy. */
export function AdvisoryCard({ result }: { result: CommunityAdvisory }) {
  const { t, loc } = useStore();
  const { copied, copy } = useClipboard();
  const shareText = loc(result.share_text);
  return (
    <Reveal className="card flex flex-col p-5">
      <p className="eyebrow">{t("commAdvisory")}</p>
      <h2 className="mt-1 font-display text-2xl font-semibold">{loc(result.title)}</h2>
      <p className="mt-2 flex items-center gap-2 text-sm font-semibold">
        {result.aqi !== null && (
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ background: bandFor(result.aqi, "cpcb").fill }}
            aria-hidden
          />
        )}
        {loc(result.headline)}
      </p>
      <ul className="mt-4 flex-1 space-y-2.5">
        {result.steps.map((step) => (
          <li key={step} className="flex gap-2.5 text-sm text-soft">
            <Check size={16} className="mt-0.5 shrink-0 text-clear" aria-hidden />
            {loc(step)}
          </li>
        ))}
      </ul>
      <div className="mt-5 flex flex-wrap gap-2">
        <a
          href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
          target="_blank"
          rel="noreferrer"
          className="btn-primary"
        >
          <Share2 size={15} aria-hidden /> {t("commShare")}
        </a>
        <button type="button" className="btn-ghost" onClick={() => copy(shareText)}>
          {copied ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}
          {copied ? t("copied") : t("commCopy")}
        </button>
      </div>
      <p className="sr-only" role="status">
        {copied ? t("copied") : ""}
      </p>
    </Reveal>
  );
}

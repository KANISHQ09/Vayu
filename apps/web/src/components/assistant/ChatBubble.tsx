"use client";

import { motion } from "framer-motion";
import { ExternalLink, ShieldCheck, Wind } from "lucide-react";
import { localizeAnswer } from "@/lib/localize";
import { useStore } from "@/lib/store";
import type { Source } from "@/lib/types";
import type { Message } from "@/lib/useChat";
import { RichText } from "./RichText";

function SourceList({ sources }: { sources: Source[] }) {
  return (
    <ol className="mt-1.5 space-y-0.5">
      {sources.map((source, position) => (
        <li key={source.id}>
          <a
            href={source.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-xs text-soft underline-offset-2 hover:text-ink hover:underline"
          >
            {position + 1}. {source.publisher}: {source.title}
            <ExternalLink size={10} aria-hidden />
          </a>
        </li>
      ))}
    </ol>
  );
}

function AnswerMeta({ mode, sources }: { mode: string; sources?: Source[] }) {
  const { t } = useStore();
  const label = mode === "ai" ? t("modeAi") : mode === "safety" ? t("modeSafety") : t("modeRules");
  return (
    <div className="mt-3 border-t border-line pt-2.5">
      <p className="flex items-center gap-1.5 text-xs font-medium text-faint">
        <ShieldCheck size={13} aria-hidden />
        {label}
      </p>
      {!!sources?.length && <SourceList sources={sources} />}
    </div>
  );
}

/** One chat turn. An empty answer that is still streaming renders nothing. */
export function ChatBubble({ message, isLast }: { message: Message; isLast: boolean }) {
  if (message.role === "user") {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-ink px-4 py-2.5 text-canvas"
      >
        {message.content}
      </motion.div>
    );
  }
  if (!message.content && isLast) return null;
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex max-w-[92%] gap-3">
      <span className="mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-[10px] bg-raised">
        <Wind size={16} aria-hidden />
      </span>
      <div className="card min-w-0 rounded-tl-md p-4">
        <RichText text={localizeAnswer(message.content)} sources={message.sources} />
        {message.mode && <AnswerMeta mode={message.mode} sources={message.sources} />}
      </div>
    </motion.div>
  );
}

"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp } from "lucide-react";
import type { FormEvent } from "react";
import type { MessageKey } from "@/lib/i18n";
import { useStore } from "@/lib/store";

const STARTERS: MessageKey[] = ["q1", "q2", "q3", "q4", "q5"];
const STATUS: Record<string, MessageKey> = {
  retrieving: "retrieving",
  thinking: "thinking",
  tools: "tools",
  verifying: "verifying",
};

export function StarterQuestions({ onPick }: { onPick: (question: string) => void }) {
  const { t } = useStore();
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {STARTERS.map((key, index) => (
        <motion.button
          key={key}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: index * 0.05 }}
          whileHover={{ y: -2 }}
          onClick={() => onPick(t(key))}
          className="card min-h-14 p-4 text-left text-sm font-medium hover:border-faint"
        >
          {t(key)}
        </motion.button>
      ))}
    </div>
  );
}

export function ChatStatus({ status }: { status: string | null }) {
  const { t } = useStore();
  return (
    <AnimatePresence>
      {status && (
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="ml-11 flex items-center gap-2 text-sm text-soft"
        >
          <span className="live-dot h-2 w-2 rounded-full bg-clear" />
          {t(STATUS[status] ?? "thinking")}…
        </motion.p>
      )}
    </AnimatePresence>
  );
}

interface ComposerProps {
  input: string;
  setInput: (value: string) => void;
  busy: boolean;
  onSend: (text: string) => void;
}

export function ChatComposer({ input, setInput, busy, onSend }: ComposerProps) {
  const { t } = useStore();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSend(input);
  };
  return (
    <form
      onSubmit={submit}
      className="sticky bottom-[3.75rem] z-10 -mx-1 mt-5 bg-canvas px-1 pb-2 pt-2 lg:bottom-0 lg:pb-4"
    >
      <div className="flex items-center gap-2 rounded-full border border-line bg-panel p-1.5 shadow-lg transition focus-within:border-clear focus-within:ring-1 focus-within:ring-clear">
        <input
          value={input}
          onChange={(event) => setInput(event.target.value)}
          maxLength={1000}
          placeholder={t("askPlaceholder")}
          aria-label={t("askPlaceholder")}
          className="min-h-10 min-w-0 flex-1 bg-transparent px-3 text-base outline-none placeholder:text-faint focus-visible:outline-none"
        />
        <button
          type="submit"
          disabled={busy || !input.trim()}
          aria-label={t("send")}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink text-canvas transition disabled:opacity-40"
        >
          <ArrowUp size={18} aria-hidden />
        </button>
      </div>
      <p className="mt-1.5 text-center text-[11px] text-faint">{t("aiDisclaimer")}</p>
    </form>
  );
}

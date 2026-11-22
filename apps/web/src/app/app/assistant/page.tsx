"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowUp, ExternalLink, ShieldCheck, Wind } from "lucide-react";
import { Fragment, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { PageHeader } from "@/components/ui";
import { streamChat } from "@/lib/api";
import type { MessageKey } from "@/lib/i18n";
import { localizeAnswer } from "@/lib/localize";
import { useStore } from "@/lib/store";
import type { Source } from "@/lib/types";

interface Message {
  role: "user" | "assistant";
  content: string;
  sources?: Source[];
  mode?: string;
  failed?: boolean;
}

const STARTERS: MessageKey[] = ["q1", "q2", "q3", "q4", "q5"];
const STATUS: Record<string, MessageKey> = {
  retrieving: "retrieving",
  thinking: "thinking",
  tools: "tools",
  verifying: "verifying",
};

/** Renders the small safe subset the assistant uses, without injecting HTML. */
function RichText({ text, sources }: { text: string; sources?: Source[] }) {
  const indexOf = (id: string) => (sources ?? []).findIndex((source) => source.id === id);
  const inline = (line: string): ReactNode[] =>
    line.split(/(\*\*[^*]+\*\*|\[kb_[a-z0-9_]+\])/g).map((part, index) => {
      if (part.startsWith("**")) return <strong key={index}>{part.slice(2, -2)}</strong>;
      const citation = part.match(/^\[(kb_[a-z0-9_]+)\]$/);
      if (citation) {
        const position = indexOf(citation[1]);
        if (position < 0) return null;
        return (
          <a
            key={index}
            href={sources![position].url}
            target="_blank"
            rel="noreferrer"
            title={sources![position].title}
            className="mx-0.5 inline-grid h-4 min-w-4 place-items-center rounded bg-raised px-1 align-text-top text-[10px] font-bold text-soft no-underline hover:text-ink"
          >
            {position + 1}
          </a>
        );
      }
      return <Fragment key={index}>{part}</Fragment>;
    });
  return (
    <div className="space-y-2">
      {text.split(/\n{2,}/).map((block, index) => {
        const lines = block.split("\n");
        if (lines.every((line) => /^\s*([-*]|\d+[.)])\s/.test(line))) {
          return (
            <ul key={index} className="list-disc space-y-1 pl-5">
              {lines.map((line, position) => (
                <li key={position}>{inline(line.replace(/^\s*([-*]|\d+[.)])\s/, ""))}</li>
              ))}
            </ul>
          );
        }
        return (
          <p key={index}>
            {lines.map((line, position) => (
              <Fragment key={position}>
                {position > 0 && <br />}
                {inline(line)}
              </Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}

export default function Assistant() {
  const { t, household, language } = useStore();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const answerRef = useRef("");
  const endRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, status]);
  useEffect(() => () => abortRef.current?.abort(), []);

  const patchLast = (patch: (message: Message) => Message) =>
    setMessages((list) => [...list.slice(0, -1), patch(list[list.length - 1])]);

  const send = async (text: string) => {
    const message = text.trim();
    if (!message || busy || !household) return;
    const history = messages
      .filter((item) => !item.failed && item.content)
      .slice(-8)
      .map(({ role, content }) => ({ role, content }));
    setMessages((list) => [...list, { role: "user", content: message }, { role: "assistant", content: "" }]);
    setInput("");
    setBusy(true);
    setStatus("retrieving");
    answerRef.current = "";
    setAnnouncement(t("thinking"));
    abortRef.current = new AbortController();
    await streamChat(
      { household, language, message, history },
      {
        onStatus: setStatus,
        onDelta: (delta) => {
          answerRef.current += delta;
          setStatus(null);
          patchLast((last) => ({ ...last, content: last.content + delta }));
        },
        onDone: (done) => {
          setAnnouncement(
            localizeAnswer(answerRef.current)
              .replace(/\[kb_[a-z0-9_]+\]|\*\*/g, "")
              .trim(),
          );
          patchLast((last) => ({ ...last, content: last.content.trim(), sources: done.sources, mode: done.mode }));
        },
        onError: () => {
          setAnnouncement(t("chatError"));
          patchLast((last) => ({ ...last, content: t("chatError"), failed: true }));
        },
      },
      abortRef.current.signal,
    );
    setStatus(null);
    setBusy(false);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void send(input);
  };
  const modeLabel = (mode?: string) =>
    mode === "ai" ? t("modeAi") : mode === "safety" ? t("modeSafety") : t("modeRules");

  return (
    <div className="flex min-h-[calc(100svh-11rem)] flex-col lg:min-h-[calc(100svh-5rem)]">
      <PageHeader title={t("askTitle")} subtitle={t("askSub")} />

      <p className="sr-only" role="status">
        {announcement}
      </p>
      <div className="flex-1 space-y-4" role="log" aria-live="off" aria-label={t("askTitle")}>
        {messages.length === 0 && (
          <div className="grid gap-2 sm:grid-cols-2">
            {STARTERS.map((key, index) => (
              <motion.button
                key={key}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05 }}
                whileHover={{ y: -2 }}
                onClick={() => send(t(key))}
                className="card min-h-14 p-4 text-left text-sm font-medium hover:border-faint"
              >
                {t(key)}
              </motion.button>
            ))}
          </div>
        )}
        {messages.map((message, index) =>
          message.role === "user" ? (
            <motion.div
              key={index}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-ink px-4 py-2.5 text-canvas"
            >
              {message.content}
            </motion.div>
          ) : message.content || index < messages.length - 1 ? (
            <motion.div
              key={index}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex max-w-[92%] gap-3"
            >
              <span className="mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-[10px] bg-raised">
                <Wind size={16} aria-hidden />
              </span>
              <div className="card min-w-0 rounded-tl-md p-4">
                <RichText text={localizeAnswer(message.content)} sources={message.sources} />
                {message.mode && (
                  <div className="mt-3 border-t border-line pt-2.5">
                    <p className="flex items-center gap-1.5 text-xs font-medium text-faint">
                      <ShieldCheck size={13} aria-hidden />
                      {modeLabel(message.mode)}
                    </p>
                    {!!message.sources?.length && (
                      <ol className="mt-1.5 space-y-0.5">
                        {message.sources.map((source, position) => (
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
                    )}
                  </div>
                )}
              </div>
            </motion.div>
          ) : null,
        )}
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
        <div ref={endRef} />
      </div>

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
    </div>
  );
}

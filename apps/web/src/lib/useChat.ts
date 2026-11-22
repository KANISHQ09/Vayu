"use client";

import { useEffect, useRef, useState } from "react";
import { streamChat } from "./api";
import { localizeAnswer } from "./localize";
import { useStore } from "./store";
import type { Source } from "./types";

export interface Message {
  role: "user" | "assistant";
  content: string;
  sources?: Source[];
  mode?: string;
  failed?: boolean;
}

/** Holds the conversation and streams each verified answer from the assistant. */
export function useChat() {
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

  return { messages, input, setInput, status, busy, announcement, endRef, send };
}

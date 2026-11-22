"use client";

import { ChatBubble } from "@/components/assistant/ChatBubble";
import { ChatComposer, ChatStatus, StarterQuestions } from "@/components/assistant/ChatControls";
import { PageHeader } from "@/components/ui";
import { useStore } from "@/lib/store";
import { useChat } from "@/lib/useChat";

export default function Assistant() {
  const { t } = useStore();
  const { messages, input, setInput, status, busy, announcement, endRef, send } = useChat();
  const sendMessage = (text: string) => void send(text);

  return (
    <div className="flex min-h-[calc(100svh-11rem)] flex-col lg:min-h-[calc(100svh-5rem)]">
      <PageHeader title={t("askTitle")} subtitle={t("askSub")} />

      <p className="sr-only" role="status">
        {announcement}
      </p>
      <div className="flex-1 space-y-4" role="log" aria-live="off" aria-label={t("askTitle")}>
        {messages.length === 0 && <StarterQuestions onPick={sendMessage} />}
        {messages.map((message, index) => (
          <ChatBubble key={index} message={message} isLast={index === messages.length - 1} />
        ))}
        <ChatStatus status={status} />
        <div ref={endRef} />
      </div>

      <ChatComposer input={input} setInput={setInput} busy={busy} onSend={sendMessage} />
    </div>
  );
}

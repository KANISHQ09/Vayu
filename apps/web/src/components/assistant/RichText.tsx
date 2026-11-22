"use client";

import { Fragment, type ReactNode } from "react";
import type { Source } from "@/lib/types";

/** Renders the small safe subset the assistant uses, without injecting HTML. */
export function RichText({ text, sources }: { text: string; sources?: Source[] }) {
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

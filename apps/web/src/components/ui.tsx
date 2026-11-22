"use client";

import { motion, useReducedMotion } from "framer-motion";
import { AlertTriangle, RotateCw, Wind } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { formatNumber } from "@/lib/aqi";
import { useStore } from "@/lib/store";

const COUNT_MS = 900;

export function SkipLink() {
  const { t } = useStore();
  return (
    <a href="#main" className="skip-link">
      {t("skipToContent")}
    </a>
  );
}

export function Logo({ href = "/" }: { href?: string }) {
  const { t } = useStore();
  return (
    <Link href={href} className="inline-flex items-center gap-2 font-display text-xl font-semibold tracking-tight">
      <span className="relative grid h-8 w-8 place-items-center rounded-[10px] bg-ink text-canvas">
        <Wind size={18} aria-hidden />
      </span>
      {t("brand")}
    </Link>
  );
}

export function CountUp({ value, digits = 0, className }: { value: number; digits?: number; className?: string }) {
  const { language } = useStore();
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(0);
  const latest = useRef(0);

  useEffect(() => {
    const settle = () => {
      latest.current = value;
      setShown(value);
    };
    if (reduced || document.hidden) {
      settle();
      return;
    }
    const from = latest.current;
    const started = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const progress = Math.min(1, (now - started) / COUNT_MS);
      latest.current = from + (value - from) * (1 - Math.pow(1 - progress, 4));
      setShown(latest.current);
      if (progress < 1) frame = requestAnimationFrame(step);
    });
    // Health numbers must end up correct even if the browser pauses animation frames.
    const guard = window.setTimeout(() => {
      cancelAnimationFrame(frame);
      settle();
    }, COUNT_MS + 80);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(guard);
    };
  }, [value, reduced]);

  return (
    <span className={className} style={{ fontVariantNumeric: "tabular-nums" }}>
      {formatNumber(shown, language, digits)}
    </span>
  );
}

export function Reveal({
  children,
  delay = 0,
  className,
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.6, delay, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </motion.div>
  );
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
        {subtitle && <p className="mt-1.5 max-w-2xl text-soft">{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}

export function Notice({ children, tone = "warn" }: { children: ReactNode; tone?: "warn" | "info" }) {
  return (
    <div
      role="status"
      className={`mb-4 flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm ${tone === "warn" ? "border-dawn/50 bg-dawn/10" : "border-clear/50 bg-clear/10"}`}
    >
      <AlertTriangle size={16} className="mt-0.5 shrink-0 text-dawn" aria-hidden />
      <span>{children}</span>
    </div>
  );
}

export function ErrorState({ onRetry }: { onRetry: () => void }) {
  const { t } = useStore();
  return (
    <div className="card grid place-items-center gap-3 p-10 text-center">
      <p className="font-medium">{t("apiDown")}</p>
      <button className="btn-ghost" onClick={onRetry}>
        <RotateCw size={15} aria-hidden /> {t("retry")}
      </button>
    </div>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-xl2 bg-raised ${className}`} />;
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  label: string;
}) {
  const moveWithArrows = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (index + step + options.length) % options.length;
    onChange(options[next].value);
    (event.currentTarget.parentElement?.children[next] as HTMLElement | undefined)?.focus();
  };
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex flex-wrap gap-1 rounded-[1.4rem] border border-line bg-panel p-1"
    >
      {options.map((option, index) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          tabIndex={value === option.value ? 0 : -1}
          onKeyDown={(event) => moveWithArrows(event, index)}
          onClick={() => onChange(option.value)}
          className={`min-h-9 rounded-full px-3.5 text-sm font-medium transition ${value === option.value ? "bg-ink text-canvas" : "text-soft hover:text-ink"}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** Compact English and Hindi switch shared by public pages. */
export function LanguageSwitch() {
  const { t, language, update } = useStore();
  return (
    <Segmented
      label={t("language")}
      value={language}
      onChange={(value) => update({ language: value })}
      options={[
        { value: "en", label: "EN" },
        { value: "hi", label: "हिं" },
      ]}
    />
  );
}

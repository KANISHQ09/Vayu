"use client";

import { motion, useReducedMotion, type Variants } from "framer-motion";
import { useId, useMemo, useRef, useState } from "react";
import { useStore } from "@/lib/store";

export interface Series {
  name: string;
  values: number[];
  color: string;
  area?: boolean;
}

const DRAW = { hidden: { pathLength: 0 }, shown: { pathLength: 1 } } as unknown as Variants;
const HEIGHT = 260;
const PADDING = { top: 16, right: 14, bottom: 28, left: 40 };

function niceMax(value: number) {
  const step = value > 400 ? 100 : value > 150 ? 50 : 25;
  return Math.ceil(value / step) * step || 50;
}

export function LineChart({
  series,
  labels,
  tickEvery,
  title,
  unit = "µg/m³",
}: {
  series: Series[];
  labels: string[];
  tickEvery: number;
  title: string;
  unit?: string;
}) {
  const { t, loc } = useStore();
  const reduced = useReducedMotion();
  const gradient = useId();
  const box = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const width = 760;
  const innerWidth = width - PADDING.left - PADDING.right;
  const innerHeight = HEIGHT - PADDING.top - PADDING.bottom;
  const max = useMemo(() => niceMax(Math.max(...series.flatMap((s) => s.values), 1)), [series]);
  const count = labels.length;
  const x = (index: number) => PADDING.left + (index / Math.max(count - 1, 1)) * innerWidth;
  const y = (value: number) => PADDING.top + innerHeight - (value / max) * innerHeight;
  const path = (values: number[]) =>
    values.map((value, index) => `${index ? "L" : "M"}${x(index).toFixed(1)} ${y(value).toFixed(1)}`).join(" ");
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((share) => Math.round(max * share));

  const onMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const rect = box.current?.getBoundingClientRect();
    if (!rect) return;
    const position = ((event.clientX - rect.left) / rect.width) * width;
    const index = Math.round(((position - PADDING.left) / innerWidth) * (count - 1));
    setHover(Math.max(0, Math.min(count - 1, index)));
  };

  return (
    <figure>
      <figcaption className="sr-only">{title}</figcaption>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {series.length > 1 ? (
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-soft">
            {series.map((item) => (
              <li key={item.name} className="flex items-center gap-1.5">
                <span className="h-0.5 w-4 rounded" style={{ background: item.color }} />
                {item.name}
              </li>
            ))}
          </ul>
        ) : (
          <span />
        )}
        <button
          className="text-xs font-medium text-faint underline-offset-2 hover:text-ink hover:underline"
          onClick={() => setTable((value) => !value)}
        >
          {table ? t("hideTable") : t("showTable")}
        </button>
      </div>

      {table ? (
        <div className="mt-3 max-h-64 overflow-auto rounded-lg border border-line">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-raised">
              <tr>
                <th className="px-3 py-1.5 font-medium">{t("time")}</th>
                {series.map((item) => (
                  <th key={item.name} className="px-3 py-1.5 font-medium">
                    {item.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {labels.map((label, index) => (
                <tr key={`${label}-${index}`} className="border-t border-line">
                  <td className="px-3 py-1">{label}</td>
                  {series.map((item) => (
                    <td key={item.name} className="px-3 py-1 tabular-nums">
                      {Math.round(item.values[index])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative mt-2">
          <svg
            ref={box}
            viewBox={`0 0 ${width} ${HEIGHT}`}
            className="h-auto w-full touch-pan-y"
            role="img"
            aria-label={title}
            onPointerMove={onMove}
            onPointerDown={onMove}
            onPointerLeave={() => setHover(null)}
          >
            <defs>
              <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor={series[0].color} stopOpacity="0.16" />
                <stop offset="1" stopColor={series[0].color} stopOpacity="0" />
              </linearGradient>
            </defs>
            {ticks.map((tick) => (
              <g key={tick}>
                <line x1={PADDING.left} x2={width - PADDING.right} y1={y(tick)} y2={y(tick)} stroke="var(--grid)" />
                <text x={PADDING.left - 8} y={y(tick) + 4} textAnchor="end" fontSize="11" fill="rgb(var(--faint))">
                  {tick}
                </text>
              </g>
            ))}
            {labels.map(
              (label, index) =>
                index % tickEvery === 0 && (
                  <text
                    key={index}
                    x={x(index)}
                    y={HEIGHT - 8}
                    textAnchor={index === 0 ? "start" : "middle"}
                    fontSize="11"
                    fill="rgb(var(--faint))"
                  >
                    {label}
                  </text>
                ),
            )}
            {series
              .filter((item) => item.area)
              .map((item) => (
                <path
                  key={item.name}
                  d={`${path(item.values)} L${x(count - 1)} ${y(0)} L${x(0)} ${y(0)} Z`}
                  fill={`url(#${gradient})`}
                />
              ))}
            {series.map((item) => (
              <motion.path
                key={item.name}
                d={path(item.values)}
                fill="none"
                stroke={item.color}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                variants={DRAW}
                initial={reduced ? false : "hidden"}
                animate="shown"
                transition={{ duration: 1.1, ease: "easeInOut" }}
              />
            ))}
            {hover !== null && (
              <g>
                <line
                  x1={x(hover)}
                  x2={x(hover)}
                  y1={PADDING.top}
                  y2={PADDING.top + innerHeight}
                  stroke="rgb(var(--faint))"
                />
                {series.map((item) => (
                  <circle
                    key={item.name}
                    cx={x(hover)}
                    cy={y(item.values[hover])}
                    r="4.5"
                    fill={item.color}
                    stroke="rgb(var(--panel))"
                    strokeWidth="2"
                  />
                ))}
              </g>
            )}
          </svg>
          {hover !== null && (
            <div
              className="pointer-events-none absolute top-1 z-10 min-w-32 rounded-lg border border-line bg-panel px-3 py-2 text-xs shadow-lg"
              style={{
                left: `${(x(hover) / width) * 100}%`,
                transform: `translateX(${hover > count / 2 ? "calc(-100% - 10px)" : "10px"})`,
              }}
            >
              <p className="mb-1 font-semibold">{labels[hover]}</p>
              {series.map((item) => (
                <p key={item.name} className="flex items-center justify-between gap-3 text-soft">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full" style={{ background: item.color }} />
                    {item.name}
                  </span>
                  <span className="font-semibold tabular-nums text-ink">{Math.round(item.values[hover])}</span>
                </p>
              ))}
              <p className="mt-1 text-faint">{loc(unit)}</p>
            </div>
          )}
        </div>
      )}
    </figure>
  );
}

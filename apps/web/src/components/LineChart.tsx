"use client";

import { motion, useReducedMotion, type Variants } from "framer-motion";
import { useId, useMemo, useRef, useState, type PointerEvent } from "react";
import { ChartGrid, ChartLegend, ChartTable, ChartTooltip, HoverMarks } from "@/components/chart/ChartParts";
import { buildGeometry, HEIGHT, PADDING, type Series } from "@/components/chart/geometry";
import { useStore } from "@/lib/store";

export type { Series };

// framer-motion 11's SVG types omit `pathLength` from variants, although it animates correctly at runtime.
const DRAW = { hidden: { pathLength: 0 }, shown: { pathLength: 1 } } as unknown as Variants;

interface LineChartProps {
  series: Series[];
  labels: string[];
  tickEvery: number;
  title: string;
  unit?: string;
}

function ChartPlot({ series, labels, tickEvery, title, unit }: LineChartProps & { unit: string }) {
  const reduced = useReducedMotion();
  const gradient = useId();
  const box = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const geometry = useMemo(() => buildGeometry(series, labels.length), [series, labels.length]);
  const { width, innerWidth, count, x, y, path } = geometry;

  const onMove = (event: PointerEvent<SVGSVGElement>) => {
    const rect = box.current?.getBoundingClientRect();
    if (!rect) return;
    const position = ((event.clientX - rect.left) / rect.width) * width;
    const index = Math.round(((position - PADDING.left) / innerWidth) * (count - 1));
    setHover(Math.max(0, Math.min(count - 1, index)));
  };

  return (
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
        <ChartGrid geometry={geometry} labels={labels} tickEvery={tickEvery} />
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
        {hover !== null && <HoverMarks geometry={geometry} series={series} hover={hover} />}
      </svg>
      {hover !== null && <ChartTooltip geometry={geometry} series={series} labels={labels} hover={hover} unit={unit} />}
    </div>
  );
}

/** Accessible line chart with a hover readout and a switchable data table. */
export function LineChart({ series, labels, tickEvery, title, unit = "µg/m³" }: LineChartProps) {
  const { t } = useStore();
  const [table, setTable] = useState(false);

  return (
    <figure>
      <figcaption className="sr-only">{title}</figcaption>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ChartLegend series={series} />
        <button
          className="text-xs font-medium text-faint underline-offset-2 hover:text-ink hover:underline"
          onClick={() => setTable((value) => !value)}
        >
          {table ? t("hideTable") : t("showTable")}
        </button>
      </div>
      {table ? (
        <ChartTable series={series} labels={labels} />
      ) : (
        <ChartPlot series={series} labels={labels} tickEvery={tickEvery} title={title} unit={unit} />
      )}
    </figure>
  );
}

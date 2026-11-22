"use client";

import { useStore } from "@/lib/store";
import { HEIGHT, PADDING, type Geometry, type Series } from "./geometry";

export function ChartLegend({ series }: { series: Series[] }) {
  if (series.length <= 1) return <span />;
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-soft">
      {series.map((item) => (
        <li key={item.name} className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded" style={{ background: item.color }} />
          {item.name}
        </li>
      ))}
    </ul>
  );
}

export function ChartTable({ series, labels }: { series: Series[]; labels: string[] }) {
  const { t } = useStore();
  return (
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
  );
}

interface GridProps {
  geometry: Geometry;
  labels: string[];
  tickEvery: number;
}

export function ChartGrid({ geometry, labels, tickEvery }: GridProps) {
  const { width, x, y, ticks } = geometry;
  return (
    <>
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
    </>
  );
}

export function HoverMarks({ geometry, series, hover }: { geometry: Geometry; series: Series[]; hover: number }) {
  const { x, y, innerHeight } = geometry;
  return (
    <g>
      <line x1={x(hover)} x2={x(hover)} y1={PADDING.top} y2={PADDING.top + innerHeight} stroke="rgb(var(--faint))" />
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
  );
}

interface TooltipProps {
  geometry: Geometry;
  series: Series[];
  labels: string[];
  hover: number;
  unit: string;
}

export function ChartTooltip({ geometry, series, labels, hover, unit }: TooltipProps) {
  const { loc } = useStore();
  const { width, count, x } = geometry;
  return (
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
  );
}

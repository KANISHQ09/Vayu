"use client";

import { motion, useReducedMotion } from "framer-motion";
import { BANDS, bandFor } from "@/lib/aqi";
import { useStore } from "@/lib/store";
import type { MessageKey } from "@/lib/i18n";
import type { Scale } from "@/lib/types";
import { CountUp } from "./ui";

const RADIUS = 104;
const CENTER = 124;
const SWEEP = 240;
const START = 150;

const point = (degrees: number, radius = RADIUS) => {
  const radians = (degrees * Math.PI) / 180;
  return { x: CENTER + radius * Math.cos(radians), y: CENTER + radius * Math.sin(radians) };
};

function arc(from: number, to: number) {
  const a = point(from),
    b = point(to);
  return `M${a.x.toFixed(2)} ${a.y.toFixed(2)} A${RADIUS} ${RADIUS} 0 ${to - from > 180 ? 1 : 0} 1 ${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
}

export function AqiDial({ aqi, scale }: { aqi: number; scale: Scale }) {
  const { t, loc } = useStore();
  const reduced = useReducedMotion();
  const bands = BANDS[scale];
  const band = bandFor(aqi, scale);
  const segment = SWEEP / bands.length;
  const index = bands.indexOf(band);
  const floor = index === 0 ? 0 : bands[index - 1].max;
  const share = Math.min(1, (aqi - floor) / (band.max - floor));
  const needle = START + segment * (index + share);
  const tip = point(needle);

  return (
    <div
      className="relative mx-auto w-full max-w-[280px]"
      role="img"
      aria-label={`${loc("AQI")} ${aqi}, ${t(band.key as MessageKey)}`}
    >
      <svg viewBox="0 0 248 212" className="h-auto w-full" aria-hidden>
        {bands.map((item, position) => (
          <path
            key={item.key}
            d={arc(START + segment * position + 1.5, START + segment * (position + 1) - 1.5)}
            fill="none"
            stroke={item.fill}
            strokeWidth="11"
            strokeLinecap="round"
            opacity={position === index ? 1 : 0.28}
          />
        ))}
        <motion.circle
          r="9"
          fill={band.fill}
          stroke="rgb(var(--panel))"
          strokeWidth="3"
          initial={reduced ? { cx: tip.x, cy: tip.y } : { cx: point(START).x, cy: point(START).y }}
          animate={{ cx: tip.x, cy: tip.y }}
          transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
        />
      </svg>
      <div className="absolute inset-x-0 top-[30%] text-center">
        <p className="eyebrow">{loc(`AQI · ${scale === "cpcb" ? "CPCB" : "US"}`)}</p>
        <CountUp value={aqi} className="block font-display text-7xl font-semibold leading-none tracking-tight" />
        <p className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: band.fill }} />
          {t(band.key as MessageKey)}
        </p>
      </div>
    </div>
  );
}

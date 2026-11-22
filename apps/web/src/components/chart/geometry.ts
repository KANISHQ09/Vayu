export interface Series {
  name: string;
  values: number[];
  color: string;
  area?: boolean;
}

export const CHART_WIDTH = 760;
export const HEIGHT = 260;
export const PADDING = { top: 16, right: 14, bottom: 28, left: 40 };
const TICK_SHARES = [0, 0.25, 0.5, 0.75, 1];

function niceMax(value: number) {
  const step = value > 400 ? 100 : value > 150 ? 50 : 25;
  return Math.ceil(value / step) * step || 50;
}

/** Maps chart data to SVG coordinates. */
export function buildGeometry(series: Series[], count: number) {
  const width = CHART_WIDTH;
  const innerWidth = width - PADDING.left - PADDING.right;
  const innerHeight = HEIGHT - PADDING.top - PADDING.bottom;
  const max = niceMax(Math.max(...series.flatMap((s) => s.values), 1));
  const x = (index: number) => PADDING.left + (index / Math.max(count - 1, 1)) * innerWidth;
  const y = (value: number) => PADDING.top + innerHeight - (value / max) * innerHeight;
  const path = (values: number[]) =>
    values.map((value, index) => `${index ? "L" : "M"}${x(index).toFixed(1)} ${y(value).toFixed(1)}`).join(" ");
  const ticks = TICK_SHARES.map((share) => Math.round(max * share));
  return { width, innerWidth, innerHeight, count, x, y, path, ticks };
}

export type Geometry = ReturnType<typeof buildGeometry>;

import type { AqiPair, Scale } from "./types";

/** Band fills follow the CPCB colour convention. Every use is paired with a text label. */
export const BANDS: Record<Scale, { max: number; key: string; fill: string }[]> = {
  cpcb: [
    { max: 50, key: "good", fill: "#2f9e5b" },
    { max: 100, key: "satisfactory", fill: "#8cc152" },
    { max: 200, key: "moderate", fill: "#e8c33a" },
    { max: 300, key: "poor", fill: "#ee8a2c" },
    { max: 400, key: "very_poor", fill: "#d9403a" },
    { max: 500, key: "severe", fill: "#8f1d2c" },
  ],
  us: [
    { max: 50, key: "good", fill: "#2f9e5b" },
    { max: 100, key: "moderate", fill: "#e8c33a" },
    { max: 150, key: "usg", fill: "#ee8a2c" },
    { max: 200, key: "unhealthy", fill: "#d9403a" },
    { max: 300, key: "very_unhealthy", fill: "#8e3b9e" },
    { max: 500, key: "hazardous", fill: "#8f1d2c" },
  ],
};

export const bandFor = (aqi: number, scale: Scale) => BANDS[scale].find((band) => aqi <= band.max) ?? BANDS[scale][5];
export const readAqi = (pair: AqiPair, scale: Scale) => pair[scale];

/** Maps PM2.5 to how dense the animated smog should look (0 clear, 1 heavy). */
export const smogDensity = (pm25: number) => Math.max(0.04, Math.min(1, Math.pow(pm25 / 320, 0.8)));

export const formatHour = (iso: string, locale = "en") => {
  const hour = Number(iso.slice(11, 13));
  if (locale === "hi") {
    const part = hour < 5 || hour >= 20 ? "रात" : hour < 12 ? "सुबह" : hour < 16 ? "दोपहर" : "शाम";
    return `${part} ${hour % 12 || 12}`;
  }
  const suffix = hour < 12 ? "am" : "pm";
  return `${hour % 12 || 12}${suffix}`;
};

export const formatDay = (iso: string, locale: string) =>
  new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString(locale === "hi" ? "hi-IN" : "en-IN", {
    weekday: "short",
  });

export const formatNumber = (value: number, locale: string, digits = 0) =>
  value.toLocaleString(locale === "hi" ? "hi-IN" : "en-IN", { maximumFractionDigits: digits });

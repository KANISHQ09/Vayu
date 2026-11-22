import { describe, expect, it } from "vitest";
import { bandFor, formatDay, formatHour, formatNumber, smogDensity } from "./aqi";

describe("bandFor", () => {
  it.each([
    [50, "good"],
    [51, "satisfactory"],
    [200, "moderate"],
    [300, "poor"],
    [400, "very_poor"],
    [500, "severe"],
    [900, "severe"],
  ])("maps CPCB %i to %s", (aqi, key) => {
    expect(bandFor(aqi, "cpcb").key).toBe(key);
  });

  it.each([
    [100, "moderate"],
    [150, "usg"],
    [200, "unhealthy"],
    [300, "very_unhealthy"],
    [301, "hazardous"],
  ])("maps US %i to %s", (aqi, key) => {
    expect(bandFor(aqi, "us").key).toBe(key);
  });
});

describe("formatHour", () => {
  it.each([
    ["2026-01-01T00:00", "12am"],
    ["2026-01-01T09:00", "9am"],
    ["2026-01-01T12:00", "12pm"],
    ["2026-01-01T15:00", "3pm"],
  ])("formats %s in English", (iso, expected) => {
    expect(formatHour(iso)).toBe(expected);
  });

  it.each([
    ["2026-01-01T02:00", "रात 2"],
    ["2026-01-01T09:00", "सुबह 9"],
    ["2026-01-01T14:00", "दोपहर 2"],
    ["2026-01-01T17:00", "शाम 5"],
    ["2026-01-01T21:00", "रात 9"],
  ])("formats %s in Hindi", (iso, expected) => {
    expect(formatHour(iso, "hi")).toBe(expected);
  });
});

describe("display helpers", () => {
  it("keeps smog density in range and rising", () => {
    expect(smogDensity(0)).toBeCloseTo(0.04);
    expect(smogDensity(5000)).toBe(1);
    expect(smogDensity(200)).toBeGreaterThan(smogDensity(50));
  });

  it("formats numbers and days by locale", () => {
    expect(formatNumber(1234.56, "en", 1)).toBe("1,234.6");
    expect(formatDay("2026-11-22", "en")).toBe("Sun");
  });
});

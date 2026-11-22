import { describe, expect, it } from "vitest";
import { FALLBACK_CITIES, distanceKm, nearestCity } from "./geo";

describe("distanceKm", () => {
  it("is zero for the same point", () => {
    expect(distanceKm(28.6, 77.2, 28.6, 77.2)).toBe(0);
  });

  it("matches the known Delhi to Lucknow distance", () => {
    expect(distanceKm(28.6139, 77.209, 26.8467, 80.9462)).toBeGreaterThan(410);
    expect(distanceKm(28.6139, 77.209, 26.8467, 80.9462)).toBeLessThan(430);
  });
});

describe("nearestCity", () => {
  it("picks the closest supported city", () => {
    expect(nearestCity(28.46, 77.03, FALLBACK_CITIES)?.id).toBe("delhi");
  });

  it("returns null when no supported city is in range", () => {
    expect(nearestCity(12.97, 77.59, FALLBACK_CITIES)).toBeNull();
  });
});

import type { City } from "./types";

const EARTH_RADIUS_KM = 6371;
/** Beyond this distance a city's air data would not describe the user's location. */
export const MAX_NEARBY_KM = 150;

export const FALLBACK_CITIES: City[] = [
  { id: "delhi", name: { en: "Delhi-NCR", hi: "दिल्ली-एनसीआर" }, lat: 28.6139, lon: 77.209 },
  { id: "lucknow", name: { en: "Lucknow", hi: "लखनऊ" }, lat: 26.8467, lon: 80.9462 },
  { id: "bhopal", name: { en: "Bhopal", hi: "भोपाल" }, lat: 23.2599, lon: 77.4126 },
  { id: "patna", name: { en: "Patna", hi: "पटना" }, lat: 25.5941, lon: 85.1376 },
];

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

/** Great-circle distance between two points, in kilometres. */
export function distanceKm(latA: number, lonA: number, latB: number, lonB: number): number {
  const latDelta = toRadians(latB - latA);
  const lonDelta = toRadians(lonB - lonA);
  const haversine =
    Math.sin(latDelta / 2) ** 2 + Math.cos(toRadians(latA)) * Math.cos(toRadians(latB)) * Math.sin(lonDelta / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(haversine)));
}

/** The closest supported city within range, or null. Runs on the device, so coordinates are never sent. */
export function nearestCity(lat: number, lon: number, cities: City[]): City | null {
  let best: City | null = null;
  let bestDistance = MAX_NEARBY_KM;
  for (const city of cities) {
    const distance = distanceKm(lat, lon, city.lat, city.lon);
    if (distance <= bestDistance) {
      best = city;
      bestDistance = distance;
    }
  }
  return best;
}

/** Safe access to browser storage, which can be blocked, full or hold data from an older version. */

export type JsonRecord = Record<string, unknown>;

export function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Reads a JSON object from localStorage, or null when it is missing, blocked or malformed. */
export function readRecord(key: string): JsonRecord | null {
  try {
    const raw = window.localStorage.getItem(key);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

import { afterEach, describe, expect, it, vi } from "vitest";
import { isRecord, readRecord } from "./storage";

function stubStorage(value: string | null) {
  vi.stubGlobal("window", { localStorage: { getItem: () => value } });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("isRecord", () => {
  it("accepts plain objects only", () => {
    expect(isRecord({ a: 1 })).toBe(true);
    expect(isRecord([])).toBe(false);
    expect(isRecord(null)).toBe(false);
    expect(isRecord("text")).toBe(false);
  });
});

describe("readRecord", () => {
  it("returns a saved object", () => {
    stubStorage('{"language":"hi"}');
    expect(readRecord("key")).toEqual({ language: "hi" });
  });

  it("ignores missing, malformed and non-object values", () => {
    stubStorage(null);
    expect(readRecord("key")).toBeNull();
    stubStorage("{broken");
    expect(readRecord("key")).toBeNull();
    stubStorage("[1,2]");
    expect(readRecord("key")).toBeNull();
  });
});

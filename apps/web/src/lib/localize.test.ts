import { describe, expect, it } from "vitest";
import { dictionary } from "./i18n";
import { localizeAnswer, toHindi } from "./localize";

describe("toHindi", () => {
  it.each([
    ["Vayu", "वायु"],
    ["AQI 182", "एक्यूआई 182"],
    ["PM2.5 80 µg/m³", "पीएम2.5 80 माइक्रोग्राम/घन मी"],
    ["250 m³/h", "250 घन मी/घंटा"],
    ["12 km/h", "12 किमी/घंटा"],
    ["9 kg CO₂e", "9 किग्रा सीओ₂ई"],
    ["5 g", "5 ग्राम"],
    ["400 m", "400 मी"],
  ])("translates %s", (input, expected) => {
    expect(toHindi(input)).toBe(expected);
  });

  it("does not change terms inside longer words", () => {
    expect(toHindi("ACTION [kb_masks]")).toBe("ACTION [kb_masks]");
  });
});

describe("localizeAnswer", () => {
  it("translates terms in a Devanagari reply", () => {
    expect(localizeAnswer("बाहर जाते समय N95 मास्क पहनें और घर के अंदर रहें।")).toContain("एन95");
  });

  it.each(["N95 kapde ke mask se behtar hai", "Wear a fitted N95 outdoors."])(
    "leaves Roman reply unchanged: %s",
    (reply) => {
      expect(localizeAnswer(reply)).toBe(reply);
    },
  );
});

describe("dictionary", () => {
  it("has the same non-empty keys in English and Hindi", () => {
    expect(Object.keys(dictionary.hi).sort()).toEqual(Object.keys(dictionary.en).sort());
    expect(Object.values(dictionary.hi).every(Boolean)).toBe(true);
  });
});

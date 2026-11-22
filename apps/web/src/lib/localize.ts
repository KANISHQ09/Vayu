/** Hindi display forms for brand names, abbreviations and units. Official source titles stay as published. */
const TERMS: Record<string, string> = {
  "Tele-MANAS": "टेली-मानस",
  "Berkeley Earth": "बर्कले अर्थ",
  "Open-Meteo": "ओपन-मीटियो",
  "US EPA": "यूएस ईपीए",
  "µg/m³": "माइक्रोग्राम/घन मी",
  "m³/h": "घन मी/घंटा",
  "km/h": "किमी/घंटा",
  "PM2.5": "पीएम2.5",
  PM10: "पीएम10",
  "CO₂e": "सीओ₂ई",
  KN95: "केएन95",
  N95: "एन95",
  MERV: "मर्व",
  CADR: "सीएडीआर",
  COPD: "सीओपीडी",
  CPCB: "सीपीसीबी",
  CAMS: "कैम्स",
  AQI: "एक्यूआई",
  LPG: "एलपीजी",
  DIY: "डीआईवाई",
  WHO: "डब्ल्यूएचओ",
  AC: "एसी",
  US: "यूएस",
  AI: "एआई",
  Gemini: "जेमिनी",
  Vayu: "वायु",
  "m²": "वर्ग मी",
  "m³": "घन मी",
  km: "किमी",
  kg: "किग्रा",
  µg: "माइक्रोग्राम",
  "°C": "°से",
};

const escape = (term: string) => term.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
const PATTERN = new RegExp(
  `(?<![A-Za-z_])(${Object.keys(TERMS)
    .sort((a, b) => b.length - a.length)
    .map(escape)
    .join("|")})(?![A-Za-z_²³])`,
  "g",
);

export function toHindi(text: string) {
  return text
    .replace(PATTERN, (term) => TERMS[term])
    .replace(/(\d)\s?g(?![A-Za-z])/g, "$1 ग्राम")
    .replace(/(\d)\s?m(?![A-Za-z²³])/g, "$1 मी");
}

/** Assistant replies can be English, Hindi or Hinglish, so only Devanagari replies get Hindi terms. */
export function localizeAnswer(text: string) {
  const devanagari = text.match(/[\u0900-\u097F]/g)?.length ?? 0;
  const latin = text.replace(/\[kb_[a-z0-9_]+\]/g, "").match(/[A-Za-z]/g)?.length ?? 0;
  return devanagari > latin ? toHindi(text) : text;
}

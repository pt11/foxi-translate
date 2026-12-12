/** Languages Foxi knows by short code. Codes are what people type after /lang. */
export const LANGUAGES: Record<string, string> = {
  th: "Thai",
  en: "English",
  zh: "Chinese (Simplified)",
  "zh-tw": "Chinese (Traditional)",
  my: "Burmese (Myanmar)",
  lo: "Lao",
  km: "Khmer",
  ja: "Japanese",
  ko: "Korean",
  vi: "Vietnamese",
  id: "Indonesian",
  ms: "Malay",
  tl: "Filipino",
  hi: "Hindi",
  ru: "Russian",
  fr: "French",
  de: "German",
  es: "Spanish",
  it: "Italian",
  pt: "Portuguese",
  ar: "Arabic",
  ne: "Nepali",
};

/** People often type a country code instead of a language code. */
const ALIASES: Record<string, string> = {
  cn: "zh",
  tw: "zh-tw",
  mm: "my",
  la: "lo",
  kh: "km",
  jp: "ja",
  kr: "ko",
  vn: "vi",
  ph: "tl",
  fil: "tl",
  gb: "en",
  uk: "en",
};

export function normalizeLanguage(code: string): string | null {
  const c = code.trim().toLowerCase().replace("_", "-");
  const resolved = ALIASES[c] ?? c;
  return resolved in LANGUAGES ? resolved : null;
}

/** The short tag shown in replies, e.g. "EN", "ZH-TW". */
export function tag(code: string): string {
  return code.toUpperCase();
}

// Group settings page: the rules, kept apart from the screen so they can be tested.
// Must match the bot: src/languages.ts, src/groupType.ts and parseSettings in src/commands.ts.

/** Every language Foxi translates into, by code, in its own script. Most used in Thailand first. */
export const LANGUAGE_NAMES = {
  th: "ไทย", my: "မြန်မာ", en: "English", zh: "简体中文", "zh-tw": "繁體中文", lo: "ລາວ", km: "ខ្មែរ",
  vi: "Tiếng Việt", ja: "日本語", ko: "한국어", id: "Bahasa Indonesia", ms: "Bahasa Melayu", tl: "Filipino",
  hi: "हिन्दी", ne: "नेपाली", ru: "Русский", fr: "Français", de: "Deutsch", es: "Español", it: "Italiano",
  pt: "Português", ar: "العربية",
};

/** The tone each group type brings (src/groupType.ts). */
export const TYPE_TONES = {
  hotel: "formal", restaurant: "formal", realestate: "formal", factory: "clear", construction: "clear",
  business: "formal", recruitment: "clear", logistics: "clear", healthcare: "clear", tour: "auto",
  class: "clear", parents: "formal", students: "casual", bible: "auto", community: "auto", family: "casual", couple: "casual", friends: "casual",
};

export const TONES = ["auto", "formal", "clear", "casual"];

/** The page's language for a LINE app language: th, my, en, zh, zh-tw or ja. Lao reads Thai; the rest get English. */
export function pickUiLanguage(lineLang) {
  const c = String(lineLang || "").toLowerCase();
  if (/^zh-(hant|tw|hk|mo)/.test(c)) return "zh-tw";
  if (c === "zh" || c.startsWith("zh-")) return "zh";
  const base = c.split("-")[0];
  if (base === "lo") return "th";
  return ["th", "my", "ja"].includes(base) ? base : "en";
}

/** The tone in effect: the one set with /tone, else the group type's, else auto. */
export function toneFor({ tone, type }) {
  return tone || (type ? TYPE_TONES[type] : "auto") || "auto";
}

/**
 * The command Apply posts: only what changed, joined by " · ". "" when nothing changed.
 * /type resets the tone to the type's own, so /tone is added after a new type only when a different tone is picked.
 */
export function commandFor(before, after) {
  const parts = [];
  if (after.langs.join(" ") !== before.langs.join(" ")) parts.push(`/lang ${after.langs.join(" ")}`);
  const typeChanged = (after.type || null) !== (before.type || null);
  if (typeChanged) parts.push(`/type ${after.type || "none"}`);
  const toneAfterType = typeChanged ? toneFor({ tone: null, type: after.type }) : before.tone;
  if (after.tone !== toneAfterType) parts.push(`/tone ${after.tone}`);
  return parts.join(" · ");
}

/** Apply is on when something changed and the group keeps 1 to its plan's number of languages. */
export function canApply(before, after, maxLanguages) {
  return after.langs.length >= 1 && after.langs.length <= maxLanguages && commandFor(before, after) !== "";
}

/**
 * The group code from the page's address. null while LIFF is still redirecting: opening
 * liff.line.me/<id>?g=X first loads this page with ?liff.state=..., and liff.init() then moves it to ?g=X.
 */
export function linkCode(search) {
  const params = new URLSearchParams(search);
  if (params.has("liff.state")) return null;
  return params.get("g") || "";
}

/**
 * The Commands page's language when the link is liff.line.me/<id>?view=commands&lang=xx: one of the page's
 * languages, or "" to pick it as usual. null for Group settings links, and while LIFF is still redirecting.
 */
export function commandsLanguage(search) {
  const params = new URLSearchParams(search);
  if (params.has("liff.state") || params.get("view") !== "commands") return null;
  return params.get("lang") ? pickUiLanguage(params.get("lang")) : "";
}

/** After the API says signed out: sign in again only outside LINE (inside, LIFF signs in by itself), and once. */
export function signedOutAction(inClient, alreadyTried) {
  return inClient || alreadyTried ? "error" : "login";
}

/** Tapping a language: off if on; back on in its saved place if it was one of the group's, else at the end. */
export function toggleLanguage(langs, code, saved) {
  if (langs.includes(code)) return langs.filter((c) => c !== code);
  const next = [...langs, code];
  const rank = (c) => (saved.includes(c) ? saved.indexOf(c) : saved.length + next.indexOf(c));
  return next.sort((a, b) => rank(a) - rank(b));
}


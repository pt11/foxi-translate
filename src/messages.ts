/** Everything Foxi says. Short, friendly, out of the way (see brand kit 03 "Type and voice"). */
import { tag } from "./languages";
import type { Tone } from "./tone";

/** Sent when someone adds Foxi as a friend. Its one job: get Foxi into a group. */
export const GREETING =
  "Hi, I'm Foxi! I translate LINE group chats, so everyone can write in their own language.\n\n" +
  "To start:\n" +
  "1. Open your group and tap ≡ > Invite\n" +
  "2. Pick Foxi Translate\n" +
  "3. Chat as usual\n\n" +
  "In the group, type /lang en zh to choose languages. Free for 50 translations a day. Tap Menu below for help.\n\n" +
  "สวัสดี ฉันคือ Foxi! ฉันช่วยแปลแชทกลุ่มใน LINE ให้ทุกคนพิมพ์ภาษาของตัวเองได้\n" +
  "เริ่มใช้: เปิดกลุ่ม แตะ ≡ > เชิญ แล้วเลือก Foxi Translate\n" +
  "ในกลุ่ม พิมพ์ /lang en zh เพื่อเลือกภาษา ฟรีวันละ 50 ข้อความ";

export function joined(langs: string[]): string {
  return (
    `Foxi has landed in this group. Translating: ${langs.map(tag).join(" · ")}. Just chat as usual.\n` +
    "Type /lang en zh to pick languages, or /help for more.\n" +
    "Business group? Type /tone formal for polite, professional translations.\n\n" +
    "Foxi มาถึงกลุ่มนี้แล้ว คุยกันตามปกติได้เลย"
  );
}

export const HELP =
  "Foxi translates every message into the group's languages.\n\n" +
  "/lang  show this group's languages\n" +
  "/off  pause Foxi in this group\n" +
  "/on  turn Foxi back on\n" +
  "/lang en zh  translate into English and Chinese\n" +
  "/tone formal  polite, professional translations\n" +
  "/tone casual  relaxed, friendly translations\n" +
  "/tone auto  match each person's tone (default)\n" +
  "/help  show this message\n\n" +
  "Codes: th en zh my lo km ja ko vi id ms tl hi …";

export const PAUSED = "Foxi is paused in this group. Type /on to turn it back on.\n\nFoxi หยุดแปลในกลุ่มนี้แล้ว พิมพ์ /on เพื่อเปิดอีกครั้ง";

export const RESUMED = "Foxi is back on. Just chat as usual.\n\nFoxi กลับมาแล้ว คุยกันตามปกติได้เลย";

export function currentLanguages(langs: string[]): string {
  return `This group's languages: ${langs.map(tag).join(" · ")}\nType /lang en zh to change them.`;
}

export function languagesSet(langs: string[]): string {
  return `Done. Foxi now translates into ${langs.map(tag).join(" · ")}.`;
}

export function unknownLanguages(codes: string[]): string {
  return `I don't know ${codes.map((c) => `"${c}"`).join(", ")}. Try codes like en, th, zh, my, lo, km, ja, ko, vi.`;
}

export function tooManyLanguages(max: number): string {
  return `This group's plan allows ${max} languages. Pick ${max} or fewer, or upgrade to Pro for up to 5.`;
}

const TONE_NAMES: Record<Tone, string> = {
  auto: "auto: Foxi matches each person's tone, never more casual than they wrote",
  formal: "formal: polite, professional language for work",
  casual: "casual: relaxed, friendly language",
};

const TONE_NAMES_TH: Record<Tone, string> = { auto: "อัตโนมัติ", formal: "ทางการ", casual: "กันเอง" };

export function currentTone(tone: Tone): string {
  return (
    `This group's tone is ${TONE_NAMES[tone]}.\n` +
    "Change it with /tone formal, /tone casual or /tone auto.\n\n" +
    `โทนของกลุ่มนี้: ${TONE_NAMES_TH[tone]}`
  );
}

export function toneSet(tone: Tone): string {
  return `Done. Tone is now ${TONE_NAMES[tone]}.\n\nตั้งโทนเป็น "${TONE_NAMES_TH[tone]}" แล้ว`;
}

export const UNKNOWN_TONE =
  "Pick a tone: /tone formal, /tone casual or /tone auto.\n\nเลือกโทน: /tone formal (ทางการ), /tone casual (กันเอง) หรือ /tone auto";

export const DAILY_LIMIT =
  "Foxi has reached today's 50 free translations for this group. It starts again at midnight (Thailand time). Upgrade to Pro for unlimited translations.\n\n" +
  "วันนี้ครบ 50 ข้อความฟรีแล้ว จะเริ่มใหม่ตอนเที่ยงคืน";

/** One line per language: a small tag, then the text. No extra words. */
export function formatTranslations(translations: { language: string; text: string }[]): string {
  return translations.map((t) => `[${tag(t.language)}] ${t.text}`).join("\n");
}

/* Answers to rich menu taps (1:1 chat with Foxi). */

export const MENU_ADD_TO_GROUP =
  "To add Foxi to a group:\n" +
  "1. Open the group in LINE.\n" +
  "2. Tap the menu (≡), then Invite.\n" +
  "3. Pick Foxi Translate from your friends.\n" +
  "Foxi joins and starts translating right away.\n\n" +
  "เปิดกลุ่ม แตะเมนู (≡) > เชิญ แล้วเลือก Foxi Translate";

export const MENU_HOW_IT_WORKS =
  "1. Add Foxi as a friend.\n" +
  "2. Invite Foxi to your group.\n" +
  "3. Chat as usual. Foxi detects each language and posts the translation right under it.\n\n" +
  "Type /lang en zh in the group to choose its languages.\n" +
  "For work groups, type /tone formal for polite, professional translations.";

export const MENU_LANGUAGES =
  "Each group picks its own languages. In your group, type:\n" +
  "/lang en zh\n" +
  "Foxi then translates every message into English and Chinese.\n\n" +
  "Type /lang in the group to see its current languages.\n" +
  "Codes: th en zh my lo km ja ko vi id ms tl hi …\n\n" +
  "ในกลุ่ม พิมพ์ /lang ตามด้วยรหัสภาษา เช่น /lang en zh";

export const MENU_PRICING =
  "Free: ฿0. 1 group, 50 translations a day, 2 languages per group.\n" +
  "Pro: unlimited translations, up to 5 languages per group.\n" +
  "Business: many groups on one bill. Let's talk.\n\n" +
  "Prices in Thai baht, VAT included.";

export const MENU_UPGRADE =
  "Pro upgrades open soon. Until then, every group can use Foxi free: 50 translations a day.\n\n" +
  "อัปเกรดเป็น Pro ได้เร็วๆ นี้";

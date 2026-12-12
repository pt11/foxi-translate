/** Everything Foxi says. Short, friendly, out of the way (see brand kit 03 "Type and voice"). */
import { tag } from "./languages";

export const GREETING =
  "Hi, I'm Foxi! Add me to a group and everyone can chat in their own language. Type /lang to choose languages.\n\n" +
  "สวัสดี ฉันคือ Foxi! เพิ่มฉันเข้ากลุ่ม แล้วทุกคนคุยกันได้ด้วยภาษาของตัวเอง";

export function joined(langs: string[]): string {
  return (
    `Foxi has landed in this group. Translating: ${langs.map(tag).join(" · ")}. Just chat as usual.\n` +
    "Type /lang en zh to pick languages, or /help for more.\n\n" +
    "Foxi มาถึงกลุ่มนี้แล้ว คุยกันตามปกติได้เลย"
  );
}

export const HELP =
  "Foxi translates every message into the group's languages.\n\n" +
  "/lang  show this group's languages\n" +
  "/lang en zh  translate into English and Chinese\n" +
  "/help  show this message\n\n" +
  "Codes: th en zh my lo km ja ko vi id ms tl hi …";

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

export const DAILY_LIMIT =
  "Foxi has reached today's 50 free translations for this group. It starts again at midnight (Thailand time). Upgrade to Pro for unlimited translations.\n\n" +
  "วันนี้ครบ 50 ข้อความฟรีแล้ว จะเริ่มใหม่ตอนเที่ยงคืน";

/** One line per language: a small tag, then the text. No extra words. */
export function formatTranslations(translations: { language: string; text: string }[]): string {
  return translations.map((t) => `[${tag(t.language)}] ${t.text}`).join("\n");
}

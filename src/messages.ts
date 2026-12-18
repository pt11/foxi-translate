/** Everything Foxi says. Short, friendly, out of the way (see brand kit 03 "Type and voice"). */
import { tag } from "./languages";
import { GROUP_TYPES, GROUP_TYPE_LIST, type GroupType } from "./groupType";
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
    "What kind of group is this? Type /type hotel, /type factory, /type realestate, /type business or /type family for better translations.\n\n" +
    "Foxi มาถึงกลุ่มนี้แล้ว คุยกันตามปกติได้เลย"
  );
}

export const HELP =
  "Foxi translates every message into the group's languages.\n\n" +
  "/lang  show this group's languages\n" +
  "/off  pause Foxi in this group\n" +
  "/on  turn Foxi back on\n" +
  "/lang en zh  translate into English and Chinese\n" +
  "/type hotel  tell Foxi what kind of group this is\n" +
  `   (${GROUP_TYPE_LIST})\n` +
  "/tone formal  polite, professional translations\n" +
  "/tone clear  short, plain instructions for workers\n" +
  "/tone casual  relaxed, friendly translations\n" +
  "/tone auto  match each person's tone (default)\n" +
  "/feedback …  send a note to the Foxi team\n" +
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

/** Text version of the Settings saved card. */
export function settingsSaved(langs: string[], type: GroupType | null, tone: Tone): string {
  const typePart = type ? ` Group type: ${GROUP_TYPES[type].label}.` : "";
  return `Done. Foxi now translates into ${langs.map(tag).join(" · ")}.${typePart} Tone: ${TONE_NAMES[tone]}.\n\nบันทึกการตั้งค่าแล้ว`;
}

export function tooManyLanguages(max: number): string {
  return `This group's plan allows ${max} languages. Pick ${max} or fewer, or upgrade to Pro for up to 5.`;
}

const TONE_NAMES: Record<Tone, string> = {
  auto: "auto: Foxi matches each person's tone, never more casual than they wrote",
  formal: "formal: polite, professional language for work",
  casual: "casual: relaxed, friendly language",
  clear: "clear: short, plain, polite sentences that are easy to follow",
};

const TONE_NAMES_TH: Record<Tone, string> = { auto: "อัตโนมัติ", formal: "ทางการ", casual: "กันเอง", clear: "เข้าใจง่าย" };

export function currentTone(tone: Tone): string {
  return (
    `This group's tone is ${TONE_NAMES[tone]}.\n` +
    "Change it with /tone formal, /tone clear, /tone casual or /tone auto.\n\n" +
    `โทนของกลุ่มนี้: ${TONE_NAMES_TH[tone]}`
  );
}

export function toneSet(tone: Tone): string {
  return `Done. Tone is now ${TONE_NAMES[tone]}.\n\nตั้งโทนเป็น "${TONE_NAMES_TH[tone]}" แล้ว`;
}

export const UNKNOWN_TONE =
  "Pick a tone: /tone formal, /tone clear, /tone casual or /tone auto.\n\nเลือกโทน: /tone formal (ทางการ), /tone clear (เข้าใจง่าย), /tone casual (กันเอง) หรือ /tone auto";

export function currentType(type: GroupType | null): string {
  if (!type) {
    return (
      "This group has no type yet. Tell Foxi what kind of group it is for better translations, for example /type hotel.\n" +
      `Types: ${GROUP_TYPE_LIST}\n\n` +
      "บอก Foxi ว่ากลุ่มนี้เป็นกลุ่มแบบไหน เช่น /type hotel"
    );
  }
  const info = GROUP_TYPES[type];
  return (
    `This is a ${info.label} group. Tone: ${TONE_NAMES[info.tone]}.\n` +
    "Change it with /type, or remove it with /type none.\n\n" +
    `กลุ่มนี้เป็นกลุ่ม${info.labelTh}`
  );
}

export function typeSet(type: GroupType | null): string {
  if (!type) return "Done. This group has no type now; Foxi matches each person's tone.\n\nลบประเภทกลุ่มแล้ว";
  const info = GROUP_TYPES[type];
  return (
    `Done. Foxi now translates for a ${info.label} group, with the ${TONE_NAMES[info.tone]} tone.\n` +
    "Want a different tone? Type /tone formal, /tone clear or /tone casual.\n\n" +
    `ตั้งเป็นกลุ่ม${info.labelTh}แล้ว โทน: ${TONE_NAMES_TH[info.tone]}`
  );
}

export const UNKNOWN_TYPE =
  `Pick a group type: /type hotel, for example.\nTypes: ${GROUP_TYPE_LIST}, or none.\n\n` +
  "เลือกประเภทกลุ่ม เช่น /type hotel หรือ /type factory";

export const DAILY_LIMIT =
  "Foxi has reached today's 50 free translations for this group. It starts again at midnight (Thailand time). Upgrade to Pro for more translations and up to 5 languages.\n\n" +
  "วันนี้ครบ 50 ข้อความฟรีแล้ว จะเริ่มใหม่ตอนเที่ยงคืน";

/** One line per language: a small tag, then the text. No extra words. */
export function formatTranslations(translations: { language: string; text: string }[]): string {
  return translations.map((t) => `[${tag(t.language)}] ${t.text}`).join("\n");
}

/* Telegram: the one-to-one chat (Foxi joins a group from a t.me link, not LINE's Invite). */

const addToGroupLink = (botUsername: string) => `https://t.me/${botUsername}?startgroup=1`;

/** Sent on /start in the one-to-one chat. Its one job: get Foxi into a group. */
export function tgGreeting(botUsername: string): string {
  return (
    "Hi, I'm Foxi! I translate Telegram group chats, so everyone can write in their own language.\n\n" +
    "To start:\n" +
    `1. Tap this link and pick your group: ${addToGroupLink(botUsername)}\n` +
    "2. Chat as usual\n\n" +
    "In the group, type /lang en zh to choose languages. Free for 50 translations a day. Type /help for all commands.\n\n" +
    "สวัสดี ฉันคือ Foxi! ฉันช่วยแปลแชทกลุ่มใน Telegram ให้ทุกคนพิมพ์ภาษาของตัวเองได้\n" +
    "เริ่มใช้: แตะลิงก์ด้านบนแล้วเลือกกลุ่ม ฟรีวันละ 50 ข้อความ\n\n" +
    "Foxi က Telegram group chat တွေကို ဘာသာပြန်ပေးပါတယ်။ အပေါ်က link ကိုနှိပ်ပြီး group ကို ရွေးပါ။"
  );
}

/** Any other message sent to Foxi one-to-one on Telegram: Foxi translates only in groups. */
export function tgOneToOne(botUsername: string): string {
  return (
    `Foxi translates in groups, not in this chat. To use it, add Foxi to a group: ${addToGroupLink(botUsername)}\n` +
    "Type /help for the commands. Questions about plans or anything else: contact@foxitranslate.com\n\n" +
    "Foxi แปลในกลุ่มเท่านั้น เพิ่ม Foxi เข้ากลุ่มเพื่อเริ่มใช้งาน\n\n" +
    "Foxi က group ထဲမှာပဲ ဘာသာပြန်ပါတယ်။ Foxi ကို group ထဲ ထည့်ပါ။"
  );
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
  "Tell Foxi what kind of group it is, like /type hotel or /type factory, for translations that fit the job.";

/** Any message sent to Foxi one-to-one that isn't a command: Foxi translates only in groups. */
export const ONE_TO_ONE =
  "Foxi translates in groups, not in this chat. To use it, add Foxi to a group: open the group, tap the menu (≡), then Invite, and pick Foxi Translate.\n" +
  "Use the menu below for help, pricing and settings. Questions about plans or anything else: contact@foxitranslate.com\n\n" +
  "Foxi แปลในกลุ่มเท่านั้น เพิ่ม Foxi เข้ากลุ่มเพื่อเริ่มใช้งาน\n\n" +
  "Foxi က group ထဲမှာပဲ ဘာသာပြန်ပါတယ်။ Foxi ကို group ထဲ ထည့်ပါ။";

export const MENU_SETTINGS =
  "Group settings open from inside a group, so Foxi knows which group to change:\n" +
  "1. Open the group in LINE.\n" +
  "2. Type /help.\n" +
  "3. Tap Group settings on Foxi's card.\n" +
  "Pick languages, tone and group type, then tap Apply. Foxi posts the change in the group.\n\n" +
  "เปิดกลุ่ม พิมพ์ /help แล้วแตะ ตั้งค่ากลุ่ม";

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

// Owner-only problem alerts (/alerts). English only: this is for Foxi's owner, not groups.
export const ALERTS_LINKED = "Alerts are on. Foxi will message you here when something breaks, at most once every 6 hours for each kind of problem.\n\nSend /alerts test to try it, or /alerts off to stop.";
export const ALERTS_BAD_CODE = "That code is wrong or has expired. Get a new one from the Foxi admin dashboard.";
export const ALERTS_OFF = "Alerts are off. Link again any time from the admin dashboard.";
export const ALERTS_TEST = "Sending a test alert…";
export const ALERTS_HELP = "Alerts are on. Send /alerts test to try them, or /alerts off to stop.";
export const ALERTS_PRIVATE_ONLY = "Send this to Foxi in a one-to-one chat, not in a group.";

// /feedback replies (English and Thai, like the other group notices).
export const FEEDBACK_HOW =
  "Type /feedback and your note, for example:\n/feedback The Myanmar translation was too formal\n\n" +
  "พิมพ์ /feedback ตามด้วยข้อความ เช่น\n/feedback คำแปลภาษาพม่าทางการเกินไป";
export const FEEDBACK_THANKS =
  "Thanks! Your note was sent to the Foxi team.\n\nขอบคุณ! ส่งข้อความถึงทีม Foxi แล้ว";
export const FEEDBACK_LIMIT =
  "This chat has sent 3 notes today. Please try again tomorrow.\n\nวันนี้แชทนี้ส่งข้อความครบ 3 ครั้งแล้ว ลองใหม่พรุ่งนี้นะ";
export const FEEDBACK_FAILED =
  "Sorry, Foxi couldn't send your note right now. Please try again later.\n\nขออภัย ตอนนี้ส่งข้อความไม่ได้ ลองใหม่ภายหลังนะ";

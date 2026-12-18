import { beforeEach, describe, expect, it } from "vitest";
import type { GroupType } from "../src/groupType";
import type { Plan } from "../src/plans";
import type { Store } from "../src/store";
import type { Tone } from "../src/tone";
import type { Style, TranslationResult, Translator } from "../src/translate";
import { handleUpdate, type TelegramDeps } from "../src/telegramBot";
import { sendBody, stripBotName, toTelegram, verifyWebhook, webhookSecret, type TgOutgoing, type TgUpdate } from "../src/telegram";

class MemoryStore implements Store {
  langs = new Map<string, string[]>();
  usage = new Map<string, number>();
  notices = new Set<string>();
  paused = new Set<string>();
  tones = new Map<string, Tone>();
  types = new Map<string, GroupType>();
  expiring = new Map<string, number | null>();
  async getTone(id: string) { return this.tones.get(id) ?? null; }
  async setTone(id: string, t: Tone | null) { if (t) this.tones.set(id, t); else this.tones.delete(id); }
  async getGroupType(id: string) { return this.types.get(id) ?? null; }
  async setGroupType(id: string, t: GroupType | null) { if (t) this.types.set(id, t); else this.types.delete(id); }
  async isPaused(id: string) { return this.paused.has(id); }
  async setPaused(id: string, p: boolean) { if (p) this.paused.add(id); else this.paused.delete(id); }
  async getLanguages(id: string) { return this.langs.get(id) ?? ["th", "en"]; }
  async setLanguages(id: string, l: string[]) { this.langs.set(id, l); }
  async getPlan(_id: string): Promise<Plan> { return "free"; }
  async getUsage(id: string, day: string) { return this.usage.get(`${id}:${day}`) ?? 0; }
  async incrementUsage(id: string, day: string) { this.usage.set(`${id}:${day}`, (await this.getUsage(id, day)) + 1); }
  async claimFeedback() { return true; }
  async expireSettings(id: string, s: number | null) { this.expiring.set(id, s); }
  async claimLimitNotice(id: string, day: string) {
    const k = `${id}:${day}`;
    if (this.notices.has(k)) return false;
    this.notices.add(k);
    return true;
  }
}

class FakeTranslator implements Translator {
  calls: { text: string; targets: string[]; style?: Style }[] = [];
  result: TranslationResult | null = { source_language: "th", translations: [{ language: "my", text: "မနက်ဖြန် 8 နာရီ <စတင်>" }] };
  async translate(text: string, targets: string[], style?: Style) {
    this.calls.push({ text, targets, style });
    return this.result;
  }
}

const GROUP = { id: -1001234, type: "supergroup" as const };
const PERSON = { id: 42, is_bot: false, first_name: "Somchai", language_code: "th" };
const NOW = new Date("2026-12-18T03:00:00Z");
const DAY = "2026-12-18";

function groupText(text: string, extra: Partial<NonNullable<TgUpdate["message"]>> = {}): TgUpdate {
  return { update_id: 1, message: { message_id: 7, chat: GROUP, from: PERSON, text, ...extra } };
}

describe("Telegram bot", () => {
  let store: MemoryStore;
  let translator: FakeTranslator;
  let sent: { chatId: number; m: TgOutgoing }[];
  let deps: TelegramDeps;

  beforeEach(() => {
    store = new MemoryStore();
    translator = new FakeTranslator();
    sent = [];
    deps = { store, translator, botUsername: "FoxiTranslateBot", now: () => NOW, send: async (chatId, m) => { sent.push({ chatId, m }); } };
  });

  it("translates a group message and replies under it", async () => {
    store.langs.set("tg:-1001234", ["th", "my"]);
    await handleUpdate(groupText("พรุ่งนี้เริ่มงาน 8 โมง"), deps);
    expect(translator.calls[0].targets).toEqual(["th", "my"]);
    expect(sent).toHaveLength(1);
    expect(sent[0].chatId).toBe(-1001234);
    expect(sent[0].m.replyTo).toBe(7);
    expect(sent[0].m.html).toBe("[MY] မနက်ဖြန် 8 နာရီ &lt;စတင်&gt;");
    expect(store.usage.get(`tg:-1001234:${DAY}`)).toBe(1);
  });

  it("accepts commands addressed to Foxi by name, and ignores ones for other bots", async () => {
    await handleUpdate(groupText("/lang@FoxiTranslateBot th my"), deps);
    expect(store.langs.get("tg:-1001234")).toEqual(["th", "my"]);
    sent = [];
    await handleUpdate(groupText("/lang@OtherBot en"), deps);
    expect(sent).toHaveLength(0);
    expect(translator.calls).toHaveLength(0);
    expect(store.langs.get("tg:-1001234")).toEqual(["th", "my"]);
  });

  it("ignores other bots' messages", async () => {
    await handleUpdate(groupText("hello", { from: { id: 9, is_bot: true } }), deps);
    expect(translator.calls).toHaveLength(0);
    expect(sent).toHaveLength(0);
  });

  it("says hello with the welcome card when added to a group, and lets settings expire when removed", async () => {
    const change = (from: "left" | "member", to: "left" | "member"): TgUpdate => ({
      update_id: 2,
      my_chat_member: {
        chat: GROUP,
        from: PERSON,
        old_chat_member: { status: from, user: { id: 1, is_bot: true } },
        new_chat_member: { status: to, user: { id: 1, is_bot: true } },
      },
    });
    await handleUpdate(change("left", "member"), deps);
    expect(sent).toHaveLength(1);
    expect(sent[0].m.html).toContain("/lang th my");
    expect(sent[0].m.buttons?.[0][0].url).toBe("https://foxitranslate.com/how-it-works");
    expect(store.expiring.get("tg:-1001234")).toBeNull();

    await handleUpdate(change("member", "left"), deps);
    expect(store.expiring.get("tg:-1001234")).toBeGreaterThan(0);
  });

  it("posts the Free limit message once a day, then stays quiet", async () => {
    store.usage.set(`tg:-1001234:${DAY}`, 50);
    await handleUpdate(groupText("สวัสดี"), deps);
    await handleUpdate(groupText("สวัสดีอีกครั้ง"), deps);
    expect(translator.calls).toHaveLength(0);
    expect(sent).toHaveLength(1);
    expect(sent[0].m.buttons?.[0][0].url).toBe("https://foxitranslate.com/th/pricing");
  });

  it("answers /start one-to-one with how to add Foxi to a group, and never translates there", async () => {
    const privateChat = { id: 42, type: "private" as const };
    await handleUpdate({ update_id: 3, message: { message_id: 1, chat: privateChat, from: PERSON, text: "/start" } }, deps);
    expect(sent[0].m.html).toContain("https://t.me/FoxiTranslateBot?startgroup=1");
    await handleUpdate({ update_id: 4, message: { message_id: 2, chat: privateChat, from: PERSON, text: "แปลให้หน่อย" } }, deps);
    expect(translator.calls).toHaveLength(0);
    expect(sent[1].m.html).toContain("Foxi translates in groups");
  });

  it("shows /help in the person's Telegram language one-to-one", async () => {
    const privateChat = { id: 42, type: "private" as const };
    await handleUpdate({ update_id: 5, message: { message_id: 3, chat: privateChat, from: PERSON, text: "/help" } }, deps);
    expect(sent[0].m.buttons?.[0][0].url).toBe("https://foxitranslate.com/th/how-it-works");
  });

  it("keeps a group's settings when it becomes a supergroup", async () => {
    store.langs.set("tg:-55", ["th", "my"]);
    store.types.set("tg:-55", "factory");
    await handleUpdate({ update_id: 6, message: { message_id: 9, chat: { id: -55, type: "group" }, from: PERSON, migrate_to_chat_id: -1009 } }, deps);
    expect(store.langs.get("tg:-1009")).toEqual(["th", "my"]);
    expect(store.types.get("tg:-1009")).toBe("factory");
  });
});

describe("Telegram helpers", () => {
  it("strips Foxi's own name from commands", () => {
    expect(stripBotName("/lang@FoxiTranslateBot th my", "FoxiTranslateBot")).toBe("/lang th my");
    expect(stripBotName("/help@foxitranslatebot", "FoxiTranslateBot")).toBe("/help");
    expect(stripBotName("/help@SomeoneElseBot", "FoxiTranslateBot")).toBeNull();
    expect(stripBotName("email me@example.com", "FoxiTranslateBot")).toBe("email me@example.com");
  });

  it("checks the webhook secret", async () => {
    const secret = await webhookSecret("123:abc");
    expect(secret).toMatch(/^[0-9a-f]{64}$/);
    expect(await verifyWebhook("123:abc", secret)).toBe(true);
    expect(await verifyWebhook("123:abc", "wrong")).toBe(false);
    expect(await verifyWebhook("123:abc", null)).toBe(false);
  });

  it("builds sendMessage with HTML, the reply and buttons", () => {
    const body = sendBody(-1, { html: "<b>x</b>", replyTo: 5, buttons: [[{ text: "Go", url: "https://foxitranslate.com" }]] });
    expect(body).toMatchObject({
      chat_id: -1,
      parse_mode: "HTML",
      reply_parameters: { message_id: 5, allow_sending_without_reply: true },
      reply_markup: { inline_keyboard: [[{ text: "Go", url: "https://foxitranslate.com" }]] },
    });
  });

  it("escapes text and only quotes translations", () => {
    expect(toTelegram({ text: "a < b & c" }, 3)).toEqual({ html: "a &lt; b &amp; c" });
    expect(toTelegram({ text: "x", quote: true }, 3)).toEqual({ html: "x", replyTo: 3 });
  });
});

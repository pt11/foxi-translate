import type { GroupType } from "../src/groupType";
import type { Tone } from "../src/tone";
import type { Style } from "../src/translate";
import { beforeEach, describe, expect, it } from "vitest";
import { applySettingsFromMenu, handleEvent, type BotDeps } from "../src/bot";
import type { LineEvent, OutgoingMessage } from "../src/line";
import { CARD_TEXT } from "../src/cardText";
import type { Plan } from "../src/plans";
import type { FeedbackNote } from "../src/feedback";
import type { ChatKind, Stats } from "../src/stats";
import type { Store } from "../src/store";
import type { TranslationResult, Translator } from "../src/translate";

class MemoryStore implements Store {
  langs = new Map<string, string[]>();
  plans = new Map<string, Plan>();
  usage = new Map<string, number>();
  notices = new Set<string>();
  paused = new Set<string>();
  tones = new Map<string, Tone>();
  types = new Map<string, GroupType>();
  async getTone(id: string) { return this.tones.get(id) ?? null; }
  async setTone(id: string, t: Tone | null) { if (t) this.tones.set(id, t); else this.tones.delete(id); }
  async getGroupType(id: string) { return this.types.get(id) ?? null; }
  async setGroupType(id: string, t: GroupType | null) { if (t) this.types.set(id, t); else this.types.delete(id); }
  async isPaused(id: string) { return this.paused.has(id); }
  async setPaused(id: string, p: boolean) { if (p) this.paused.add(id); else this.paused.delete(id); }
  async getLanguages(id: string) { return this.langs.get(id) ?? ["th", "en"]; }
  async setLanguages(id: string, l: string[]) { this.langs.set(id, l); }
  async getPlan(id: string) { return this.plans.get(id) ?? "free"; }
  async getUsage(id: string, day: string) { return this.usage.get(`${id}:${day}`) ?? 0; }
  async incrementUsage(id: string, day: string) { this.usage.set(`${id}:${day}`, (await this.getUsage(id, day)) + 1); }
  feedbackUsed = new Map<string, number>();
  async claimFeedback(id: string, day: string, max: number) {
    const k = `${id}:${day}`;
    const n = this.feedbackUsed.get(k) ?? 0;
    if (n >= max) return false;
    this.feedbackUsed.set(k, n + 1);
    return true;
  }
  expiring = new Map<string, number | null>();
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
  result: TranslationResult | null = {
    source_language: "th",
    translations: [{ language: "en", text: "Work starts at 8 am tomorrow." }],
  };
  async translate(text: string, targets: string[], style?: Style) {
    this.calls.push({ text, targets, style });
    return this.result;
  }
}

const NOW = new Date("2026-12-12T03:00:00Z");
const DAY = "2026-12-12";

function groupMessage(text: string): LineEvent {
  return {
    type: "message",
    replyToken: "rt",
    source: { type: "group", groupId: "G1", userId: "U1" },
    message: { type: "text", id: "m1", text, quoteToken: "q1" },
  };
}

class RecordingStats implements Stats {
  calls: [string, string, string, unknown?][] = [];
  async joined(id: string, kind: ChatKind) { this.calls.push(["joined", id, kind]); }
  async left(id: string, kind: ChatKind) { this.calls.push(["left", id, kind]); }
  async translated(id: string, kind: ChatKind, t: unknown) { this.calls.push(["translated", id, kind, t]); }
  async limitHit(id: string, kind: ChatKind) { this.calls.push(["limitHit", id, kind]); }
  async settings(id: string, kind: ChatKind, s: unknown) { this.calls.push(["settings", id, kind, s]); }
  async sent() {}
}

describe("handleEvent", () => {
  let store: MemoryStore;
  let translator: FakeTranslator;
  let replies: OutgoingMessage[][];
  let deps: BotDeps;

  beforeEach(() => {
    store = new MemoryStore();
    translator = new FakeTranslator();
    replies = [];
    deps = { store, translator, reply: async (_t, m) => void replies.push(m), now: () => NOW };
  });

  it("translates a group message into the group's languages and quotes it", async () => {
    await handleEvent(groupMessage("พรุ่งนี้เข้างาน 8 โมงเช้านะครับ"), deps);
    expect(translator.calls).toEqual([{ text: "พรุ่งนี้เข้างาน 8 โมงเช้านะครับ", targets: ["th", "en"], style: { tone: "auto", context: undefined } }]);
    expect(replies).toEqual([[{ text: "[EN] Work starts at 8 am tomorrow.", quoteToken: "q1" }]]);
    expect(await store.getUsage("G1", DAY)).toBe(1);
  });

  it("stays quiet when there is nothing to translate", async () => {
    translator.result = { source_language: "other", translations: [] };
    await handleEvent(groupMessage("👍"), deps);
    expect(replies).toEqual([]);
    expect(await store.getUsage("G1", DAY)).toBe(0);
  });

  it("sets languages with /lang within the plan limit", async () => {
    await handleEvent(groupMessage("/lang en zh"), deps);
    expect(await store.getLanguages("G1")).toEqual(["en", "zh"]);
    expect(replies[0][0].text).toContain("EN · ZH");
    expect(translator.calls).toEqual([]);
  });

  it("refuses more languages than the Free plan allows, but Pro gets 5", async () => {
    await handleEvent(groupMessage("/lang en zh th"), deps);
    expect(await store.getLanguages("G1")).toEqual(["th", "en"]);
    expect(replies[0][0].text).toContain("allows 2 languages");

    store.plans.set("G1", "pro");
    await handleEvent(groupMessage("/lang en zh th"), deps);
    expect(await store.getLanguages("G1")).toEqual(["en", "zh", "th"]);
  });

  it("applies a combined command from Group settings and answers with the Settings saved card", async () => {
    store.tones.set("G1", "casual");
    await handleEvent(groupMessage("/lang th my · /type logistics · /tone clear"), deps);
    expect(await store.getLanguages("G1")).toEqual(["th", "my"]);
    expect(await store.getGroupType("G1")).toBe("logistics");
    expect(await store.getTone("G1")).toBe("clear");
    expect(replies).toHaveLength(1);
    expect(replies[0]).toHaveLength(1);
    expect(replies[0][0].flex?.altText).toBe(CARD_TEXT.th.savedAlt);
    expect(translator.calls).toEqual([]);
  });

  it("applies a new type without a tone by resetting the tone, like /type", async () => {
    store.tones.set("G1", "casual");
    await handleEvent(groupMessage("/lang en · /type hotel"), deps);
    expect(await store.getGroupType("G1")).toBe("hotel");
    expect(await store.getTone("G1")).toBeNull();
  });

  it("changes nothing when a combined command asks for too many languages or has a bad part", async () => {
    await handleEvent(groupMessage("/lang en zh th · /tone formal"), deps);
    expect(replies[0][0].text).toContain("allows 2 languages");
    await handleEvent(groupMessage("/lang th xx · /tone formal"), deps);
    expect(replies[1][0].text).toContain("xx");
    expect(await store.getLanguages("G1")).toEqual(["th", "en"]);
    expect(await store.getTone("G1")).toBeNull();
  });

  it("gives cards in a group a Group settings link, and none in a one-to-one chat", async () => {
    const asked: string[] = [];
    deps.settingsUrl = async (id) => (asked.push(id), `https://liff.line.me/X?g=${id}`);
    await handleEvent(groupMessage("/help"), deps);
    await handleEvent({ type: "join", replyToken: "rt", source: { type: "group", groupId: "G1" } }, deps);
    await handleEvent(groupMessage("/lang th my · /tone clear"), deps);
    await handleEvent({ type: "message", replyToken: "rt", source: { type: "user", userId: "U1" }, message: { type: "text", id: "m2", text: "/help" } }, deps);
    const uris = replies.map((r) => [...JSON.stringify(r[0].flex).matchAll(/"uri":"([^"]+)"/g)].map((m) => m[1]));
    expect(uris[0][0]).toBe("https://liff.line.me/X?g=G1");
    expect(uris[1][0]).toBe("https://liff.line.me/X?g=G1");
    expect(uris[2]).toEqual(["https://liff.line.me/X?g=G1"]);
    expect(uris[3].some((u) => u.includes("?g="))).toBe(false);
    expect(asked).toEqual(["G1", "G1", "G1"]);
  });

  it("links the help card's How it works to the Commands page in LINE, in groups and one-to-one", async () => {
    deps.liffId = "X";
    await handleEvent(groupMessage("/help"), deps);
    await handleEvent({ type: "message", replyToken: "rt", source: { type: "user", userId: "U1" }, message: { type: "text", id: "m2", text: "/help" } }, deps);
    await handleEvent({ type: "postback", replyToken: "rt", source: { type: "user", userId: "U1" }, postback: { data: "menu=help" } }, deps);
    const uris = replies.map((r) => [...JSON.stringify(r[0].flex).matchAll(/"uri":"([^"]+)"/g)].map((m) => m[1]));
    for (const u of uris) expect(u.at(-1)).toMatch(/^https:\/\/liff\.line\.me\/X\?view=commands&lang=\w+$/);
  });

  it("still answers when the Group settings link can't be made", async () => {
    deps.settingsUrl = async () => { throw new Error("no secret"); };
    await handleEvent(groupMessage("/help"), deps);
    expect(replies[0][0].flex?.altText).toBe(CARD_TEXT.th.helpAlt);
  });

  it("links the person's menu when they follow Foxi or write to it, never from a group", async () => {
    const linked: string[] = [];
    deps.linkMenu = async (id) => void linked.push(id);
    await handleEvent({ type: "follow", replyToken: "rt", source: { type: "user", userId: "U1" } }, deps);
    await handleEvent({ type: "message", replyToken: "rt", source: { type: "user", userId: "U2" }, message: { type: "text", id: "m2", text: "hi" } }, deps);
    await handleEvent(groupMessage("hello"), deps);
    expect(linked).toEqual(["U1", "U2"]);
  });

  it("keeps answering when linking the menu fails", async () => {
    deps.linkMenu = async () => { throw new Error("LINE down"); };
    await handleEvent({ type: "follow", replyToken: "rt", source: { type: "user", userId: "U1" } }, deps);
    expect(replies).toHaveLength(1);
  });

  it("explains how to open Group settings from the menu tile", async () => {
    await handleEvent({ type: "postback", replyToken: "rt", source: { type: "user", userId: "U1" }, postback: { data: "menu=settings" } }, deps);
    expect(replies[0][0].text).toContain("/help");
  });

  it("remembers who writes in which group (for Group settings from the menu), never in one-to-one chats", async () => {
    const seen: string[] = [];
    deps.memberships = { remember: async (u, g) => void seen.push(`${u}@${g}`) };
    await handleEvent(groupMessage("hello"), deps);
    await handleEvent(groupMessage("/help"), deps);
    await handleEvent({ type: "message", replyToken: "rt", source: { type: "user", userId: "U2" }, message: { type: "text", id: "m2", text: "hi" } }, deps);
    expect(seen).toEqual(["U1@G1", "U1@G1"]);
  });

  it("remembers people who join a group Foxi is in", async () => {
    const seen: string[] = [];
    deps.memberships = { remember: async (u, g) => void seen.push(`${u}@${g}`) };
    await handleEvent({ type: "memberJoined", replyToken: "rt", source: { type: "group", groupId: "G1" }, joined: { members: [{ type: "user", userId: "U7" }, { type: "user", userId: "U8" }] } }, deps);
    expect(seen).toEqual(["U7@G1", "U8@G1"]);
    expect(replies).toEqual([]);
  });

  it("keeps translating when remembering fails", async () => {
    deps.memberships = { remember: async () => { throw new Error("KV down"); } };
    await handleEvent(groupMessage("พรุ่งนี้เข้างาน"), deps);
    expect(replies).toHaveLength(1);
  });

  it("saves a change made from the menu and posts the Settings saved card into the group, naming who changed it", async () => {
    const pushed: unknown[] = [];
    deps.push = async (to, messages) => void pushed.push({ to, messages });
    expect(await applySettingsFromMenu("G1", { langs: ["th", "en"], tone: "formal" }, "Somchai", deps)).toBe("ok");
    expect(await store.getLanguages("G1")).toEqual(["th", "en"]);
    expect(JSON.stringify(pushed)).toContain("Somchai");
    expect((pushed[0] as { to: string }).to).toBe("G1");
  });

  it("refuses too many languages from the menu without changing anything", async () => {
    deps.push = async () => {};
    expect(await applySettingsFromMenu("G1", { langs: ["th", "en", "my"] }, "Somchai", deps)).toEqual({ tooMany: 2 });
    expect(await store.getLanguages("G1")).not.toContain("my");
  });

  it("never translates in a one-to-one chat (privacy): it points to groups instead", async () => {
    await handleEvent({ type: "message", replyToken: "rt", source: { type: "user", userId: "U2" }, message: { type: "text", id: "m9", text: "พรุ่งนี้เข้างานกี่โมง" } }, deps);
    expect(translator.calls).toEqual([]);
    expect(replies).toHaveLength(1);
    expect(replies[0][0].text).toContain("group");
    expect(replies[0][0].text).toContain("contact@foxitranslate.com");
    // Nobody types replies in this chat (Chat is off), so every message gets an answer.
    await handleEvent({ type: "message", replyToken: "rt", source: { type: "user", userId: "U2" }, message: { type: "text", id: "m10", text: "how much is Pro?" } }, deps);
    expect(replies).toHaveLength(2);
    expect(translator.calls).toEqual([]);
  });

  it("rejects unknown language codes without changing settings", async () => {
    await handleEvent(groupMessage("/lang en klingon"), deps);
    expect(await store.getLanguages("G1")).toEqual(["th", "en"]);
    expect(replies[0][0].text).toContain('"klingon"');
  });

  it("stops at 50 translations a day on Free and says so once", async () => {
    store.usage.set(`G1:${DAY}`, 50);
    await handleEvent(groupMessage("hello"), deps);
    await handleEvent(groupMessage("hello again"), deps);
    expect(translator.calls).toEqual([]);
    expect(replies).toHaveLength(1);
    expect(replies[0][0].flex?.altText).toBe(CARD_TEXT.th.limitAlt.replaceAll("{n}", "50"));
    expect(replies[0][0].fallback).toContain("50 free translations");
  });

  it("has no daily limit on Pro", async () => {
    store.plans.set("G1", "pro");
    store.usage.set(`G1:${DAY}`, 500);
    await handleEvent(groupMessage("hello"), deps);
    expect(translator.calls).toHaveLength(1);
  });

  it("greets on follow and introduces itself on join", async () => {
    await handleEvent({ type: "follow", replyToken: "rt", source: { type: "user", userId: "U1" } }, deps);
    await handleEvent({ type: "join", replyToken: "rt", source: { type: "group", groupId: "G1" } }, deps);
    expect(replies[0][0].text).toContain("Hi, I'm Foxi!");
    expect(replies[0][0].text).toContain("1. Open your group and tap ≡ > Invite");
    expect(replies[0][0].text).toContain("In the group, type /lang en zh");
    // Joining a group: the welcome card, with the old text kept as its fallback.
    expect(replies[1][0].flex?.altText).toBe(CARD_TEXT.en.welcomeAlt);
    expect(replies[1][0].fallback).toContain("Foxi has landed in this group");
  });

  it("answers /help with the help card in the group's first language", async () => {
    store.langs.set("G1", ["ja", "th"]);
    await handleEvent(groupMessage("/help"), deps);
    expect(replies[0][0].flex?.altText).toBe(CARD_TEXT.ja.helpAlt);
  });

  it("uses the person's LINE language for cards in a one-to-one chat", async () => {
    deps.profileLanguage = async (userId) => (userId === "U1" ? "ko" : null);
    await handleEvent({ type: "message", replyToken: "rt", source: { type: "user", userId: "U1" }, message: { type: "text", id: "m", text: "/help" } }, deps);
    expect(replies[0][0].flex?.altText).toBe(CARD_TEXT.ko.helpAlt);

    // No profile language: the chat's own languages.
    deps.profileLanguage = async () => null;
    await handleEvent({ type: "message", replyToken: "rt", source: { type: "user", userId: "U2" }, message: { type: "text", id: "m", text: "/help" } }, deps);
    expect(replies[1][0].flex?.altText).toBe(CARD_TEXT.th.helpAlt);
  });

  it("ignores stickers and images", async () => {
    await handleEvent(
      { type: "message", replyToken: "rt", source: { type: "group", groupId: "G1" }, message: { type: "sticker" } },
      deps,
    );
    expect(replies).toEqual([]);
    expect(translator.calls).toEqual([]);
  });

  it("skips emoji-only messages, links and numbers without calling the translator", async () => {
    for (const text of ["👍", "😂😂😂", "🙏🏻", "https://example.com", "555", "!!", "$ $"]) {
      await handleEvent(groupMessage(text), deps);
    }
    expect(translator.calls).toEqual([]);
    expect(replies).toEqual([]);
  });

  it("pauses with /off and resumes with /on", async () => {
    await handleEvent(groupMessage("/off"), deps);
    await handleEvent(groupMessage("พรุ่งนี้เข้างาน"), deps);
    expect(translator.calls).toEqual([]);
    expect(replies[0][0].text).toContain("paused");

    await handleEvent(groupMessage("/lang en zh"), deps); // commands still work while paused
    expect(await store.getLanguages("G1")).toEqual(["en", "zh"]);

    await handleEvent(groupMessage("/on"), deps);
    await handleEvent(groupMessage("พรุ่งนี้เข้างาน"), deps);
    expect(translator.calls).toHaveLength(1);
    expect(replies[2][0].text).toContain("back on");
  });

  it("answers every rich menu tile and ignores unknown postbacks", async () => {
    for (const tile of ["add", "how", "lang", "pricing", "upgrade", "help", "nope"]) {
      await handleEvent(
        { type: "postback", replyToken: "rt", source: { type: "user", userId: "U1" }, postback: { data: `menu=${tile}` } },
        deps,
      );
    }
    expect(replies).toHaveLength(6);
    expect(replies[0][0].text).toContain("Invite");
    expect(replies[2][0].text).toContain("In your group, type:\n/lang en zh");
    expect(replies[5][0].flex?.altText).toBe(CARD_TEXT.th.helpAlt); // Help tile: the help card, in the chat's first language
    expect(translator.calls).toEqual([]);
  });

  it("sets the group's tone with /tone and uses it for translations", async () => {
    await handleEvent(groupMessage("/tone"), deps);
    expect(replies[0][0].text).toContain("tone is auto");
    await handleEvent(groupMessage("/tone formal"), deps);
    expect(store.tones.get("G1")).toBe("formal");
    expect(replies[1][0].text).toContain("Tone is now formal");
    await handleEvent(groupMessage("พรุ่งนี้เข้างาน 8 โมง"), deps);
    expect(translator.calls.at(-1)?.style?.tone).toBe("formal");
    await handleEvent(groupMessage("/tone ทางการ"), deps);
    await handleEvent(groupMessage("/tone casual"), deps);
    expect(store.tones.get("G1")).toBe("casual");
  });

  it("explains the choices for an unknown tone without changing it", async () => {
    await handleEvent(groupMessage("/tone fancy"), deps);
    expect(replies[0][0].text).toContain("/tone formal");
    expect(store.tones.has("G1")).toBe(false);
  });

  it("translates with the auto tone by default", async () => {
    await handleEvent(groupMessage("พรุ่งนี้เข้างาน 8 โมง"), deps);
    expect(translator.calls[0].style).toEqual({ tone: "auto", context: undefined });
  });

  it("uses a group type's tone and context, and /tone still overrides it", async () => {
    await handleEvent(groupMessage("/type factory"), deps);
    expect(store.types.get("G1")).toBe("factory");
    expect(replies[0][0].text).toContain("factory group");
    await handleEvent(groupMessage("พรุ่งนี้เข้างาน 8 โมง"), deps);
    expect(translator.calls[0].style?.tone).toBe("clear");
    expect(translator.calls[0].style?.context).toContain("factory");
    await handleEvent(groupMessage("/tone formal"), deps);
    await handleEvent(groupMessage("พรุ่งนี้เข้างาน 8 โมง"), deps);
    expect(translator.calls[1].style).toMatchObject({ tone: "formal", context: expect.stringContaining("factory") });
    // Choosing a new type resets the tone to that type's own.
    await handleEvent(groupMessage("/type real estate"), deps);
    await handleEvent(groupMessage("พรุ่งนี้เข้างาน 8 โมง"), deps);
    expect(translator.calls[2].style?.tone).toBe("formal");
    expect(translator.calls[2].style?.context).toContain("real-estate");
    await handleEvent(groupMessage("/type none"), deps);
    expect(store.types.has("G1")).toBe(false);
  });

  it("shows the type, and lists the choices for an unknown one", async () => {
    await handleEvent(groupMessage("/type"), deps);
    expect(replies[0][0].text).toContain("no type yet");
    await handleEvent(groupMessage("/type spaceship"), deps);
    expect(replies[1][0].text).toContain("Types: hotel");
    expect(store.types.has("G1")).toBe(false);
  });

  describe("usage counts", () => {
    let stats: RecordingStats;
    beforeEach(() => {
      stats = new RecordingStats();
      deps.stats = stats;
    });

    it("counts joins, follows, removals and blocks", async () => {
      await handleEvent({ type: "join", replyToken: "rt", source: { type: "group", groupId: "G1" } }, deps);
      await handleEvent({ type: "follow", replyToken: "rt", source: { type: "user", userId: "U1" } }, deps);
      await handleEvent({ type: "leave", source: { type: "group", groupId: "G1" } }, deps);
      await handleEvent({ type: "unfollow", source: { type: "user", userId: "U1" } }, deps);
      expect(stats.calls).toEqual([
        ["joined", "G1", "group"],
        ["joined", "U1", "user"],
        ["left", "G1", "group"],
        ["left", "U1", "user"],
      ]);
    });

    it("counts a translation with its languages and plan, never the text", async () => {
      await handleEvent(groupMessage("พรุ่งนี้เริ่มงาน 8 โมง"), deps);
      expect(stats.calls).toHaveLength(1);
      const [name, id, kind, t] = stats.calls[0];
      expect([name, id, kind]).toEqual(["translated", "G1", "group"]);
      expect(t).toMatchObject({ source: "th", targets: ["en"], plan: "free" });
      expect(JSON.stringify(t)).not.toContain("พรุ่งนี้");
      expect(JSON.stringify(t)).not.toContain("Work starts");
    });

    it("counts the free limit once a day", async () => {
      store.usage.set(`G1:${DAY}`, 50);
      await handleEvent(groupMessage("hello"), deps);
      await handleEvent(groupMessage("hello again"), deps);
      expect(stats.calls).toEqual([["limitHit", "G1", "group"]]);
    });

    it("records the business type and languages when a group sets them", async () => {
      await handleEvent(groupMessage("/type recruitment"), deps);
      await handleEvent(groupMessage("/lang th my"), deps);
      expect(stats.calls).toEqual([
        ["settings", "G1", "group", { type: "recruitment" }],
        ["settings", "G1", "group", { langs: ["th", "my"] }],
      ]);
    });

    it("schedules a chat's settings for deletion when Foxi is removed, and keeps them if it returns", async () => {
      await handleEvent({ type: "leave", source: { type: "group", groupId: "G1" } }, deps);
      expect(store.expiring.get("G1")).toBe(30 * 24 * 60 * 60);
      await handleEvent({ type: "join", replyToken: "rt", source: { type: "group", groupId: "G1" } }, deps);
      expect(store.expiring.get("G1")).toBeNull();
    });

    it("keeps translating when counting fails", async () => {
      stats.translated = async () => { throw new Error("D1 down"); };
      await handleEvent(groupMessage("hello"), deps);
      expect(replies).toHaveLength(1);
    });
  });

  describe("/feedback", () => {
    let sent: FeedbackNote[];
    beforeEach(() => {
      sent = [];
      deps.feedback = { send: async (n) => (sent.push(n), true) };
    });

    it("forwards the note with the chat's type and languages, without translating it", async () => {
      store.types.set("G1", "factory");
      store.langs.set("G1", ["th", "my"]);
      await handleEvent(groupMessage("/feedback the Myanmar is too formal"), deps);
      expect(sent).toEqual([{ text: "the Myanmar is too formal", chatId: "G1", kind: "group", type: "Factory", languages: "Thai ↔ Myanmar" }]);
      expect(translator.calls).toEqual([]);
      expect(store.usage.size).toBe(0);
      expect(replies[0][0].text).toContain("Thanks!");
    });

    it("explains how to use it when the note is empty", async () => {
      await handleEvent(groupMessage("/feedback"), deps);
      expect(sent).toEqual([]);
      expect(replies[0][0].text).toContain("/feedback The Myanmar translation");
    });

    it("allows 3 notes per chat per day", async () => {
      for (let i = 0; i < 4; i++) await handleEvent(groupMessage(`/feedback note ${i}`), deps);
      expect(sent).toHaveLength(3);
      expect(replies[3][0].text).toContain("3 notes today");
    });

    it("says so when the note can't be delivered", async () => {
      deps.feedback = { send: async () => false };
      await handleEvent(groupMessage("/feedback hello"), deps);
      expect(replies[0][0].text).toContain("couldn't send");
    });
  });
});


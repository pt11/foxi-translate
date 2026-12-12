import type { Tone } from "../src/tone";
import { beforeEach, describe, expect, it } from "vitest";
import { handleEvent, type BotDeps } from "../src/bot";
import type { LineEvent, OutgoingText } from "../src/line";
import type { Plan } from "../src/plans";
import type { Store } from "../src/store";
import type { TranslationResult, Translator } from "../src/translate";

class MemoryStore implements Store {
  langs = new Map<string, string[]>();
  plans = new Map<string, Plan>();
  usage = new Map<string, number>();
  notices = new Set<string>();
  paused = new Set<string>();
  tones = new Map<string, Tone>();
  async getTone(id: string) { return this.tones.get(id) ?? "auto"; }
  async setTone(id: string, t: Tone) { this.tones.set(id, t); }
  async isPaused(id: string) { return this.paused.has(id); }
  async setPaused(id: string, p: boolean) { if (p) this.paused.add(id); else this.paused.delete(id); }
  async getLanguages(id: string) { return this.langs.get(id) ?? ["th", "en"]; }
  async setLanguages(id: string, l: string[]) { this.langs.set(id, l); }
  async getPlan(id: string) { return this.plans.get(id) ?? "free"; }
  async getUsage(id: string, day: string) { return this.usage.get(`${id}:${day}`) ?? 0; }
  async incrementUsage(id: string, day: string) { this.usage.set(`${id}:${day}`, (await this.getUsage(id, day)) + 1); }
  async claimLimitNotice(id: string, day: string) {
    const k = `${id}:${day}`;
    if (this.notices.has(k)) return false;
    this.notices.add(k);
    return true;
  }
}

class FakeTranslator implements Translator {
  calls: { text: string; targets: string[]; tone?: Tone }[] = [];
  result: TranslationResult | null = {
    source_language: "th",
    translations: [{ language: "en", text: "Work starts at 8 am tomorrow." }],
  };
  async translate(text: string, targets: string[], tone?: Tone) {
    this.calls.push({ text, targets, tone });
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

describe("handleEvent", () => {
  let store: MemoryStore;
  let translator: FakeTranslator;
  let replies: OutgoingText[][];
  let deps: BotDeps;

  beforeEach(() => {
    store = new MemoryStore();
    translator = new FakeTranslator();
    replies = [];
    deps = { store, translator, reply: async (_t, m) => void replies.push(m), now: () => NOW };
  });

  it("translates a group message into the group's languages and quotes it", async () => {
    await handleEvent(groupMessage("พรุ่งนี้เข้างาน 8 โมงเช้านะครับ"), deps);
    expect(translator.calls).toEqual([{ text: "พรุ่งนี้เข้างาน 8 โมงเช้านะครับ", targets: ["th", "en"], tone: "auto" }]);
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
    expect(replies[0][0].text).toContain("50 free translations");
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
    expect(replies[1][0].text).toContain("Foxi has landed in this group");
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
    expect(translator.calls).toEqual([]);
  });

  it("sets the group's tone with /tone and uses it for translations", async () => {
    await handleEvent(groupMessage("/tone"), deps);
    expect(replies[0][0].text).toContain("tone is auto");
    await handleEvent(groupMessage("/tone formal"), deps);
    expect(store.tones.get("G1")).toBe("formal");
    expect(replies[1][0].text).toContain("Tone is now formal");
    await handleEvent(groupMessage("พรุ่งนี้เข้างาน 8 โมง"), deps);
    expect(translator.calls.at(-1)?.tone).toBe("formal");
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
    expect(translator.calls[0].tone).toBe("auto");
  });
});

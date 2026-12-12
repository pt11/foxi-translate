import { describe, expect, it } from "vitest";
import { alertText, claimLinkCode, createLinkCode, kvAlertOwner, LineAlerts } from "../src/alerts";
import { handleEvent, type BotDeps } from "../src/bot";
import type { LineEvent, OutgoingText } from "../src/line";
import { BACKUP_MODEL, WorkersAiTranslator, type AiRunner } from "../src/translate";

/** Enough of KV for these tests (expiry is ignored). */
class FakeKv {
  data = new Map<string, string>();
  async get(k: string) { return this.data.get(k) ?? null; }
  async put(k: string, v: string) { this.data.set(k, v); }
  async delete(k: string) { this.data.delete(k); }
}
const asKv = (kv: FakeKv) => kv as unknown as KVNamespace;

function setup() {
  const kv = new FakeKv();
  const pushed: { to: string; text: string }[] = [];
  const alerts = new LineAlerts(asKv(kv), async (to, text) => (pushed.push({ to, text }), true), () => new Date("2026-12-12T05:00:00Z"));
  return { kv, pushed, alerts };
}

describe("LINE alerts", () => {
  it("sends nothing until an owner is linked", async () => {
    const { pushed, alerts } = setup();
    await alerts.notify("crash", "boom");
    expect(pushed).toEqual([]);
  });

  it("links the owner with a one-time 6-digit code", async () => {
    const { kv } = setup();
    const code = await createLinkCode(asKv(kv));
    expect(code).toMatch(/^\d{6}$/);
    expect(await claimLinkCode(asKv(kv), "000000" === code ? "111111" : "000000", "Uattacker")).toBe(false);
    expect(await claimLinkCode(asKv(kv), code, "Uowner")).toBe(true);
    expect(await claimLinkCode(asKv(kv), code, "Uattacker")).toBe(false);
    expect(kv.data.get("alerts:owner")).toBe("Uowner");
  });

  it("alerts once per problem every 6 hours, then reports how many were skipped", async () => {
    const { kv, pushed, alerts } = setup();
    kv.data.set("alerts:owner", "Uowner");
    await alerts.notify("reply_failed", "LINE status 429");
    await alerts.notify("reply_failed", "LINE status 429");
    await alerts.notify("reply_failed", "LINE status 429");
    await alerts.notify("crash", "x");
    expect(pushed.map((p) => p.text.split("\n")[0])).toEqual(["⚠️ Foxi alert: LINE refused a reply", "⚠️ Foxi alert: Foxi crashed on an event"]);
    expect(pushed[0].to).toBe("Uowner");
    kv.data.delete("alert:cooldown:reply_failed"); // 6 hours pass
    await alerts.notify("reply_failed", "LINE status 429");
    expect(pushed.at(-1)!.text).toContain("Also happened 2 more times since the last alert.");
  });

  it("keeps alerts short and readable", () => {
    const text = alertText("backup_model", "x".repeat(500), 0, new Date("2026-12-12T05:00:00Z"));
    expect(text).toContain("Main AI model failing");
    expect(text).toContain("12:00 (Bangkok)");
    expect(text.length).toBeLessThan(500);
  });

  it("never lets a failing alert break the caller", async () => {
    const kv = new FakeKv();
    kv.data.set("alerts:owner", "Uowner");
    const alerts = new LineAlerts(asKv(kv), async () => { throw new Error("LINE down"); });
    await expect(alerts.notify("crash", "x")).resolves.toBeUndefined();
  });
});

describe("translator problems", () => {
  const ai = (fail: "main" | "both"): AiRunner => ({
    async run(model) {
      if (model === BACKUP_MODEL && fail === "main") return { translated_text: "hi" };
      throw new Error(`${model} down`);
    },
  });

  it("reports the backup model being used, without the message text", async () => {
    const seen: [string, string][] = [];
    await new WorkersAiTranslator(ai("main"), undefined, async (k, d) => void seen.push([k, d])).translate("ข้อความลับ", ["th", "en"]);
    expect(seen).toHaveLength(1);
    expect(seen[0][0]).toBe("backup_model");
    expect(seen[0][1]).not.toContain("ข้อความลับ");
  });

  it("reports both models failing", async () => {
    const seen: string[] = [];
    await new WorkersAiTranslator(ai("both"), undefined, async (k) => void seen.push(k)).translate("สวัสดี", ["th", "en"]);
    expect(seen).toEqual(["translation_failed"]);
  });
});

describe("/alerts command", () => {
  function bot() {
    const { kv, pushed, alerts } = setup();
    const replies: string[] = [];
    const deps = {
      store: {} as BotDeps["store"],
      translator: { translate: async () => null },
      reply: async (_t: string, m: OutgoingText[]) => void replies.push(m[0].text),
      alerts,
      alertOwner: kvAlertOwner(asKv(kv), alerts),
    } satisfies BotDeps;
    const send = (text: string, source: LineEvent["source"] = { type: "user", userId: "Uowner" }) =>
      handleEvent({ type: "message", replyToken: "rt", source, message: { type: "text", id: "m", text } }, deps);
    return { kv, pushed, replies, send };
  }

  it("links with a code from the dashboard, sends a test, and turns off", async () => {
    const { kv, pushed, replies, send } = bot();
    const code = await createLinkCode(asKv(kv));
    await send(`/alerts ${code}`);
    expect(replies.at(-1)).toContain("Alerts are on");
    await send("/alerts test");
    expect(pushed.at(-1)!.text).toContain("Test alert");
    await send("/alerts off");
    expect(kv.data.has("alerts:owner")).toBe(false);
  });

  it("refuses wrong codes, other people, and groups", async () => {
    const { kv, replies, send } = bot();
    await send("/alerts 123456");
    expect(replies.at(-1)).toContain("wrong or has expired");
    kv.data.set("alerts:owner", "Uowner");
    await send("/alerts off", { type: "user", userId: "Usomeone" });
    expect(kv.data.get("alerts:owner")).toBe("Uowner");
    await send("/alerts test", { type: "group", groupId: "G1", userId: "Uowner" });
    expect(replies.at(-1)).toContain("one-to-one chat");
  });
});

describe("feedback message", () => {
  it("shows the chat code, type and languages, and trims long notes", async () => {
    const { feedbackText } = await import("../src/feedback");
    const text = feedbackText({ text: "x".repeat(1500), chatId: "Cabc", kind: "group", type: "Hotel", languages: "Thai ↔ English" }, "G-7F3A", new Date("2026-12-13T07:05:00Z"));
    expect(text).toContain("From a group G-7F3A · Hotel · Thai ↔ English");
    expect(text).toContain("14:05 (Bangkok)");
    expect(text).not.toContain("Cabc");
    expect(text.length).toBeLessThan(1200);
  });
});

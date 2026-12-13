import { beforeAll, describe, expect, it } from "vitest";
import { chatIdOf, replyText, verifySignature, withoutCards } from "../src/line";

describe("verifySignature", () => {
  const secret = "test-secret";
  const body = JSON.stringify({ events: [] });
  let good = "";

  beforeAll(async () => {
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body)));
    good = btoa(String.fromCharCode(...mac));
  });

  it("accepts a correct signature", async () => {
    expect(await verifySignature(secret, body, good)).toBe(true);
  });
  it("rejects a wrong or missing signature", async () => {
    expect(await verifySignature(secret, body + " ", good)).toBe(false);
    expect(await verifySignature(secret, body, null)).toBe(false);
    expect(await verifySignature("", body, good)).toBe(false);
  });
});

describe("chatIdOf", () => {
  it("prefers group, then room, then user", () => {
    expect(chatIdOf({ type: "group", groupId: "G", userId: "U" })).toBe("G");
    expect(chatIdOf({ type: "room", roomId: "R", userId: "U" })).toBe("R");
    expect(chatIdOf({ type: "user", userId: "U" })).toBe("U");
    expect(chatIdOf(undefined)).toBeNull();
  });
});

describe("replyText", () => {
  it("sends cards as Flex messages and text as text", async () => {
    const sent: unknown[] = [];
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      sent.push(JSON.parse(String(init.body)));
      return new Response("{}", { status: 200 });
    }) as typeof fetch;
    try {
      const contents = { type: "bubble" as const, body: { type: "box", layout: "vertical", contents: [] } };
      await replyText("token", "rt", [{ text: "hi", quoteToken: "q" }, { flex: { altText: "Foxi: commands", contents }, fallback: "help" }]);
    } finally {
      globalThis.fetch = realFetch;
    }
    expect(sent).toEqual([
      {
        replyToken: "rt",
        messages: [
          { type: "text", text: "hi", quoteToken: "q" },
          { type: "flex", altText: "Foxi: commands", contents: { type: "bubble", body: { type: "box", layout: "vertical", contents: [] } } },
        ],
      },
    ]);
  });

  it("can swap cards for their plain-text fallback", () => {
    expect(withoutCards([{ text: "a" }, { flex: { altText: "x", contents: { type: "bubble" } }, fallback: "b" }])).toEqual([{ text: "a" }, { text: "b" }]);
  });
});

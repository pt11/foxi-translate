import { describe, expect, it } from "vitest";
import { verifyAccess } from "../src/access";
import { addDays, groupCode, langsLabel, lastDays, pairLabel, toCsv, typeLabel } from "../src/admin";
import { normalizeGroupType } from "../src/groupType";
import { chatHash, pairOf } from "../src/stats";

describe("stats keys", () => {
  it("hashes chat IDs with a key, so the ID never reaches the stats database", async () => {
    const a = await chatHash("Cabc123", "secret-1");
    expect(a).toMatch(/^[0-9a-f]{20}$/);
    expect(await chatHash("Cabc123", "secret-1")).toBe(a);
    expect(await chatHash("Cabc123", "secret-2")).not.toBe(a);
    expect(a).not.toContain("abc123");
  });

  it("counts language pairs the same whichever side spoke", () => {
    expect(pairOf("th", ["my"])).toBe("my+th");
    expect(pairOf("my", ["th"])).toBe("my+th");
    expect(pairOf("th", ["en", "zh"])).toBe("en+th+zh");
  });
});

describe("dashboard labels", () => {
  it("puts Thai first in language pairs", () => {
    expect(pairLabel("my+th")).toBe("Thai ↔ Myanmar");
    expect(pairLabel("en+th+zh")).toBe("Thai ↔ English, Chinese");
    expect(langsLabel("th,lo")).toBe("Thai ↔ Lao");
    expect(langsLabel(null)).toBe("–");
  });

  it("names business types, including recruitment", () => {
    expect(typeLabel("recruitment")).toBe("Recruitment agency");
    expect(typeLabel(null)).toBe("Not set");
    expect(normalizeGroupType(["จัดหางาน"])).toBe("recruitment");
    expect(typeLabel("logistics")).toBe("Logistics");
    expect(normalizeGroupType(["warehouse"])).toBe("logistics");
    expect(normalizeGroupType(["ขนส่ง"])).toBe("logistics");
  });

  it("shows a short group code", () => {
    expect(groupCode("7f3a99aa")).toBe("G-7F3A");
  });

  it("lists days oldest first, ending today", () => {
    expect(lastDays("2026-12-12", 3)).toEqual(["2026-12-10", "2026-12-11", "2026-12-12"]);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("exports groups as CSV without IDs", () => {
    const csv = toCsv([
      { code: "G-7F3A", platform: "Telegram", type: "Factory", languages: "Thai ↔ Myanmar", plan: "Free", joined: null, translations7d: 12, lastActive: null, status: "Quiet" },
    ]);
    expect(csv.split("\n")[0]).toBe("group,app,business_type,languages,plan,joined,translations_7d,last_active,status");
    expect(csv).toContain('"G-7F3A","Telegram","Factory","Thai ↔ Myanmar","Free","before tracking","12","","Quiet"');
  });
});

describe("Cloudflare Access check", () => {
  const TEAM = "foxi.cloudflareaccess.com";
  const AUD = "aud-123";
  const b64url = (b: Uint8Array | string) =>
    btoa(typeof b === "string" ? b : String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

  async function setup() {
    const pair = (await crypto.subtle.generateKey(
      { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
      true,
      ["sign", "verify"],
    )) as CryptoKeyPair;
    const jwk = { ...(await crypto.subtle.exportKey("jwk", pair.publicKey)), kid: `k${Math.random()}` };
    const certs = async () => new Response(JSON.stringify({ keys: [jwk] }));
    const sign = async (claims: object, kid = jwk.kid) => {
      const head = b64url(JSON.stringify({ alg: "RS256", kid }));
      const body = b64url(JSON.stringify(claims));
      const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", pair.privateKey, new TextEncoder().encode(`${head}.${body}`)));
      return `${head}.${body}.${b64url(sig)}`;
    };
    return { certs: certs as unknown as typeof fetch, sign };
  }
  const good = () => ({ aud: [AUD], email: "owner@example.com", iss: `https://${TEAM}`, exp: Math.floor(Date.now() / 1000) + 600 });

  it("accepts a valid token and returns the email", async () => {
    const { certs, sign } = await setup();
    expect(await verifyAccess(await sign(good()), TEAM, AUD, certs)).toEqual({ email: "owner@example.com" });
  });

  it("rejects missing, expired, wrong-app, wrong-team and tampered tokens", async () => {
    const { certs, sign } = await setup();
    expect(await verifyAccess(undefined, TEAM, AUD, certs)).toBeNull();
    expect(await verifyAccess(await sign({ ...good(), exp: 1 }), TEAM, AUD, certs)).toBeNull();
    expect(await verifyAccess(await sign({ ...good(), aud: ["other"] }), TEAM, AUD, certs)).toBeNull();
    expect(await verifyAccess(await sign({ ...good(), iss: "https://evil.cloudflareaccess.com" }), TEAM, AUD, certs)).toBeNull();
    const [h, , s] = (await sign(good())).split(".");
    const forged = `${h}.${b64url(JSON.stringify({ ...good(), email: "attacker@example.com" }))}.${s}`;
    expect(await verifyAccess(forged, TEAM, AUD, certs)).toBeNull();
  });
});

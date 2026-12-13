import { describe, expect, it } from "vitest";
import { addFriendUrl, canonicalRedirect, comingSoonPage, getLineAccount, renderHome, visitorScheme } from "../src/site";

class FakeKv {
  data = new Map<string, string>();
  async get(k: string) { return this.data.get(k) ?? null; }
  async put(k: string, v: string) { this.data.set(k, v); }
}

const template =
  `<a href="%%LINE_ADD_URL%%">Add</a><p>Search %%LINE_ID%%</p>%%LINE_QR:QR โค้ดเพิ่มเพื่อน%%|` +
  `%%IF_CONTACT%%<a href="%%CONTACT_HREF%%">Contact us</a>%%ELSE%%<span>Contact us soon</span>%%END_CONTACT%%`;

describe("getLineAccount", () => {
  it("asks LINE once, prefers a premium ID, then serves from cache", async () => {
    let calls = 0;
    const f = (async () => {
      calls++;
      return Response.json({ basicId: "@123abcde", premiumId: "@foxi", displayName: "Foxi Translate" });
    }) as unknown as typeof fetch;
    const kv = new FakeKv();
    expect(await getLineAccount(kv as never, "t", f)).toEqual({ id: "@foxi", displayName: "Foxi Translate" });
    expect(await getLineAccount(kv as never, "t", f)).toEqual({ id: "@foxi", displayName: "Foxi Translate" });
    expect(calls).toBe(1);
  });

  it("returns null when LINE refuses or there is no token", async () => {
    const f = (async () => new Response("no", { status: 401 })) as unknown as typeof fetch;
    expect(await getLineAccount(new FakeKv() as never, "t", f)).toBeNull();
    expect(await getLineAccount(new FakeKv() as never, "", f)).toBeNull();
  });
});

describe("renderHome", () => {
  it("fills in the add-friend link, LINE ID, QR code with its alt text, and the contact link", () => {
    const html = renderHome(template, { id: "@123abcde" }, "hi@example.com");
    expect(addFriendUrl({ id: "@123abcde" })).toBe("https://line.me/R/ti/p/%40123abcde");
    expect(html).toContain('href="https://line.me/R/ti/p/%40123abcde"');
    expect(html).toContain("Search @123abcde");
    expect(html).toContain('aria-label="QR โค้ดเพิ่มเพื่อน"');
    expect(html).toContain("<svg");
    expect(html).toContain('href="mailto:hi@example.com?subject=Foxi%20Business"');
    expect(html).not.toContain("Contact us soon");
    expect(html).not.toContain("%%");
  });

  it("still makes a working page without LINE info or a contact email", () => {
    const html = renderHome(template, null);
    expect(html).toContain('href="/#start"');
    expect(html).toContain("Search Foxi Translate");
    expect(html).not.toContain("<svg");
    expect(html).toContain("<span>Contact us soon</span>");
    expect(html).not.toContain("mailto");
    expect(html).not.toContain("%%");
  });
});

describe("canonicalRedirect", () => {
  it("sends visitors who used http to https", () => {
    expect(canonicalRedirect("http://foxitranslate.com/th/pricing?x=1", "http")).toBe("https://foxitranslate.com/th/pricing?x=1");
  });
  it("drops www and upgrades to https in one hop", () => {
    expect(canonicalRedirect("http://www.foxitranslate.com/faq", "http")).toBe("https://foxitranslate.com/faq");
    expect(canonicalRedirect("https://www.foxitranslate.com/", "https")).toBe("https://foxitranslate.com/");
  });
  it("leaves the canonical address alone", () => {
    expect(canonicalRedirect("https://foxitranslate.com/", "https")).toBeNull();
  });
  it("leaves the scheme alone without Cloudflare's header (local development)", () => {
    expect(canonicalRedirect("http://foxitranslate.com/th/", null)).toBeNull();
    expect(canonicalRedirect("http://localhost:8787/th/")).toBeNull();
  });
});

describe("visitorScheme", () => {
  it("reads cf-visitor", () => {
    expect(visitorScheme('{"scheme":"http"}')).toBe("http");
    expect(visitorScheme('{"scheme":"https"}')).toBe("https");
  });
  it("is null when missing or malformed", () => {
    expect(visitorScheme(null)).toBeNull();
    expect(visitorScheme("not json")).toBeNull();
    expect(visitorScheme('{"scheme":1}')).toBeNull();
  });
});

describe("comingSoonPage", () => {
  it("replaces every page with the coming-soon page in the same language", () => {
    expect(comingSoonPage("/")).toBe("/coming-soon");
    expect(comingSoonPage("/pricing")).toBe("/coming-soon");
    expect(comingSoonPage("/th/")).toBe("/th/coming-soon");
    expect(comingSoonPage("/th/how-it-works")).toBe("/th/coming-soon");
    expect(comingSoonPage("/my/faq")).toBe("/my/coming-soon");
  });
  it("keeps Privacy and Terms, in every language", () => {
    for (const path of ["/privacy", "/terms", "/th/privacy", "/th/terms", "/my/privacy", "/my/terms"]) {
      expect(comingSoonPage(path)).toBeNull();
    }
  });
});

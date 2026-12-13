import { describe, expect, it } from "vitest";
import { ensureRichMenus, linkMenu, menuLanguage, richMenuDefinition, RICH_MENU_VERSION } from "../src/richmenu";

class FakeKv {
  data = new Map<string, string>();
  async get(k: string) { return this.data.get(k) ?? null; }
  async put(k: string, v: string) { this.data.set(k, v); }
}

const images = { en: new ArrayBuffer(4), th: new ArrayBuffer(4), my: new ArrayBuffer(4) };

function fakeLine(oldMenus: { name: string; richMenuId: string }[] = [], failOn?: string, userMenu?: string) {
  const calls: string[] = [];
  let created = 0;
  const f = (async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname;
    calls.push(`${init.method} ${path}`);
    if (failOn && path.includes(failOn)) return new Response("nope", { status: 400 });
    if (path === "/v2/bot/richmenu/list") return Response.json({ richmenus: oldMenus });
    if (path === "/v2/bot/richmenu") return Response.json({ richMenuId: `new${++created}` });
    if (/^\/v2\/bot\/user\/[^/]+\/richmenu$/.test(path) && init.method === "GET") {
      return userMenu ? Response.json({ richMenuId: userMenu }) : new Response("{}", { status: 404 });
    }
    return new Response("{}");
  }) as unknown as typeof fetch;
  return { f, calls };
}

describe("richMenuDefinition", () => {
  it("covers the whole 2500x1686 image with the six Free tiles, in each language", () => {
    for (const lang of ["en", "th", "my"] as const) {
      const def = richMenuDefinition(lang);
      const area = def.areas.reduce((sum, a) => sum + a.bounds.width * a.bounds.height, 0);
      expect(def.name).toBe(`foxi-free-${lang}`);
      expect(area).toBe(2500 * 1686);
      expect(def.areas.map((a) => a.action.data)).toEqual(["menu=add", "menu=settings", "menu=upgrade", "menu=how", "menu=pricing", "menu=help"]);
    }
  });
});

describe("richMenuDefinition with Group settings switched on", () => {
  it("opens the Group settings page straight from the tile, labelled for each language", () => {
    for (const lang of ["en", "th", "my"] as const) {
      const tile = richMenuDefinition(lang, "2013155189-abc").areas[1];
      expect(tile.action).toEqual({ type: "uri", uri: "https://liff.line.me/2013155189-abc", label: expect.any(String) });
    }
    expect(richMenuDefinition("en").areas[1].action).toMatchObject({ type: "postback", data: "menu=settings" });
  });
});

describe("menuLanguage", () => {
  it("picks Thai or Myanmar from the LINE language, English for everyone else", () => {
    expect(menuLanguage("th")).toBe("th");
    expect(menuLanguage("my")).toBe("my");
    expect(menuLanguage("ja")).toBe("en");
    expect(menuLanguage(null)).toBe("en");
  });
});

describe("ensureRichMenus", () => {
  it("installs all three, makes English the default, removes old Foxi menus, then does nothing next time", async () => {
    const kv = new FakeKv();
    const { f, calls } = fakeLine([
      { name: "foxi-main", richMenuId: "old1" },
      { name: "foxi-free-th", richMenuId: "old2" },
      { name: "someone-else", richMenuId: "other" },
    ]);
    const deps = { kv: kv as never, token: "t", images, fetch: f, liffId: "L1" };

    expect(await ensureRichMenus(deps)).toBe("installed");
    expect(calls).toEqual([
      "GET /v2/bot/richmenu/list",
      "POST /v2/bot/richmenu",
      "POST /v2/bot/richmenu/new1/content",
      "POST /v2/bot/richmenu",
      "POST /v2/bot/richmenu/new2/content",
      "POST /v2/bot/richmenu",
      "POST /v2/bot/richmenu/new3/content",
      "POST /v2/bot/user/all/richmenu/new1",
      "DELETE /v2/bot/richmenu/old1",
      "DELETE /v2/bot/richmenu/old2",
    ]);
    expect(JSON.parse(kv.data.get(`richmenu:v${RICH_MENU_VERSION}`)!)).toEqual({ en: "new1", th: "new2", my: "new3" });
    expect(await ensureRichMenus(deps)).toBe("current");
    expect(calls).toHaveLength(10);
  });

  it("doesn't mark itself done when LINE refuses, so a later webhook retries", async () => {
    const kv = new FakeKv();
    const { f } = fakeLine([], "/content");
    await expect(ensureRichMenus({ kv: kv as never, token: "t", images, fetch: f })).rejects.toThrow("400");
    expect(kv.data.has(`richmenu:v${RICH_MENU_VERSION}`)).toBe(false);
  });
});

describe("linkMenu", () => {
  const installed = () => {
    const kv = new FakeKv();
    kv.data.set(`richmenu:v${RICH_MENU_VERSION}`, JSON.stringify({ en: "m-en", th: "m-th", my: "m-my" }));
    return kv;
  };

  it("links a Thai speaker to the Thai menu", async () => {
    const { f, calls } = fakeLine();
    await linkMenu("U1", "th", { kv: installed() as never, token: "t", fetch: f });
    expect(calls).toEqual(["GET /v2/bot/user/U1/richmenu", "POST /v2/bot/user/U1/richmenu/m-th"]);
  });

  it("does nothing when the person already has that menu, or would get English by default", async () => {
    const same = fakeLine([], undefined, "m-my");
    await linkMenu("U1", "my", { kv: installed() as never, token: "t", fetch: same.f });
    expect(same.calls).toEqual(["GET /v2/bot/user/U1/richmenu"]);
    const english = fakeLine();
    await linkMenu("U1", "ja", { kv: installed() as never, token: "t", fetch: english.f });
    expect(english.calls).toEqual(["GET /v2/bot/user/U1/richmenu"]);
  });

  it("moves someone back to English when their language changed", async () => {
    const { f, calls } = fakeLine([], undefined, "m-th");
    await linkMenu("U1", "en", { kv: installed() as never, token: "t", fetch: f });
    expect(calls).toEqual(["GET /v2/bot/user/U1/richmenu", "POST /v2/bot/user/U1/richmenu/m-en"]);
  });

  it("never puts the person's LINE ID in errors (they reach logs and the owner's alerts)", async () => {
    const { f } = fakeLine([], "/user/");
    const err = await linkMenu("U123secret", "th", { kv: installed() as never, token: "t", fetch: f }).catch((e: Error) => e);
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).not.toContain("U123secret");
  });

  it("does nothing before the menus are installed", async () => {
    const { f, calls } = fakeLine();
    await linkMenu("U1", "th", { kv: new FakeKv() as never, token: "t", fetch: f });
    expect(calls).toEqual([]);
  });
});

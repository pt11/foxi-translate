import { describe, expect, it } from "vitest";
import { ensureRichMenu, richMenuDefinition } from "../src/richmenu";

class FakeKv {
  data = new Map<string, string>();
  async get(k: string) { return this.data.get(k) ?? null; }
  async put(k: string, v: string) { this.data.set(k, v); }
}

function fakeLine(oldMenus: { name: string; richMenuId: string }[] = [], failOn?: string) {
  const calls: string[] = [];
  const f = (async (url: string, init: RequestInit) => {
    const path = new URL(url).pathname;
    calls.push(`${init.method} ${path}`);
    if (failOn && path.includes(failOn)) return new Response("nope", { status: 400 });
    if (path === "/v2/bot/richmenu/list") return Response.json({ richmenus: oldMenus });
    if (path === "/v2/bot/richmenu") return Response.json({ richMenuId: "new1" });
    return new Response("{}");
  }) as unknown as typeof fetch;
  return { f, calls };
}

describe("richMenuDefinition", () => {
  it("covers the whole 2500x1686 image with six tiles", () => {
    const def = richMenuDefinition();
    const area = def.areas.reduce((sum, a) => sum + a.bounds.width * a.bounds.height, 0);
    expect(def.areas).toHaveLength(6);
    expect(area).toBe(2500 * 1686);
    expect(def.areas[5].action.data).toBe("menu=help");
  });
});

describe("ensureRichMenu", () => {
  it("creates, uploads, sets as default, removes old Foxi menus, then does nothing next time", async () => {
    const kv = new FakeKv();
    const { f, calls } = fakeLine([
      { name: "foxi-main", richMenuId: "old1" },
      { name: "someone-else", richMenuId: "other" },
    ]);
    const deps = { kv: kv as never, token: "t", image: new ArrayBuffer(4), fetch: f };

    expect(await ensureRichMenu(deps)).toBe("installed");
    expect(calls).toEqual([
      "GET /v2/bot/richmenu/list",
      "POST /v2/bot/richmenu",
      "POST /v2/bot/richmenu/new1/content",
      "POST /v2/bot/user/all/richmenu/new1",
      "DELETE /v2/bot/richmenu/old1",
    ]);
    expect(await ensureRichMenu(deps)).toBe("current");
    expect(calls).toHaveLength(5);
  });

  it("doesn't mark itself done when LINE refuses, so a later webhook retries", async () => {
    const kv = new FakeKv();
    const { f } = fakeLine([], "/content");
    await expect(ensureRichMenu({ kv: kv as never, token: "t", image: new ArrayBuffer(4), fetch: f })).rejects.toThrow("400");
    expect(kv.data.has("richmenu:v1")).toBe(false);
  });
});

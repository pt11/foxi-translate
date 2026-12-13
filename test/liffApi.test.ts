import { beforeEach, describe, expect, it } from "vitest";
import { signGroup } from "../src/groupLink";
import { applyFromMenu, groupSettingsFor, myGroupsFor, type LiffApiDeps } from "../src/liffApi";
import { readGroup } from "../src/groupLink";
import type { Store } from "../src/store";

const SECRET = "channel-secret";
const GROUP = "Cgroup1";

/** Answers LINE API calls from a table of URL prefix -> [status, body]; records every URL called. */
function fakeLine(routes: Record<string, [number, unknown]>) {
  const calls: { url: string; auth: string | null }[] = [];
  const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, auth: new Headers(init?.headers).get("Authorization") });
    const hit = Object.keys(routes).find((p) => url.startsWith(p));
    if (!hit) return new Response("not found", { status: 404 });
    const [status, body] = routes[hit];
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
  return { f, calls };
}

const store = {
  getLanguages: async () => ["th", "my"],
  getTone: async () => null,
  getGroupType: async () => "logistics",
  getPlan: async () => "free",
} as unknown as Store;

const OK_ROUTES: Record<string, [number, unknown]> = {
  "https://api.line.me/oauth2/v2.1/verify": [200, { client_id: "2013155189", expires_in: 3000, scope: "profile chat_message.write" }],
  "https://api.line.me/v2/profile": [200, { userId: "U1", displayName: "Somchai" }],
  [`https://api.line.me/v2/bot/group/${GROUP}/summary`]: [200, { groupId: GROUP, groupName: "Bang Na Warehouse" }],
  [`https://api.line.me/v2/bot/group/${GROUP}/member/U1`]: [200, { userId: "U1" }],
  [`https://api.line.me/v2/bot/group/${GROUP}/members/count`]: [200, { count: 24 }],
};

describe("groupSettingsFor", () => {
  let code: string;
  const deps = (f: typeof fetch): LiffApiDeps => ({ fetch: f, botToken: "bot-token", secret: SECRET, channelId: "2013155189", store });

  beforeEach(async () => {
    code = await signGroup(GROUP, SECRET);
  });

  it("returns the group's name, size and settings to a member", async () => {
    const { f, calls } = fakeLine(OK_ROUTES);
    expect(await groupSettingsFor({ accessToken: "user-token", code }, deps(f))).toEqual({
      state: "ok",
      group: { name: "Bang Na Warehouse", members: 24 },
      settings: { langs: ["th", "my"], tone: null, type: "logistics", plan: "free", maxLanguages: 2 },
    });
    expect(calls.find((c) => c.url.startsWith("https://api.line.me/v2/profile"))?.auth).toBe("Bearer user-token");
    expect(calls.find((c) => c.url.includes("/summary"))?.auth).toBe("Bearer bot-token");
  });

  it("remembers the person in this group once LINE confirms they're in it (so the menu lists it)", async () => {
    const { f } = fakeLine(OK_ROUTES);
    const seen: string[] = [];
    await groupSettingsFor({ accessToken: "t", code }, { ...deps(f), remember: async (u: string, g: string) => void seen.push(`${u}@${g}`) });
    expect(seen).toEqual([`U1@${GROUP}`]);
    const out = fakeLine({ ...OK_ROUTES, [`https://api.line.me/v2/bot/group/${GROUP}/member/U1`]: [404, {}] });
    await groupSettingsFor({ accessToken: "t", code }, { ...deps(out.f), remember: async (u: string, g: string) => void seen.push(`${u}@${g}`) });
    expect(seen).toHaveLength(1);
  });

  it("answers badLink for an edited or garbage code, before asking LINE about the group", async () => {
    const { f, calls } = fakeLine(OK_ROUTES);
    for (const bad of ["", "abc", code.slice(0, -2) + "zz"]) {
      expect(await groupSettingsFor({ accessToken: "user-token", code: bad }, deps(f))).toEqual({ state: "badLink" });
    }
    expect(calls.some((c) => c.url.includes("/v2/bot/group/"))).toBe(false);
  });

  it("answers signedOut for a token from another channel, an expired one, or none", async () => {
    const other = fakeLine({ ...OK_ROUTES, "https://api.line.me/oauth2/v2.1/verify": [200, { client_id: "999", expires_in: 3000 }] });
    expect(await groupSettingsFor({ accessToken: "t", code }, deps(other.f))).toEqual({ state: "signedOut" });
    const expired = fakeLine({ ...OK_ROUTES, "https://api.line.me/oauth2/v2.1/verify": [400, { error: "invalid_request" }] });
    expect(await groupSettingsFor({ accessToken: "t", code }, deps(expired.f))).toEqual({ state: "signedOut" });
    expect(await groupSettingsFor({ accessToken: "", code }, deps(fakeLine(OK_ROUTES).f))).toEqual({ state: "signedOut" });
  });

  it("treats LINE failing to check the token as an error, not as signed out", async () => {
    const down = fakeLine({ ...OK_ROUTES, "https://api.line.me/oauth2/v2.1/verify": [503, {}] });
    await expect(groupSettingsFor({ accessToken: "t", code }, deps(down.f))).rejects.toThrow("503");
    const profileDown = fakeLine({ ...OK_ROUTES, "https://api.line.me/v2/profile": [500, {}] });
    await expect(groupSettingsFor({ accessToken: "t", code }, deps(profileDown.f))).rejects.toThrow("500");
  });

  it("answers removed when Foxi is no longer in the group", async () => {
    const { f } = fakeLine({ ...OK_ROUTES, [`https://api.line.me/v2/bot/group/${GROUP}/summary`]: [404, { message: "Not found" }] });
    expect(await groupSettingsFor({ accessToken: "t", code }, deps(f))).toEqual({ state: "removed" });
  });

  it("answers notMember when the person isn't in the group", async () => {
    const { f } = fakeLine({ ...OK_ROUTES, [`https://api.line.me/v2/bot/group/${GROUP}/member/U1`]: [404, { message: "Not found" }] });
    expect(await groupSettingsFor({ accessToken: "t", code }, deps(f))).toEqual({ state: "notMember" });
  });

  it("leaves out the member count when LINE won't give it", async () => {
    const { f } = fakeLine({ ...OK_ROUTES, [`https://api.line.me/v2/bot/group/${GROUP}/members/count`]: [500, {}] });
    const res = await groupSettingsFor({ accessToken: "t", code }, deps(f));
    expect(res.state === "ok" && res.group.members).toBeNull();
  });
});

describe("myGroupsFor (Group settings opened from the menu)", () => {
  const G2 = "Cgroup2";
  const deps = (f: typeof fetch, ids: string[], forgotten: string[] = []) => ({
    fetch: f, botToken: "bot-token", secret: SECRET, channelId: "2013155189", store,
    memberships: { groups: async () => ids, forget: async (_u: string, g: string[]) => void forgotten.push(...g) },
  });

  it("lists the groups the person is still in, with a signed code for each, and forgets the rest", async () => {
    const { f } = fakeLine({
      ...OK_ROUTES,
      [`https://api.line.me/v2/bot/group/${G2}/summary`]: [404, {}],
      "https://api.line.me/v2/bot/group/Cgone/summary": [200, { groupName: "Old team" }],
      "https://api.line.me/v2/bot/group/Cgone/member/U1": [404, {}],
    });
    const forgotten: string[] = [];
    const res = await myGroupsFor({ accessToken: "t" }, deps(f, [GROUP, G2, "Cgone"], forgotten));
    expect(res.state).toBe("ok");
    if (res.state !== "ok") return;
    expect(res.groups.map((g) => g.name)).toEqual(["Bang Na Warehouse"]);
    expect(res.groups[0].members).toBe(24);
    expect(await readGroup(res.groups[0].code, SECRET)).toBe(GROUP);
    expect(forgotten.sort()).toEqual(["Cgone", G2].sort());
  });

  it("answers with an empty list for someone Foxi hasn't seen in a group yet", async () => {
    const { f } = fakeLine(OK_ROUTES);
    expect(await myGroupsFor({ accessToken: "t" }, deps(f, []))).toEqual({ state: "ok", groups: [] });
  });

  it("answers signedOut without a valid token", async () => {
    const { f } = fakeLine({ ...OK_ROUTES, "https://api.line.me/oauth2/v2.1/verify": [400, {}] });
    expect(await myGroupsFor({ accessToken: "bad" }, deps(f, [GROUP]))).toEqual({ state: "signedOut" });
  });
});

describe("applyFromMenu", () => {
  let code: string;
  beforeEach(async () => {
    code = await signGroup(GROUP, SECRET);
  });
  const deps = (f: typeof fetch, applied: unknown[], result: "ok" | { tooMany: number } = "ok") => ({
    fetch: f, botToken: "bot-token", secret: SECRET, channelId: "2013155189", store,
    apply: async (groupId: string, change: unknown, by: string) => { applied.push({ groupId, change, by }); return result; },
  });

  it("applies the change to the group, as the person, named by their LINE name", async () => {
    const { f } = fakeLine(OK_ROUTES);
    const applied: unknown[] = [];
    expect(await applyFromMenu({ accessToken: "t", code, command: "/lang th en · /type hotel" }, deps(f, applied))).toEqual({ state: "applied" });
    expect(applied).toEqual([{ groupId: GROUP, change: { langs: ["th", "en"], type: "hotel" }, by: "Somchai" }]);
  });

  it("takes a single change too", async () => {
    const { f } = fakeLine(OK_ROUTES);
    const applied: unknown[] = [];
    await applyFromMenu({ accessToken: "t", code, command: "/tone formal" }, deps(f, applied));
    expect(applied).toEqual([{ groupId: GROUP, change: { tone: "formal" }, by: "Somchai" }]);
  });

  it("refuses anything that isn't a settings change, a bad link, or someone not in the group", async () => {
    const { f } = fakeLine(OK_ROUTES);
    const applied: unknown[] = [];
    for (const command of ["hello", "/off", "/lang th xx", "/feedback hi", ""]) {
      expect(await applyFromMenu({ accessToken: "t", code, command }, deps(f, applied))).toEqual({ state: "badCommand" });
    }
    expect(await applyFromMenu({ accessToken: "t", code: "zz", command: "/tone formal" }, deps(f, applied))).toEqual({ state: "badLink" });
    const out = fakeLine({ ...OK_ROUTES, [`https://api.line.me/v2/bot/group/${GROUP}/member/U1`]: [404, {}] });
    expect(await applyFromMenu({ accessToken: "t", code, command: "/tone formal" }, deps(out.f, applied))).toEqual({ state: "notMember" });
    expect(applied).toEqual([]);
  });

  it("passes on the plan's language limit", async () => {
    const { f } = fakeLine(OK_ROUTES);
    expect(await applyFromMenu({ accessToken: "t", code, command: "/lang th en my" }, deps(f, [], { tooMany: 2 }))).toEqual({ state: "tooMany", max: 2 });
  });
});

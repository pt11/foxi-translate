import { beforeEach, describe, expect, it } from "vitest";
import { signGroup } from "../src/groupLink";
import { groupSettingsFor, type LiffApiDeps } from "../src/liffApi";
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

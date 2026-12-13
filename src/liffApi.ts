import type { GroupType } from "./groupType";
import { parseSettings, type SettingsChange } from "./commands";
import { readGroup, signGroup } from "./groupLink";
import { PLAN_LIMITS, type Plan } from "./plans";
import type { Store } from "./store";
import type { Tone } from "./tone";

/**
 * What the Group settings page (LIFF) may see. The group comes only from the signed code in its link,
 * the person only from their LIFF access token, checked with LINE; both must be in the group.
 */
export type GroupSettingsResponse =
  | {
      state: "ok";
      group: { name: string; members: number | null };
      settings: { langs: string[]; tone: Tone | null; type: GroupType | null; plan: Plan; maxLanguages: number };
    }
  | { state: "badLink" | "notMember" | "removed" | "signedOut" };

export interface LiffApiDeps {
  fetch: typeof fetch;
  /** The Messaging API channel access token (Foxi's bot). */
  botToken: string;
  /** Signs group codes (the Messaging API channel secret). */
  secret: string;
  /** The LINE Login channel the LIFF app belongs to: access tokens must be issued for it. */
  channelId: string;
  store: Store;
  /** Remembers that LINE confirmed this person is in this group (for "Which group?"). */
  remember?: (userId: string, groupId: string) => Promise<void>;
}

const API = "https://api.line.me";

export async function groupSettingsFor(input: { accessToken: string; code: string }, deps: LiffApiDeps): Promise<GroupSettingsResponse> {
  const groupId = await readGroup(input.code, deps.secret);
  if (!groupId) return { state: "badLink" };

  const person = await personFor(input.accessToken, deps);
  if (!person) return { state: "signedOut" };

  const found = await groupFor(groupId, person.userId, deps);
  if (found.state !== "ok") return found;
  // Never let remembering break the page.
  await deps.remember?.(person.userId, groupId).catch(() => undefined);
  const bot = { Authorization: `Bearer ${deps.botToken}` };
  const g = `${API}/v2/bot/group/${encodeURIComponent(groupId)}`;
  const groupName = found.name;

  const [members, langs, tone, type, plan] = await Promise.all([
    memberCount(`${g}/members/count`, bot, deps.fetch),
    deps.store.getLanguages(groupId),
    deps.store.getTone(groupId),
    deps.store.getGroupType(groupId),
    deps.store.getPlan(groupId),
  ]);
  return {
    state: "ok",
    group: { name: groupName ?? "", members },
    settings: { langs, tone, type, plan, maxLanguages: PLAN_LIMITS[plan].maxLanguages },
  };
}

/** Is Foxi still in the group, and is this person? Gives the group's name when both are. */
async function groupFor(groupId: string, userId: string, deps: LiffApiDeps): Promise<{ state: "ok"; name: string } | { state: "removed" | "notMember" }> {
  const bot = { Authorization: `Bearer ${deps.botToken}` };
  const g = `${API}/v2/bot/group/${encodeURIComponent(groupId)}`;
  const summary = await deps.fetch(`${g}/summary`, { headers: bot });
  if (summary.status === 403 || summary.status === 404) return { state: "removed" };
  if (!summary.ok) throw new Error(`LINE group summary failed: ${summary.status}`);
  const { groupName } = (await summary.json()) as { groupName?: string };
  const member = await deps.fetch(`${g}/member/${encodeURIComponent(userId)}`, { headers: bot });
  if (member.status === 403 || member.status === 404) return { state: "notMember" };
  if (!member.ok) throw new Error(`LINE group member failed: ${member.status}`);
  return { state: "ok", name: groupName ?? "" };
}

export type MyGroupsResponse =
  | { state: "ok"; groups: { code: string; name: string; members: number | null }[] }
  | { state: "signedOut" };

/**
 * "Which group?" for Group settings opened from the rich menu: the groups Foxi has seen this person write in,
 * each checked with LINE now. Groups they (or Foxi) left are forgotten.
 */
export async function myGroupsFor(
  input: { accessToken: string },
  deps: LiffApiDeps & { memberships: { groups(userId: string): Promise<string[]>; forget(userId: string, groupIds: string[]): Promise<void> } },
): Promise<MyGroupsResponse> {
  const person = await personFor(input.accessToken, deps);
  if (!person) return { state: "signedOut" };
  const ids = await deps.memberships.groups(person.userId);
  const bot = { Authorization: `Bearer ${deps.botToken}` };
  const checked = await Promise.all(
    ids.map(async (id) => {
      const found = await groupFor(id, person.userId, deps);
      if (found.state !== "ok") return { id, gone: true as const };
      const [code, members] = await Promise.all([
        signGroup(id, deps.secret),
        memberCount(`${API}/v2/bot/group/${encodeURIComponent(id)}/members/count`, bot, deps.fetch),
      ]);
      return { id, gone: false as const, group: { code, name: found.name, members } };
    }),
  );
  const gone = checked.filter((c) => c.gone).map((c) => c.id);
  if (gone.length) await deps.memberships.forget(person.userId, gone);
  return { state: "ok", groups: checked.flatMap((c) => (c.gone ? [] : [c.group])) };
}

export type ApplyResponse = { state: "applied" } | { state: "tooMany"; max: number } | { state: "badLink" | "notMember" | "removed" | "signedOut" | "badCommand" };

/**
 * Apply from a page opened outside the group (the rich menu): Foxi saves the change itself and posts the
 * Settings saved card in the group, naming who changed it. Only /lang, /type and /tone, never other commands.
 */
export async function applyFromMenu(
  input: { accessToken: string; code: string; command: string },
  deps: LiffApiDeps & { apply(groupId: string, change: SettingsChange, by: string): Promise<"ok" | { tooMany: number }> },
): Promise<ApplyResponse> {
  const groupId = await readGroup(input.code, deps.secret);
  if (!groupId) return { state: "badLink" };
  const change = parseSettings(input.command.slice(0, 500), 1);
  if (!change || "error" in change) return { state: "badCommand" };
  const person = await personFor(input.accessToken, deps);
  if (!person) return { state: "signedOut" };
  const found = await groupFor(groupId, person.userId, deps);
  if (found.state !== "ok") return found;
  const result = await deps.apply(groupId, change, person.name);
  return result === "ok" ? { state: "applied" } : { state: "tooMany", max: result.tooMany };
}

/** The LINE user behind a LIFF access token, if the token is live and was issued for Foxi's LIFF channel. */
async function personFor(accessToken: string, deps: LiffApiDeps): Promise<{ userId: string; name: string } | null> {
  if (!accessToken) return null;
  const verify = await deps.fetch(`${API}/oauth2/v2.1/verify?access_token=${encodeURIComponent(accessToken)}`);
  // LINE down is an error ("try again"); only a refused token means signed out.
  if (verify.status >= 500) throw new Error(`LINE token check failed: ${verify.status}`);
  if (!verify.ok) return null;
  const { client_id, expires_in } = (await verify.json()) as { client_id?: string; expires_in?: number };
  if (client_id !== deps.channelId || !(Number(expires_in) > 0)) return null;
  const profile = await deps.fetch(`${API}/v2/profile`, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (profile.status >= 500) throw new Error(`LINE profile failed: ${profile.status}`);
  if (!profile.ok) return null;
  const { userId, displayName } = (await profile.json()) as { userId?: string; displayName?: string };
  return userId ? { userId, name: displayName ?? "" } : null;
}

async function memberCount(url: string, headers: Record<string, string>, f: typeof fetch): Promise<number | null> {
  try {
    const res = await f(url, { headers });
    if (!res.ok) return null;
    const { count } = (await res.json()) as { count?: number };
    return typeof count === "number" ? count : null;
  } catch {
    return null;
  }
}

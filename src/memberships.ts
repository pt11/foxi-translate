/**
 * Which groups a person has written in, so Group settings opened from the rich menu can ask "Which group?".
 * Only LINE user ID -> group IDs; no names, no messages. Kept 90 days after the person last wrote anywhere
 * Foxi is (see the Privacy page). Each group is checked with LINE before it is shown.
 * Key: members:<userId>  JSON { ids: [groupId, ...most recent first], at: "YYYY-MM-DD" }
 */
export const MEMBERSHIP_TTL = 90 * 24 * 60 * 60;
const MAX_GROUPS = 30;
const REFRESH_DAYS = 7;

export interface Memberships {
  remember(userId: string, groupId: string, day: string): Promise<void>;
}

interface Saved {
  ids: string[];
  at: string;
}

const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

export class KvMemberships implements Memberships {
  constructor(private kv: Pick<KVNamespace, "get" | "put" | "delete">) {}

  private async read(userId: string): Promise<Saved> {
    const raw = await this.kv.get(`members:${userId}`);
    if (!raw) return { ids: [], at: "" };
    try {
      const parsed = JSON.parse(raw) as Saved;
      return Array.isArray(parsed.ids) ? parsed : { ids: [], at: "" };
    } catch {
      return { ids: [], at: "" };
    }
  }

  private async write(userId: string, saved: Saved): Promise<void> {
    if (saved.ids.length === 0) await this.kv.delete(`members:${userId}`);
    else await this.kv.put(`members:${userId}`, JSON.stringify(saved), { expirationTtl: MEMBERSHIP_TTL });
  }

  /** Called on group messages: writes only when the group is new to the front of the list, or weekly to keep it alive. */
  async remember(userId: string, groupId: string, day: string): Promise<void> {
    const saved = await this.read(userId);
    if (saved.ids[0] === groupId && saved.at && daysBetween(saved.at, day) < REFRESH_DAYS) return;
    const ids = [groupId, ...saved.ids.filter((g) => g !== groupId)].slice(0, MAX_GROUPS);
    await this.write(userId, { ids, at: day });
  }

  async groups(userId: string): Promise<string[]> {
    return (await this.read(userId)).ids;
  }

  async forget(userId: string, groupIds: string[]): Promise<void> {
    const saved = await this.read(userId);
    const ids = saved.ids.filter((g) => !groupIds.includes(g));
    if (ids.length !== saved.ids.length) await this.write(userId, { ...saved, ids });
  }
}

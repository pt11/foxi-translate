import type { GroupType } from "./groupType";
import type { Plan } from "./plans";

/** Usage counts for the admin dashboard. Never message text, names or photos. */
export interface Stats {
  joined(chatId: string, kind: ChatKind): Promise<void>;
  left(chatId: string, kind: ChatKind): Promise<void>;
  translated(chatId: string, kind: ChatKind, t: { source: string; targets: string[]; langs: string[]; plan: Plan; ms: number }): Promise<void>;
  limitHit(chatId: string, kind: ChatKind): Promise<void>;
  settings(chatId: string, kind: ChatKind, s: { type?: GroupType | null; langs?: string[] }): Promise<void>;
  /** A reply or push LINE accepted, with how many messages it carried (for the monthly allowance). */
  sent(api: "reply" | "push", messages: number): Promise<void>;
}

export type ChatKind = "group" | "room" | "user";

/** The app a chat is on, from Foxi's storage id: Telegram ids start with "tg:". */
export function platformOf(chatId: string): "line" | "telegram" {
  return chatId.startsWith("tg:") ? "telegram" : "line";
}

/** Used where no database is bound (tests, local runs without D1). */
export const noStats: Stats = {
  async joined() {},
  async left() {},
  async translated() {},
  async limitHit() {},
  async settings() {},
  async sent() {},
};

/**
 * A chat's stats key: a keyed hash of its LINE ID, so the dashboard and its database never
 * hold the ID itself. Keyed with the channel secret so the hash can't be reversed by guessing.
 */
export async function chatHash(chatId: string, key: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(`foxi-stats:${key}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(chatId)));
  return [...sig.slice(0, 10)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** The language pair a translation counts under, e.g. "my+th" or "en+th+zh". */
export function pairOf(source: string, targets: string[]): string {
  return [...new Set([source, ...targets])].sort().join("+");
}

/**
 * Daily clean-up, run by the Worker's cron trigger (privacy policy):
 *  - 30 days after Foxi is removed, a chat's settings copied here (type, languages) are cleared;
 *  - daily counts older than 12 months are deleted, and so are chats not seen for 12 months.
 */
export async function cleanUpStats(db: D1Database, today: string): Promise<void> {
  const day = (n: number) => new Date(new Date(`${today}T00:00:00Z`).getTime() - n * 86400000).toISOString().slice(0, 10);
  const yearAgo = day(365);
  await db.batch([
    db.prepare("UPDATE chats SET type = NULL, langs = NULL WHERE left_day IS NOT NULL AND left_day < ?1").bind(day(30)),
    db.prepare("DELETE FROM chat_days WHERE day < ?1").bind(yearAgo),
    db.prepare("DELETE FROM pair_days WHERE day < ?1").bind(yearAgo),
    db.prepare("DELETE FROM event_days WHERE day < ?1").bind(yearAgo),
    db.prepare(
      "DELETE FROM chats WHERE COALESCE(left_day, '9999') < ?1 OR (left_day IS NULL AND COALESCE(last_active, 0) < ?2 AND first_seen < ?1)",
    ).bind(yearAgo, new Date(`${yearAgo}T00:00:00Z`).getTime()),
  ]);
}

export class D1Stats implements Stats {
  constructor(
    private db: D1Database,
    private key: string,
    private today: () => string,
  ) {}

  private async upsertChat(hash: string, kind: ChatKind, day: string, chatId: string): Promise<D1PreparedStatement> {
    return this.db
      .prepare("INSERT INTO chats (hash, kind, first_seen, platform) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(hash) DO NOTHING")
      .bind(hash, kind, day, platformOf(chatId));
  }

  private event(day: string, name: string, n = 1): D1PreparedStatement {
    return this.db
      .prepare("INSERT INTO event_days (day, name, n) VALUES (?1, ?2, ?3) ON CONFLICT(day, name) DO UPDATE SET n = n + ?3")
      .bind(day, name, n);
  }

  async joined(chatId: string, kind: ChatKind): Promise<void> {
    const [hash, day] = [await chatHash(chatId, this.key), this.today()];
    await this.db.batch([
      await this.upsertChat(hash, kind, day, chatId),
      this.db.prepare("UPDATE chats SET joined_day = ?2, left_day = NULL WHERE hash = ?1").bind(hash, day),
      this.event(day, kind === "user" ? "follow" : "join"),
    ]);
  }

  async left(chatId: string, kind: ChatKind): Promise<void> {
    const [hash, day] = [await chatHash(chatId, this.key), this.today()];
    await this.db.batch([
      await this.upsertChat(hash, kind, day, chatId),
      this.db.prepare("UPDATE chats SET left_day = ?2 WHERE hash = ?1").bind(hash, day),
      this.event(day, kind === "user" ? "unfollow" : "leave"),
    ]);
  }

  async translated(chatId: string, kind: ChatKind, t: { source: string; targets: string[]; langs: string[]; plan: Plan; ms: number }): Promise<void> {
    const [hash, day] = [await chatHash(chatId, this.key), this.today()];
    await this.db.batch([
      await this.upsertChat(hash, kind, day, chatId),
      this.db
        .prepare("UPDATE chats SET last_active = ?2, langs = ?3, plan = ?4, left_day = NULL WHERE hash = ?1")
        .bind(hash, Date.now(), t.langs.join(","), t.plan),
      this.db
        .prepare("INSERT INTO chat_days (day, hash, translations) VALUES (?1, ?2, 1) ON CONFLICT(day, hash) DO UPDATE SET translations = translations + 1")
        .bind(day, hash),
      this.db
        .prepare("INSERT INTO pair_days (day, pair, n) VALUES (?1, ?2, 1) ON CONFLICT(day, pair) DO UPDATE SET n = n + 1")
        .bind(day, pairOf(t.source, t.targets)),
      this.event(day, "translation"),
      this.event(day, "ms_total", Math.round(t.ms)),
    ]);
  }

  async limitHit(chatId: string, kind: ChatKind): Promise<void> {
    const [hash, day] = [await chatHash(chatId, this.key), this.today()];
    await this.db.batch([
      await this.upsertChat(hash, kind, day, chatId),
      this.db
        .prepare("INSERT INTO chat_days (day, hash, limit_hit) VALUES (?1, ?2, 1) ON CONFLICT(day, hash) DO UPDATE SET limit_hit = 1")
        .bind(day, hash),
    ]);
  }

  async settings(chatId: string, kind: ChatKind, s: { type?: GroupType | null; langs?: string[] }): Promise<void> {
    const [hash, day] = [await chatHash(chatId, this.key), this.today()];
    const updates: D1PreparedStatement[] = [await this.upsertChat(hash, kind, day, chatId)];
    if (s.type !== undefined) updates.push(this.db.prepare("UPDATE chats SET type = ?2 WHERE hash = ?1").bind(hash, s.type));
    if (s.langs) updates.push(this.db.prepare("UPDATE chats SET langs = ?2 WHERE hash = ?1").bind(hash, s.langs.join(",")));
    await this.db.batch(updates);
  }

  async sent(api: "reply" | "push", messages: number): Promise<void> {
    const day = this.today();
    await this.db.batch(
      api === "reply"
        ? [this.event(day, "reply_calls"), this.event(day, "reply_messages", messages)]
        : [this.event(day, "push_messages", messages)],
    );
  }
}

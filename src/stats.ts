import type { GroupType } from "./groupType";
import type { Plan } from "./plans";

/** Usage counts for the admin dashboard. Never message text, names or photos. */
export interface Stats {
  joined(chatId: string, kind: ChatKind): Promise<void>;
  left(chatId: string, kind: ChatKind): Promise<void>;
  translated(chatId: string, kind: ChatKind, t: { source: string; targets: string[]; langs: string[]; plan: Plan; ms: number }): Promise<void>;
  limitHit(chatId: string, kind: ChatKind): Promise<void>;
  settings(chatId: string, kind: ChatKind, s: { type?: GroupType | null; langs?: string[] }): Promise<void>;
}

export type ChatKind = "group" | "room" | "user";

/** Used where no database is bound (tests, local runs without D1). */
export const noStats: Stats = {
  async joined() {},
  async left() {},
  async translated() {},
  async limitHit() {},
  async settings() {},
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

export class D1Stats implements Stats {
  constructor(
    private db: D1Database,
    private key: string,
    private today: () => string,
  ) {}

  private async upsertChat(hash: string, kind: ChatKind, day: string): Promise<D1PreparedStatement> {
    return this.db
      .prepare("INSERT INTO chats (hash, kind, first_seen) VALUES (?1, ?2, ?3) ON CONFLICT(hash) DO NOTHING")
      .bind(hash, kind, day);
  }

  private event(day: string, name: string, n = 1): D1PreparedStatement {
    return this.db
      .prepare("INSERT INTO event_days (day, name, n) VALUES (?1, ?2, ?3) ON CONFLICT(day, name) DO UPDATE SET n = n + ?3")
      .bind(day, name, n);
  }

  async joined(chatId: string, kind: ChatKind): Promise<void> {
    const [hash, day] = [await chatHash(chatId, this.key), this.today()];
    await this.db.batch([
      await this.upsertChat(hash, kind, day),
      this.db.prepare("UPDATE chats SET joined_day = ?2, left_day = NULL WHERE hash = ?1").bind(hash, day),
      this.event(day, kind === "user" ? "follow" : "join"),
    ]);
  }

  async left(chatId: string, kind: ChatKind): Promise<void> {
    const [hash, day] = [await chatHash(chatId, this.key), this.today()];
    await this.db.batch([
      await this.upsertChat(hash, kind, day),
      this.db.prepare("UPDATE chats SET left_day = ?2 WHERE hash = ?1").bind(hash, day),
      this.event(day, kind === "user" ? "unfollow" : "leave"),
    ]);
  }

  async translated(chatId: string, kind: ChatKind, t: { source: string; targets: string[]; langs: string[]; plan: Plan; ms: number }): Promise<void> {
    const [hash, day] = [await chatHash(chatId, this.key), this.today()];
    await this.db.batch([
      await this.upsertChat(hash, kind, day),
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
      await this.upsertChat(hash, kind, day),
      this.db
        .prepare("INSERT INTO chat_days (day, hash, limit_hit) VALUES (?1, ?2, 1) ON CONFLICT(day, hash) DO UPDATE SET limit_hit = 1")
        .bind(day, hash),
    ]);
  }

  async settings(chatId: string, kind: ChatKind, s: { type?: GroupType | null; langs?: string[] }): Promise<void> {
    const [hash, day] = [await chatHash(chatId, this.key), this.today()];
    const updates: D1PreparedStatement[] = [await this.upsertChat(hash, kind, day)];
    if (s.type !== undefined) updates.push(this.db.prepare("UPDATE chats SET type = ?2 WHERE hash = ?1").bind(hash, s.type));
    if (s.langs) updates.push(this.db.prepare("UPDATE chats SET langs = ?2 WHERE hash = ?1").bind(hash, s.langs.join(",")));
    await this.db.batch(updates);
  }
}

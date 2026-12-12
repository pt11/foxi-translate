import type { Plan } from "./plans";
import { DEFAULT_LANGUAGES } from "./plans";
import { isGroupType, type GroupType } from "./groupType";
import { isTone, type Tone } from "./tone";

/**
 * Everything Foxi keeps about a chat. Message text is never stored.
 * Keys:
 *   langs:<chatId>             JSON array of language codes
 *   plan:<chatId>              "free" | "pro" (set by hand for now)
 *   off:<chatId>               "1" while translation is paused with /off
 *   tone:<chatId>              tone set with /tone (absent: the group type's tone, or "auto")
 *   type:<chatId>              group type set with /type, e.g. "hotel"
 *   usage:<chatId>:<day>       translations used that day (expires after 2 days)
 *   notice:<chatId>:<day>      "1" once the daily-limit note was posted
 *   feedback:<chatId>:<day>    /feedback notes sent that day (expires after 2 days; the notes aren't stored)
 */
export interface Store {
  getLanguages(chatId: string): Promise<string[]>;
  setLanguages(chatId: string, langs: string[]): Promise<void>;
  getPlan(chatId: string): Promise<Plan>;
  isPaused(chatId: string): Promise<boolean>;
  setPaused(chatId: string, paused: boolean): Promise<void>;
  /** The tone set with /tone, or null if the group never set one. */
  getTone(chatId: string): Promise<Tone | null>;
  setTone(chatId: string, tone: Tone | null): Promise<void>;
  getGroupType(chatId: string): Promise<GroupType | null>;
  setGroupType(chatId: string, type: GroupType | null): Promise<void>;
  getUsage(chatId: string, day: string): Promise<number>;
  incrementUsage(chatId: string, day: string): Promise<void>;
  /** Returns true the first time it is called for this chat and day. */
  claimLimitNotice(chatId: string, day: string): Promise<boolean>;
  /**
   * Foxi was removed or blocked: delete the chat's settings after `seconds` (privacy policy: 30 days).
   * Pass null when Foxi comes back, to keep them again.
   */
  expireSettings(chatId: string, seconds: number | null): Promise<void>;
  /** Returns true and counts one /feedback if the chat is under `max` today. */
  claimFeedback(chatId: string, day: string, max: number): Promise<boolean>;
}

/** Chat settings are deleted this long after Foxi is removed (see the privacy policy). */
export const SETTINGS_GRACE_SECONDS = 30 * 24 * 60 * 60;
const SETTING_KEYS = ["langs", "plan", "off", "tone", "type"];

const TWO_DAYS = 2 * 24 * 60 * 60;

export class KvStore implements Store {
  constructor(private kv: KVNamespace) {}

  async claimFeedback(chatId: string, day: string, max: number): Promise<boolean> {
    const key = `feedback:${chatId}:${day}`;
    const used = Number(await this.kv.get(key)) || 0;
    if (used >= max) return false;
    await this.kv.put(key, String(used + 1), { expirationTtl: TWO_DAYS });
    return true;
  }

  async expireSettings(chatId: string, seconds: number | null): Promise<void> {
    await Promise.all(
      SETTING_KEYS.map(async (prefix) => {
        const key = `${prefix}:${chatId}`;
        const value = await this.kv.get(key);
        if (value === null) return;
        await this.kv.put(key, value, seconds === null ? undefined : { expirationTtl: seconds });
      }),
    );
  }

  async getLanguages(chatId: string): Promise<string[]> {
    const raw = await this.kv.get(`langs:${chatId}`);
    if (!raw) return [...DEFAULT_LANGUAGES];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : [...DEFAULT_LANGUAGES];
    } catch {
      return [...DEFAULT_LANGUAGES];
    }
  }

  async setLanguages(chatId: string, langs: string[]): Promise<void> {
    await this.kv.put(`langs:${chatId}`, JSON.stringify(langs));
  }

  async getPlan(chatId: string): Promise<Plan> {
    return (await this.kv.get(`plan:${chatId}`)) === "pro" ? "pro" : "free";
  }

  async isPaused(chatId: string): Promise<boolean> {
    return (await this.kv.get(`off:${chatId}`)) === "1";
  }

  async setPaused(chatId: string, paused: boolean): Promise<void> {
    if (paused) await this.kv.put(`off:${chatId}`, "1");
    else await this.kv.delete(`off:${chatId}`);
  }

  async getTone(chatId: string): Promise<Tone | null> {
    const raw = await this.kv.get(`tone:${chatId}`);
    return isTone(raw) ? raw : null;
  }

  async setTone(chatId: string, tone: Tone | null): Promise<void> {
    if (tone === null) await this.kv.delete(`tone:${chatId}`);
    else await this.kv.put(`tone:${chatId}`, tone);
  }

  async getGroupType(chatId: string): Promise<GroupType | null> {
    const raw = await this.kv.get(`type:${chatId}`);
    return isGroupType(raw) ? raw : null;
  }

  async setGroupType(chatId: string, type: GroupType | null): Promise<void> {
    if (type === null) await this.kv.delete(`type:${chatId}`);
    else await this.kv.put(`type:${chatId}`, type);
  }

  async getUsage(chatId: string, day: string): Promise<number> {
    return Number((await this.kv.get(`usage:${chatId}:${day}`)) ?? 0) || 0;
  }

  // KV is eventually consistent, so in a very busy group the count can lag
  // by a few messages. Fine for a free-tier limit; move to a Durable Object
  // or D1 if exact counts ever matter (e.g. metered billing).
  async incrementUsage(chatId: string, day: string): Promise<void> {
    const used = await this.getUsage(chatId, day);
    await this.kv.put(`usage:${chatId}:${day}`, String(used + 1), { expirationTtl: TWO_DAYS });
  }

  async claimLimitNotice(chatId: string, day: string): Promise<boolean> {
    const key = `notice:${chatId}:${day}`;
    if (await this.kv.get(key)) return false;
    await this.kv.put(key, "1", { expirationTtl: TWO_DAYS });
    return true;
  }
}

/** The calendar day in Thailand (UTC+7), e.g. "2026-12-12". Limits reset at midnight Bangkok time. */
export function bangkokDay(now: Date = new Date()): string {
  return new Date(now.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

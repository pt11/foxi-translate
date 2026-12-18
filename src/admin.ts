import { LANGUAGES } from "./languages";
import { GROUP_TYPES, isGroupType } from "./groupType";
import { quotaStatus, REPLY_ALLOWANCE } from "./quota";

/** Days as "YYYY-MM-DD", oldest first, ending today (Thailand time). */
export function lastDays(today: string, n: number): string[] {
  const end = new Date(`${today}T00:00:00Z`).getTime();
  return Array.from({ length: n }, (_, i) => new Date(end - (n - 1 - i) * 86400000).toISOString().slice(0, 10));
}

export function addDays(day: string, n: number): string {
  return new Date(new Date(`${day}T00:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10);
}

const LANG_SHORT: Record<string, string> = { my: "Myanmar", zh: "Chinese", "zh-tw": "Chinese (Traditional)" };
function langName(code: string): string {
  return LANG_SHORT[code] ?? LANGUAGES[code]?.split(" (")[0] ?? code;
}

/** "my+th" -> "Thai ↔ Myanmar"; Thai first because nearly every group has it. */
export function pairLabel(pair: string): string {
  const codes = pair.split("+").filter(Boolean);
  codes.sort((a, b) => (a === "th" ? -1 : b === "th" ? 1 : 0));
  if (codes.length <= 1) return langName(codes[0] ?? "?");
  return `${langName(codes[0])} ↔ ${codes.slice(1).map(langName).join(", ")}`;
}

export function langsLabel(langs: string | null): string {
  return langs ? pairLabel(langs.split(",").sort().join("+")) : "–";
}

export function typeLabel(type: string | null): string {
  if (!type || !isGroupType(type)) return "Not set";
  const l = GROUP_TYPES[type].label;
  return l[0].toUpperCase() + l.slice(1);
}

export function groupCode(hash: string): string {
  return `G-${hash.slice(0, 4).toUpperCase()}`;
}

type Status = "Active" | "Quiet" | "Hit limit" | "Bot removed";

export interface GroupRow {
  code: string;
  /** "LINE" or "Telegram". */
  platform: string;
  type: string;
  languages: string;
  plan: string;
  joined: string | null; // day, or null if before tracking
  translations7d: number;
  lastActive: number | null;
  status: Status;
}

/** This month's LINE messages (Thailand time) against the Reply API allowance. Counted from 18 December 2026. */
export async function lineUsage(db: D1Database, today: string) {
  const month = today.slice(0, 7);
  const r =
    (await db
      .prepare(
        `SELECT COALESCE(SUM(CASE WHEN name = 'reply_messages' THEN n END), 0) AS replyMessages,
                COALESCE(SUM(CASE WHEN name = 'reply_calls' THEN n END), 0) AS replyCalls,
                COALESCE(SUM(CASE WHEN name = 'push_messages' THEN n END), 0) AS pushMessages
           FROM event_days WHERE day >= ?1 AND day <= ?2`,
      )
      .bind(`${month}-01`, today)
      .first<{ replyMessages: number; replyCalls: number; pushMessages: number }>()) ?? { replyMessages: 0, replyCalls: 0, pushMessages: 0 };
  return { month, replyCalls: r.replyCalls, pushMessages: r.pushMessages, ...quotaStatus(r.replyMessages, REPLY_ALLOWANCE, today) };
}

/** Everything the Overview page shows, for the chosen period. */
export async function overview(db: D1Database, today: string, days: number) {
  const period = lastDays(today, days);
  const from = period[0];
  const weekFrom = addDays(today, -6);
  const chart = lastDays(today, Math.max(days, 7));

  const one = async <T>(sql: string, ...args: unknown[]) => (await db.prepare(sql).bind(...args).first<T>()) ?? ({} as T);
  const all = async <T>(sql: string, ...args: unknown[]) => (await db.prepare(sql).bind(...args).all<T>()).results;

  const groups = await one<{ total: number; present: number; joinedWeek: number; presentTelegram: number }>(
    `SELECT COUNT(*) AS total,
            SUM(CASE WHEN left_day IS NULL THEN 1 ELSE 0 END) AS present,
            SUM(CASE WHEN joined_day >= ?1 THEN 1 ELSE 0 END) AS joinedWeek,
            SUM(CASE WHEN left_day IS NULL AND platform = 'telegram' THEN 1 ELSE 0 END) AS presentTelegram
       FROM chats WHERE kind != 'user'`, weekFrom);
  const todayByPlatform = await one<{ telegram: number }>(
    `SELECT COALESCE(SUM(d.translations), 0) AS telegram FROM chat_days d JOIN chats c ON c.hash = d.hash
      WHERE d.day = ?1 AND c.platform = 'telegram'`, today);
  const active7 = await one<{ n: number }>(
    `SELECT COUNT(DISTINCT d.hash) AS n FROM chat_days d JOIN chats c ON c.hash = d.hash
      WHERE c.kind != 'user' AND c.left_day IS NULL AND d.day >= ?1 AND d.translations > 0`, weekFrom);
  const todayN = await one<{ n: number }>("SELECT COALESCE(SUM(translations), 0) AS n FROM chat_days WHERE day = ?1", today);
  const lastWeekN = await one<{ n: number }>("SELECT COALESCE(SUM(translations), 0) AS n FROM chat_days WHERE day = ?1", addDays(today, -7));
  const limitToday = await one<{ n: number }>("SELECT COUNT(*) AS n FROM chat_days WHERE day = ?1 AND limit_hit = 1", today);
  const speed = await one<{ ms: number; n: number }>(
    `SELECT COALESCE(SUM(CASE WHEN name = 'ms_total' THEN n END), 0) AS ms,
            COALESCE(SUM(CASE WHEN name = 'translation' THEN n END), 0) AS n
       FROM event_days WHERE day >= ?1`, from);

  const perDayRows = await all<{ day: string; n: number }>(
    "SELECT day, SUM(translations) AS n FROM chat_days WHERE day >= ?1 GROUP BY day", chart[0]);
  const perDayMap = new Map(perDayRows.map((r) => [r.day, r.n]));
  const joinRows = await all<{ day: string; n: number }>(
    "SELECT joined_day AS day, COUNT(*) AS n FROM chats WHERE kind != 'user' AND joined_day >= ?1 GROUP BY joined_day", chart[0]);
  const joinMap = new Map(joinRows.map((r) => [r.day, r.n]));

  const pairRows = await all<{ pair: string; n: number }>(
    "SELECT pair, SUM(n) AS n FROM pair_days WHERE day >= ?1 GROUP BY pair ORDER BY n DESC", from);
  const pairTotal = pairRows.reduce((s, r) => s + r.n, 0);
  const topPairs = pairRows.slice(0, 6).map((r) => ({ name: pairLabel(r.pair), n: r.n }));
  const otherPairs = pairRows.slice(6).reduce((s, r) => s + r.n, 0);
  if (otherPairs) topPairs.push({ name: "Other pairs", n: otherPairs });
  const languages = topPairs.map((p) => ({ ...p, pct: pairTotal ? Math.round((p.n / pairTotal) * 100) : 0 }));

  const typeRows = await all<{ type: string | null; n: number }>(
    "SELECT type, COUNT(*) AS n FROM chats WHERE kind != 'user' AND left_day IS NULL GROUP BY type ORDER BY n DESC");
  const types = typeRows.map((r) => ({ name: typeLabel(r.type), n: r.n }));

  // Join weeks (Monday to Sunday), newest last. A group counts as still active if it
  // translated on day 7 after joining or later.
  const monday = addDays(today, -((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7));
  const weeks = [];
  for (let w = 4; w >= 0; w--) {
    const start = addDays(monday, -7 * w);
    const end = addDays(start, 6);
    const r = await one<{ joined: number; active: number }>(
      `SELECT COUNT(*) AS joined,
              SUM(CASE WHEN EXISTS (SELECT 1 FROM chat_days d WHERE d.hash = c.hash AND d.translations > 0
                                     AND d.day >= date(c.joined_day, '+7 days')) THEN 1 ELSE 0 END) AS active
         FROM chats c WHERE c.kind != 'user' AND c.joined_day BETWEEN ?1 AND ?2`, start, end);
    const tooEarly = addDays(end, 7) > today;
    weeks.push({ start, end, joined: r.joined ?? 0, active: tooEarly ? null : (r.active ?? 0), tooEarly });
  }
  const done = weeks.filter((w) => !w.tooEarly && w.joined > 0).slice(-4);
  const retention = done.length
    ? Math.round((done.reduce((s, w) => s + (w.active ?? 0) / w.joined, 0) / done.length) * 100)
    : null;

  return {
    today,
    days,
    groups: { total: groups.total ?? 0, present: groups.present ?? 0, joinedThisWeek: groups.joinedWeek ?? 0 },
    /** Groups with Foxi now and translations today, by app. */
    platforms: {
      line: { groups: (groups.present ?? 0) - (groups.presentTelegram ?? 0), translationsToday: (todayN.n ?? 0) - (todayByPlatform.telegram ?? 0) },
      telegram: { groups: groups.presentTelegram ?? 0, translationsToday: todayByPlatform.telegram ?? 0 },
    },
    active7: active7.n ?? 0,
    translationsToday: todayN.n ?? 0,
    translationsSameDayLastWeek: lastWeekN.n ?? 0,
    limitHitToday: limitToday.n ?? 0,
    averageSeconds: speed.n ? Math.round(speed.ms / speed.n / 100) / 10 : null,
    retention,
    perDay: chart.map((day) => ({ day, n: perDayMap.get(day) ?? 0 })),
    joinsPerDay: chart.map((day) => ({ day, n: joinMap.get(day) ?? 0 })),
    languages,
    types,
    weeks,
    lineMessages: await lineUsage(db, today),
  };
}

/** The groups table, most recent activity first. */
export async function groupList(db: D1Database, today: string, limit: number): Promise<{ total: number; rows: GroupRow[] }> {
  const weekFrom = addDays(today, -6);
  const total = (await db.prepare("SELECT COUNT(*) AS n FROM chats WHERE kind != 'user'").first<{ n: number }>())?.n ?? 0;
  const res = await db
    .prepare(
      `SELECT c.hash, c.platform, c.type, c.langs, c.plan, c.joined_day, c.left_day, c.last_active,
              COALESCE((SELECT SUM(translations) FROM chat_days d WHERE d.hash = c.hash AND d.day >= ?1), 0) AS t7,
              COALESCE((SELECT limit_hit FROM chat_days d WHERE d.hash = c.hash AND d.day = ?2), 0) AS hit
         FROM chats c WHERE c.kind != 'user'
        ORDER BY c.left_day IS NOT NULL, COALESCE(c.last_active, 0) DESC
        LIMIT ?3`,
    )
    .bind(weekFrom, today, limit)
    .all<{ hash: string; platform: string; type: string | null; langs: string | null; plan: string; joined_day: string | null; left_day: string | null; last_active: number | null; t7: number; hit: number }>();
  const rows = res.results.map((r): GroupRow => {
    const quiet = !r.last_active || Date.now() - r.last_active > 2 * 86400000;
    const status: Status = r.left_day ? "Bot removed" : r.hit ? "Hit limit" : quiet ? "Quiet" : "Active";
    return {
      code: groupCode(r.hash),
      platform: r.platform === "telegram" ? "Telegram" : "LINE",
      type: typeLabel(r.type),
      languages: langsLabel(r.langs),
      plan: r.plan === "pro" ? "Pro" : "Free",
      joined: r.joined_day,
      translations7d: r.t7,
      lastActive: r.last_active,
      status,
    };
  });
  return { total, rows };
}

export function toCsv(rows: GroupRow[]): string {
  const head = ["group", "app", "business_type", "languages", "plan", "joined", "translations_7d", "last_active", "status"];
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = rows.map((r) =>
    [r.code, r.platform, r.type, r.languages, r.plan, r.joined ?? "before tracking", r.translations7d, r.lastActive ? new Date(r.lastActive).toISOString() : "", r.status].map(esc).join(","),
  );
  return [head.join(","), ...lines].join("\n") + "\n";
}

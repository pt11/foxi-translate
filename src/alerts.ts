/**
 * Problem alerts, sent to the owner on LINE by Foxi itself.
 * The owner links their LINE once: the admin dashboard shows a 6-digit code, the owner sends
 * "/alerts <code>" to Foxi in a one-to-one chat. Alerts carry error codes only, never message text.
 * Each kind of problem alerts at most once every 6 hours; the next alert says how many were skipped.
 */
export type AlertKind = "backup_model" | "translation_failed" | "reply_failed" | "crash" | "rich_menu" | "stats" | "cleanup" | "quota" | "telegram_setup" | "telegram_reply_failed" | "test";

const COOLDOWN_SECONDS = 6 * 60 * 60;
const CODE_SECONDS = 10 * 60;
const OWNER_KEY = "alerts:owner";

const TITLES: Record<AlertKind, [string, string]> = {
  backup_model: ["Main AI model failing", "Translations still go out through the backup model, but they're rougher and ignore tone and group type."],
  translation_failed: ["Translations failing", "Both AI models failed, so a group got no translation."],
  reply_failed: ["LINE refused a reply", "401 means the access token is invalid. 429 means the monthly message quota or rate limit was hit. 400 can mean a reply took over a minute."],
  crash: ["Foxi crashed on an event", "One LINE event wasn't handled."],
  rich_menu: ["Rich menu setup failed", "The menu under the chat may be missing or out of date."],
  stats: ["Usage counting failed", "Translations still work; the dashboard numbers may be short."],
  cleanup: ["Nightly clean-up failed", "Old usage counts weren't deleted tonight. It will try again tomorrow."],
  quota: ["LINE reply allowance nearly used", "Foxi has used 80% or more of this month's 25,000 free LINE replies. Past the allowance, LINE stops Foxi's replies until next month unless the account is on the ฿5,000-a-month Unlimited plan, bought through a LINE agency."],
  telegram_setup: ["Telegram setup failed", "Foxi couldn't point Telegram at its webhook or set its command list, so the Telegram bot may not answer. 401 means TELEGRAM_BOT_TOKEN is wrong. It tries again on the next LINE message or tomorrow."],
  telegram_reply_failed: ["Telegram refused a message", "429 means Telegram's speed limit was hit. 400 can mean a message was badly formatted. 401 means TELEGRAM_BOT_TOKEN is wrong."],
  test: ["Test alert", "Alerts are working. This is what a problem alert looks like."],
};

export interface AlertSender {
  notify(kind: AlertKind, detail?: string): Promise<void>;
}

export const noAlerts: AlertSender = { async notify() {} };

type Push = (to: string, text: string) => Promise<boolean>;

export class LineAlerts implements AlertSender {
  constructor(
    private kv: KVNamespace,
    private push: Push,
    private now: () => Date = () => new Date(),
  ) {}

  async notify(kind: AlertKind, detail?: string): Promise<void> {
    try {
      const owner = await this.kv.get(OWNER_KEY);
      if (!owner) return;
      const cooldown = `alert:cooldown:${kind}`;
      const skippedKey = `alert:skipped:${kind}`;
      if (kind !== "test" && (await this.kv.get(cooldown))) {
        const skipped = Number(await this.kv.get(skippedKey)) || 0;
        await this.kv.put(skippedKey, String(skipped + 1), { expirationTtl: 7 * 24 * 60 * 60 });
        return;
      }
      if (kind !== "test") await this.kv.put(cooldown, "1", { expirationTtl: COOLDOWN_SECONDS });
      const skipped = Number(await this.kv.get(skippedKey)) || 0;
      if (skipped) await this.kv.delete(skippedKey);
      const ok = await this.push(owner, alertText(kind, detail, skipped, this.now()));
      if (!ok) console.error(`Alert ${kind} could not be sent`);
    } catch (err) {
      console.error(`Alert ${kind} failed: ${err instanceof Error ? err.message : "unknown error"}`);
    }
  }
}

export function alertText(kind: AlertKind, detail: string | undefined, skipped: number, now: Date): string {
  const [title, explain] = TITLES[kind];
  const time = now.toLocaleString("en-GB", { timeZone: "Asia/Bangkok", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const lines = [`⚠️ Foxi alert: ${title}`, explain];
  if (detail) lines.push(`Error: ${detail.replace(/\s+/g, " ").slice(0, 200)}`);
  if (skipped) lines.push(`Also happened ${skipped} more time${skipped === 1 ? "" : "s"} since the last alert.`);
  lines.push(`${time} (Bangkok) · details in Cloudflare logs`);
  return lines.join("\n");
}

/** A 6-digit code for linking the owner's LINE, valid for 10 minutes. */
export async function createLinkCode(kv: KVNamespace): Promise<string> {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000;
  const code = String(n).padStart(6, "0");
  await kv.put(`alerts:code:${code}`, "1", { expirationTtl: CODE_SECONDS });
  return code;
}

/** Links the sender as the alert owner if the code is valid. Each code works once. */
export async function claimLinkCode(kv: KVNamespace, code: string, userId: string): Promise<boolean> {
  if (!/^\d{6}$/.test(code)) return false;
  const key = `alerts:code:${code}`;
  if (!(await kv.get(key))) return false;
  await kv.delete(key);
  await kv.put(OWNER_KEY, userId);
  return true;
}

export async function alertOwner(kv: KVNamespace): Promise<string | null> {
  return kv.get(OWNER_KEY);
}

export async function unlinkOwner(kv: KVNamespace): Promise<void> {
  await kv.delete(OWNER_KEY);
}

/** What the bot needs for the /alerts command. */
export interface AlertOwner {
  claim(code: string, userId: string): Promise<boolean>;
  isOwner(userId: string): Promise<boolean>;
  unlink(): Promise<void>;
  test(): Promise<void>;
}

export function kvAlertOwner(kv: KVNamespace, alerts: AlertSender): AlertOwner {
  return {
    claim: (code, userId) => claimLinkCode(kv, code, userId),
    isOwner: async (userId) => (await alertOwner(kv)) === userId,
    unlink: () => unlinkOwner(kv),
    test: () => alerts.notify("test"),
  };
}

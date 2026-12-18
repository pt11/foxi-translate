export interface Env {
  /** KV namespace holding per-chat settings and daily usage counters. Never message text. */
  FOXI_KV: KVNamespace;
  /** Static website files in public/. */
  ASSETS: Fetcher;
  /** Usage counts for the admin dashboard (D1). */
  STATS?: D1Database;
  /** Cloudflare Access team domain, e.g. "foxi.cloudflareaccess.com". The admin site stays locked until set. */
  ACCESS_TEAM_DOMAIN?: string;
  /** Cloudflare Access application audience (AUD) tag for admin.foxitranslate.com. */
  ACCESS_AUD?: string;
  /** Optional email for Business enquiries on the website (wrangler var). */
  CONTACT_EMAIL?: string;
  /** Workers AI binding used for translation. */
  AI: Ai;
  /** LINE Messaging API channel secret (secret). */
  LINE_CHANNEL_SECRET: string;
  /** LINE Messaging API long-lived channel access token (secret). */
  LINE_CHANNEL_ACCESS_TOKEN: string;
  /** Workers AI model used for translation and language detection (wrangler var). */
  FOXI_MODEL?: string;
  /** "1" shows the coming-soon page in place of every page except Privacy and Terms (see wrangler.jsonc). */
  COMING_SOON?: string;
  /** LIFF ID of the Group settings page (public; wrangler var). Empty: Group settings is off. */
  LIFF_ID?: string;
  /** Channel ID of the LINE Login channel that holds the LIFF app (public; wrangler var). */
  LIFF_CHANNEL_ID?: string;
  /** Telegram bot token from @BotFather (secret). Unset: the Telegram webhook is off. */
  TELEGRAM_BOT_TOKEN?: string;
  /** Foxi's Telegram bot username without "@", e.g. "FoxiTranslateBot" (public; wrangler var). */
  TELEGRAM_BOT_USERNAME?: string;
  /** "1" turns on /dev routes. Only ever set in .dev.vars for local testing. */
  DEV_ROUTES?: string;
}

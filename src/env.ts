export interface Env {
  /** KV namespace holding per-chat settings and daily usage counters. Never message text. */
  FOXI_KV: KVNamespace;
  /** LINE Messaging API channel secret (secret). */
  LINE_CHANNEL_SECRET: string;
  /** LINE Messaging API long-lived channel access token (secret). */
  LINE_CHANNEL_ACCESS_TOKEN: string;
  /** Claude API key (secret). */
  ANTHROPIC_API_KEY: string;
  /** Optional override of the Claude model id (wrangler var). */
  FOXI_MODEL?: string;
}

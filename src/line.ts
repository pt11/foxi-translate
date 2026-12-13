/** Minimal LINE Messaging API types and calls used by Foxi. */

export interface LineSource {
  type: "user" | "group" | "room";
  userId?: string;
  groupId?: string;
  roomId?: string;
}

export interface LineTextMessage {
  type: "text";
  id: string;
  text: string;
  quoteToken?: string;
}

export interface LineEvent {
  type: string;
  replyToken?: string;
  source?: LineSource;
  message?: { type: string; id?: string; text?: string; quoteToken?: string };
  /** Present on postback events, e.g. rich menu taps. */
  postback?: { data: string };
  /** Present on memberJoined events: who joined the group. */
  joined?: { members: { type: string; userId?: string }[] };
  /** Present on webhook redeliveries. */
  deliveryContext?: { isRedelivery: boolean };
}

export interface LineWebhookBody {
  destination?: string;
  events: LineEvent[];
}

export interface OutgoingText {
  text: string;
  quoteToken?: string;
  flex?: undefined;
  fallback?: undefined;
}

/** A Flex message (a card). `contents` is a Flex bubble; `fallback` is sent instead if LINE rejects the card. */
export interface OutgoingCard {
  flex: { altText: string; contents: { type: "bubble"; [key: string]: unknown } };
  fallback: string;
  text?: undefined;
  quoteToken?: undefined;
}

export type OutgoingMessage = OutgoingText | OutgoingCard;

/** The same messages with every card replaced by its plain-text fallback. */
export function withoutCards(messages: OutgoingMessage[]): OutgoingText[] {
  return messages.map((m) => (m.flex ? { text: m.fallback } : m));
}

/** The id Foxi keys settings by: the group, room, or 1:1 user. */
export function chatIdOf(source: LineSource | undefined): string | null {
  if (!source) return null;
  return source.groupId ?? source.roomId ?? source.userId ?? null;
}

function toBase64(bytes: ArrayBuffer): string {
  let s = "";
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s);
}

/** Checks the x-line-signature header: base64(HMAC-SHA256(channelSecret, rawBody)). */
export async function verifySignature(
  channelSecret: string,
  rawBody: string,
  signature: string | null,
): Promise<boolean> {
  if (!signature || !channelSecret) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(channelSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(rawBody));
  const expected = toBase64(mac);
  if (expected.length !== signature.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  return diff === 0;
}

/** LINE caps a text message at 5000 characters. */
const MAX_TEXT = 5000;

function lineMessages(messages: OutgoingMessage[]) {
  return messages.slice(0, 5).map((m) =>
      m.flex
        ? { type: "flex", altText: m.flex.altText, contents: m.flex.contents }
        : {
            type: "text",
            text: m.text.length > MAX_TEXT ? m.text.slice(0, MAX_TEXT - 1) + "…" : m.text,
            ...(m.quoteToken ? { quoteToken: m.quoteToken } : {}),
          },
  );
}

/** Sends messages to a chat without a reply token. Counts against Foxi's monthly LINE message quota. */
export async function pushMessages(accessToken: string, to: string, messages: OutgoingMessage[]): Promise<number> {
  const res = await fetch("https://api.line.me/v2/bot/message/push", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify({ to, messages: lineMessages(messages) }),
  });
  if (!res.ok) console.error(`LINE push failed: ${res.status}`);
  return res.status;
}

export async function replyText(
  accessToken: string,
  replyToken: string,
  messages: OutgoingMessage[],
): Promise<number> {
  const body = { replyToken, messages: lineMessages(messages) };
  const res = await fetch("https://api.line.me/v2/bot/message/reply", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    // Log status only: the response can echo message content.
    console.error(`LINE reply failed: ${res.status}`);
  }
  return res.status;
}

/** Sends one text message to a user (used only for the owner's problem alerts). */
/** The person's LINE app language (e.g. "ja", "zh-Hant"), or null if LINE won't say. */
export async function profileLanguage(accessToken: string, userId: string): Promise<string | null> {
  const res = await fetch(`https://api.line.me/v2/bot/profile/${encodeURIComponent(userId)}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) return null;
  const profile = (await res.json()) as { language?: unknown };
  return typeof profile.language === "string" ? profile.language : null;
}

export async function pushText(accessToken: string, to: string, text: string): Promise<boolean> {
  const res = await fetch("https://api.line.me/v2/bot/message/push", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${accessToken}` },
    body: JSON.stringify({ to, messages: [{ type: "text", text: text.slice(0, MAX_TEXT) }] }),
  });
  if (!res.ok) console.error(`LINE push failed: ${res.status}`);
  return res.ok;
}

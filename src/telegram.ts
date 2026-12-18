/**
 * Minimal Telegram Bot API types and calls used by Foxi, and how Foxi's messages look on Telegram:
 * Telegram HTML with URL buttons under the message (LINE draws the same cards as Flex bubbles).
 * Never logs the bot token (it is part of every API URL), message text, names or ids.
 */
import { CARD_TEXT, type CardText } from "./cardText";
import { cardLanguages, siteUrl } from "./cards";
import type { CoreMessage } from "./core";
import { GROUP_TYPES } from "./groupType";
import { tag } from "./languages";
import { PLAN_LIMITS } from "./plans";

export interface TgUser {
  id: number;
  is_bot: boolean;
  first_name?: string;
  username?: string;
  /** The person's Telegram app language, e.g. "th", "en", "zh-hans". */
  language_code?: string;
}

export interface TgChat {
  id: number;
  type: "private" | "group" | "supergroup" | "channel";
}

export interface TgMessage {
  message_id: number;
  chat: TgChat;
  from?: TgUser;
  /** Set when an anonymous admin or a linked channel sent the message. */
  sender_chat?: TgChat;
  text?: string;
  new_chat_members?: TgUser[];
  /** The group became a supergroup with this new id. */
  migrate_to_chat_id?: number;
}

export interface TgMemberStatus {
  status: "creator" | "administrator" | "member" | "restricted" | "left" | "kicked";
  user: TgUser;
  /** For "restricted": whether they are still in the chat. */
  is_member?: boolean;
}

/** Foxi's own membership changed: added to a group, removed, or blocked one-to-one. */
export interface TgChatMemberUpdated {
  chat: TgChat;
  from: TgUser;
  old_chat_member: TgMemberStatus;
  new_chat_member: TgMemberStatus;
}

export interface TgUpdate {
  update_id: number;
  message?: TgMessage;
  my_chat_member?: TgChatMemberUpdated;
}

export interface TgButton {
  text: string;
  url: string;
}

/** A message ready to send: Telegram HTML, URL buttons in rows, and the message it answers. */
export interface TgOutgoing {
  html: string;
  buttons?: TgButton[][];
  replyTo?: number;
}

/** Whether a member status means "in the chat". */
export function isIn(m: TgMemberStatus): boolean {
  return m.status === "creator" || m.status === "administrator" || m.status === "member" || (m.status === "restricted" && m.is_member === true);
}

/** Foxi's storage id for a Telegram chat or person: "tg:" keeps it apart from LINE ids. */
export const tgId = (id: number) => `tg:${id}`;

/**
 * A command's text with Foxi's own "@username" removed ("/lang@FoxiTranslateBot th" -> "/lang th").
 * Null when the command is addressed to another bot, so Foxi neither answers nor translates it.
 */
export function stripBotName(text: string, botUsername: string): string | null {
  const trimmed = text.trim();
  const m = /^([/／]\w+)@(\w+)/u.exec(trimmed);
  if (!m) return text;
  if (m[2].toLowerCase() !== botUsername.toLowerCase()) return null;
  return m[1] + trimmed.slice(m[0].length);
}

/* ---------- Webhook secret ---------- */

async function hmacHex(key: string, data: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(data)));
  return [...sig].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** The secret Telegram sends back in X-Telegram-Bot-Api-Secret-Token. Made from the bot token, so there's no second secret to keep. */
export function webhookSecret(botToken: string): Promise<string> {
  return hmacHex(botToken, "foxi-telegram-webhook");
}

/** Checks the webhook's secret header, in constant time. */
export async function verifyWebhook(botToken: string, header: string | null | undefined): Promise<boolean> {
  if (!botToken || !header) return false;
  const expected = await webhookSecret(botToken);
  if (expected.length !== header.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ header.charCodeAt(i);
  return diff === 0;
}

/* ---------- API calls ---------- */

export interface TgResult {
  ok: boolean;
  status: number;
  /** Telegram's error code for a failed call (403: Foxi was removed or blocked). */
  error?: number;
}

/** Calls a Bot API method. Logs the method and status only: the URL holds the token. */
export async function tgCall(botToken: string, method: string, body: unknown): Promise<TgResult> {
  const res = await fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error_code?: number };
  const ok = res.ok && json.ok === true;
  if (!ok) console.error(`Telegram ${method} failed: ${res.status}`);
  return { ok, status: res.status, error: ok ? undefined : (json.error_code ?? res.status) };
}

/** Telegram caps a message at 4096 characters. */
const MAX_TEXT = 4096;

/** The sendMessage body for one message to a chat. */
export function sendBody(chatId: number, m: TgOutgoing): Record<string, unknown> {
  return {
    chat_id: chatId,
    text: m.html.length > MAX_TEXT ? m.html.slice(0, MAX_TEXT - 1) + "…" : m.html,
    parse_mode: "HTML",
    link_preview_options: { is_disabled: true },
    ...(m.replyTo ? { reply_parameters: { message_id: m.replyTo, allow_sending_without_reply: true } } : {}),
    ...(m.buttons?.length ? { reply_markup: { inline_keyboard: m.buttons } } : {}),
  };
}

/** Commands shown in Telegram's Menu button (setMyCommands). */
export const TG_COMMANDS = [
  { command: "lang", description: "Show or set the group's languages, e.g. /lang th my" },
  { command: "type", description: "What kind of group this is, e.g. /type factory" },
  { command: "tone", description: "Translation tone: auto, formal, clear or casual" },
  { command: "off", description: "Pause Foxi in this group" },
  { command: "on", description: "Turn Foxi back on" },
  { command: "help", description: "How Foxi works and all commands" },
  { command: "feedback", description: "Send a note to the Foxi team" },
];

/* ---------- How Foxi's messages look on Telegram ---------- */

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch] as string);
}

const words = (lang: string): CardText => CARD_TEXT[lang] ?? CARD_TEXT.en;
const fill = (s: string, n: number) => s.replaceAll("{n}", String(n));
const b = (s: string) => `<b>${escapeHtml(s)}</b>`;
const i = (s: string) => `<i>${escapeHtml(s)}</i>`;

/** The same sentence in each language, the first one bold. */
function stacked(langs: string[], key: keyof CardText, n = 0): string {
  return langs.map((l, k) => (k === 0 ? b(fill(words(l)[key], n)) : escapeHtml(fill(words(l)[key], n)))).join("\n");
}

/** Group settings first when there's a link to it, then the website page. */
function buttons(lang: string, settings: string | undefined, key: keyof CardText, url: string): TgButton[][] {
  const page = [{ text: words(lang)[key], url }];
  return settings ? [[{ text: words(lang).groupSettings, url: settings }], page] : [page];
}

/** Renders one core message for Telegram. `replyTo` puts quoted messages (translations) under the original. */
export function toTelegram(m: CoreMessage, replyTo?: number): TgOutgoing {
  if (m.card === undefined) return { html: escapeHtml(m.text), ...(m.quote && replyTo ? { replyTo } : {}) };

  if (m.card === "welcome") {
    const langs = ["en", "th", "my"];
    const en = words("en");
    return {
      html: [
        b(en.welcomeTitle),
        stacked(langs, "welcomeIntro"),
        `${escapeHtml(en.welcomeNow)} ${b(m.langs.map(tag).join(" · "))}`,
        [`1. ${escapeHtml(en.stepLang)}: /lang th my`, `2. ${escapeHtml(en.stepType)}: /type factory`, `3. ${escapeHtml(en.stepChat)}`].join("\n"),
      ].join("\n\n"),
      buttons: buttons("en", m.settings, "howItWorks", siteUrl("en", "how-it-works")),
    };
  }

  const langs = cardLanguages(m.langs);
  const first = words(langs[0]);

  if (m.card === "limit") {
    return {
      html: [`${i(first.limitLabel)}\n${b(fill(first.limitTitle, m.limit))}`, stacked(langs, "limitBody", m.limit), i(first.limitPro)].join("\n\n"),
      buttons: [[{ text: first.seePro, url: siteUrl(langs[0], "pricing") }]],
    };
  }

  if (m.card === "help") {
    const cmd = (c: string, what: string) => `${c}  ${escapeHtml(what)}`;
    return {
      html: [
        b(first.helpTitle),
        stacked(langs, "helpIntro"),
        [
          cmd("/lang th my", first.helpLang),
          cmd("/type factory", first.helpType),
          cmd("/tone formal", first.helpTone),
          cmd("/off · /on", first.helpOnOff),
          cmd("/feedback …", first.helpFeedback),
        ].join("\n"),
        i(`${first.helpCodes}: th en zh my lo km ja ko vi id ms tl hi …`),
      ].join("\n\n"),
      buttons: buttons(langs[0], m.settings, "howItWorks", siteUrl(langs[0], "how-it-works")),
    };
  }

  // Settings saved
  const s = m.saved;
  const daily = PLAN_LIMITS[s.plan].dailyTranslations;
  const plan = s.plan === "pro" || daily === null ? first.savedPro : fill(first.savedFree, daily);
  const rows = [`${escapeHtml(first.savedLanguages)}: ${b(s.langs.map(tag).join(" · "))}`];
  if (s.type) rows.push(`${escapeHtml(first.savedType)}: ${b(GROUP_TYPES[s.type].label)}`);
  rows.push(`${escapeHtml(first.savedTone)}: ${b(s.tone)}`, `${escapeHtml(first.savedPlan)}: ${b(plan)}`);
  const notes = [...(s.changedBy ? [first.savedBy.replace("{name}", s.changedBy.slice(0, 40))] : []), first.savedNote].map(i).join("\n");
  return {
    html: [b(first.savedTitle), rows.join("\n"), notes].join("\n\n"),
    buttons: m.settings ? [[{ text: first.changeSettings, url: m.settings }]] : undefined,
  };
}

/**
 * The LINE adapter: turns LINE webhook events into core events (src/core.ts) and renders the core's
 * replies as LINE messages (Flex cards, quoted replies). All of Foxi's behaviour lives in the core.
 */
import type { SettingsChange } from "./commands";
import { helpCard, limitCard, lineLanguage, settingsSavedCard, welcomeCard } from "./cards";
import { applySettingsFromOutside, handleIncoming, type Chat, type CoreDeps, type CoreMessage, type Incoming } from "./core";
import { chatIdOf, type LineEvent, type OutgoingMessage } from "./line";
import type { Memberships } from "./memberships";
import type { AlertOwner, AlertSender } from "./alerts";
import type { FeedbackSender } from "./feedback";
import type { ChatKind, Stats } from "./stats";
import type { Store } from "./store";
import type { Translator } from "./translate";

export interface BotDeps {
  store: Store;
  translator: Translator;
  reply(replyToken: string, messages: OutgoingMessage[]): Promise<void>;
  /** The person's LINE app language ("ja", "zh-Hant"…), for cards in a one-to-one chat. */
  profileLanguage?: (userId: string) => Promise<string | null>;
  /** The Group settings (LIFF) link for a group, or null when LIFF isn't set up. */
  settingsUrl?: (chatId: string) => Promise<string | null>;
  /** The LIFF app's ID: the help card's How it works opens its Commands page. */
  liffId?: string;
  /** Shows a person the rich menu in their LINE language. */
  linkMenu?: (userId: string) => Promise<void>;
  /** Sends messages without a reply token (Group settings applied from the menu). Uses LINE's message quota. */
  push?: (to: string, messages: OutgoingMessage[]) => Promise<void>;
  /** Remembers which groups a person writes in (Group settings from the menu lists them). */
  memberships?: Memberships;
  now?: () => Date;
  /** Usage counts for the admin dashboard. */
  stats?: Stats;
  /** Problem alerts to the owner on LINE. */
  alerts?: AlertSender;
  /** The /alerts command (linking the owner's LINE). */
  alertOwner?: AlertOwner;
  /** Delivers /feedback notes to the owner. */
  feedback?: FeedbackSender;
}

/** Renders one core message for LINE. `quoteToken` quotes the message being answered. */
export function toLine(m: CoreMessage, liffId?: string, quoteToken?: string): OutgoingMessage {
  if (m.card === "welcome") return welcomeCard(m.langs, m.settings);
  if (m.card === "help") return helpCard(m.langs, m.settings, liffId);
  if (m.card === "limit") return limitCard(m.langs, m.limit);
  if (m.card === "settingsSaved") return settingsSavedCard(m.langs, m.saved, m.settings);
  return m.quote ? { text: m.text, quoteToken } : { text: m.text };
}

function coreDeps(deps: BotDeps): CoreDeps {
  const profileLanguage = deps.profileLanguage;
  const push = deps.push;
  return {
    store: deps.store,
    translator: deps.translator,
    settingsUrl: deps.settingsUrl,
    userLanguage: profileLanguage ? async (userId) => lineLanguage(await profileLanguage(userId)) : undefined,
    showMenu: deps.linkMenu,
    push: push ? (to, messages) => push(to, messages.map((m) => toLine(m, deps.liffId))) : undefined,
    memberships: deps.memberships,
    now: deps.now,
    stats: deps.stats,
    alerts: deps.alerts,
    alertOwner: deps.alertOwner,
    feedback: deps.feedback,
  };
}

/** The core event for a LINE event, or null for events Foxi ignores. */
function incomingOf(event: LineEvent): Incoming | null {
  switch (event.type) {
    case "leave":
    case "unfollow":
      return { type: "left" };
    case "memberJoined":
      return { type: "membersJoined", userIds: (event.joined?.members ?? []).flatMap((m) => (m.userId ? [m.userId] : [])) };
    case "follow":
      return { type: "followed" };
    case "join":
      return { type: "added" };
    case "postback":
      return { type: "menu", tile: new URLSearchParams(event.postback?.data ?? "").get("menu") };
    case "message":
      return event.message?.type === "text" && event.message.text ? { type: "text", text: event.message.text } : null;
    default:
      return null;
  }
}

/** Handles one LINE webhook event. Never stores or logs message text. */
export async function handleEvent(event: LineEvent, deps: BotDeps): Promise<void> {
  const chatId = chatIdOf(event.source);
  if (!chatId) return;
  const incoming = incomingOf(event);
  if (!incoming) return;
  const kind: ChatKind = event.source?.groupId ? "group" : event.source?.roomId ? "room" : "user";
  const chat: Chat = { id: chatId, kind, userId: event.source?.userId };
  const replyToken = event.replyToken;
  const quoteToken = event.message?.quoteToken;
  const reply = replyToken
    ? (messages: CoreMessage[]) => deps.reply(replyToken, messages.map((m) => toLine(m, deps.liffId, quoteToken)))
    : null;
  await handleIncoming(incoming, chat, reply, coreDeps(deps));
}

/**
 * Group settings applied from the rich menu (the page wasn't opened in the group, so it can't post as the person):
 * Foxi saves the change and posts the Settings saved card in the group, naming who changed it.
 */
export function applySettingsFromMenu(groupId: string, change: SettingsChange, by: string, deps: BotDeps): Promise<"ok" | { tooMany: number }> {
  return applySettingsFromOutside(groupId, change, by, coreDeps(deps));
}

/**
 * The Telegram adapter: turns Telegram updates into core events (src/core.ts) and sends the core's
 * replies as Telegram messages (HTML, URL buttons, replies under the original message).
 * Chats and people are stored as "tg:<id>", so they never mix with LINE ids.
 */
import { lineLanguage } from "./cards";
import { handleIncoming, type Chat, type CoreDeps, type CoreMessage, type Incoming } from "./core";
import { tgGreeting, tgOneToOne } from "./messages";
import type { ChatKind } from "./stats";
import type { Store } from "./store";
import { isIn, stripBotName, tgId, toTelegram, type TgChat, type TgMessage, type TgOutgoing, type TgUpdate } from "./telegram";

export interface TelegramDeps extends Omit<CoreDeps, "push" | "showMenu" | "userLanguage" | "texts"> {
  /** Foxi's bot username, without "@" (e.g. "FoxiTranslateBot"). */
  botUsername: string;
  /** Sends one message to a chat. */
  send(chatId: number, message: TgOutgoing): Promise<void>;
}

const kindOf = (chat: TgChat): ChatKind | null =>
  chat.type === "private" ? "user" : chat.type === "group" || chat.type === "supergroup" ? "group" : null;

function coreDeps(deps: TelegramDeps, language?: string): CoreDeps {
  const { botUsername, send: _send, ...shared } = deps;
  return {
    ...shared,
    // Cards in the one-to-one chat use the person's Telegram language.
    userLanguage: async () => lineLanguage(language),
    texts: { greeting: tgGreeting(botUsername), oneToOne: tgOneToOne(botUsername) },
  };
}

function replyIn(chatId: number, replyTo: number | undefined, deps: TelegramDeps) {
  return async (messages: CoreMessage[]) => {
    for (const m of messages) await deps.send(chatId, toTelegram(m, replyTo));
  };
}

/** Handles one Telegram update. Never stores or logs message text. */
export async function handleUpdate(update: TgUpdate, deps: TelegramDeps): Promise<void> {
  // Foxi's own membership: added to a group, removed from it, or blocked one-to-one.
  const member = update.my_chat_member;
  if (member) {
    const kind = kindOf(member.chat);
    if (!kind) return;
    const chat: Chat = { id: tgId(member.chat.id), kind, userId: tgId(member.from.id) };
    const wasIn = isIn(member.old_chat_member);
    const nowIn = isIn(member.new_chat_member);
    let incoming: Incoming | null = null;
    if (wasIn && !nowIn) incoming = { type: "left" };
    // One-to-one, the welcome comes with /start; in a group, Foxi says hello when it's added.
    else if (!wasIn && nowIn && kind === "group") incoming = { type: "added" };
    if (incoming) await handleIncoming(incoming, chat, replyIn(member.chat.id, undefined, deps), coreDeps(deps));
    return;
  }

  const msg: TgMessage | undefined = update.message;
  if (!msg) return;
  const kind = kindOf(msg.chat);
  if (!kind) return;

  // The group became a supergroup and has a new id: its settings move with it.
  if (msg.migrate_to_chat_id) {
    await moveSettings(deps.store, tgId(msg.chat.id), tgId(msg.migrate_to_chat_id));
    return;
  }

  // People joined a group Foxi is in (Foxi itself arrives as my_chat_member).
  if (msg.new_chat_members) {
    const userIds = msg.new_chat_members.filter((u) => !u.is_bot).map((u) => tgId(u.id));
    if (userIds.length) await handleIncoming({ type: "membersJoined", userIds }, { id: tgId(msg.chat.id), kind }, null, coreDeps(deps));
    return;
  }

  if (!msg.text) return;
  // Other bots are ignored (no bot-to-bot loops); anonymous admins and linked channels still count.
  if (msg.from?.is_bot && !msg.sender_chat) return;
  const text = stripBotName(msg.text, deps.botUsername);
  if (text === null) return; // a command for another bot

  const person = msg.from && !msg.from.is_bot ? msg.from : undefined;
  const chat: Chat = { id: tgId(msg.chat.id), kind, userId: person ? tgId(person.id) : undefined };
  const incoming: Incoming = kind === "user" && /^\/start\b/i.test(text.trim()) ? { type: "followed" } : { type: "text", text };
  await handleIncoming(incoming, chat, replyIn(msg.chat.id, msg.message_id, deps), coreDeps(deps, person?.language_code));
}

/** Copies a group's settings to its new supergroup id (Telegram gives the group a new id when it upgrades). */
export async function moveSettings(store: Store, from: string, to: string): Promise<void> {
  const [langs, type, tone, paused] = await Promise.all([store.getLanguages(from), store.getGroupType(from), store.getTone(from), store.isPaused(from)]);
  await store.setLanguages(to, langs);
  if (type) await store.setGroupType(to, type);
  if (tone) await store.setTone(to, tone);
  if (paused) await store.setPaused(to, true);
}

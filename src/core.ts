/**
 * Foxi's platform-free core: commands, translation, limits, group types, tone, stats and memberships.
 * Adapters (LINE today, Telegram next) turn their webhook events into `Incoming`, and render the
 * `CoreMessage`s the core replies with: text as plain messages, cards as Flex (LINE) or HTML plus buttons.
 * Never stores or logs message text.
 */
import { parseCommand, parseSettings, type Command, type SettingsChange } from "./commands";
import { GROUP_TYPES } from "./groupType";
import { cardLanguages, type SavedSettings } from "./cards";
import * as say from "./messages";
import { PLAN_LIMITS } from "./plans";
import type { Memberships } from "./memberships";
import { noAlerts, type AlertOwner, type AlertSender } from "./alerts";
import { langsLabel, typeLabel } from "./admin";
import { FEEDBACK_PER_DAY, type FeedbackSender } from "./feedback";
import { noStats, type ChatKind, type Stats } from "./stats";
import { bangkokDay, SETTINGS_GRACE_SECONDS, type Store } from "./store";
import { DEFAULT_TONE, type Tone } from "./tone";
import { hasTranslatableText } from "./text";
import type { Translator } from "./translate";

/** The chat an event happened in. `id` is the storage key (LINE ids as they are; Telegram ids will be "tg:…"). */
export interface Chat {
  id: string;
  kind: ChatKind;
  /** Who sent the event, when the platform says. */
  userId?: string;
}

/** A card the adapter renders: a Flex bubble on LINE, HTML with buttons on Telegram. */
export type CardMessage =
  | { card: "welcome"; langs: string[]; settings?: string }
  | { card: "help"; langs: string[]; settings?: string }
  | { card: "limit"; langs: string[]; limit: number }
  | { card: "settingsSaved"; langs: string[]; saved: SavedSettings; settings?: string };

/** A plain text message; `quote` puts it under the message being answered (translations). */
export interface TextMessage {
  text: string;
  quote?: boolean;
  card?: undefined;
}

export type CoreMessage = TextMessage | CardMessage;

/** What happened, in platform-free terms. */
export type Incoming =
  /** Foxi was removed from the chat, or blocked one-to-one. */
  | { type: "left" }
  /** People joined a group Foxi is in. */
  | { type: "membersJoined"; userIds: string[] }
  /** Someone added Foxi as a friend, or started the one-to-one chat. */
  | { type: "followed" }
  /** Foxi was added to a group. */
  | { type: "added" }
  /** A tap on the one-to-one menu ("help", "add", "pricing"…). */
  | { type: "menu"; tile: string | null }
  | { type: "text"; text: string };

/** Sends messages in answer to the current event. Null when the platform gives no way to answer. */
export type Reply = ((messages: CoreMessage[]) => Promise<void>) | null;

export interface CoreDeps {
  store: Store;
  translator: Translator;
  /** The Group settings link for a group, or null when it isn't set up. */
  settingsUrl?: (chatId: string) => Promise<string | null>;
  /** The card language for a person in a one-to-one chat (already one of Foxi's card languages), or null. */
  userLanguage?: (userId: string) => Promise<string | null>;
  /** Shows a person the one-to-one menu (LINE's rich menu). */
  showMenu?: (userId: string) => Promise<void>;
  /** Sends messages to a chat without an event to answer (Group settings applied from the menu). */
  push?: (chatId: string, messages: CoreMessage[]) => Promise<void>;
  /** Remembers which groups a person writes in (Group settings from the menu lists them). */
  memberships?: Memberships;
  now?: () => Date;
  /** Usage counts for the admin dashboard. */
  stats?: Stats;
  /** Problem alerts to the owner. */
  alerts?: AlertSender;
  /** The /alerts command (linking the owner's LINE). */
  alertOwner?: AlertOwner;
  /** Delivers /feedback notes to the owner. */
  feedback?: FeedbackSender;
  /** The platform's own wording where LINE's doesn't fit (how to add Foxi to a group). */
  texts?: { greeting?: string; oneToOne?: string };
}

/** Counting must never break the bot: failures are logged, alerted and ignored. */
async function track(p: Promise<void>, alerts: AlertSender = noAlerts): Promise<void> {
  try {
    await p;
  } catch (err) {
    const message = err instanceof Error ? err.message : "unknown error";
    console.error(`Stats failed: ${message}`);
    await alerts.notify("stats", message);
  }
}

/** Handles one event from any platform. */
export async function handleIncoming(input: Incoming, chat: Chat, reply: Reply, deps: CoreDeps): Promise<void> {
  const { store } = deps;
  const stats = deps.stats ?? noStats;
  const { id: chatId, kind } = chat;

  // Removed from a group, or blocked: there's nobody to answer.
  if (input.type === "left") {
    await store.expireSettings(chatId, SETTINGS_GRACE_SECONDS);
    await track(stats.left(chatId, kind), deps.alerts);
    return;
  }
  // Someone joined a group Foxi is in: remember them, so Group settings from the menu lists it. Foxi stays quiet.
  if (input.type === "membersJoined") {
    if (kind === "group" && deps.memberships) {
      const day = bangkokDay(deps.now?.() ?? new Date());
      for (const userId of input.userIds) await track(deps.memberships.remember(userId, chatId, day), deps.alerts);
    }
    return;
  }
  if (!reply) return;

  if (input.type === "followed") {
    await reply([{ text: deps.texts?.greeting ?? say.GREETING }]);
    await menuFor(chat.userId, deps);
    await store.expireSettings(chatId, null);
    await track(stats.joined(chatId, kind), deps.alerts);
    return;
  }

  if (input.type === "added") {
    await reply([{ card: "welcome", langs: await store.getLanguages(chatId), settings: await settingsLink(chatId, kind, deps) }]);
    await store.expireSettings(chatId, null);
    await track(stats.joined(chatId, kind), deps.alerts);
    return;
  }

  if (input.type === "menu") {
    await handleMenu(input.tile, reply, () => cardLangsFor(chat, deps));
    return;
  }

  const text = input.text;
  if (kind === "user") await menuFor(chat.userId, deps);
  if (kind === "group" && chat.userId && deps.memberships) {
    await track(deps.memberships.remember(chat.userId, chatId, bangkokDay(deps.now?.() ?? new Date())), deps.alerts);
  }

  const settings = parseSettings(text);
  if (settings && !("error" in settings)) {
    await applySettings(settings, chat, reply, deps);
    return;
  }
  const command: Command | null = settings ? settings.error : parseCommand(text);
  if (command) {
    await handleCommand(command, chat, reply, deps);
    return;
  }

  // Privacy: Foxi translates only in groups. Messages sent to it one-to-one never go to the AI.
  // The one-to-one chat is for the menu, help and sales, never translation. Nobody types replies there,
  // so every message gets this answer.
  if (kind === "user") {
    await reply([{ text: deps.texts?.oneToOne ?? say.ONE_TO_ONE }]);
    return;
  }

  // Emoji-only messages, links and numbers need no translation; skip them before any AI call.
  if (!hasTranslatableText(text)) return;
  if (await store.isPaused(chatId)) return;

  const day = bangkokDay(deps.now?.() ?? new Date());
  const plan = await store.getPlan(chatId);
  const { dailyTranslations } = PLAN_LIMITS[plan];
  if (dailyTranslations !== null && (await store.getUsage(chatId, day)) >= dailyTranslations) {
    if (await store.claimLimitNotice(chatId, day)) {
      await reply([{ card: "limit", langs: await cardLangsFor(chat, deps), limit: dailyTranslations }]);
      await track(stats.limitHit(chatId, kind), deps.alerts);
    }
    return;
  }

  const [langs, style] = await Promise.all([store.getLanguages(chatId), styleOf(store, chatId)]);
  const started = Date.now();
  const result = await deps.translator.translate(text, langs, style);
  if (!result || result.translations.length === 0) return; // nothing to translate: stay quiet

  await reply([{ text: say.formatTranslations(result.translations), quote: true }]);
  await store.incrementUsage(chatId, day);
  await track(
    stats.translated(chatId, kind, {
      source: result.source_language,
      targets: result.translations.map((t) => t.language),
      langs,
      plan,
      ms: Date.now() - started,
    }),
    deps.alerts,
  );
}

async function handleCommand(command: Command, chat: Chat, reply: (m: CoreMessage[]) => Promise<void>, deps: CoreDeps): Promise<void> {
  const { store } = deps;
  const stats = deps.stats ?? noStats;
  const { id: chatId, kind } = chat;
  if (command.kind === "feedback") {
    await handleFeedback(command.text, chat, reply, deps);
  } else if (command.kind === "alerts") {
    await handleAlertsCommand(command.arg, chat, reply, deps);
  } else if (command.kind === "help") {
    await reply([{ card: "help", langs: await cardLangsFor(chat, deps), settings: await settingsLink(chatId, kind, deps) }]);
  } else if (command.kind === "off") {
    await store.setPaused(chatId, true);
    await reply([{ text: say.PAUSED }]);
  } else if (command.kind === "on") {
    await store.setPaused(chatId, false);
    await reply([{ text: say.RESUMED }]);
  } else if (command.kind === "showTone") {
    await reply([{ text: say.currentTone((await styleOf(store, chatId)).tone) }]);
  } else if (command.kind === "showType") {
    await reply([{ text: say.currentType(await store.getGroupType(chatId)) }]);
  } else if (command.kind === "setType") {
    // A new type brings its own tone; /tone afterwards still overrides it.
    await store.setGroupType(chatId, command.type);
    await store.setTone(chatId, null);
    await reply([{ text: say.typeSet(command.type) }]);
    await track(stats.settings(chatId, kind, { type: command.type }), deps.alerts);
  } else if (command.kind === "unknownType") {
    await reply([{ text: say.UNKNOWN_TYPE }]);
  } else if (command.kind === "setTone") {
    await store.setTone(chatId, command.tone);
    await reply([{ text: say.toneSet(command.tone) }]);
  } else if (command.kind === "unknownTone") {
    await reply([{ text: say.UNKNOWN_TONE }]);
  } else if (command.kind === "showLanguages") {
    await reply([{ text: say.currentLanguages(await store.getLanguages(chatId)) }]);
  } else if (command.unknown.length > 0 || command.langs.length === 0) {
    await reply([{ text: say.unknownLanguages(command.unknown) }]);
  } else {
    const { maxLanguages } = PLAN_LIMITS[await store.getPlan(chatId)];
    if (command.langs.length > maxLanguages) {
      await reply([{ text: say.tooManyLanguages(maxLanguages) }]);
    } else {
      await store.setLanguages(chatId, command.langs);
      await reply([{ text: say.languagesSet(command.langs) }]);
      await track(stats.settings(chatId, kind, { langs: command.langs }), deps.alerts);
    }
  }
}

/** Saves a combined settings change: all of it applies, or (over the plan's languages) none of it. */
async function saveSettings(change: SettingsChange, chatId: string, store: Store): Promise<"ok" | { tooMany: number }> {
  const { maxLanguages } = PLAN_LIMITS[await store.getPlan(chatId)];
  if (change.langs && change.langs.length > maxLanguages) return { tooMany: maxLanguages };
  if (change.langs) await store.setLanguages(chatId, change.langs);
  // Same order as typing /type then /tone: a new type brings its own tone unless a tone is given too.
  if (change.type !== undefined) {
    await store.setGroupType(chatId, change.type);
    await store.setTone(chatId, null);
  }
  if (change.tone) await store.setTone(chatId, change.tone);
  return "ok";
}

/** The Settings saved card for a chat as it is now. */
async function savedCard(chatId: string, kind: ChatKind, deps: CoreDeps, changedBy?: string): Promise<CardMessage> {
  const { store } = deps;
  const [langs, type, style, plan] = await Promise.all([
    store.getLanguages(chatId),
    store.getGroupType(chatId),
    styleOf(store, chatId),
    store.getPlan(chatId),
  ]);
  const saved: SavedSettings = { langs, type, tone: style.tone, plan, ...(changedBy !== undefined ? { changedBy } : {}) };
  return { card: "settingsSaved", langs, saved, settings: await settingsLink(chatId, kind, deps) };
}

/** A combined command from Group settings, typed (or posted by the settings page) in the chat. */
async function applySettings(change: SettingsChange, chat: Chat, reply: (m: CoreMessage[]) => Promise<void>, deps: CoreDeps): Promise<void> {
  const saved = await saveSettings(change, chat.id, deps.store);
  if (saved !== "ok") {
    await reply([{ text: say.tooManyLanguages(saved.tooMany) }]);
    return;
  }
  await reply([await savedCard(chat.id, chat.kind, deps)]);
  if (change.langs || change.type !== undefined) {
    await track(deps.stats?.settings(chat.id, chat.kind, { langs: change.langs, type: change.type }) ?? Promise.resolve(), deps.alerts);
  }
}

/**
 * Group settings applied from outside the group (the page can't post as the person):
 * Foxi saves the change and posts the Settings saved card in the group, naming who changed it.
 */
export async function applySettingsFromOutside(groupId: string, change: SettingsChange, by: string, deps: CoreDeps): Promise<"ok" | { tooMany: number }> {
  const saved = await saveSettings(change, groupId, deps.store);
  if (saved !== "ok") return saved;
  await deps.push?.(groupId, [await savedCard(groupId, "group", deps, by)]);
  if (change.langs || change.type !== undefined) {
    await track(deps.stats?.settings(groupId, "group", { langs: change.langs, type: change.type }) ?? Promise.resolve(), deps.alerts);
  }
  return "ok";
}

/** The one-to-one menu; a failure is alerted and never stops the reply. */
async function menuFor(userId: string | undefined, deps: CoreDeps): Promise<void> {
  if (!userId || !deps.showMenu) return;
  try {
    await deps.showMenu(userId);
  } catch (err) {
    const message = err instanceof Error ? err.message : "unknown error";
    console.error(`Rich menu link failed: ${message}`);
    await (deps.alerts ?? noAlerts).notify("rich_menu", message);
  }
}

/** Group settings works only in groups; a failure just leaves the button out. */
async function settingsLink(chatId: string, kind: ChatKind, deps: CoreDeps): Promise<string | undefined> {
  if (kind !== "group" || !deps.settingsUrl) return undefined;
  return (await deps.settingsUrl(chatId).catch(() => null)) ?? undefined;
}

/** Languages for a card: in a one-to-one chat the person's app language, otherwise (or if unknown) the chat's languages. */
async function cardLangsFor(chat: Chat, deps: CoreDeps): Promise<string[]> {
  if (chat.kind === "user" && chat.userId && deps.userLanguage) {
    const lang = await deps.userLanguage(chat.userId).catch(() => null);
    if (lang) return [lang];
  }
  return cardLanguages(await deps.store.getLanguages(chat.id));
}

/** The group's tone (its own, else its type's, else auto) and its type's context. */
async function styleOf(store: Store, chatId: string): Promise<{ tone: Tone; context?: string }> {
  const [tone, type] = await Promise.all([store.getTone(chatId), store.getGroupType(chatId)]);
  const info = type ? GROUP_TYPES[type] : undefined;
  return { tone: tone ?? info?.tone ?? DEFAULT_TONE, context: info?.context };
}

/** Taps on the one-to-one menu. */
async function handleMenu(tile: string | null, reply: (m: CoreMessage[]) => Promise<void>, langs: () => Promise<string[]>): Promise<void> {
  if (tile === "help") {
    await reply([{ card: "help", langs: await langs() }]);
    return;
  }
  const answers: Record<string, () => string> = {
    add: () => say.MENU_ADD_TO_GROUP,
    settings: () => say.MENU_SETTINGS,
    how: () => say.MENU_HOW_IT_WORKS,
    // The menu only shows in the one-to-one chat, so explain how to set a group's languages.
    lang: () => say.MENU_LANGUAGES,
    pricing: () => say.MENU_PRICING,
    upgrade: () => say.MENU_UPGRADE,
  };
  const answer = tile ? answers[tile] : undefined;
  if (answer) await reply([{ text: answer() }]);
}

/** "/alerts <code>" links the owner's LINE for problem alerts; "/alerts off" and "/alerts test" are owner only. */
async function handleAlertsCommand(arg: string, chat: Chat, reply: (m: CoreMessage[]) => Promise<void>, deps: CoreDeps): Promise<void> {
  const owner = deps.alertOwner;
  const userId = chat.userId;
  if (!owner || chat.kind !== "user" || !userId) {
    await reply([{ text: say.ALERTS_PRIVATE_ONLY }]);
    return;
  }
  if (/^\d{6}$/.test(arg)) {
    await reply([{ text: (await owner.claim(arg, userId)) ? say.ALERTS_LINKED : say.ALERTS_BAD_CODE }]);
    return;
  }
  if (!(await owner.isOwner(userId))) {
    await reply([{ text: say.ALERTS_BAD_CODE }]);
    return;
  }
  if (arg === "off") {
    await owner.unlink();
    await reply([{ text: say.ALERTS_OFF }]);
  } else if (arg === "test") {
    await reply([{ text: say.ALERTS_TEST }]);
    await owner.test();
  } else {
    await reply([{ text: say.ALERTS_HELP }]);
  }
}

/** "/feedback <note>": forward to the owner, at most FEEDBACK_PER_DAY per chat per day. Not stored. */
async function handleFeedback(text: string, chat: Chat, reply: (m: CoreMessage[]) => Promise<void>, deps: CoreDeps): Promise<void> {
  const { store } = deps;
  if (!text) {
    await reply([{ text: say.FEEDBACK_HOW }]);
    return;
  }
  const day = bangkokDay(deps.now?.() ?? new Date());
  if (!deps.feedback || !(await store.claimFeedback(chat.id, day, FEEDBACK_PER_DAY))) {
    await reply([{ text: deps.feedback ? say.FEEDBACK_LIMIT : say.FEEDBACK_FAILED }]);
    return;
  }
  const sent = await deps.feedback
    .send({
      text,
      chatId: chat.id,
      kind: chat.kind,
      type: typeLabel(await store.getGroupType(chat.id)),
      languages: langsLabel((await store.getLanguages(chat.id)).join(",")),
    })
    .catch(() => false);
  await reply([{ text: sent ? say.FEEDBACK_THANKS : say.FEEDBACK_FAILED }]);
}

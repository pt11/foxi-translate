import { parseCommand, parseSettings, type Command, type SettingsChange } from "./commands";
import { GROUP_TYPES } from "./groupType";
import { cardLanguages, helpCard, limitCard, lineLanguage, settingsSavedCard, welcomeCard } from "./cards";
import { chatIdOf, type LineEvent, type OutgoingMessage } from "./line";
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

/** Handles one LINE webhook event. Never stores or logs message text. */
export async function handleEvent(event: LineEvent, deps: BotDeps): Promise<void> {
  const { store, translator, reply } = deps;
  const stats = deps.stats ?? noStats;
  const replyToken = event.replyToken;
  const chatId = chatIdOf(event.source);
  const kind: ChatKind = event.source?.groupId ? "group" : event.source?.roomId ? "room" : "user";
  if (!chatId) return;

  // Removed from a group, or blocked: LINE sends no reply token for these.
  if (event.type === "leave" || event.type === "unfollow") {
    await store.expireSettings(chatId, SETTINGS_GRACE_SECONDS);
    await track(stats.left(chatId, kind), deps.alerts);
    return;
  }
  // Someone joined a group Foxi is in: remember them, so Group settings from the menu lists it. Foxi stays quiet.
  if (event.type === "memberJoined") {
    if (kind === "group" && deps.memberships) {
      const day = bangkokDay(deps.now?.() ?? new Date());
      for (const m of event.joined?.members ?? []) {
        if (m.userId) await track(deps.memberships.remember(m.userId, chatId, day), deps.alerts);
      }
    }
    return;
  }
  if (!replyToken) return;

  if (event.type === "follow") {
    await reply(replyToken, [{ text: say.GREETING }]);
    await menuFor(event.source?.userId, deps);
    await store.expireSettings(chatId, null);
    await track(stats.joined(chatId, kind), deps.alerts);
    return;
  }

  if (event.type === "join") {
    await reply(replyToken, [welcomeCard(await store.getLanguages(chatId), await settingsLink(chatId, kind, deps))]);
    await store.expireSettings(chatId, null);
    await track(stats.joined(chatId, kind), deps.alerts);
    return;
  }

  if (event.type === "postback") {
    await handlePostback(event.postback?.data ?? "", replyToken, () => cardLangsFor(chatId, kind, event.source?.userId, deps), deps);
    return;
  }

  if (event.type !== "message" || event.message?.type !== "text" || !event.message.text) return;
  const text = event.message.text;
  const quoteToken = event.message.quoteToken;
  if (kind === "user") await menuFor(event.source?.userId, deps);
  if (kind === "group" && event.source?.userId && deps.memberships) {
    await track(deps.memberships.remember(event.source.userId, chatId, bangkokDay(deps.now?.() ?? new Date())), deps.alerts);
  }

  const settings = parseSettings(text);
  if (settings && !("error" in settings)) {
    await applySettings(settings, chatId, kind, replyToken, deps);
    return;
  }
  const command: Command | null = settings ? settings.error : parseCommand(text);
  if (command) {
    if (command.kind === "feedback") {
      await handleFeedback(command.text, chatId, kind, replyToken, deps);
    } else if (command.kind === "alerts") {
      await handleAlertsCommand(command.arg, event.source?.userId, kind, replyToken, deps);
    } else if (command.kind === "help") {
      await reply(replyToken, [helpCard(await cardLangsFor(chatId, kind, event.source?.userId, deps), await settingsLink(chatId, kind, deps), deps.liffId)]);
    } else if (command.kind === "off") {
      await store.setPaused(chatId, true);
      await reply(replyToken, [{ text: say.PAUSED }]);
    } else if (command.kind === "on") {
      await store.setPaused(chatId, false);
      await reply(replyToken, [{ text: say.RESUMED }]);
    } else if (command.kind === "showTone") {
      await reply(replyToken, [{ text: say.currentTone((await styleOf(store, chatId)).tone) }]);
    } else if (command.kind === "showType") {
      await reply(replyToken, [{ text: say.currentType(await store.getGroupType(chatId)) }]);
    } else if (command.kind === "setType") {
      // A new type brings its own tone; /tone afterwards still overrides it.
      await store.setGroupType(chatId, command.type);
      await store.setTone(chatId, null);
      await reply(replyToken, [{ text: say.typeSet(command.type) }]);
      await track(stats.settings(chatId, kind, { type: command.type }), deps.alerts);
    } else if (command.kind === "unknownType") {
      await reply(replyToken, [{ text: say.UNKNOWN_TYPE }]);
    } else if (command.kind === "setTone") {
      await store.setTone(chatId, command.tone);
      await reply(replyToken, [{ text: say.toneSet(command.tone) }]);
    } else if (command.kind === "unknownTone") {
      await reply(replyToken, [{ text: say.UNKNOWN_TONE }]);
    } else if (command.kind === "showLanguages") {
      await reply(replyToken, [{ text: say.currentLanguages(await store.getLanguages(chatId)) }]);
    } else if (command.unknown.length > 0 || command.langs.length === 0) {
      await reply(replyToken, [{ text: say.unknownLanguages(command.unknown) }]);
    } else {
      const { maxLanguages } = PLAN_LIMITS[await store.getPlan(chatId)];
      if (command.langs.length > maxLanguages) {
        await reply(replyToken, [{ text: say.tooManyLanguages(maxLanguages) }]);
      } else {
        await store.setLanguages(chatId, command.langs);
        await reply(replyToken, [{ text: say.languagesSet(command.langs) }]);
        await track(stats.settings(chatId, kind, { langs: command.langs }), deps.alerts);
      }
    }
    return;
  }

  // Privacy: Foxi translates only in groups. Messages sent to it one-to-one never go to the AI.
  // The one-to-one chat is for the menu, help and sales, never translation. Nobody types replies there
  // (Chat is off in LINE Official Account Manager), so every message gets this answer; replies are free.
  if (kind === "user") {
    await reply(replyToken, [{ text: say.ONE_TO_ONE }]);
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
      await reply(replyToken, [limitCard(await cardLangsFor(chatId, kind, event.source?.userId, deps), dailyTranslations)]);
      await track(stats.limitHit(chatId, kind), deps.alerts);
    }
    return;
  }

  const [langs, style] = await Promise.all([store.getLanguages(chatId), styleOf(store, chatId)]);
  const started = Date.now();
  const result = await translator.translate(text, langs, style);
  if (!result || result.translations.length === 0) return; // nothing to translate: stay quiet

  await reply(replyToken, [{ text: say.formatTranslations(result.translations), quoteToken }]);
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

/** A combined command from Group settings: all of it applies, or (over the plan's languages) none of it. */
async function applySettings(change: SettingsChange, chatId: string, kind: ChatKind, replyToken: string, deps: BotDeps): Promise<void> {
  const { store, reply } = deps;
  const plan = await store.getPlan(chatId);
  const { maxLanguages } = PLAN_LIMITS[plan];
  if (change.langs && change.langs.length > maxLanguages) {
    await reply(replyToken, [{ text: say.tooManyLanguages(maxLanguages) }]);
    return;
  }
  if (change.langs) await store.setLanguages(chatId, change.langs);
  // Same order as typing /type then /tone: a new type brings its own tone unless a tone is given too.
  if (change.type !== undefined) {
    await store.setGroupType(chatId, change.type);
    await store.setTone(chatId, null);
  }
  if (change.tone) await store.setTone(chatId, change.tone);

  const [langs, type, style] = await Promise.all([store.getLanguages(chatId), store.getGroupType(chatId), styleOf(store, chatId)]);
  await reply(replyToken, [settingsSavedCard(langs, { langs, type, tone: style.tone, plan }, await settingsLink(chatId, kind, deps))]);
  if (change.langs || change.type !== undefined) {
    await track(deps.stats?.settings(chatId, kind, { langs: change.langs, type: change.type }) ?? Promise.resolve(), deps.alerts);
  }
}

/**
 * Group settings applied from the rich menu (the page wasn't opened in the group, so it can't post as the person):
 * Foxi saves the change and posts the Settings saved card in the group, naming who changed it.
 */
export async function applySettingsFromMenu(groupId: string, change: SettingsChange, by: string, deps: BotDeps): Promise<"ok" | { tooMany: number }> {
  const { store } = deps;
  const plan = await store.getPlan(groupId);
  const { maxLanguages } = PLAN_LIMITS[plan];
  if (change.langs && change.langs.length > maxLanguages) return { tooMany: maxLanguages };
  if (change.langs) await store.setLanguages(groupId, change.langs);
  if (change.type !== undefined) {
    await store.setGroupType(groupId, change.type);
    await store.setTone(groupId, null);
  }
  if (change.tone) await store.setTone(groupId, change.tone);
  const [langs, type, style] = await Promise.all([store.getLanguages(groupId), store.getGroupType(groupId), styleOf(store, groupId)]);
  const card = settingsSavedCard(langs, { langs, type, tone: style.tone, plan, changedBy: by }, await settingsLink(groupId, "group", deps));
  await deps.push?.(groupId, [card]);
  if (change.langs || change.type !== undefined) {
    await track(deps.stats?.settings(groupId, "group", { langs: change.langs, type: change.type }) ?? Promise.resolve(), deps.alerts);
  }
  return "ok";
}

/** Rich menus show only in the one-to-one chat; a failure is alerted and never stops the reply. */
async function menuFor(userId: string | undefined, deps: BotDeps): Promise<void> {
  if (!userId || !deps.linkMenu) return;
  try {
    await deps.linkMenu(userId);
  } catch (err) {
    const message = err instanceof Error ? err.message : "unknown error";
    console.error(`Rich menu link failed: ${message}`);
    await (deps.alerts ?? noAlerts).notify("rich_menu", message);
  }
}

/** Group settings works only in groups (LIFF can post into a group chat); a failure just leaves the button out. */
async function settingsLink(chatId: string, kind: ChatKind, deps: BotDeps): Promise<string | undefined> {
  if (kind !== "group" || !deps.settingsUrl) return undefined;
  return (await deps.settingsUrl(chatId).catch(() => null)) ?? undefined;
}

/** Languages for a card: in a one-to-one chat the person's LINE language, otherwise (or if LINE won't say) the chat's languages. */
async function cardLangsFor(chatId: string, kind: ChatKind, userId: string | undefined, deps: BotDeps): Promise<string[]> {
  if (kind === "user" && userId && deps.profileLanguage) {
    const lang = lineLanguage(await deps.profileLanguage(userId).catch(() => null));
    if (lang) return [lang];
  }
  return cardLanguages(await deps.store.getLanguages(chatId));
}

/** The group's tone (its own, else its type's, else auto) and its type's context. */
async function styleOf(store: Store, chatId: string): Promise<{ tone: Tone; context?: string }> {
  const [tone, type] = await Promise.all([store.getTone(chatId), store.getGroupType(chatId)]);
  const info = type ? GROUP_TYPES[type] : undefined;
  return { tone: tone ?? info?.tone ?? DEFAULT_TONE, context: info?.context };
}

/** Rich menu taps arrive as postbacks with data "menu=<tile>". */
async function handlePostback(data: string, replyToken: string, langs: () => Promise<string[]>, deps: BotDeps): Promise<void> {
  const tile = new URLSearchParams(data).get("menu");
  if (tile === "help") {
    await deps.reply(replyToken, [helpCard(await langs(), undefined, deps.liffId)]);
    return;
  }
  const answers: Record<string, () => string> = {
    add: () => say.MENU_ADD_TO_GROUP,
    settings: () => say.MENU_SETTINGS,
    how: () => say.MENU_HOW_IT_WORKS,
    // The rich menu only shows in the 1:1 chat, so explain how to set a group's languages.
    lang: () => say.MENU_LANGUAGES,
    pricing: () => say.MENU_PRICING,
    upgrade: () => say.MENU_UPGRADE,
  };
  const answer = tile ? answers[tile] : undefined;
  if (answer) await deps.reply(replyToken, [{ text: answer() }]);
}

/** "/alerts <code>" links the owner's LINE for problem alerts; "/alerts off" and "/alerts test" are owner only. */
async function handleAlertsCommand(arg: string, userId: string | undefined, kind: ChatKind, replyToken: string, deps: BotDeps): Promise<void> {
  const owner = deps.alertOwner;
  if (!owner || kind !== "user" || !userId) {
    await deps.reply(replyToken, [{ text: say.ALERTS_PRIVATE_ONLY }]);
    return;
  }
  if (/^\d{6}$/.test(arg)) {
    await deps.reply(replyToken, [{ text: (await owner.claim(arg, userId)) ? say.ALERTS_LINKED : say.ALERTS_BAD_CODE }]);
    return;
  }
  if (!(await owner.isOwner(userId))) {
    await deps.reply(replyToken, [{ text: say.ALERTS_BAD_CODE }]);
    return;
  }
  if (arg === "off") {
    await owner.unlink();
    await deps.reply(replyToken, [{ text: say.ALERTS_OFF }]);
  } else if (arg === "test") {
    await deps.reply(replyToken, [{ text: say.ALERTS_TEST }]);
    await owner.test();
  } else {
    await deps.reply(replyToken, [{ text: say.ALERTS_HELP }]);
  }
}

/** "/feedback <note>": forward to the owner, at most FEEDBACK_PER_DAY per chat per day. Not stored. */
async function handleFeedback(text: string, chatId: string, kind: ChatKind, replyToken: string, deps: BotDeps): Promise<void> {
  const { store, reply } = deps;
  if (!text) {
    await reply(replyToken, [{ text: say.FEEDBACK_HOW }]);
    return;
  }
  const day = bangkokDay(deps.now?.() ?? new Date());
  if (!deps.feedback || !(await store.claimFeedback(chatId, day, FEEDBACK_PER_DAY))) {
    await reply(replyToken, [{ text: deps.feedback ? say.FEEDBACK_LIMIT : say.FEEDBACK_FAILED }]);
    return;
  }
  const sent = await deps.feedback
    .send({
      text,
      chatId,
      kind,
      type: typeLabel(await store.getGroupType(chatId)),
      languages: langsLabel((await store.getLanguages(chatId)).join(",")),
    })
    .catch(() => false);
  await reply(replyToken, [{ text: sent ? say.FEEDBACK_THANKS : say.FEEDBACK_FAILED }]);
}

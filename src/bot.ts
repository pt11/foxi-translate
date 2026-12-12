import { parseCommand } from "./commands";
import { chatIdOf, type LineEvent, type OutgoingText } from "./line";
import * as say from "./messages";
import { PLAN_LIMITS } from "./plans";
import { bangkokDay, type Store } from "./store";
import { hasTranslatableText } from "./text";
import type { Translator } from "./translate";

export interface BotDeps {
  store: Store;
  translator: Translator;
  reply(replyToken: string, messages: OutgoingText[]): Promise<void>;
  now?: () => Date;
}

/** Handles one LINE webhook event. Never stores or logs message text. */
export async function handleEvent(event: LineEvent, deps: BotDeps): Promise<void> {
  const { store, translator, reply } = deps;
  const replyToken = event.replyToken;
  const chatId = chatIdOf(event.source);
  if (!replyToken || !chatId) return;

  if (event.type === "follow") {
    await reply(replyToken, [{ text: say.GREETING }]);
    return;
  }

  if (event.type === "join") {
    await reply(replyToken, [{ text: say.joined(await store.getLanguages(chatId)) }]);
    return;
  }

  if (event.type === "postback") {
    await handlePostback(event.postback?.data ?? "", chatId, replyToken, deps);
    return;
  }

  if (event.type !== "message" || event.message?.type !== "text" || !event.message.text) return;
  const text = event.message.text;
  const quoteToken = event.message.quoteToken;

  const command = parseCommand(text);
  if (command) {
    if (command.kind === "help") {
      await reply(replyToken, [{ text: say.HELP }]);
    } else if (command.kind === "off") {
      await store.setPaused(chatId, true);
      await reply(replyToken, [{ text: say.PAUSED }]);
    } else if (command.kind === "on") {
      await store.setPaused(chatId, false);
      await reply(replyToken, [{ text: say.RESUMED }]);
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
      }
    }
    return;
  }

  // Emoji-only messages, links and numbers need no translation; skip them before any AI call.
  if (!hasTranslatableText(text)) return;
  if (await store.isPaused(chatId)) return;

  const day = bangkokDay(deps.now?.() ?? new Date());
  const { dailyTranslations } = PLAN_LIMITS[await store.getPlan(chatId)];
  if (dailyTranslations !== null && (await store.getUsage(chatId, day)) >= dailyTranslations) {
    if (await store.claimLimitNotice(chatId, day)) {
      await reply(replyToken, [{ text: say.DAILY_LIMIT }]);
    }
    return;
  }

  const langs = await store.getLanguages(chatId);
  const result = await translator.translate(text, langs);
  if (!result || result.translations.length === 0) return; // nothing to translate: stay quiet

  await reply(replyToken, [{ text: say.formatTranslations(result.translations), quoteToken }]);
  await store.incrementUsage(chatId, day);
}

/** Rich menu taps arrive as postbacks with data "menu=<tile>". */
async function handlePostback(data: string, chatId: string, replyToken: string, deps: BotDeps): Promise<void> {
  const tile = new URLSearchParams(data).get("menu");
  const answers: Record<string, () => Promise<string> | string> = {
    add: () => say.MENU_ADD_TO_GROUP,
    how: () => say.MENU_HOW_IT_WORKS,
    lang: async () => say.currentLanguages(await deps.store.getLanguages(chatId)),
    pricing: () => say.MENU_PRICING,
    upgrade: () => say.MENU_UPGRADE,
    help: () => say.HELP,
  };
  const answer = tile ? answers[tile] : undefined;
  if (answer) await deps.reply(replyToken, [{ text: await answer() }]);
}

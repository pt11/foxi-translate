import { Hono, type Context } from "hono";
import { applySettingsFromMenu, handleEvent, type BotDeps } from "./bot";
import { KvMemberships } from "./memberships";
import type { Env } from "./env";
import { alertOwner, kvAlertOwner, LineAlerts } from "./alerts";
import { groupCode, lineUsage } from "./admin";
import { feedbackText, type FeedbackNote } from "./feedback";
import { helpCard, limitCard, welcomeCard } from "./cards";
import { applyFromMenu, groupSettingsFor, myGroupsFor, type LiffApiDeps } from "./liffApi";
import { renderSVG } from "uqr";
import { settingsUrl, signGroup } from "./groupLink";
import { profileLanguage, pushMessages, pushText, replyText, verifySignature, withoutCards, type LineWebhookBody, type OutgoingMessage } from "./line";
import { ensureRichMenus, linkMenu } from "./richmenu";
import { addFriendUrl, canonicalRedirect, comingSoonPage, getLineAccount, renderHome, visitorScheme } from "./site";
import { admin } from "./adminRoutes";
import { chatHash, cleanUpStats, D1Stats } from "./stats";
import { bangkokDay, KvStore } from "./store";
import { GROUP_TYPES, isGroupType } from "./groupType";
import { isTone, type Tone } from "./tone";
import richMenuEn from "../assets/line/richmenu-en.png";
import richMenuTh from "../assets/line/richmenu-th.png";
import richMenuMy from "../assets/line/richmenu-my.png";
import { WorkersAiTranslator } from "./translate";
import { handleUpdate, type TelegramDeps } from "./telegramBot";
import { sendBody, TG_COMMANDS, tgCall, verifyWebhook, webhookSecret, type TgUpdate } from "./telegram";

type AppEnv = { Bindings: Env; Variables: { rawBody: string } };

const app = new Hono<AppEnv>();

/** http -> https and www.foxitranslate.com -> foxitranslate.com, keeping the path (see canonicalRedirect). */
app.use("*", async (c, next) => {
  const to = canonicalRedirect(c.req.url, visitorScheme(c.req.header("cf-visitor")));
  if (to) return c.redirect(to, 301);
  await next();
});

/** admin.foxitranslate.com gets only the admin dashboard; nothing else answers there. */
app.use("*", async (c, next) => {
  if (new URL(c.req.url).hostname.startsWith("admin.")) {
    return admin.fetch(c.req.raw, c.env, c.executionCtx);
  }
  await next();
});

/** Landing pages (English, Thai, Myanmar), with the live LINE add-friend link and QR code filled in. */
const landing = async (c: Context<AppEnv>) => {
  // Coming-soon mode: every page but Privacy and Terms shows the coming-soon page in its language.
  const soon = c.env.COMING_SOON === "1" ? comingSoonPage(c.req.path) : null;
  const asset = await c.env.ASSETS.fetch(new URL(soon ?? c.req.path, c.req.url));
  if (!asset.ok) return asset; // e.g. a language version that doesn't exist: keep the 404
  const template = await asset.text();
  const account = await getLineAccount(c.env.FOXI_KV, c.env.LINE_CHANNEL_ACCESS_TOKEN).catch(() => null);
  c.header("Cache-Control", "public, max-age=300");
  return c.html(renderHome(template, account, c.env.CONTACT_EMAIL));
};
app.get("/", landing);
app.get("/th/", landing);
app.get("/my/", landing);
for (const page of ["/privacy", "/terms", "/how-it-works", "/features", "/use-cases", "/pricing", "/faq"]) {
  for (const prefix of ["", "/th", "/my"]) app.get(prefix + page, landing);
}

app.get("/health", (c) => {
  c.executionCtx.waitUntil(ensureTelegram(c.env));
  return c.text("Foxi Translate is running.");
});

/** Telegram updates. Telegram sends back the secret Foxi gave it in setWebhook; anything else is refused. */
app.post("/telegram/webhook", async (c) => {
  const env = c.env;
  const token = env.TELEGRAM_BOT_TOKEN;
  if (!token || !env.TELEGRAM_BOT_USERNAME) return c.text("Not found", 404);
  if (!(await verifyWebhook(token, c.req.header("X-Telegram-Bot-Api-Secret-Token")))) return c.text("Forbidden", 403);
  const update = (await c.req.json().catch(() => null)) as TgUpdate | null;
  if (!update || typeof update.update_id !== "number") return c.text("Bad request", 400);
  const alerts = lineAlerts(env);
  // Answer Telegram right away (it retries slow webhooks); handle the update in the background.
  c.executionCtx.waitUntil(
    handleUpdate(update, telegramDeps(env, token, env.TELEGRAM_BOT_USERNAME, alerts)).catch(async (err: unknown) => {
      const message = err instanceof Error ? `${err.name}: ${err.message}` : "unknown error";
      console.error(`Telegram update failed: ${message}`);
      await alerts.notify("crash", `telegram update · ${message}`);
    }),
  );
  return c.text("OK");
});

/**
 * Group settings (LIFF page in public/liff/): a group's settings, for a member of that group.
 * The page sends its LIFF access token; the group comes from the signed code in its link.
 * Off (404) until LIFF_ID and LIFF_CHANNEL_ID are set in wrangler.jsonc.
 */
/** What the Group settings page needs before it starts: its LIFF ID and Foxi's add-friend link. */
app.get("/liff/api/config", async (c) => {
  if (!c.env.LIFF_ID || !c.env.LIFF_CHANNEL_ID) return c.text("Not found", 404);
  const account = await getLineAccount(c.env.FOXI_KV, c.env.LINE_CHANNEL_ACCESS_TOKEN).catch(() => null);
  c.header("Cache-Control", "public, max-age=300");
  return c.json({ liffId: c.env.LIFF_ID, addUrl: account ? addFriendUrl(account) : null });
});

/** QR code of a Group settings link, for people who opened it on a computer. Only ever this LIFF app's link. */
app.get("/liff/api/qr", (c) => {
  if (!c.env.LIFF_ID) return c.text("Not found", 404);
  const code = c.req.query("g") ?? "";
  if (!/^[\w.-]{1,300}$/.test(code)) return c.text("Bad request", 400);
  c.header("Content-Type", "image/svg+xml");
  c.header("Cache-Control", "public, max-age=86400");
  return c.body(renderSVG(settingsUrl(c.env.LIFF_ID, code), { border: 2 }));
});

/** Shared checks for the Group settings API: off without LIFF IDs; the person's token from the Authorization header. */
function liffDeps(env: Env): LiffApiDeps | null {
  if (!env.LIFF_ID || !env.LIFF_CHANNEL_ID) return null;
  const memberships = new KvMemberships(env.FOXI_KV);
  return {
    fetch: (input, init) => fetch(input, init),
    botToken: env.LINE_CHANNEL_ACCESS_TOKEN,
    secret: env.LINE_CHANNEL_SECRET,
    channelId: env.LIFF_CHANNEL_ID,
    store: new KvStore(env.FOXI_KV),
    remember: (userId, groupId) => memberships.remember(userId, groupId, bangkokDay()),
  };
}
const bearer = (header: string | undefined) => (header ?? "").replace(/^Bearer\s+/i, "");

/** "Which group?": Group settings opened from the rich menu. */
app.get("/liff/api/groups", async (c) => {
  const deps = liffDeps(c.env);
  if (!deps) return c.text("Not found", 404);
  c.header("Cache-Control", "no-store");
  try {
    return c.json(await myGroupsFor({ accessToken: bearer(c.req.header("Authorization")) }, { ...deps, memberships: new KvMemberships(c.env.FOXI_KV) }));
  } catch (err) {
    console.error("My groups API failed:", err instanceof Error ? err.message : "unknown error");
    return c.json({ state: "error" }, 502);
  }
});

/** Apply from the menu: Foxi saves the change and posts the Settings saved card in the group. */
app.post("/liff/api/apply", async (c) => {
  const deps = liffDeps(c.env);
  if (!deps) return c.text("Not found", 404);
  c.header("Cache-Control", "no-store");
  const body = (await c.req.json().catch(() => ({}))) as { g?: unknown; command?: unknown };
  const bot = botDeps(c.env, lineAlerts(c.env));
  try {
    const res = await applyFromMenu(
      { accessToken: bearer(c.req.header("Authorization")), code: String(body.g ?? ""), command: String(body.command ?? "") },
      { ...deps, apply: (groupId, change, by) => applySettingsFromMenu(groupId, change, by, bot) },
    );
    return c.json(res);
  } catch (err) {
    console.error("Apply API failed:", err instanceof Error ? err.message : "unknown error");
    return c.json({ state: "error" }, 502);
  }
});

app.get("/liff/api/group", async (c) => {
  const deps = liffDeps(c.env);
  if (!deps) return c.text("Not found", 404);
  c.header("Cache-Control", "no-store");
  try {
    const res = await groupSettingsFor({ accessToken: bearer(c.req.header("Authorization")), code: c.req.query("g") ?? "" }, deps);
    return c.json(res);
  } catch (err) {
    // Status codes only: never tokens or group IDs.
    console.error("Group settings API failed:", err instanceof Error ? err.message : "unknown error");
    return c.json({ state: "error" }, 502);
  }
});

/** Every webhook request must carry LINE's signature over the exact raw body. */
app.use("/webhook", async (c, next) => {
  const raw = await c.req.text();
  const ok = await verifySignature(c.env.LINE_CHANNEL_SECRET, raw, c.req.header("x-line-signature") ?? null);
  if (!ok) return c.text("Bad signature", 401);
  c.set("rawBody", raw);
  await next();
});

app.post("/webhook", (c) => {
  let body: LineWebhookBody;
  try {
    body = JSON.parse(c.get("rawBody"));
  } catch {
    return c.text("Bad request", 400);
  }

  const env = c.env;
  const alerts = lineAlerts(env);
  const deps = botDeps(env, alerts);

  // A signed request proves LINE is set up, so make sure the rich menu is installed
  // (a no-op once the current version is in place).
  c.executionCtx.waitUntil(
    ensureRichMenus({ kv: env.FOXI_KV, token: env.LINE_CHANNEL_ACCESS_TOKEN, images: { en: richMenuEn, th: richMenuTh, my: richMenuMy }, liffId: env.LIFF_ID || undefined }).catch(async (err: unknown) => {
      const message = err instanceof Error ? err.message : "unknown error";
      console.error(`Rich menu setup failed: ${message}`);
      await alerts.notify("rich_menu", message);
    }),
  );

  c.executionCtx.waitUntil(ensureTelegram(env));

  // Answer LINE right away; translate in the background and answer with the
  // (free) reply token, which stays valid for about a minute.
  for (const event of body.events ?? []) {
    if (event.deliveryContext?.isRedelivery) continue; // the first delivery already handled it
    c.executionCtx.waitUntil(
      handleEvent(event, deps).catch(async (err: unknown) => {
        const message = err instanceof Error ? `${err.name}: ${err.message}` : "unknown error";
        console.error(`Event ${event.type} failed: ${message}`);
        await alerts.notify("crash", `${event.type} event · ${message}`);
      }),
    );
  }
  return c.text("OK");
});

/** Local testing only: translate text without LINE. Off unless DEV_ROUTES=1 in .dev.vars. */
app.post("/dev/translate", async (c) => {
  if (c.env.DEV_ROUTES !== "1") return c.notFound();
  const { text, targets, tone, type } = await c.req.json<{ text: string; targets: string[]; tone?: Tone; type?: string }>();
  const info = isGroupType(type) ? GROUP_TYPES[type] : undefined;
  const translator = new WorkersAiTranslator(c.env.AI, c.env.FOXI_MODEL);
  return c.json(await translator.translateWithDetails(text, targets, { tone: isTone(tone) ? tone : info?.tone, context: info?.context }));
});

/** Local testing only: asks LINE whether every card is valid, without sending anything. Off unless DEV_ROUTES=1. */
app.get("/dev/cards", async (c) => {
  if (c.env.DEV_ROUTES !== "1") return c.notFound();
  const samples = {
    welcome: welcomeCard(["th", "en"]),
    limitThMy: limitCard(["th", "my"], 50),
    limitJaThEn: limitCard(["ja", "th", "en"], 50),
    limitAr: limitCard(["ar", "en"], 50),
    helpEn: helpCard(["en"]),
    helpMyTh: helpCard(["my", "th"]),
    helpZhTwKo: helpCard(["zh-tw", "ko"]),
  };
  const results: Record<string, unknown> = {};
  for (const [name, card] of Object.entries(samples)) {
    const res = await fetch("https://api.line.me/v2/bot/message/validate/reply", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${c.env.LINE_CHANNEL_ACCESS_TOKEN}` },
      body: JSON.stringify({ messages: [{ type: "flex", altText: card.flex.altText, contents: card.flex.contents }] }),
    });
    results[name] = res.ok ? "valid" : await res.json();
  }
  return c.json(results);
});

// Everything else is a website file (site.css, /privacy, /terms, images) or a 404.
app.notFound((c) => c.env.ASSETS.fetch(c.req.raw));

function lineAlerts(env: Env): LineAlerts {
  return new LineAlerts(env.FOXI_KV, (to, text) => pushText(env.LINE_CHANNEL_ACCESS_TOKEN, to, text));
}

export default {
  fetch: app.fetch,
  /** Daily clean-up (cron in wrangler.jsonc): deletes old usage counts, as the privacy policy says. */
  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(ensureTelegram(env));
    if (!env.STATS) return;
    ctx.waitUntil(
      cleanUpStats(env.STATS, bangkokDay()).catch(async (err: unknown) => {
        const message = err instanceof Error ? err.message : "unknown error";
        console.error(`Clean-up failed: ${message}`);
        await lineAlerts(env).notify("cleanup", message);
      }),
    );
    // Once a day: warn the owner on LINE when this month's replies pass 80% of the free allowance.
    ctx.waitUntil(
      lineUsage(env.STATS, bangkokDay())
        .then(async (u) => {
          if (u.level !== "ok") await lineAlerts(env).notify("quota", `${u.used.toLocaleString("en-US")} of ${u.allowance.toLocaleString("en-US")} this month`);
        })
        .catch((err: unknown) => console.error(`Quota check failed: ${err instanceof Error ? err.message : "unknown error"}`)),
    );
  },
} satisfies ExportedHandler<Env>;

/** What LINE and Telegram share: storage, translation, stats, alerts and feedback. */
function sharedDeps(env: Env, alerts: ReturnType<typeof lineAlerts>) {
  const stats = env.STATS ? new D1Stats(env.STATS, env.LINE_CHANNEL_SECRET, () => bangkokDay()) : undefined;
  return {
    store: new KvStore(env.FOXI_KV),
    translator: new WorkersAiTranslator(env.AI, env.FOXI_MODEL, (kind, detail) => alerts.notify(kind, detail)),
    stats,
    alerts,
    alertOwner: kvAlertOwner(env.FOXI_KV, alerts),
    feedback: {
      async send(note: FeedbackNote) {
        const owner = await alertOwner(env.FOXI_KV);
        if (!owner) return false;
        const code = groupCode(await chatHash(note.chatId, env.LINE_CHANNEL_SECRET));
        return pushText(env.LINE_CHANNEL_ACCESS_TOKEN, owner, feedbackText(note, code, new Date()));
      },
    },
    memberships: new KvMemberships(env.FOXI_KV),
  };
}

/** The Telegram bot's dependencies. /alerts links the owner's LINE, so it's left out here. */
function telegramDeps(env: Env, token: string, botUsername: string, alerts: ReturnType<typeof lineAlerts>): TelegramDeps {
  const { alertOwner: _lineOnly, ...shared } = sharedDeps(env, alerts);
  return {
    ...shared,
    botUsername,
    send: async (chatId, message) => {
      const res = await tgCall(token, "sendMessage", sendBody(chatId, message));
      // 403: Foxi was removed from the group or blocked; Telegram tells Foxi separately (my_chat_member).
      if (!res.ok && res.error !== 403) await alerts.notify("telegram_reply_failed", `Telegram status ${res.error}`);
    },
  };
}

/** Bump when the webhook or command list changes, so ensureTelegram sends them again. */
const TELEGRAM_SETUP = "tg-setup:2026-12-18a";

/**
 * Points Telegram at Foxi's webhook and sets the command list. Runs from /health, the LINE webhook and the
 * daily cron; does nothing once this version is in place (a KV flag), or when there's no bot token.
 */
async function ensureTelegram(env: Env): Promise<void> {
  const token = env.TELEGRAM_BOT_TOKEN;
  if (!token || !env.TELEGRAM_BOT_USERNAME) return;
  try {
    if ((await env.FOXI_KV.get(TELEGRAM_SETUP)) === "1") return;
    const hook = await tgCall(token, "setWebhook", {
      url: "https://foxitranslate.com/telegram/webhook",
      secret_token: await webhookSecret(token),
      allowed_updates: ["message", "my_chat_member"],
    });
    const commands = await tgCall(token, "setMyCommands", { commands: TG_COMMANDS });
    if (!hook.ok || !commands.ok) throw new Error(`setWebhook ${hook.status}, setMyCommands ${commands.status}`);
    await env.FOXI_KV.put(TELEGRAM_SETUP, "1");
  } catch (err) {
    const message = err instanceof Error ? err.message : "unknown error";
    console.error(`Telegram setup failed: ${message}`);
    await lineAlerts(env).notify("telegram_setup", message);
  }
}

/** Everything the LINE bot needs, shared by the webhook and Group settings applied from the menu. */
function botDeps(env: Env, alerts: ReturnType<typeof lineAlerts>): BotDeps {
  const shared = sharedDeps(env, alerts);
  const stats = shared.stats;
  // Counts what LINE accepted, for the monthly Reply API allowance. A counting failure never blocks a reply.
  const count = (api: "reply" | "push", n: number) =>
    stats?.sent(api, n).catch((err: unknown) => alerts.notify("stats", err instanceof Error ? err.message : "unknown error"));
  return {
    ...shared,
    reply: async (token: string, messages: OutgoingMessage[]) => {
      let status = await replyText(env.LINE_CHANNEL_ACCESS_TOKEN, token, messages);
      // LINE refused a card (400 = invalid message; the reply token is still unused): send the plain text instead.
      if (status === 400 && messages.some((m) => m.flex)) {
        await alerts.notify("reply_failed", "LINE rejected a card; sent the text instead");
        status = await replyText(env.LINE_CHANNEL_ACCESS_TOKEN, token, withoutCards(messages));
      }
      if (status >= 300) await alerts.notify("reply_failed", `LINE status ${status}`);
      else await count("reply", messages.length);
    },
    profileLanguage: (userId: string) => profileLanguage(env.LINE_CHANNEL_ACCESS_TOKEN, userId).catch(() => null),
    linkMenu: async (userId: string) =>
      linkMenu(userId, await profileLanguage(env.LINE_CHANNEL_ACCESS_TOKEN, userId).catch(() => null), { kv: env.FOXI_KV, token: env.LINE_CHANNEL_ACCESS_TOKEN }),
    liffId: env.LIFF_ID || undefined,
    settingsUrl: env.LIFF_ID ? async (chatId: string) => settingsUrl(env.LIFF_ID!, await signGroup(chatId, env.LINE_CHANNEL_SECRET)) : undefined,
    push: async (to: string, messages: OutgoingMessage[]) => {
      let status = await pushMessages(env.LINE_CHANNEL_ACCESS_TOKEN, to, messages);
      if (status === 400 && messages.some((m) => m.flex)) {
        await alerts.notify("reply_failed", "LINE rejected a card; sent the text instead");
        status = await pushMessages(env.LINE_CHANNEL_ACCESS_TOKEN, to, withoutCards(messages));
      }
      if (status >= 300) throw new Error(`LINE push failed: ${status}`);
      await count("push", messages.length);
    },
  };
}

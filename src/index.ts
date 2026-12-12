import { Hono } from "hono";
import { handleEvent } from "./bot";
import type { Env } from "./env";
import { replyText, verifySignature, type LineWebhookBody } from "./line";
import { ensureRichMenu } from "./richmenu";
import { KvStore } from "./store";
import richMenuImage from "../assets/line/richmenu.png";
import { WorkersAiTranslator } from "./translate";

type AppEnv = { Bindings: Env; Variables: { rawBody: string } };

const app = new Hono<AppEnv>();

app.get("/", (c) => c.text("Foxi Translate is running."));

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
  const deps = {
    store: new KvStore(env.FOXI_KV),
    translator: new WorkersAiTranslator(env.AI, env.FOXI_MODEL),
    reply: (token: string, messages: { text: string; quoteToken?: string }[]) =>
      replyText(env.LINE_CHANNEL_ACCESS_TOKEN, token, messages),
  };

  // A signed request proves LINE is set up, so make sure the rich menu is installed
  // (a no-op once the current version is in place).
  c.executionCtx.waitUntil(
    ensureRichMenu({ kv: env.FOXI_KV, token: env.LINE_CHANNEL_ACCESS_TOKEN, image: richMenuImage }).catch((err: unknown) => {
      console.error(`Rich menu setup failed: ${err instanceof Error ? err.message : "unknown error"}`);
    }),
  );

  // Answer LINE right away; translate in the background and answer with the
  // (free) reply token, which stays valid for about a minute.
  for (const event of body.events ?? []) {
    if (event.deliveryContext?.isRedelivery) continue; // the first delivery already handled it
    c.executionCtx.waitUntil(
      handleEvent(event, deps).catch((err: unknown) => {
        console.error(`Event ${event.type} failed: ${err instanceof Error ? `${err.name}: ${err.message}` : "unknown error"}`);
      }),
    );
  }
  return c.text("OK");
});

/** Local testing only: translate text without LINE. Off unless DEV_ROUTES=1 in .dev.vars. */
app.post("/dev/translate", async (c) => {
  if (c.env.DEV_ROUTES !== "1") return c.notFound();
  const { text, targets } = await c.req.json<{ text: string; targets: string[] }>();
  const translator = new WorkersAiTranslator(c.env.AI, c.env.FOXI_MODEL);
  return c.json(await translator.translateWithDetails(text, targets));
});

app.notFound((c) => c.text("Not found", 404));

export default app;

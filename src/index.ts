import { handleEvent } from "./bot";
import type { Env } from "./env";
import { replyText, verifySignature, type LineWebhookBody } from "./line";
import { KvStore } from "./store";
import { ClaudeTranslator, DEFAULT_MODEL } from "./translate";

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/" && request.method === "GET") {
      return new Response("Foxi Translate is running.", { headers: { "content-type": "text/plain" } });
    }

    if (url.pathname !== "/webhook") return new Response("Not found", { status: 404 });
    if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });

    const raw = await request.text();
    const ok = await verifySignature(env.LINE_CHANNEL_SECRET, raw, request.headers.get("x-line-signature"));
    if (!ok) return new Response("Bad signature", { status: 401 });

    let body: LineWebhookBody;
    try {
      body = JSON.parse(raw);
    } catch {
      return new Response("Bad request", { status: 400 });
    }

    const deps = {
      store: new KvStore(env.FOXI_KV),
      translator: new ClaudeTranslator(env.ANTHROPIC_API_KEY, env.FOXI_MODEL || DEFAULT_MODEL),
      reply: (token: string, messages: { text: string; quoteToken?: string }[]) =>
        replyText(env.LINE_CHANNEL_ACCESS_TOKEN, token, messages),
    };

    // Answer LINE right away; translate in the background.
    for (const event of body.events ?? []) {
      if (event.deliveryContext?.isRedelivery) continue; // the first delivery already handled it
      ctx.waitUntil(
        handleEvent(event, deps).catch((err: unknown) => {
          console.error(`Event ${event.type} failed: ${err instanceof Error ? err.name + ": " + err.message : "unknown error"}`);
        }),
      );
    }
    return new Response("OK");
  },
} satisfies ExportedHandler<Env>;

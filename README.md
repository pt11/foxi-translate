# Foxi Translate

A LINE bot that translates group chats. Add Foxi to a LINE group, everyone types in their own language, and Foxi replies under each message with the translation for the rest of the group.

It runs as a Cloudflare Worker and uses Claude for translation.

## What it does

- Translates every text message into the group's languages (default: Thai and English), quoting the original. Each line is a language tag, then the text: `[EN] Work starts at 8 am tomorrow.`
- Stays quiet when there is nothing to translate (stickers, emoji, links).
- `/lang` shows the group's languages, `/lang en zh` sets them, `/help` lists commands.
- Free plan: 2 languages and 50 translations per group per day (resets at midnight Thailand time). Pro: 5 languages, unlimited.
- Greets people who add Foxi as a friend, and introduces itself when added to a group.

## Privacy

Foxi stores only each chat's language setting, plan, and a daily counter in Cloudflare KV. Message text is sent to Claude to be translated and is never stored or logged by the Worker.

## Setup

1. Install: `npm install`
2. In the [LINE Developers console](https://developers.line.biz/console/), create a Messaging API channel for your LINE Official Account. Copy the **Channel secret** and issue a **Channel access token (long-lived)**.
3. Get a Claude API key from the [Claude Console](https://platform.claude.com/).
4. Store the three secrets in Cloudflare (each command asks you to paste the value):
   ```bash
   npx wrangler secret put LINE_CHANNEL_SECRET
   npx wrangler secret put LINE_CHANNEL_ACCESS_TOKEN
   npx wrangler secret put ANTHROPIC_API_KEY
   ```
5. Deploy: `npm run deploy`
6. In the LINE console, set the webhook URL to `https://<your-worker>.workers.dev/webhook`, turn on **Use webhook**, and press **Verify**. In the LINE Official Account Manager, turn on **Allow bot to join group chats** and turn off auto-reply messages.

## Development

```bash
npm test            # unit tests
npm run typecheck
npm run dev         # local Worker; put secrets in .dev.vars (see .dev.vars.example)
```

## Upgrading a group to Pro

Payments aren't built yet. To upgrade a group by hand, set its plan in KV:

```bash
npx wrangler kv key put --binding FOXI_KV "plan:<groupId>" pro --remote
```

## Code map

| File | Role |
| --- | --- |
| `src/index.ts` | Worker entry: checks the LINE signature, hands events to the bot |
| `src/bot.ts` | What Foxi does for each event |
| `src/translate.ts` | Claude translation call and prompt |
| `src/commands.ts` | `/lang` and `/help` parsing |
| `src/messages.ts` | Everything Foxi says |
| `src/store.ts` | KV settings and daily usage |
| `src/plans.ts` | Free and Pro limits |

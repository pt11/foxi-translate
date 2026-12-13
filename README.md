# Foxi Translate

A LINE bot that translates group chats. Add Foxi to a LINE group, everyone types in their own language, and Foxi replies under each message with the translation for the rest of the group.

It runs as a Cloudflare Worker (Hono) and translates with Workers AI: SEA-LION v4, a model tuned for Southeast Asian languages, with m2m100 as a backup if it fails.

Website: **https://foxitranslate.com** (the landing page from the brand kit, plus `/privacy` and `/terms`). The same Worker serves the site and the bot.

Roadmap and plans (what's done, the next phases, open decisions): [docs/plans/](docs/plans/README.md).

## What it does

- Translates every text message into the group's languages (default: Thai and English), quoting the original. Each line is a language tag, then the text: `[EN] Work starts at 8 am tomorrow.`
- Stays quiet when there is nothing to translate (stickers, emoji-only messages, links, numbers). These never reach the AI.
- `/lang` shows the group's languages, `/lang en zh` sets them, `/off` pauses Foxi in the group, `/on` turns it back on, `/help` lists commands.
- `/type hotel` (also restaurant, realestate, factory, construction, business, recruitment, logistics, tour, family, friends, none): tells Foxi what the group is for. Each type sets a tone and adds context, like exact property terms for real estate or plain instructions for factories. `/tone` still overrides it.
- `/tone formal`, `/tone clear`, `/tone casual`, `/tone auto` (default): how formal translations are. Auto matches each speaker but never gets more casual than they wrote. Thai translations leave out ครับ/ค่ะ, since Foxi can't know the speaker's gender.
- Answers LINE at once, then translates in the background and replies with the free reply token.
- A rich menu in the 1:1 chat: Add to group, How it works, Languages, Pricing, Upgrade, Help.
- Free plan: 2 languages and 50 translations per group per day (resets at midnight Thailand time). Pro: 5 languages, unlimited.
- Greets people who add Foxi as a friend, and introduces itself when added to a group.

## Privacy

Foxi stores only each chat's language setting, plan, and a daily counter in Cloudflare KV. Message text is translated by Workers AI inside Cloudflare and is never stored or logged by the Worker.

## Setup

1. Install: `npm install`
2. In the [LINE Developers console](https://developers.line.biz/console/), create a Messaging API channel for your LINE Official Account. Copy the **Channel secret** and issue a **Channel access token (long-lived)**.
3. Store the two secrets in Cloudflare (each command asks you to paste the value):
   ```bash
   npx wrangler secret put LINE_CHANNEL_SECRET
   npx wrangler secret put LINE_CHANNEL_ACCESS_TOKEN
   ```
4. Deploy: `npm run deploy`
5. In the LINE console, set the webhook URL to `https://foxitranslate.com/webhook`, turn on **Use webhook**, and press **Verify**. In the LINE Official Account Manager, turn on **Allow bot to join group chats** and turn off auto-reply messages.

6. Upload the brand images:
   - Rich menu: nothing to do. After the first signed webhook from LINE (press **Verify** in the LINE console), the Worker uploads the three menus in `assets/line/richmenu-{en,th,my}.png` with its own token, makes English everyone's default, and shows each person the Thai or Myanmar menu when their LINE app is in that language (linked when they follow Foxi or write to it). After changing the image or tiles, bump `RICH_MENU_VERSION` in `src/richmenu.ts` and redeploy.
   - Profile image (`assets/line/profile.png`, 640×640) and cover (`assets/line/cover.png`, 1080×878): LINE has no API for these, so upload them in the LINE Official Account Manager under Settings > Account settings.

   The images are drawn from `brand/*.html` (brand kit board 07). After editing those, run `npm run render:brand` (needs Google Chrome).

## Website

**Coming-soon mode** is on (`COMING_SOON` in `wrangler.jsonc`): every page except Privacy and Terms shows a coming-soon page with Add on LINE, in English, Thai and Myanmar. Set it to `"0"` and run `npx wrangler deploy` to bring the full site back.

- Website: every page in English, Thai (`/th/…`) and Myanmar (`/my/…`): home, `/how-it-works`, `/features`, `/use-cases`, `/pricing`, `/faq`, `/privacy`, `/terms`. All are built from the brand kit designs in `design/` by `python3 -I scripts/build-site.py`, which adds SEO tags, hreflang, structured data and the sitemap, and corrects claims that aren't true yet (Pro on sale). Thai and Myanmar text for the inner pages lives in `scripts/i18n/<page>.json`; the build stops if a design changes and a piece of text has no translation (re-extract the English list to `<page>.en.json` and translate the new pieces). The owner name for the legal pages comes from `scripts/legal.json`. New pages also go in the page list in `src/index.ts`.
- Share images `og-image{,-th,-my}.png` come from `brand/og*.html` via `scripts/render-brand.sh`.

- Files live in `public/`. The landing pages are templates: the Worker fills in `%%LINE_ADD_URL%%`, `%%LINE_ID%%` and `%%LINE_QR%%` from LINE's own record of the bot's ID (cached 6 hours), so the add-friend link and QR code are always right.
- `www.foxitranslate.com` redirects to `foxitranslate.com`. The old `*.workers.dev` address keeps working.
- Set `CONTACT_EMAIL` under `vars` in `wrangler.jsonc` to turn on the Business "Contact us" button.
- Pro shows "Coming soon" until payments exist. Prices (฿249 a month, ฿2,490 a year) come from the brand kit and live in `public/index.html`.
- The privacy policy and terms describe what the code actually does. Have them reviewed before you start charging.

## Development

```bash
npm test            # unit tests
npm run typecheck
npm run dev         # local Worker; put secrets in .dev.vars (see .dev.vars.example)
# With DEV_ROUTES=1 in .dev.vars, try a translation without LINE:
curl -X POST localhost:8787/dev/translate -H 'content-type: application/json' \
  -d '{"text":"พรุ่งนี้เข้างาน 8 โมงเช้านะครับ","targets":["th","en","zh"]}'

```

## Upgrading a group to Pro

Payments aren't built yet. To upgrade a group by hand, set its plan in KV:

```bash
npx wrangler kv key put --binding FOXI_KV "plan:<groupId>" pro --remote
```

## Code map

| File | Role |
| --- | --- |
| `src/index.ts` | Hono app: checks the LINE signature, hands events to the bot |
| `src/bot.ts` | What Foxi does for each event |
| `src/translate.ts` | Workers AI translation (SEA-LION, m2m100 backup) and prompt |
| `src/text.ts` | Emoji-only check and script-based language guess |
| `src/commands.ts` | `/lang`, `/on`, `/off`, `/help` parsing |
| `src/messages.ts` | Everything Foxi says |
| `src/store.ts` | KV settings and daily usage |
| `src/plans.ts` | Free and Pro limits |
| `src/richmenu.ts` | Installs the rich menu on LINE, once per version |
| `src/site.ts`, `public/` | The website at foxitranslate.com |
| `brand/`, `assets/line/` | LINE image sources and rendered PNGs |

## Admin dashboard (admin.foxitranslate.com)

Usage counts for the owner: groups joined and removed, translations per day, language pairs,
business types, free-limit hits, week-one retention, and a groups table with CSV export.

- **What's counted:** daily counts in the D1 database `foxi-stats` (`migrations/`). No message
  text, names or photos. Groups are stored as a keyed hash of their LINE ID (`src/stats.ts`), so
  the database never holds the ID itself. Counting can fail without affecting translation.
- **Page:** built from the canvas design with `python3 scripts/build-admin.py`
  (`design/admin.dc.html` + `scripts/admin-page.js` → `src/admin-page/page.html`, bundled into the
  Worker so it's never a public file). Rebuild after changing either.
- **Sign-in:** Cloudflare Access. The admin site answers `503 locked` until both
  `ACCESS_TEAM_DOMAIN` and `ACCESS_AUD` are set; after that every request's Access token is
  checked in the Worker as well (`src/access.ts`).
- **Database changes:** add a file to `migrations/`, then
  `npx wrangler d1 migrations apply foxi-stats --remote`.
- **Local preview:** put `DEV_ROUTES=1` in `.dev.vars`, run
  `npx wrangler dev --local-upstream admin.localhost`, open http://admin.localhost:8787/.

## Problem alerts (LINE)

Foxi messages the owner on LINE when the main AI model fails (backup used), both models fail,
LINE refuses a reply, an event crashes, or the rich menu, counting or nightly clean-up fails.
At most one alert per kind every 6 hours (`src/alerts.ts`); the next one says how many were skipped.
Alerts carry error codes only, never message text. Each alert uses one LINE push message.

To link: admin dashboard → **Settings / LINE alerts** → **Connect LINE alerts**, then send the
`/alerts 123456` it shows to Foxi in a one-to-one chat. `/alerts test` sends a test, `/alerts off` stops.

## Feedback (/feedback)

Anyone in a chat can type `/feedback` and a note. Foxi forwards it to the owner's LINE (the account
linked for alerts) with the chat's dashboard code, group type and languages, never names. The note
isn't stored or translated. Up to 3 notes per chat per day.


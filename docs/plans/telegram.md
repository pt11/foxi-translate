# Foxi on Telegram

Planned 18 December 2026. Status: steps 1 (shared core) and 2 (Telegram MVP) done 18 December 2026. The bot exists: @FoxiTranslateBot, privacy mode off, token saved as the `TELEGRAM_BOT_TOKEN` secret.

## Why

- **No message quota or fees.** The Telegram Bot API is free. There are only speed limits (about 20 messages a minute in one group, about 30 a second overall), far above normal chat. LINE's Reply API becomes capped from 1 February 2027 (25,000 replies a month free, then ฿5,000 a month through a LINE agency), so Telegram is a second home that never runs into that cap.
- **Myanmar uses Telegram a lot.** Many Myanmar workers, families and communities already chat on Telegram. In Thailand LINE still leads, so Telegram adds to LINE and doesn't replace it.
- **Voice is easy.** Voice notes download with one call (`getFile`), so voice translation fits well.

## Goals

- Foxi in Telegram groups does what it does in LINE groups: translates every message into the group's languages, with the same commands, group types, tones, Free limit and plans.
- One Foxi: the translation, commands, limits and stats are written once and shared by LINE and Telegram.
- The LINE bot keeps working exactly as it does now while this is built.

**Not goals (for now):** Telegram channels, inline mode (`@FoxiBot text` in any chat), and paid Pro on Telegram before Pro exists on LINE.

## How the LINE features map to Telegram

| LINE today | Telegram |
|---|---|
| Webhook to the Cloudflare Worker (`/webhook`, signed by LINE) | Webhook to the same Worker at `/telegram/webhook`, checked with the `X-Telegram-Bot-Api-Secret-Token` header set by `setWebhook` |
| Reply with a reply token | `sendMessage` with `reply_parameters` pointing to the original message, so the translation sits under it |
| Flex cards (Welcome, Free limit, /help, Settings saved) | Messages formatted in Telegram HTML with an inline keyboard (buttons) under them |
| Rich menu in the one-to-one chat | The command list (`setMyCommands`) shown in the chat's Menu button, in each language Telegram supports (`language_code`) |
| Group settings (LIFF page) | First: inline buttons in the chat (tap languages, tone, type; Foxi edits its own message as you tap). Later: a Telegram Mini App that reuses the LIFF settings page, signed in with Telegram `initData` checked on the Worker |
| Commands `/lang`, `/type`, `/tone`, `/off`, `/on`, `/help`, `/feedback`, `/alerts` | The same commands; Telegram also sends `/lang@FoxiBot`, so the parser strips `@botname` |
| Foxi joins or leaves a group (join/leave events) | `my_chat_member` updates |
| Owner's problem alerts and feedback on LINE | Unchanged: they stay on the owner's LINE |
| Pro payments (not built) | Digital goods sold inside Telegram are expected to use Telegram Stars. Decide later: Stars, or a payment link on foxitranslate.com |

**Telegram catch:** in groups, a bot sees only commands and replies to itself unless its **privacy mode** is off. Foxi needs privacy mode off (BotFather `/setprivacy` → Disable), or it can't translate anything. The welcome message should say so if Foxi finds it can't see messages.

## Build order

Each step is usable and tested on its own.

### Step 1: Shared core (refactor, nothing visible changes): done

Built as `src/core.ts` (`handleIncoming(incoming, chat, reply, deps)`, `applySettingsFromOutside`) and `src/bot.ts` as the LINE adapter (`toLine` renders cards as Flex). Cards are abstract (`{ card: "welcome" | "help" | "limit" | "settingsSaved", … }`); text replies carry `quote: true` for translations.

- Split `src/bot.ts` into a platform-free core (commands, translation, limits, group types, tone, stats, memberships) and a LINE adapter (webhook parsing, reply and push, Flex cards, rich menu, LIFF links).
- The core talks to the platform through one interface: send a reply under a message, send a card (as an abstract card the adapter renders: Flex on LINE, HTML plus buttons on Telegram), and say which chat kind it is.
- Chat IDs in storage get a platform prefix for Telegram (`tg:-100123…`); LINE IDs stay as they are, so no LINE data moves.
- Done when all existing tests pass unchanged and LINE works as before.

### Step 2: Telegram MVP: done

Built as `src/telegram.ts` (API, webhook secret, HTML rendering of cards) and `src/telegramBot.ts` (adapter). The webhook secret is derived from the bot token, so there is no second secret. `setWebhook` and `setMyCommands` run from `/health`, the LINE webhook and the daily cron until they succeed once (KV flag `tg-setup:…`). A group that upgrades to a supergroup keeps its settings. Stats: `chats.platform` (migration 0002); the dashboard shows LINE and Telegram group counts and an app label per group.

- `/telegram/webhook` route, the secret header check, and `setWebhook` at deploy (or one-off script).
- Translation in groups and supergroups, replying under each message; the same daily Free limit per group.
- All commands, the welcome message when Foxi is added, the /help message and the Free limit message, in the group's languages (reusing `src/cardText.ts`).
- One-to-one chat: same rule as LINE: never translates; help, pricing and how to add Foxi to a group.
- Stats and the admin dashboard split by platform (LINE / Telegram).
- Tests: webhook parsing, `@botname` commands, reply threading, limit, welcome on `my_chat_member`.

### Step 3: Group settings with buttons
- `/settings` (and a Settings button on the welcome and help messages) shows the group's languages, tone and type as inline buttons; taps arrive as `callback_query`, Foxi saves and edits the message.
- Anyone in the group can change settings, as on LINE. (Option to limit to group admins later, since Telegram tells us who is an admin.)

### Step 4: Voice notes (both platforms)
- Built once in the core: download the voice note, speech to text with Workers AI, translate, reply with the original text and the translations.
- Counts as one translation against the Free limit.
- Test Myanmar speech-to-text on real voice notes before promising it: Burmese is the weakest language for speech-to-text.

### Step 5: Telegram Mini App
The same pages as the LINE app (`public/liff/`), opened inside Telegram. One codebase: the page checks whether it is running in LINE (`liff`) or Telegram (`window.Telegram.WebApp`) and uses the matching sign-in and buttons. UI below.

## Mini App UI

**How it opens**
- From a group: the Settings button on Foxi's welcome, help and settings-saved messages opens `https://t.me/FoxiTranslateBot/app?startapp=<signed group code>`. The group code is the same signed code as LINE's Group settings links (`src/groupLink.ts`), so nobody can edit the link to reach another group.
- From the one-to-one chat: the Menu button (`setChatMenuButton`, type web_app) opens the Mini App with no group, which shows "Which group?".
- Sign-in: Telegram passes `initData`; the Worker checks its signature with the bot token (HMAC, as Telegram documents) and that it is less than a day old, then checks with `getChatMember` that the person is in the group. The page never decides this itself, as on LINE.

**Look**
- Foxi's brand, not Telegram's colours: dark background `#0A0A0A`, cards `#1C1C1C`, yellow `#FFEA00`, same fonts as the LINE pages. Call `WebApp.setHeaderColor("#0A0A0A")` and `setBackgroundColor("#0A0A0A")` so Telegram's own top bar matches.
- Use Telegram's own controls where they exist: the **Main button** (Telegram's big button at the bottom) for Save, the **Back button** (top left) to go back a screen, and `HapticFeedback` on taps. No footer button of our own, so it feels native.
- Respect the safe areas (`contentSafeAreaInset`), and call `WebApp.expand()` so settings open full height.
- Language: the person's Telegram `language_code`, same 6 page languages as LINE (TH, MY, EN, zh, zh-TW, JA), with the language picker at the top.

**Screen 1: Group settings** (same as LINE)
```
┌──────────────────────────────────┐
│ ←  Group settings     [English ▾]│  Telegram Back button, our picker
│ (BN) Bang Na Warehouse Team  Free│
│      24 members                  │
│ Languages            2 of 2 Free │
│ [ไทย TH ✓] [မြန်မာ MY ✓] [English]│  chips, yellow when on
│ [简体中文] [+ 14 more]            │
│ Tone                             │
│ ( Auto | Formal | Clear | Casual)│  segmented
│ Foxi matches each person's tone… │
│ Group type                       │
│ [ Logistics                    ▾]│
├──────────────────────────────────┤
│      [ Save and post in group ]  │  Telegram Main button (yellow)
└──────────────────────────────────┘
```
- Save: the page sends the change to the Worker (`POST /tg/api/apply` with `initData`); Foxi saves it and posts the Settings saved message in the group, naming who changed it. On Telegram the person can't post as themselves from a Mini App, so Foxi always posts, as it does now for menu changes on LINE.
- After saving: "Saved. Foxi posted the change in Bang Na Warehouse Team." with Close (`WebApp.close()`) and "Choose another group".

**Screen 2: Which group?** (opened from the Menu button)
```
┌──────────────────────────────────┐
│ Which group?                     │
│ Pick the group to change.        │
│ ┌──────────────────────────────┐ │
│ │ (BN) Bang Na Warehouse Team  │ │
│ │      24 members              │ │
│ └──────────────────────────────┘ │
│ ┌──────────────────────────────┐ │
│ │ (F)  Family 🏠   6 members    │ │
│ └──────────────────────────────┘ │
│ [ Add Foxi to a group ]          │  opens t.me/FoxiTranslateBot?startgroup=1
└──────────────────────────────────┘
```
- The list: groups Foxi has seen this person write in (same rule as LINE), each checked with `getChatMember`.
- No groups yet: the fox, "No groups yet", and Add Foxi to a group as the Main button.

**Screen 3: Commands** (same as LINE's Commands page)
- Every command with what it does, language codes and group types; opened from the help message's How it works button (`?startapp=commands`).

**Message screens** (same wording as LINE where it applies): link not valid, not in this group, Foxi removed from this group (Add Foxi again), something went wrong (Try again). "Open this in LINE" becomes "Open this in Telegram" with a QR code for computers.

**Not on Telegram:** the LIFF Translate screen (type, translate, post as yourself) is a LINE workaround for the Reply API cap. Telegram has no cap, so Foxi just translates in the group.

### Step 6: Website, Privacy and Terms
- Add Telegram to the website (Add to Telegram button next to Add on LINE, FAQ) in English, Thai and Myanmar.
- **Before launch:** the privacy policy and terms must say Foxi also runs on Telegram, what it stores there (the same as LINE: group settings and usage counts, never message text) and that Telegram's own terms apply.

## What the owner does

- Create the bot with **@BotFather**: name and username (for example @FoxiTranslateBot), description, profile picture.
- In BotFather, turn **privacy mode off**: `/setprivacy` → pick the bot → Disable.
- Save the bot token as a Cloudflare secret, in your own terminal (never paste it into a chat):

  ```bash
  npx wrangler secret put TELEGRAM_BOT_TOKEN
  ```

- Decide later: how Pro is paid on Telegram (Telegram Stars or a payment link).

## Open questions

- Who may change a Telegram group's settings: anyone (as on LINE) or only group admins?
- Should the Telegram bot launch with Free only, before Pro exists on LINE?
- Language of the bot's one-to-one menu: Telegram's `language_code` per person, as LINE's app language is used now.

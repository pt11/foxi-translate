# Phase 2 (LIFF group settings) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Anyone in a group can open Group settings from a Foxi card, tap languages, tone and group type, and apply them; everyone gets a 6-tile Free rich menu in their LINE language.

**Architecture:** Cards in a group carry a LIFF link with a signed group code. The LIFF page (static files in `public/liff/`) asks the Worker for that group's settings (`GET /liff/api/group`), checking the person's LIFF access token and that they and Foxi are in the group. **Apply** posts one combined command (`/lang th my · /type logistics · /tone clear`) into the chat as the person with `liff.sendMessages`; the bot applies it like typed commands and answers with card 4 Settings saved. Three rich menus (EN, TH, MY) are installed once; each person is linked to one by their LINE language when they follow Foxi or write to it one-to-one.

**Tech Stack:** Cloudflare Worker (Hono, TypeScript), KV, LINE Messaging API, LIFF SDK v2 (`https://static.line-scdn.net/liff/edge/2/sdk.js`), vitest, headless Chrome for menu images (`scripts/render-brand.sh`).

**Spec:** [liff.md](liff.md), [flex-messages.md](flex-messages.md), roadmap [README.md](README.md) Phase 2. Designs: canvas "Foxi Translate brand kit" (artifact `de8d4661-d0ad-4695-9bec-3a4f5aade2f9`), files `project/LiffSettings.dc.html` (screen 1), `LiffApplied.dc.html` (screen 2), `LiffNotMember.dc.html` (C), `LiffRemoved.dc.html` (D), `LiffOutsideLine.dc.html` (E), `FlexApplied.dc.html` (card 4), `LineMenu{En,Th,My}Free.dc.html` (menus). Read the current version from the canvas before building each screen.

## Global Constraints

- Decided 13 Dec 2026: **no screen B**. Foxi does not remember which groups a person writes in. Group settings opens only from inside a group (card buttons, /help). No new personal data is stored; the Privacy page does not change.
- LIFF screens speak **en, th, my, zh, zh-tw, ja**. `lo` falls back to `th`; every other language to `en`. A language switch sits in the "…" menu.
- Rich menu: the **6-tile Free set** in EN, TH, MY. Tiles in order (3 columns × 2 rows): Add to group (yellow), Group settings, Upgrade / How it works, Pricing, Help. Size 2500 × 1686.
- Menu language comes from the person's LINE app language: `th` → TH, `my` → MY, anything else → EN. People Foxi hasn't linked yet see the EN menu (default for all users).
- Commands keep working exactly as today; LIFF only posts commands.
- Settings changes are always visible in the group: they are posted as the person's own message.
- Plan limits stay in `src/plans.ts`: Free 2 languages, Pro 5. The LIFF page never lets a Free group pick more than 2.
- LIFF is **off until configured**: with `LIFF_ID` unset, cards keep their website buttons and `/liff/api/*` returns 404.
- Never trust a group ID from the page: the group comes only from the signed code; the person only from their verified LIFF access token.
- Never log tokens, message text or names.
- Coming-soon mode (`COMING_SOON`) must not affect `/liff/` or `/liff/api/*`.

## Review Focus

1. **A garbage or edited `g` code** → the page shows screen C's "link isn't valid" wording and the API answers `{ state: "badLink" }` with status 200, never a 500. (Task 1 and Task 4 tests.)
2. **The person said no to "send messages" on LINE's permission screen, or `sendMessages` fails** → the page shows the commands with **Copy** and "paste this in your group"; nothing is lost. (Task 5 test on `applyOutcome`.)
3. **A Free group that has 3 languages (left over from Pro)** opens settings → it sees its 3 languages but must reduce to 2 before Apply is enabled. (Task 5 test on `canApply`.)
4. **A combined command with one bad part** (`/lang th xx · /tone formal`) → nothing changes and Foxi answers with the usual error for the bad part. (Task 2 test.)
5. **A card forwarded into another group** → whatever is applied lands only in the chat where it's posted, visibly, as with typed commands. The page shows the group name it read, so a mismatch is noticeable. No extra test beyond Task 2's "applies to the chat it was posted in".

---

### Task 1: Signed group codes

**Files:**
- Create: `src/groupLink.ts`
- Test: `test/groupLink.test.ts`

**Interfaces:**
- Produces: `signGroup(groupId: string, secret: string): Promise<string>`; `readGroup(code: string, secret: string): Promise<string | null>`; `settingsUrl(liffId: string, code: string): string` → `https://liff.line.me/<liffId>?g=<code>`.

- [ ] **Step 1: Write the failing tests** `round-trips a group id`, `rejects an edited id or signature` (change one character of each half → `null`), `rejects garbage` (`""`, `"abc"`, `"a.b.c"` → `null`), `builds the LIFF link`.
- [ ] **Step 2:** `npx vitest run test/groupLink.test.ts` → FAIL (module missing).
- [ ] **Step 3: Implement.** Code = `base64url(groupId) + "." + base64url(first 16 bytes of HMAC-SHA256(key, groupId))`, where `key = HMAC-SHA256(secret, "foxi-group-link")` (separate from the stats hash key). Compare signatures in constant time. No expiry: cards stay in chat history.
- [ ] **Step 4:** tests pass; `npx tsc --noEmit` clean.
- [ ] **Step 5:** commit `"Signed group codes for Group settings links"`.

### Task 2: Combined settings command and card 4 Settings saved

**Files:**
- Modify: `src/commands.ts`, `src/bot.ts`, `src/cards.ts`, `src/cardText.ts`
- Test: `test/commands.test.ts`, `test/bot.test.ts`, `test/cards.test.ts`

**Interfaces:**
- Produces: `parseSettings(text: string): { langs?: string[]; type?: GroupType | null; tone?: Tone } | { error: Command } | null` — only for text made of 2 or more commands joined by `" · "`, each one `/lang …`, `/type …` or `/tone …`; `{ error }` carries the first invalid part's parsed command (so the bot reuses its existing error reply); `null` when it isn't a combined command.
- Produces: `settingsSavedCard(cardLangs: string[], s: { langs: string[]; type: GroupType | null; tone: Tone; plan: Plan }, settings?: string): Card` (button **Change settings** → `settings` URL when given, otherwise no footer).
- New `CardText` keys (all 22 languages, same rules as Phase 1): `savedLabel` ("SETTINGS SAVED"), `savedTitle` ("Foxi is set up"), `savedLanguages` ("Languages"), `savedType` ("Group type"), `savedTone` ("Tone"), `savedPlan` ("Plan"), `savedFree` ("Free · {n} a day"), `savedPro` ("Pro"), `savedNote` ("Anyone in the group can change these."), `changeSettings` ("Change settings"), `groupSettings` ("Group settings"), `savedAlt` ("Foxi: settings saved").

- [ ] **Step 1: Write the failing tests.**
  - commands: `"/lang th my · /type logistics · /tone clear"` → `{ langs: ["th","my"], type: "logistics", tone: "clear" }`; `"/type none · /lang en"` → `{ type: null, langs: ["en"] }`; `"/lang th xx · /tone formal"` → `{ error: { kind: "setLanguages", … unknown: ["xx"] } }`; `"/lang th my"` (single) → `null`; `"hello · world"` → `null`.
  - bot: combined command in group G1 sets langs, type and tone on G1 (type first, then tone, so the explicit tone wins) and replies with one card whose `altText` is `CARD_TEXT[first group language].savedAlt`; a Free group sending 3 languages gets the existing `tooManyLanguages` text and nothing changes; a bad part changes nothing.
  - cards: `settingsSavedCard(["th","my"], { langs:["th","my"], type:"logistics", tone:"clear", plan:"free" })` shows the languages as tags `TH · MY` (like the Welcome card), the type as `logistics`, the tone as `clear`, `CARD_TEXT.th.savedFree` with 50, and no "unlimited".
- [ ] **Step 2:** run them → FAIL.
- [ ] **Step 3: Implement.** In `handleEvent`, check `parseSettings` before `parseCommand`. Apply with the existing store calls and the same stats call as single commands. Write the 12 new keys in all 22 languages in `src/cardText.ts` (the completeness test in `test/cards.test.ts` enforces it).
- [ ] **Step 4:** all tests pass.
- [ ] **Step 5:** commit `"Combined settings command and the Settings saved card"`.

### Task 3: Cards open Group settings

**Files:**
- Modify: `src/cards.ts`, `src/bot.ts`
- Test: `test/cards.test.ts`, `test/bot.test.ts`

**Interfaces:**
- Consumes: `signGroup`, `settingsUrl` (Task 1).
- Produces: `welcomeCard(current, settings?)`, `helpCard(langs, settings?)` — when `settings` is given, the yellow button is **Group settings** (`groupSettings` key, second language under it) opening it, and the website link becomes a second, text-only yellow link button. `limitCard` is unchanged (its button stays See Pro). `BotDeps.settingsUrl?: (chatId: string) => Promise<string | null>` — the bot calls it only for `kind === "group"`.

- [ ] **Step 1: Write the failing tests:** with `settings = "https://liff.line.me/X?g=c"`, `links(helpCard(["th"], settings))` equals `[settings, "https://foxitranslate.com/th/how-it-works"]`; without it, Phase 1 behaviour is unchanged (existing tests); the bot passes a settings link in a group and none in a one-to-one chat.
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** pass. **Step 5:** commit `"Welcome and help cards open Group settings"`.

### Task 4: LIFF API: who is asking, about which group

**Files:**
- Create: `src/liffApi.ts`
- Modify: `src/index.ts`, `src/env.ts`, `wrangler.jsonc`
- Test: `test/liffApi.test.ts`

**Interfaces:**
- Consumes: `readGroup` (Task 1), `Store`, `PLAN_LIMITS`.
- Produces: `groupSettingsFor(input: { accessToken: string; code: string }, deps: { fetch: typeof fetch; botToken: string; secret: string; channelId: string; store: Store }): Promise<GroupSettingsResponse>` where
  `GroupSettingsResponse = { state: "ok"; group: { name: string; members: number | null }; settings: { langs: string[]; tone: Tone | null; type: GroupType | null; plan: Plan; maxLanguages: number } } | { state: "badLink" | "notMember" | "removed" | "signedOut" }`.
- Route: `GET /liff/api/group?g=<code>` with `Authorization: Bearer <LIFF access token>` → JSON, status 200 for every state; 404 when `LIFF_ID` is unset.
- New vars in `wrangler.jsonc`: `LIFF_ID` and `LIFF_CHANNEL_ID` (both public; empty strings until the owner creates the LIFF app).

- [ ] **Step 1: Write the failing tests** with a fake `fetch`:
  - token check: `GET https://api.line.me/oauth2/v2.1/verify?access_token=…` must return `client_id === channelId` and `expires_in > 0`, else `signedOut`;
  - person: `GET https://api.line.me/v2/profile` with the access token → `userId`;
  - bad code → `badLink` (before any LINE call about the group);
  - Foxi not in the group: `GET /v2/bot/group/{id}/summary` 404 or 403 → `removed`;
  - person not in the group: `GET /v2/bot/group/{id}/member/{userId}` 404 → `notMember`;
  - ok: name from summary, `members` from `GET /v2/bot/group/{id}/members/count` (null if that call fails), settings from the store, `maxLanguages` from `PLAN_LIMITS`.
- [ ] **Step 2:** FAIL. **Step 3:** implement; wire the route in `src/index.ts` above `app.notFound`. **Step 4:** pass; `tsc` clean. **Step 5:** commit `"LIFF API: a group's settings for its members"`.

### Task 5: The LIFF page

**Files:**
- Create: `public/liff/index.html`, `public/liff/app.js` (DOM, LIFF calls), `public/liff/logic.js` (pure functions, ES module), `public/liff/text.js` (UI words in en, th, my, zh, zh-tw, ja)
- Test: `test/liffLogic.test.ts` (imports `../public/liff/logic.js`)

**Interfaces:**
- Consumes: `GET /liff/api/group` (Task 4); combined command format (Task 2).
- Produces (logic.js): `pickUiLanguage(lineLang: string): "en"|"th"|"my"|"zh"|"zh-tw"|"ja"`; `commandFor(before, after): string` — only the parts that changed, in the order `/lang`, `/type`, `/tone`, joined by `" · "` (empty string if nothing changed); `canApply(after, maxLanguages): boolean` (1 to `maxLanguages` languages and something changed); `applyOutcome(error: unknown | null): "sent" | "copy"`.

- [ ] **Step 1: Write the failing tests:** `pickUiLanguage("lo")` → `"th"`, `("zh-Hant")` → `"zh-tw"`, `("ko")` → `"en"`; `commandFor` for a languages-only change → `"/lang th my"`, for all three → `"/lang th my · /type logistics · /tone clear"`, type removed → includes `"/type none"`; `canApply` false for 3 languages on Free, 0 languages, or no change; `applyOutcome(new Error())` → `"copy"`.
- [ ] **Step 2:** FAIL. **Step 3: Implement** to match the canvas screens at 390 px wide, in the brand look (background `#0A0A0A`, accent `#FFEA00`, cards `#1C1C1C`, Archivo 800 headings, Inter / Noto Sans Thai / Noto Sans Myanmar / Noto Sans JP body):
  - not in LINE (`!liff.isInClient()`) → screen E (Open in LINE button = the same `liff.line.me` link; QR of it for computers);
  - no `g` (opened from the rich menu) → a short screen: "Open Group settings from your group: type /help and tap Group settings";
  - API states → screen 1 (`ok`), C (`notMember`, and `badLink` with its own sentence), D (`removed`), sign in again (`signedOut` → `liff.login()`);
  - screen 1: group name and member count, language chips for all 22 languages with native names (current ones on; "Free: 2 · Pro: up to 5" hint), tone (4), group type (11 + none), the command preview, **Apply in group**;
  - Apply → `liff.sendMessages([{ type: "text", text: commandFor(...) }])` then `liff.closeWindow()`; on error, or when `liff.getContext().type` isn't `"group"`, show the command with **Copy** (`applyOutcome`);
  - `<meta name="robots" content="noindex">`.
- [ ] **Step 4:** tests pass. Check the page in the browser pane at 360 and 390 px with a stubbed `liff` object and API (`?mock=ok|notMember|removed|outside`, honoured only on `localhost`).
- [ ] **Step 5:** commit `"Group settings LIFF page"`.

### Task 6: Rich menus per person

**Files:**
- Create: `brand/richmenu-en.html`, `brand/richmenu-th.html`, `brand/richmenu-my.html` (from the canvas `LineMenu{En,Th,My}Free` designs); `assets/line/richmenu-{en,th,my}.png`
- Modify: `scripts/render-brand.sh`, `src/richmenu.ts`, `src/bot.ts`, `src/messages.ts`, `src/index.ts`
- Test: `test/richmenu.test.ts`, `test/bot.test.ts`

**Interfaces:**
- Produces: `RICH_MENU_VERSION = "2"`; `richMenuDefinition(lang: "en"|"th"|"my")` (names `foxi-free-en|th|my`; tiles `add`, `settings`, `upgrade`, `how`, `pricing`, `help`, postback `menu=<tile>`); `ensureRichMenus(deps & { images: Record<"en"|"th"|"my", ArrayBuffer> })` installs all three, sets EN as default for all users, deletes old `foxi-main` and older `foxi-free-*` menus, and stores `{en, th, my}` ids in KV `richmenu:v2`; `menuLanguage(lineLanguage: string | null): "en"|"th"|"my"`; `linkMenu(userId, lang, deps)` → `POST /v2/bot/user/{userId}/richmenu/{id}`, skipped when `GET /v2/bot/user/{userId}/richmenu` already returns that id. Nothing per person is stored.
- `BotDeps.linkMenu?: (userId: string) => Promise<void>`, called on `follow` and on one-to-one text messages; its failures are caught and alerted like stats.
- New postback `menu=settings` → `say.MENU_SETTINGS` (English and Thai, like the other tile answers): how to open Group settings from a group.

- [ ] **Step 1: Write the failing tests:** definitions have 6 areas covering 2500 × 1686 with no gaps; `menuLanguage("th")` → `"th"`, `("my")` → `"my"`, `("ja")` → `"en"`, `(null)` → `"en"`; install order and calls with a fake fetch (3 creates, 3 image uploads, default = EN id, old menus deleted, KV written once); `linkMenu` skips when already linked; the bot calls `linkMenu` on follow and one-to-one messages, not in groups; `menu=settings` gets an answer and old `menu=lang` still does.
- [ ] **Step 2:** FAIL. **Step 3:** implement; render the images with `sh scripts/render-brand.sh` and look at each PNG. **Step 4:** pass. **Step 5:** commit `"Rich menus per person: Free set in English, Thai and Myanmar"`.

### Task 7: Switch on, deploy, docs

**Files:**
- Modify: `wrangler.jsonc` (`LIFF_ID`, `LIFF_CHANNEL_ID` from the owner), `docs/plans/README.md`, `docs/plans/liff.md`, `README.md`

- [ ] **Step 1:** with `LIFF_ID` still empty, run `npx tsc --noEmit` and `npx vitest run` (all pass), deploy, and check that cards keep website buttons and `/liff/api/group` returns 404. The new rich menus go live at the next signed webhook.
- [ ] **Step 2:** when the owner sends the LIFF ID and channel ID, set both vars, deploy, and confirm `/liff/` loads and `/liff/api/group` without a token returns `{ state: "signedOut" }`.
- [ ] **Step 3:** owner tests in a real group: Welcome card → Group settings → change languages → Apply → commands posted as them → card 4. Also: open the link in a normal browser (screen E), and from the rich menu tile.
- [ ] **Step 4:** update the docs (Phase 2 marked live, screen B noted as not built by decision, the console settings used), commit `"Phase 2 live: Group settings"`, push.

## Owner setup in the LINE Developers console (in parallel with Tasks 1–6)

1. Open the **same provider** as the Foxi Translate Messaging API channel (LINE user IDs differ between providers, so it must be the same one).
2. **Create a channel → LINE Login.** Name: Foxi Translate. App type: **Web app**. Region: Thailand.
3. In the new channel: **LIFF → Add**.
   - Size: **Full**
   - Endpoint URL: `https://foxitranslate.com/liff/`
   - Scopes: **profile** and **chat_message.write** (not openid)
   - Add friend option: **On (normal)**
   - Scan QR: off. Module mode: off.
4. Set the LINE Login channel to **Published** (top of the channel page), or only its admins and testers can open the LIFF page.
5. Send Claude the **LIFF ID** (looks like `2001234567-AbCdEfGh`) and the LINE Login **Channel ID** (a number). Both are public, so they're fine to paste. Never paste the channel secret.

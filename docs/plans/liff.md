# LIFF app (group settings, plan, usage, top-ups) and rich menus: design

Status: Group settings and the per-person Free menus are live (13 December 2026). My groups and the payer pages come with paid Pro (Phase 3).

Part of the roadmap: [README.md](README.md). The plan rules (allowance, top-ups, upgrading and downgrading) are in [plan.md](plan.md); the cards Foxi sends are in [flex-messages.md](flex-messages.md).

## Why

- **Setup is the hardest step for a new group.** Typing `/lang th my` correctly is where people get stuck. Tapping flags is easier.
- **Payers need one place for their plan.** People paying for Pro or Business need to see usage, pay, top up and get receipts without leaving LINE.
- **Pro is sold per group.** A group has many members, so Foxi must know which person pays for which group. LIFF identifies the LINE user without any sign-up or password.

## Goals

- Group settings for **everyone** (Free and paid): languages, tone and group type, by tapping.
- For payers: plan, usage, top-ups, renew or cancel, receipts and tax invoices.
- Everything opens inside LINE.

## Non-goals

- Accounts, emails or passwords.
- Replacing the commands: they keep working as today.
- A web dashboard outside LINE (the owner's admin dashboard stays separate).

## Anti-goals (a failure even if it "works")

- Settings changing silently: group members must always see what changed and who changed it.
- Anything about money shown to the whole group (see [plan.md](plan.md)).

## Approaches considered

For changing settings from LIFF:

1. **LIFF posts the command into the group as the user (`liff.sendMessages`) (chosen).** For example, Apply sends `/lang th my`, and Foxi handles it as if typed. It reuses the existing command handling and plan limits (Free has 2 languages, Pro has 5), and the group sees the change and who made it. It needs the LIFF opened from that group's chat and the `chat_message.write` scope.
2. **LIFF changes settings directly through the Worker API.** It works from anywhere, but it's a second way to change settings to keep in sync. It also needs its own rules on who may change a group, and the group doesn't see it unless Foxi announces it.
3. **Show the command with a Copy button only.** This is the simplest but the weakest help. It's kept as the fallback for when 1 isn't possible (LIFF opened from the rich menu or outside the group).

## Design

### Opening it
- A "My plan" / "Settings" tile on the rich menu (one-to-one chat).
- Links Foxi posts in a group: "Group settings", "Upgrade this group", "Top up". These open the LIFF page for that group.
- The link must carry the group safely. Foxi signs a short token naming the group, and the Worker checks it. Never trust a group ID from the page itself.

### Rich menu (one per person)
- **Six menus:** English, Thai and Myanmar, each in a Free and a Paid version. They're on the canvas's LINE assets page.
- **Free:** Add to group (yellow), Group settings, Upgrade, How it works, Pricing, Help.
- **Paid:** My plan (yellow), Top up, Add to group, Group settings, How it works, Help.
- **Who gets which:** Foxi links a menu to each person, which is free and uses no message quota.
  - The language comes from the person's LINE app language (Thai or Myanmar, otherwise English).
  - The plan switches to Paid when a payment goes through, and back if they cancel.
  - People who added Foxi before the change get the right menu the next time they message Foxi.
- **Installing:** `src/richmenu.ts` grows from one menu to the set, installed once per version as today.
- **Until LIFF is built:** keep the current single menu live.

### Group settings (everyone)
- Pick languages by tapping flags with names in their own script (🇹🇭 ไทย, 🇲🇲 မြန်မာ, 🇨🇳 中文 …), plus tone and group type.
- The page shows the current settings, and the plan's language limit (Free 2, Pro 5) with an upgrade hint.
- **Apply** posts the matching commands into the group as the user (`/lang …`, `/tone …`, `/type …`). Foxi's normal replies confirm them.
- **Opened from the rich menu** (no group known): show "Which group?" (screen B), listing groups where Foxi has seen this person send a message.
- **Fallback:** if LIFF can't post to that chat, it shows the commands with a **Copy** button and "paste this in your group".

### My groups (payers)
- A list of the groups the person pays for, or can upgrade, each with its plan and this month's usage.
- For Business: all groups in one list, on one bill.

### One group's plan page (payers)
- Usage: "2,450 of 3,000 used this month · 600 top-up left", a daily chart for the month, and the reset date.
- Plan and renewal date; upgrade, renew or cancel.
- **Top-up packs** (for example 1,000 extra translations), paid by PromptPay QR or card.
- Receipts, plus tax invoices for Business.

## Screens (designed on the canvas)

All designs are in the canvas "Foxi Translate brand kit": https://claude.ai/artifact/UUwH4T4A3NYzXYDVw9PM36. They're mockups at 390 × 844; build them to match, not pixel for pixel.

### LINE LIFF page, row 1: settings and plan

| # | Screen | Who | What it shows |
|---|---|---|---|
| 1 | Group settings | Everyone | Group name and members, language chips (current ones on, Free limit 2 with "Pro: up to 5"), tone, group type, the commands that will be posted, **Apply in group** |
| 2 | Group chat after Apply | Everyone | The commands posted as the person ("Sent from Group settings") and Foxi's replies |
| 3 | My groups | Payers | Each group with plan, usage bar, renewal date and a "Running low" warning; **Add Foxi to another group** |
| 4 | Group plan and usage | Payers | "2,450 of 3,000 this month", top-up left, reset date, daily chart, run-out forecast with **Top up**, links to Group settings, Receipts, Manage plan |
| 5 | Top up | Payers | Pack choice, PromptPay or card, total |
| 6 | Pay | Payers | PromptPay QR and amount |
| 7 | Limit reached | Payers | What happens when the allowance is used up, and the ways to continue |
| 8 | Manage plan | Payers | Monthly or yearly toggle; Pro (current), Free (**Switch to Free**), Business (**Contact us**) |
| 9 | Confirm switch to Free | Payers | "Pro until 1 Jan 2027", what changes, top-up kept, pick the 2 languages to keep, **Switch to Free on 1 Jan** or **Keep Pro** |

### LINE LIFF page, row 2: first open, other ways in, and when it can't open

| # | Screen | When |
|---|---|---|
| A | LINE's permission screen | First open, once per person. LINE draws it; Foxi chooses the permissions (profile, send messages) and the "add as friend" box |
| B | Which group? | Opened from the rich menu. Lists the person's groups; tapping one opens screen 1 for it |
| C | This link is for another group | The signed code is valid but the person isn't in that group (a forwarded link) |
| D | Foxi isn't in this group any more | Foxi got a leave event. Settings are kept, so re-adding Foxi restores them. A Pro plan keeps running until cancelled |
| E | Open this in LINE | Opened in a normal browser, where Foxi can't post commands. **Open in LINE** button, QR for computers |

### LINE assets page: rich menus

- **6-tile set:** see "Rich menu (one per person)" above.
- **8-tile option:** adds **Ask Foxi** (the support assistant) and **Feedback**. Tiles are 25% narrower. Only worth it once the assistant exists. Which set to launch with is still open.

## Decided (13 December 2026)

- **Rich menu:** the 6-tile Free set in English, Thai and Myanmar. The 8-tile set waits for the AI assistant.
- **LIFF languages:** Thai, Myanmar, English, Chinese (Simplified and Traditional) and Japanese; Lao reads Thai, everyone else English. The language switch sits at the top of the page (LINE's own "…" menu can't take items).
- **"Which group?" (screen B), changed the same day:** the menu's Group settings tile opens the page with the groups Foxi has seen the person write in (`src/memberships.ts`: user ID → group IDs only, 90 days, a group is dropped when they or Foxi leave; on the Privacy page). New people see "No groups yet". From the menu, Apply goes through the Worker (`POST /liff/api/apply`): Foxi saves the change and pushes the Settings saved card to the group with "Changed by <LINE name>" (one message from the monthly quota). Changed again the same day at the owner's request: Apply from a card inside a group also goes through the Worker, so the group always sees Foxi's card, never the person's `/lang …` text. Foxi also remembers a person in a group when they open Group settings there or join it (LINE doesn't say who invited Foxi).
- **One-to-one chats never translate** (13 Dec 2026, for privacy): that chat is for the menu, help and sales. Chat is off in LINE Official Account Manager, so the owner never sees group conversations there.

## As built

- **LINE console:** LINE Login channel "Foxi Translate" (same provider as the bot), LIFF app "Foxi Group settings": size Full, endpoint `https://foxitranslate.com/liff/`, scopes profile and chat_message.write, add-friend option on. IDs in `wrangler.jsonc` (`LIFF_ID`, `LIFF_CHANNEL_ID`); empty them to turn Group settings off.
- **Links:** `https://liff.line.me/<LIFF ID>?g=<code>`, where the code is the group ID signed with a key derived from the channel secret (`src/groupLink.ts`).
- **Checks** (`src/liffApi.ts`, `GET /liff/api/group`): the code's signature, the person's LIFF access token (issued for this channel), that Foxi is in the group, and that the person is.
- **Page:** `public/liff/` (rules in `logic.js`, words in `text.js`). Apply posts the change as one message, e.g. `/lang th my · /type logistics · /tone clear`; if LINE won't send it, the page shows it with Copy. Preview locally with `?mock=ok` (also notMember, removed, badLink, error, outside, nogroup, nosend) on localhost.
- **Menus:** `assets/line/richmenu-{en,th,my}.png` from `brand/richmenu-*.html`; English is everyone's default and people with a Thai or Myanmar LINE app are linked to theirs when they follow Foxi or write to it.

## Left to the builder

- **LIFF details:** LIFF app sizes and the exact screens and wording in each language.
- **Payments:** see [plan.md](plan.md).

# Foxi LIFF app (group settings, plan, usage, top-ups): design

Status: approved plan, not built yet (13 December 2026).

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
- Selling Pro as "unlimited" while it has a limit.
- Usage or limits that surprise a group mid-shift without warning.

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

### Changing plan (screens 8 and 9 on the canvas)
- **Upgrade (Free → Pro, monthly → yearly):** starts right away and the billing period starts that day. For monthly → yearly, the unused days of the month are taken off the first year.
- **Downgrade (Pro → Free, or cancel):** takes effect at the end of the paid period, with no refunds to calculate. Until then the screens show "Pro until <date>, then Free" with Undo.
- **Too many languages:** if a downgraded group uses more languages than Free allows, the payer picks which 2 to keep. Foxi tells the group on the day of the change.
- **Top-up balance:** kept on downgrade, and usable again if the group returns to Pro.
- **Business:** not self-service ("Contact us").
- **Failed renewal:** Pro keeps working for a few days while Foxi reminds the payer on LINE, then the group drops to Free.

### Pro allowance and top-ups (pricing change)
- Pro gets a **monthly** allowance per group, not daily, set so most groups never reach it.
- Top-ups are per group, used only after the monthly allowance runs out, and carry over until used.
- **Warnings:**
  - at 80%, Foxi messages the payer privately
  - at 100%, Foxi posts once in the group a neutral notice with no prices and no payer named (Flex card 3a), and sends the payer the top-up card one-to-one (Flex card 3b)
- `src/plans.ts` gains the monthly Pro allowance and a top-up balance per group.

### Before Pro goes on sale
- Replace "unlimited" for Pro on the home, Pricing, Features and FAQ pages, in English, Thai and Myanmar (`design/`, `scripts/i18n/`).
- Put the allowance and top-up rules in the Terms.
- Add payment data and who processes it to the Privacy page.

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

### LINE Flex messages page: cards Foxi sends

Translations stay plain text. In a group, cards use the group's languages; one-to-one, the person's LINE language. **Nothing about money goes in a group** (amounts, who pays, payment method, receipts, failed payments).

| # | Card | Where | Button |
|---|---|---|---|
| 1 | Welcome | Group | Group settings |
| 2 | Free daily limit reached | Group | Upgrade to Pro, See prices |
| 3a | Pro allowance used (neutral) | Group | None |
| 3b | Pro allowance used, with top-up packs | Payer, one-to-one | Top up, Usage |
| 4 | Settings saved | Group | Change settings |
| 5 | /help | Group | Group settings |
| 6 | Payment receipt | Payer, one-to-one | My plan, Download receipt |
| 7 | Renewal reminder | Payer, one-to-one | Pay, Change plan |

- **Build before LIFF:** cards 1 and 2, with buttons going to the how-to and pricing pages for now.
- **Alt text** (notifications and the chat list) for each card is in the note on that page.

**Which language each card is in**
- **Group cards:** the group's `/lang` languages, in the order they were set, stacked one under the other, up to 3. Button label in the first language with the second in small text under it. Alt text in the first language. Example on the canvas: card 2 for a `/lang ja th` group.
- **One-to-one cards:** the person's LINE app language, from their LINE profile (`ja`, `ko`, `zh-TW`…).
- **Welcome card:** Thai, Myanmar and English, since no languages are set yet.
- **Card text in all 22 languages:** a group can pick any of Foxi's languages, so every card's text is written once in English, translated ahead of time (not live per message), and kept in one file the bot reads. Native speakers check Thai, Myanmar, Japanese and both Chinese versions.
- **Fonts:** Flex uses the phone's own fonts, so Japanese, Korean and Chinese need nothing extra.

### LINE assets page: rich menus

- **6-tile set:** see "Rich menu (one per person)" above.
- **8-tile option:** adds **Ask Foxi** (the support assistant) and **Feedback**. Tiles are 25% narrower. Only worth it once the assistant exists. Which set to launch with is still open.

## Left to the builder

- **Allowance and pack prices:** the size of the Pro allowance and the top-up pack sizes and prices, worked out from the real cost per translation (Workers AI usage).
- **Payment provider:** one that supports PromptPay, cards and Thai tax invoices.
- **Who can manage a paid group:** whether a payer can hand a group over to someone else.
- **LIFF details:** LIFF app sizes and the exact screens and wording in each language.
- **Payment confirmation:** how payment confirmations reach the Worker (provider webhook) and are recorded in D1.

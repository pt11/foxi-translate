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
  - at 100%, Foxi posts once in the group: "This group has used this month's translations. [Top up]"
- `src/plans.ts` gains the monthly Pro allowance and a top-up balance per group.

### Before Pro goes on sale
- Replace "unlimited" for Pro on the home, Pricing, Features and FAQ pages, in English, Thai and Myanmar (`design/`, `scripts/i18n/`).
- Put the allowance and top-up rules in the Terms.
- Add payment data and who processes it to the Privacy page.

## Left to the builder

- **Allowance and pack prices:** the size of the Pro allowance and the top-up pack sizes and prices, worked out from the real cost per translation (Workers AI usage).
- **Payment provider:** one that supports PromptPay, cards and Thai tax invoices.
- **Who can manage a paid group:** whether a payer can hand a group over to someone else.
- **LIFF details:** LIFF app sizes and the exact screens and wording in each language.
- **Payment confirmation:** how payment confirmations reach the Worker (provider webhook) and are recorded in D1.

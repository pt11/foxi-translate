# Plans and pricing (Free, Pro, Business): design

Status: Free is live. Pro is set by hand only (see "Today"). Paid Pro is designed, not built (13 December 2026).

Part of the roadmap: [README.md](README.md). The screens payers use are in [liff.md](liff.md); the cards Foxi sends about limits and payments are in [flex-messages.md](flex-messages.md).

## Today

- **Free:** 50 translations a day per group, any number of groups, up to 2 languages per group (`src/plans.ts`).
- **Pro:** up to 5 languages; no payments yet. The owner upgrades a group by hand:
  `npx wrangler kv key put --binding FOXI_KV "plan:<groupId>" pro --remote`
- **Business:** "Contact us" only.

## Why

- **Pro is sold per group.** A group has many members, so Foxi must know which person pays for which group (the LIFF app identifies them; see [liff.md](liff.md)).
- **Payers need one place for their plan:** usage, paying, top-ups and receipts without leaving LINE.

## Anti-goals (a failure even if it "works")

- Selling Pro as "unlimited" while it has a limit.
- Usage or limits that surprise a group mid-shift without warning.
- Anything about money shown to the whole group (amounts, who pays, payment method, receipts, failed payments).

## Pro allowance and top-ups (pricing change)

- Pro gets a **monthly** allowance per group, not daily, set so most groups never reach it.
- Top-ups are per group, used only after the monthly allowance runs out, and carry over until used.
- **Warnings:**
  - at 80%, Foxi messages the payer privately
  - at 100%, Foxi posts once in the group a neutral notice with no prices and no payer named (Flex card 3a), and sends the payer the top-up card one-to-one (Flex card 3b)
- `src/plans.ts` gains the monthly Pro allowance and a top-up balance per group.

## Changing plan (LIFF screens 8 and 9)

- **Upgrade (Free → Pro, monthly → yearly):** starts right away and the billing period starts that day. For monthly → yearly, the unused days of the month are taken off the first year.
- **Downgrade (Pro → Free, or cancel):** takes effect at the end of the paid period, with no refunds to calculate. Until then the screens show "Pro until <date>, then Free" with Undo.
- **Too many languages:** if a downgraded group uses more languages than Free allows, the payer picks which 2 to keep. Foxi tells the group on the day of the change.
- **Top-up balance:** kept on downgrade, and usable again if the group returns to Pro.
- **Business:** not self-service ("Contact us"). For Business, all groups are in one list, on one bill, with tax invoices.
- **Failed renewal:** Pro keeps working for a few days while Foxi reminds the payer on LINE, then the group drops to Free.

## Paying

- Top-up packs (for example 1,000 extra translations) and plan payments by PromptPay QR or card (LIFF screens 5 and 6).
- Payment confirmations reach the Worker from the provider (webhook) and are recorded in D1.
- Receipts for everyone, tax invoices for Business (Flex card 6 and the LIFF plan page).

## Before Pro goes on sale

- Replace "unlimited" for Pro on the home, Pricing, Features and FAQ pages, in English, Thai and Myanmar (`design/`, `scripts/i18n/`).
- Put the allowance and top-up rules in the Terms.
- Add payment data and who processes it to the Privacy page.
- Fill in the owner's details on the legal pages (`scripts/i18n/legal.json`).

## Open decisions

- **Allowance and pack prices:** the size of the Pro allowance and the top-up pack sizes and prices, worked out from the real cost per translation (Workers AI usage).
- **Payment provider:** one that supports PromptPay, cards and Thai tax invoices.
- **Who can manage a paid group:** whether a payer can hand a group over to someone else.

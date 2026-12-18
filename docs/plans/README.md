# Foxi Translate roadmap

Updated 13 December 2026. One page per area; this page says what's done, what comes next, in what order, and what each step is waiting on.

| Area | Status | Plan |
|---|---|---|
| Superadmin (owner's tools) | Live | [superadmin.md](superadmin.md) |
| Flex messages (cards Foxi sends) | Cards 1, 2, 5 live; the rest designed | [flex-messages.md](flex-messages.md) |
| LIFF app and rich menus | Designed, not built | [liff.md](liff.md) |
| Plans and pricing | Free live; paid Pro designed, not built | [plan.md](plan.md) |
| AI assistant | Designed, not built | [ai-assistant.md](ai-assistant.md) |
| Telegram bot and Mini App | Planned 18 Dec 2026, not built | [telegram.md](telegram.md) |

All screens and cards are on the canvas "Foxi Translate brand kit": https://claude.ai/artifact/UUwH4T4A3NYzXYDVw9PM36

## Done (live today)

- **Bot:** translation in LINE groups and one-to-one; `/lang`, `/tone`, `/type`, `/off`, `/on`, `/help`, `/feedback`, `/alerts`; rich menu.
- **Free plan:** 50 translations a day per group, any number of groups.
- **Cards:** Welcome, Free limit reached and /help as Flex cards in the group's languages (Phase 1).
- **Superadmin:** admin dashboard, problem alerts and feedback on the owner's LINE.
- **Website:** foxitranslate.com in English, Thai and Myanmar (8 pages each), SEO, favicon, phone layouts checked. **Public** since 14 December 2026 (it was in coming-soon mode from 13 December). Switch: `COMING_SOON` in `wrangler.jsonc`.

## Phases

Each phase is usable on its own. Phase 3 can't start until the decisions it waits on are made; those can be made while Phases 1 and 2 are being built.

### Phase 1: First Flex cards ✅ live 13 December 2026
- Cards 1 Welcome, 2 Free limit reached and 5 /help ([flex-messages.md](flex-messages.md)), with buttons to the website pages for now.
- Card text in all 22 languages, kept in one file the bot reads.
- **Still to do:** native-speaker checks of the card text (Thai, Myanmar, Japanese, Chinese), and a test in a real LINE group.

### Phase 2: LIFF group settings, for everyone (Free included) ✅ live 13 December 2026
Build plan: [phase-2-build.md](phase-2-build.md). Decided 13 Dec 2026: no "Which group?" screen (Foxi doesn't remember who is in which group); LIFF in TH, MY, EN, zh, zh-TW, JA; the 6-tile Free menu.
- The LIFF app's group settings: screens 1, 2 and A–E ([liff.md](liff.md)), posting `/lang`, `/tone`, `/type` into the group as the person.
- Rich menus per person: the Free set in English, Thai and Myanmar.
- Card 4 Settings saved; cards 1, 2 and 5 now open Group settings.
- **Still to do:** a test in a real LINE group (card → Group settings → Apply → Settings saved card), and native-speaker checks of the page and the new card words.
- Single changes (only languages, say) post one command, which Foxi answers with its usual text; two or more changes get the Settings saved card.

### Phase 3: Paid Pro goes on sale
- Monthly Pro allowance, top-up balance, 80% and 100% warnings ([plan.md](plan.md)).
- Payments (PromptPay and card) recorded in D1; receipts; renewals; failed-renewal grace period.
- LIFF payer screens 3–9 and the Paid rich menus.
- Cards 3a, 3b, 6 and 7.
- Website wording ("unlimited" removed), Terms and Privacy updated, owner details on the legal pages.
- What the owner sees about payments in the dashboard (not designed yet: [superadmin.md](superadmin.md)).
- **Waits on:** allowance size and pack prices; payment provider; whether a payer can hand a group over.

### Phase 4: AI assistant
- Help mode for one-to-one chats, answers from Foxi's own pages, hand-off to the owner ([ai-assistant.md](ai-assistant.md)).
- The 8-tile rich menu with **Ask Foxi** and **Feedback**.
- Privacy page updated before launch.
- **Waits on:** which AI model (test both on real questions first).
- **Note (13 Dec 2026):** Chat is now off in LINE Official Account Manager, so the owner can't take over a one-to-one chat there. The hand-off needs another route (email, or a separate support account).

### Phase 5: Business tier, "Foxi on your own LINE account"
Idea agreed 13 December 2026; build only once demand is proven.
- **Why:** a business's groups would sit on its own LINE Official Account, so only its own admins could ever open LINE's Chat inbox. The Foxi team could never see its group chats. It also shows the business's own name and logo, and pushes count against the business's own LINE message quota.
- **First, test demand at no build cost:** list it on the pricing page under Business ("contact us"), after Phase 3.
- **Build when** 2 or 3 businesses ask and will pay a setup fee plus a monthly fee. Set the first ones up by hand.
- **What it needs:**
  - a webhook address per customer
  - each customer's channel secret and access token stored encrypted, never shown again
  - their own rich menu and card branding
  - settings, counts and billing kept per customer
  - an onboarding guide for creating the Official Account and Messaging API channel
- **Watch out:**
  - Foxi then holds customers' LINE keys, which is a bigger security responsibility.
  - Messages still pass through Foxi's server to be translated, so the Privacy and Terms pages need a Business version.
  - Each setup needs support.
- **Waits on:** Phase 3 (paid Pro) live; real requests from businesses; price for setup and monthly fee.

## Decisions only you can make

| Decision | Needed for | Where |
|---|---|---|
| Native-speaker checks (Thai, Myanmar, Japanese, Chinese) | Phase 1 launch | [flex-messages.md](flex-messages.md) |
| Pro allowance size and top-up pack prices | Phase 3 | [plan.md](plan.md) |
| Payment provider (PromptPay, cards, Thai tax invoices) | Phase 3 | [plan.md](plan.md) |
| Can a payer hand a group over to someone else? | Phase 3 | [plan.md](plan.md) |
| Owner details on the legal pages | Phase 3 | [plan.md](plan.md) |
| AI model for the assistant | Phase 4 | [ai-assistant.md](ai-assistant.md) |
| Business tier price (setup and monthly) and whether to offer it | Phase 5 | this page |
| Test in real LINE groups | Any time | — |

# Foxi Translate roadmap

Updated 13 December 2026. One page per area; this page says what's done, what comes next, in what order, and what each step is waiting on.

| Area | Status | Plan |
|---|---|---|
| Superadmin (owner's tools) | Live | [superadmin.md](superadmin.md) |
| Flex messages (cards Foxi sends) | Cards 1, 2, 5 live; the rest designed | [flex-messages.md](flex-messages.md) |
| LIFF app and rich menus | Designed, not built | [liff.md](liff.md) |
| Plans and pricing | Free live; paid Pro designed, not built | [plan.md](plan.md) |
| AI assistant | Designed, not built | [ai-assistant.md](ai-assistant.md) |

All screens and cards are on the canvas "Foxi Translate brand kit": https://claude.ai/artifact/UUwH4T4A3NYzXYDVw9PM36

## Done (live today)

- **Bot:** translation in LINE groups and one-to-one; `/lang`, `/tone`, `/type`, `/off`, `/on`, `/help`, `/feedback`, `/alerts`; rich menu.
- **Free plan:** 50 translations a day per group, any number of groups.
- **Cards:** Welcome, Free limit reached and /help as Flex cards in the group's languages (Phase 1).
- **Superadmin:** admin dashboard, problem alerts and feedback on the owner's LINE.
- **Website:** foxitranslate.com in English, Thai and Myanmar (8 pages each), SEO, favicon, phone layouts checked. **In coming-soon mode** since 13 December 2026: only the coming-soon page (with Add on LINE), Privacy and Terms are visible. Switch: `COMING_SOON` in `wrangler.jsonc`.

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

## Decisions only you can make

| Decision | Needed for | Where |
|---|---|---|
| Native-speaker checks (Thai, Myanmar, Japanese, Chinese) | Phase 1 launch | [flex-messages.md](flex-messages.md) |
| Which languages the LIFF app speaks (proposed: TH, MY, EN, zh, zh-TW, JA) | Phase 2 | [liff.md](liff.md) |
| 6- or 8-tile rich menu | Phase 2 (8-tile only useful in Phase 4) | [liff.md](liff.md) |
| Pro allowance size and top-up pack prices | Phase 3 | [plan.md](plan.md) |
| Payment provider (PromptPay, cards, Thai tax invoices) | Phase 3 | [plan.md](plan.md) |
| Can a payer hand a group over to someone else? | Phase 3 | [plan.md](plan.md) |
| Owner details on the legal pages | Phase 3 | [plan.md](plan.md) |
| AI model for the assistant | Phase 4 | [ai-assistant.md](ai-assistant.md) |
| Test in real LINE groups | Any time | — |

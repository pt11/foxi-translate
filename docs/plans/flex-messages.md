# Flex messages (cards Foxi sends): design

Status: cards 1, 2 and 5 are live (Phase 1, 13 December 2026); the rest are designed, not built.

Code: `src/cards.ts` (the cards), `src/cardText.ts` (their words in all 22 languages). Every card keeps Foxi's plain-text message as a fallback: if LINE ever rejects a card, Foxi sends the text instead and alerts the owner. `GET /dev/cards` (dev only, `DEV_ROUTES=1`, `wrangler dev --remote`) asks LINE to validate every card without sending anything.

Part of the roadmap: [README.md](README.md). Designs: canvas "Foxi Translate brand kit", page **LINE Flex messages** (https://claude.ai/artifact/UUwH4T4A3NYzXYDVw9PM36).

## Rules

- **Translations stay plain text.** Cards are only for Foxi's own messages.
- **Nothing about money goes in a group** (amounts, who pays, payment method, receipts, failed payments). Those cards go to the payer one-to-one, which needs the payer to have added Foxi as a friend.
- **Alt text is required:** it's what shows in notifications and the chat list. The alt text for each card is in the note on the canvas page.

## The cards

| # | Card | Where | Button | Needs |
|---|---|---|---|---|
| 1 | Welcome | Group | Group settings | Nothing new (button goes to the how-to page until LIFF exists) |
| 2 | Free daily limit reached | Group | Upgrade to Pro, See prices | Nothing new (buttons go to the pricing page until LIFF exists) |
| 3a | Pro allowance used (neutral) | Group | None | Paid Pro ([plan.md](plan.md)) |
| 3b | Pro allowance used, with top-up packs | Payer, one-to-one | Top up, Usage | Paid Pro and LIFF |
| 4 | Settings saved | Group | Change settings | LIFF group settings |
| 5 | /help | Group | Group settings | Nothing new (button goes to the how-to page until LIFF exists) |
| 6 | Payment receipt | Payer, one-to-one | My plan, Download receipt | Paid Pro and LIFF |
| 7 | Renewal reminder | Payer, one-to-one | Pay, Change plan | Paid Pro and LIFF |

Also on the canvas: card 2 for a `/lang ja th` group (Japanese and Thai) and a Thai version of card 7.

## Which language each card is in

- **Group cards:** the group's `/lang` languages, in the order they were set, stacked one under the other, up to 3. Button label in the first language with the second in small text under it. Alt text in the first language.
- **One-to-one cards:** the person's LINE app language, from their LINE profile (`ja`, `ko`, `zh-TW`…).
- **Welcome card:** Thai, Myanmar and English, since no languages are set yet.
- **How a group card uses them (as built):** heading and lists in the first language; the main sentence stacked in each language; the button in the first language with the second under it.
- **Before LIFF:** the Welcome card shows the `/lang` and `/type` commands, and its button opens How it works (in English, with Thai under it). The /help rows can't be tapped, so nobody changes settings by accident. The Free-limit card says "more translations and up to 5 languages" for Pro, not a number, until the Pro allowance is decided.
- **Card text in all 22 languages:** a group can pick any of Foxi's languages, so every card's text is written once in English, translated ahead of time (not live per message), and kept in one file the bot reads.
- **Fonts:** Flex uses the phone's own fonts, so Japanese, Korean and Chinese need nothing extra.

## Open decisions

- **Native-speaker checks** of the card text in Thai, Myanmar, Japanese and both Chinese versions.

# AI assistant (Foxi support assistant): design

Status: approved plan, not built yet (13 December 2026).

Part of the roadmap: [README.md](README.md). Its "Ask Foxi" tile is on the 8-tile rich menu ([liff.md](liff.md)); hand-offs use the owner's LINE alerts ([superadmin.md](superadmin.md)).

## Why

Customers will message the Foxi Translate LINE OA one-to-one in Chinese, English, Myanmar or Thai. The owner won't always be there, and can't answer in all four languages. The assistant answers questions about Foxi in the customer's own language. When a person is needed, the owner replies in their own language and Foxi translates.

## Goals

- Answer anything about Foxi Translate, in the customer's language (Chinese, English, Myanmar, Thai, and any other language Foxi supports):
  - what Foxi is and who it's for (factories, hotels, agencies, families…)
  - setup: adding Foxi to a group, first steps, the rich menu
  - commands: /lang, /tone, /type, /off, /on, /help, /feedback
  - supported languages; how translation works (links and emoji skipped, tone, group types)
  - plans: Free (50 translations a day per group, any number of groups), Pro and Business (coming soon), prices
  - privacy: what Foxi keeps and what it never stores
  - fixing problems: "it stopped translating", "wrong language", "hit the daily limit"
- Hand off to the owner when a person is needed, without the owner needing the customer's language.

## Non-goals

- General chat, homework, news or other off-topic questions. These get a short polite reply in the customer's language: "I can only help with Foxi Translate."
- Answering in groups. The assistant is for one-to-one chats only; groups keep translating as today.
- Selling or taking payments in chat.

## Anti-goals (a failure even if it "works")

- Inventing a price, feature, date or promise not in Foxi's own pages and help text.
- Breaking one-to-one translation, which the FAQ promises ("Chat with Foxi directly and it translates what you send").
- Storing customers' chats.

## Approaches considered

One-to-one chats translate everything today, so the assistant must tell a question for Foxi apart from text to translate.

1. **Separate help mode (chosen).** Translation stays the default. An "Ask Foxi" rich-menu tile, or `/ask`, opens help mode for that chat for a while. It's predictable and keeps the FAQ promise.
2. **The AI decides per message.** This is the most natural, but it sometimes guesses wrong, answering text that was meant for translation or the other way round.
3. **The one-to-one chat becomes support only.** This is the simplest, but it drops a feature the site advertises.

Chosen: 1, plus a small part of 2. When a message is clearly addressed to Foxi (for example "how do I add you to a group?"), Foxi translates it as usual and adds a one-tap "Did you mean to ask me?" button that opens help mode.

## Design

- **Entering help mode:** an "Ask Foxi" tile on the rich menu, `/ask`, or the "Did you mean to ask me?" button. Help mode ends after a period of silence or with a "Back to translating" button.
- **Source of answers:** only Foxi's own content:
  - the FAQ, Pricing, How it works, Features, Use cases, Privacy and Terms pages, which already exist in English, Thai and Myanmar (`scripts/i18n/`)
  - the /help text and the bot's command replies

  Chinese and other languages are answered from the English text. If the content doesn't cover a question, the assistant says so and offers to pass it to the owner.
- **Hand-off to the owner:** for payments, refunds, Business deals, complaints, or when the customer asks for a person.
  1. Foxi tells the customer, in their language, that a person will reply, and roughly when.
  2. It sends the owner one LINE alert (the same channel as the existing problem alerts) with a short summary in Thai or English and a short code for that chat.
  3. The owner replies to Foxi with the code and an answer in Thai or English.
  4. Foxi translates the answer into the customer's language and delivers it as a message from the Foxi team.

  Delivering the owner's answer is a push message, which counts toward the LINE message quota; assistant replies don't.
- **Limits:** a daily cap of questions per user, so it can't be abused or run up AI costs.
- **Privacy:** no chat history is stored. A hand-off keeps only what's needed to deliver the owner's reply (the code, the chat, the customer's language) and deletes it after the reply or after a few days. The Privacy page must be updated before launch.

## Open decisions

- **The AI model:** a stronger model (such as Claude) for accuracy in four languages at a small cost per conversation, or Cloudflare's built-in model at no extra cost. Test both on real questions in each language before choosing.

## Left to the builder

- How long help mode lasts, the daily cap, and how long hand-off data is kept.
- The wording of the help-mode messages in each language.
- How to judge "clearly addressed to Foxi" for the "Did you mean to ask me?" button, keeping it rare.

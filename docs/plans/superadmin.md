# Superadmin (the owner's tools)

Status: built and live (12–13 December 2026).

Part of the roadmap: [README.md](README.md). How to set up and run each part is in the main [README](../../README.md).

## What exists

- **Admin dashboard** at admin.foxitranslate.com, behind Cloudflare Access: groups joined and removed, translations per day, language pairs, business types, free-limit hits, week-one retention, and a groups table with CSV export. Counts only, never message text, names or photos; groups are stored as a keyed hash of their LINE ID.
- **Problem alerts on LINE:** when the AI model fails, LINE refuses a reply, an event crashes, or the rich menu, counting or nightly clean-up fails. At most one alert per kind every 6 hours. Linked from the dashboard (**Settings / LINE alerts**) with `/alerts 123456`.
- **Feedback:** `/feedback` notes from any chat are forwarded to the owner's LINE (up to 3 per chat per day, not stored).
- **Upgrading a group by hand** (until payments exist): see [plan.md](plan.md).

## Where the other plans meet it

These come from the other plans; none of them changes the dashboard yet.

- **LIFF app:** the owner's dashboard stays separate from the LIFF app ([liff.md](liff.md), non-goals).
- **Paid Pro:** payments are recorded in D1 ([plan.md](plan.md)).
- **AI assistant:** hand-offs reach the owner through the same LINE alert channel, and the owner replies with a short code ([ai-assistant.md](ai-assistant.md)).

## Not designed yet

- What the owner needs to see once Pro is sold (paid groups, payments, refunds, top-ups). To be designed before or alongside paid Pro.

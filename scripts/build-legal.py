#!/usr/bin/env python3
"""Builds public/privacy.html and public/terms.html from the canvas designs
(design/privacy.dc.html, design/terms.dc.html) and scripts/legal.json.

Text that would promise something Foxi doesn't do yet (Pro payments) is rewritten here, and every
swap must match exactly once so a design change can't silently leave a placeholder live.
The Worker fills in %%LINE_ADD_URL%% when it serves the page.
"""
import json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = "https://foxitranslate.com"
legal = json.load(open(os.path.join(ROOT, "scripts/legal.json"), encoding="utf-8"))
missing = [k for k in ("owner",) if not legal.get(k)]
if missing:
    sys.exit(f"scripts/legal.json: fill in {', '.join(missing)} first")
email = legal.get("email")

P = 'style="font-size: 17px; line-height: 1.7; color: #D6D6D6"'
LI = f'<li {P}>'


def once(s, old, new, count=1):
    n = s.count(old)
    if n != count:
        sys.exit(f"expected {count}x, found {n}x: {old[:90]}")
    return s.replace(old, new)


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")


def common(body, page):
    # Links: design files -> site paths; the header button opens Foxi in LINE.
    body = once(body, '<a href="Landing.dc.html" style="display: inline-flex; align-items: center; min-height: 44px; padding: 0 18px; border-radius: 999px; background: #FFEA00',
                '<a href="%%LINE_ADD_URL%%" style="display: inline-flex; align-items: center; min-height: 44px; padding: 0 18px; border-radius: 999px; background: #FFEA00')
    body = body.replace('href="Landing.dc.html#', 'href="/#').replace('href="Landing.dc.html"', 'href="/"')
    body = body.replace('href="Privacy.dc.html"', 'href="/privacy"').replace('href="Terms.dc.html"', 'href="/terms"')
    for a in ("#how", "#pricing", "#faq"):
        body = once(body, f'<a href="/{a}" style="color: #FFFFFF; text-decoration: none"', f'<a href="/{a}" class="fx-nav-link" style="color: #FFFFFF; text-decoration: none"')
    # "In short" box gets the id its "On this page" link points at.
    if 'href="#sharp"' in body and 'id="sharp"' not in body:
        body = re.sub(r'(<div)( style="[^"]*">\s*<div[^>]*>In short)', r'\1 id="sharp"\2', body, count=1)
    # Owner.
    body = body.replace("[OWNER OR COMPANY NAME]", esc(legal["owner"]))
    address = legal.get("address")
    body = body.replace("[ADDRESS]", esc(address)) if address else body.replace(", [ADDRESS],", ",")
    # Contact email, or LINE only.
    mail = '<a href="mailto:contact@foxitranslate.com" style="color: #FFEA00">contact@foxitranslate.com</a>'
    if email:
        body = body.replace(mail, f'<a href="mailto:{esc(email)}" style="color: #FFEA00">{esc(email)}</a>')
    else:
        body = re.sub(r" or email\s*" + re.escape(mail), "", body)
    return body


def privacy(body):
    # Usage counts: list everything the stats database actually keeps.
    body = once(body, f'{LI}the dates Foxi joined the chat, was removed, and was last used.</li>',
                f'{LI}the dates Foxi joined the chat, was removed, and was last used,</li>'
                f'{LI}the chat\'s group type, languages and plan, and whether it reached the free daily limit,</li>'
                f'{LI}how long translations took.</li>')
    body = once(body, "Chats are shown there by a shortened, scrambled ID, not by their name.",
                "Chats are stored and shown there by a scrambled code made from their LINE ID, never by the ID itself or their name.")
    # /feedback: the one case where message text leaves the chat, sent on to the owner.
    body = once(body, f'{LI}Stickers, images and emoji-only messages are not translated.</li>',
                f'{LI}Stickers, images and emoji-only messages are not translated.</li>'
                f'{LI}If someone types <strong style="color: #FFFFFF">/feedback</strong> and a note, that note is sent to the Foxi team on LINE with the chat\'s scrambled code, group type and languages. It is not stored by Foxi and is never sent with anyone\'s name. Up to 3 notes a day per chat.</li>')
    # Pro isn't on sale yet: no payments, no payment provider.
    body = once(body, "If a chat upgrades to Pro, payment is handled by [PAYMENT PROVIDER] (PromptPay or card). We receive the payment's amount, date, status and the chat it is for. We never see or store card numbers.",
                "Pro isn't on sale yet, so Foxi takes no payments and keeps no payment data. Before Pro opens, this section will name the payment provider and what it shares with us, and the date at the top will change.")
    body = re.sub(r'<li style="[^"]*"><strong style="color: #FFFFFF">\[PAYMENT PROVIDER\]</strong> processes Pro payments\.</li>', "", body)
    body = once(body, "As long as Thai tax and accounting law requires", "None yet. Once Pro opens: as long as Thai tax and accounting law requires")
    return body


def terms(body):
    body = once(body, ", or by paying for Pro, you agree", ", you agree")
    body = once(body, "Pro is paid in advance and you can cancel any time.", "Pro is coming soon. Free needs no payment.")
    body = re.sub(
        r'(<h2 id="pro"[^>]*>Paying for Pro</h2>)<ul[\s\S]*?</ul>',
        lambda m: m.group(1) + f'<p style="margin: 0; font-size: 17px; line-height: 1.7; color: #D6D6D6">Pro isn\'t on sale yet. Its planned price is ฿249 per group per month or ฿2,490 per group per year. Before Pro opens, these terms will be updated with how payment, renewal, cancellation and refunds work, and the date at the top will change.</p>',
        body, count=1)
    return body


PAGES = {
    "privacy": dict(fn=privacy, title="Privacy policy · Foxi Translate",
                    description="What Foxi Translate does with your LINE messages: it translates them and forgets them. What it keeps, for how long, and your rights under Thailand's PDPA."),
    "terms": dict(fn=terms, title="Terms of use · Foxi Translate",
                  description="The rules for using Foxi Translate, the translator bot for LINE groups: the Free plan, fair use, and why AI translations can be wrong."),
}

for name, p in PAGES.items():
    src = open(os.path.join(ROOT, f"design/{name}.dc.html"), encoding="utf-8").read()
    helmet = src[src.index("<helmet>") + 8: src.index("</helmet>")].strip()
    body = src[src.index("</helmet>") + 9: src.index('<script type="text/x-dc"')].replace("</x-dc>", "").strip()
    # Page width: 1280px containers (the design uses 1200px).
    body = once(body, "max-width: 1200px", "max-width: 1280px", count=4)
    body = p["fn"](common(body, name))
    for left in ("[", ".dc.html", "{{"):
        hits = [m.start() for m in re.finditer(re.escape(left), body)]
        if left == "[":
            hits = [i for i in hits if re.match(r"\[[A-Z]", body[i:i + 2])]
        if hits:
            sys.exit(f"{name}: leftover {left!r}: {body[hits[0]:hits[0] + 60]}")
    html = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{p['title']}</title>
<meta name="description" content="{p['description']}">
<link rel="canonical" href="{SITE}/{name}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Foxi Translate">
<meta property="og:title" content="{p['title']}">
<meta property="og:description" content="{p['description']}">
<meta property="og:url" content="{SITE}/{name}">
<meta property="og:image" content="{SITE}/og-image.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#0A0A0A">
<link rel="icon" href="/favicon-48.webp" type="image/webp" sizes="48x48">
<link rel="icon" href="/favicon.webp" type="image/webp" sizes="192x192">
<link rel="icon" href="/favicon.png" type="image/png" sizes="192x192">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
{helmet}
<style>
@media (max-width: 900px) {{ .fx-nav-link {{ display: none }} }} @media (max-width: 720px) {{ h1 {{ font-size: 44px !important }} }} @media (max-width: 720px) {{ header {{ gap: 12px !important }} header nav {{ gap: 8px !important; flex-wrap: nowrap !important }} header summary {{ padding: 0 10px !important; gap: 6px !important }} header nav > a:last-child {{ padding: 0 16px !important; font-size: 14px !important }} header {{ position: relative !important }} header details {{ position: static !important }} header details > div {{ left: auto !important; right: 24px !important; top: calc(100% - 14px) !important }} }} @media (max-width: 420px) {{ header summary > svg:first-child {{ display: none }} header nav > a:last-child {{ padding: 0 12px !important }} }} @media (max-width: 360px) {{ header {{ padding-left: 16px !important; padding-right: 16px !important; gap: 8px !important }} header details > div {{ right: 16px !important }} }}
a:focus-visible {{ outline: 2px solid #FFEA00; outline-offset: 2px }}
</style>
</head>
<body>
{body}
</body>
</html>
"""
    out = os.path.join(ROOT, f"public/{name}.html")
    open(out, "w", encoding="utf-8").write(html)
    print(f"public/{name}.html: {len(html):,} bytes")

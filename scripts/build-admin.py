#!/usr/bin/env python3
"""Builds src/admin-page/page.html from the canvas design (design/admin.dc.html).

The sample numbers in the design become empty slots that the page's script fills from
/api/overview. Every swap must match exactly once, so a design change that moves something
fails loudly instead of leaving sample data on the live page.
"""
import re, sys, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
src = (ROOT / "design/admin.dc.html").read_text()

helmet = src[src.index("<helmet>") + 8 : src.index("</helmet>")]
body = src[src.index("</helmet>") + 9 : src.index('<script type="text/x-dc"')]
body = body.replace("</x-dc>", "").strip()

def once(old, new, flags=0, regex=False):
    global body
    if regex:
        n = len(re.findall(old, body, flags))
        if n != 1: sys.exit(f"expected 1 match, found {n}: {old[:80]}")
        body = re.sub(old, lambda m: new(m) if callable(new) else new, body, count=1, flags=flags)
    else:
        n = body.count(old)
        if n != 1: sys.exit(f"expected 1 match, found {n}: {old[:80]}")
        body = body.replace(old, new)

# Sidebar: section links, unbuilt pages marked "Soon", the signed-in admin, Access logout.
once('<main style="', '<main id="overview" style="')
for name, anchor in [("Overview", "#overview"), ("Groups", "#groups"), ("Languages", "#languages"), ("Retention", "#retention")]:
    once(r'<a href="#"((?: aria-current="page")? style="[^"]*")>(<svg[\s\S]*?</svg>)' + name + "</a>",
         lambda m, a=anchor, n=name: f'<a href="{a}"{m.group(1)}>{m.group(2)}{n}</a>', regex=True)
once(r'<a href="#" style="([^"]*)">(<svg(?:(?!</svg>)[\s\S])*</svg>)Settings</a>',
     lambda m: f'<a href="#alerts" style="{m.group(1)}">{m.group(2)}Settings</a>', regex=True)
for name in ["Plans and payments"]:
    once(r'<a href="#" style="([^"]*)">(<svg[\s\S]*?</svg>)' + name + "</a>",
         lambda m, n=name: f'<span aria-disabled="true" title="Not built yet" style="{m.group(1)}; opacity: 0.5; cursor: default">{m.group(2)}{n}<span style="margin-left: auto; font-size: 11px; font-weight: 600; letter-spacing: 0.06em">SOON</span></span>', regex=True)
once('font-size: 14px; flex-shrink: 0">A</div>', 'font-size: 14px; flex-shrink: 0">%%INITIAL%%</div>')
once('white-space: nowrap">[YOUR EMAIL]</span>', 'white-space: nowrap" title="%%EMAIL%%">%%EMAIL%%</span>')
once('<a href="Login.dc.html"', '<a href="/cdn-cgi/access/logout"')

# Sidebar: full height and stays put while the page scrolls; menu labels never wrap.
once("align-self: flex-start; min-height: 1080px\">", "align-self: flex-start; position: sticky; top: 24px; height: calc(100vh - 48px); min-height: 560px; overflow-y: auto\" id=\"sidebar\">")
once('<nav aria-label="Admin" style="', '<nav aria-label="Admin" style="white-space: nowrap; ')

# Date range and CSV.
once('role="group" aria-label="Date range"', 'role="group" aria-label="Date range" id="range"')
for label, days in [("Today", 1), ("7 days", 7), ("30 days", 30), ("90 days", 90)]:
    once(r'<button type="button" (?:aria-pressed="true" )?style="[^"]*">' + label + "</button>",
         f'<button type="button" data-days="{days}" aria-pressed="false">{label}</button>', regex=True)
once(r'<button type="button" style="([^"]*)">(<svg[\s\S]*?</svg>)Export CSV</button>',
     lambda m: f'<a href="/api/groups.csv" download style="{m.group(1)}; text-decoration: none">{m.group(2)}Export CSV</a>', regex=True)

# Privacy strip.
once('<span>Updated [TIME]</span>', '<span id="updated">Loading…</span>')
once(r'<span style="padding: 3px 10px; border-radius: 999px; border: 1px dashed #9A9A9A; color: #D6D6D6">Sample data</span>', '')

# Key numbers.
num = 'letter-spacing: -0.02em">'
once(num + "128</div>", num.replace('">', '" id="k-groups">') + "–</div>")
once('font-weight: 600">+14</span>this week', 'font-weight: 600" id="k-week">–</span>joined this week')
once(num + "86</div>", num.replace('">', '" id="k-active">') + "–</div>")
once('font-weight: 600">67%</span>of all groups', 'font-weight: 600" id="k-active-pct">–</span>of groups with Foxi')
once(num + "3,412</div>", num.replace('">', '" id="k-today">') + "–</div>")
once('font-weight: 600">+8%</span>vs same day last week', 'font-weight: 600" id="k-today-delta">–</span>vs same day last week')
once(num + "71%</div>", num.replace('">', '" id="k-retention">') + "–</div>")
once('font-weight: 500">Average of the last 4 join weeks</div>', 'font-weight: 500" id="k-retention-note">Average of the last 4 join weeks</div>')

# Translations per day.
once('<div style="font-size: 13px; color: #9A9A9A">Last 30 days · 64,322 total</div>', '<div style="font-size: 13px; color: #9A9A9A" id="perday-note"></div>')
once('<span>4k</span><span>3k</span><span>2k</span><span>1k</span><span>0</span>', '<span id="y4"></span><span id="y3"></span><span id="y2"></span><span id="y1"></span><span>0</span>')
once(r'role="img" aria-label="Bar chart: translations per day[^"]*"', 'id="perday" role="img" aria-label="Bar chart: translations per day"', regex=True)
once(r'<sc-for list="\{\{ perDay \}\}"[\s\S]*?</sc-for>', '', regex=True)
once('<div style="display: flex; justify-content: space-between; padding-left: 52px; font-size: 12px; color: #9A9A9A"><span>13 Nov</span><span>20 Nov</span><span>27 Nov</span><span>4 Dec</span><span>Today</span></div>',
     '<div id="xlabels" style="display: flex; justify-content: space-between; padding-left: 52px; font-size: 12px; color: #9A9A9A"></div>')

# New groups per day.
once('New groups per day</h2>\n<div style="font-size: 13px; color: #9A9A9A">30 days</div>', 'New groups per day</h2>\n<div style="font-size: 13px; color: #9A9A9A" id="joins-note"></div>')
once(r'role="img" aria-label="Bar chart: between 0 and 9 new groups[^"]*"', 'id="joins" role="img" aria-label="Bar chart: new groups per day"', regex=True)
once(r'<sc-for list="\{\{ joins \}\}"[\s\S]*?</sc-for>', '', regex=True)
once('<div style="font-size: 13px; color: #9A9A9A">Busiest day: 9 groups on 3 Dec</div>', '<div style="font-size: 13px; color: #9A9A9A" id="busiest"></div>')

# Free limit.
once('line-height: 1">9</span>', 'line-height: 1" id="k-limit">–</span>')

# Languages and business types.
once('<section class="r3"', '<section class="r3" id="languages"')
once(r'<sc-for list="\{\{ langs \}\}"[\s\S]*?</sc-for>', '<div id="langs" style="display: contents"></div>', regex=True)
once(r'<sc-for list="\{\{ biz \}\}"[\s\S]*?</sc-for>', '<div id="types" style="display: contents"></div>', regex=True)
once("Groups by type, chosen when the bot joins", "Groups by type, set in each group with /type")

# Retention.
once(r'(<div style="background: #1C1C1C; border-radius: 20px; padding: 24px; display: flex; flex-direction: column; gap: 16px">\s*<div style="display: flex; flex-direction: column; gap: 4px">\s*<h2[^>]*>Still active after a week</h2>)',
     lambda m: m.group(1).replace('<div style="background', '<div id="retention" style="background', 1), regex=True)
once(r'<tbody>\s*<tr><th scope="row" style="text-align: left; padding: 12px 0[\s\S]*?</tbody>', '<tbody id="weeks"></tbody>', regex=True)

# Groups table.
once(r'<section (style="background: #1C1C1C; border-radius: 20px; padding: 24px; display: flex; flex-direction: column; gap: 16px">\s*<div style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px">\s*<div style="display: flex; flex-direction: column; gap: 4px">\s*<h2[^>]*>Groups</h2>)',
     lambda m: '<section id="groups" ' + m.group(1), regex=True)
once('<div style="font-size: 13px; color: #9A9A9A">Showing 8 of 128 · most recent activity first</div>', '<div style="font-size: 13px; color: #9A9A9A" id="groups-note"></div>')
once('<a href="#" style="display: inline-flex; align-items: center; min-height: 44px; padding: 0 6px; font-size: 14px; font-weight: 600">View all</a>',
     '<button type="button" id="viewall" style="display: inline-flex; align-items: center; min-height: 44px; padding: 0 6px; border: 0; background: transparent; color: #FFEA00; font: 600 14px Inter, sans-serif; cursor: pointer">View all</button>')
once(r'<tbody>\s*<tr><th scope="row" style="text-align: left; padding: 14px[\s\S]*?</tbody>', '<tbody id="group-rows"></tbody>', regex=True)

# LINE alerts card (not in the design yet), before the privacy notes.
CARD = 'background: #1C1C1C; border-radius: 20px; padding: 24px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px'
once('<section class="r21" style="display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 20px">',
     f'''<section id="alerts" aria-labelledby="alerts-title" style="{CARD}">
<div style="display: flex; flex-direction: column; gap: 6px; max-width: 640px">
<h2 id="alerts-title" style="margin: 0; font-family: Archivo, sans-serif; font-weight: 600; font-size: 20px">LINE alerts <span id="alerts-state" style="margin-left: 8px; vertical-align: middle; padding: 3px 10px; border-radius: 999px; background: #2E2E2E; color: #D6D6D6; font: 600 12px Inter, sans-serif">Checking…</span></h2>
<div style="font-size: 14px; line-height: 1.55; color: #D6D6D6">Foxi messages you on LINE when translations fail, LINE refuses replies, or something crashes. At most one alert per problem every 6 hours. Error codes only, never message text.</div>
<div id="alerts-code" hidden style="font-size: 14px; line-height: 1.55; color: #FFFFFF">Send <strong style="font-family: ui-monospace, Menlo, monospace; font-size: 16px; color: #FFEA00" id="alerts-cmd"></strong> to Foxi in your one-to-one chat with it. The code works once, for 10 minutes.</div>
</div>
<button type="button" id="alerts-connect" style="display: inline-flex; align-items: center; min-height: 48px; padding: 0 18px; border: 0; border-radius: 14px; background: #FFEA00; color: #0A0A0A; font: 600 14px Inter, sans-serif; cursor: pointer">Connect LINE alerts</button>
</section>
<section class="r21" style="display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 20px">''')

# Privacy notes: honest about what Foxi keeps.
once("Groups joined and removed · translations per group per day · language pair · business type · plan · free-limit hits · last active time",
     "Groups joined and removed · translations per group per day · language pair · business type · plan · free-limit hits · last active time · average reply time · LINE replies and push messages per day")

# LINE replies this month, against the free Reply API allowance (Thailand, from 1 February 2027).
once('<section class="r4"', '''<section id="quota" hidden aria-label="LINE replies this month" style="background: #1C1C1C; border-radius: 20px; padding: 22px; display: flex; flex-direction: column; gap: 12px">
<div style="display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 8px">
<h2 style="margin: 0; font-family: Archivo, sans-serif; font-weight: 600; font-size: 20px">LINE replies this month</h2>
<span id="q-badge" style="padding: 2px 10px; border-radius: 999px; font-size: 13px; font-weight: 600; background: #2E2E2E; color: #FFFFFF"></span>
</div>
<div style="display: flex; flex-wrap: wrap; align-items: baseline; gap: 8px"><span id="q-used" style="font-family: Archivo, sans-serif; font-weight: 800; font-size: 44px; line-height: 1; letter-spacing: -0.02em">–</span><span id="q-allowance" style="font-size: 16px; color: #9A9A9A"></span></div>
<div role="progressbar" id="q-bar" aria-label="Share of the free allowance used" aria-valuemin="0" aria-valuemax="100" style="height: 10px; border-radius: 5px; background: #2E2E2E; overflow: hidden"><div id="q-fill" style="height: 100%; width: 0; border-radius: 5px; background: #FFEA00"></div></div>
<div id="q-note" style="font-size: 13px; color: #9A9A9A"></div>
</section>
<section class="r4"''')
once('<h2 style="margin: 0; font-family: Archivo, sans-serif; font-weight: 600; font-size: 18px">Never stored</h2>',
     '<h2 style="margin: 0; font-family: Archivo, sans-serif; font-weight: 600; font-size: 18px">Never stored or shown here</h2>')
once("Message text · translations · member names · profile photos · group names · LINE user IDs",
     "Message text · translations · member names · profile photos · group names. LINE IDs never appear here: each group is a code made from a keyed hash.")

for left in ["{{", "[YOUR", "[TIME]", "sc-for", "Sample data", "Login.dc.html"]:
    if left in body: sys.exit(f"leftover design placeholder: {left}")

script = (ROOT / "scripts/admin-page.js").read_text()
page = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Foxi Translate · Superadmin</title>
<link rel="icon" href="https://foxitranslate.com/favicon-48.webp" type="image/webp">
{helmet.strip()}
<style>
#range button{{min-height:40px;padding:0 14px;border:0;border-radius:10px;background:transparent;color:#D6D6D6;font:500 14px Inter,sans-serif;cursor:pointer}}
#range button[aria-pressed=true]{{background:#FFFFFF;color:#0A0A0A;font-weight:600}}
a:focus-visible,button:focus-visible,input:focus-visible{{outline:2px solid #FFEA00;outline-offset:2px}}
.empty{{color:#9A9A9A;font-size:14px;padding:12px 0}}
[hidden]{{display:none !important}}
@media (max-width: 1000px){{#sidebar{{position:static !important;height:auto !important;min-height:0 !important;max-width:none !important;flex-basis:100% !important;min-width:0 !important;width:100%;padding:12px !important;gap:12px !important;border-radius:20px !important;overflow:visible !important}}#sidebar nav{{flex-direction:row !important;overflow-x:auto;gap:6px !important;scrollbar-width:none;margin:0 -12px;padding:0 12px}}#sidebar nav::-webkit-scrollbar{{display:none}}#sidebar nav>*{{flex:0 0 auto;min-height:40px !important;padding:0 14px !important;gap:8px !important;font-size:14px !important}}#sidebar nav>span[aria-disabled]{{display:none !important}}#sidebar>div:last-child{{flex-direction:row !important;align-items:center;justify-content:space-between;margin-top:0 !important;padding-top:12px !important}}#sidebar>div:last-child>a{{flex:0 0 auto;padding:0 14px !important;min-height:40px !important}}}}
</style>
</head>
<body>
{body}
<script>
{script}
</script>
</body>
</html>
"""
out = ROOT / "src/admin-page/page.html"
out.write_text(page)
print(f"wrote {out.relative_to(ROOT)} ({len(page):,} bytes)")

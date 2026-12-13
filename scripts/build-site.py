"""Builds the website's three landing pages from the brand kit designs.

Input:  design/landing-{en,th,my}.dc.html  (exported from the Foxi brand kit canvas)
Output: public/index.html, public/th/index.html, public/my/index.html

Run:    python3 -I scripts/build-site.py

The pages keep the design's markup and animation. This script adds the <head>
(SEO, hreflang, structured data), swaps the design's placeholders for ones the
Worker fills in (%%LINE_ADD_URL%%, %%LINE_ID%%, %%LINE_QR:...%%, contact button),
and corrects claims that aren't true yet (language count, Pro on sale).
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = "https://foxitranslate.com"
URLS = {"en": "/", "th": "/th/", "my": "/my/"}

PAGES = {
    "en": dict(
        out="public/index.html",
        title="Foxi Translate – Translator Bot for LINE Groups",
        description="Add Foxi to your LINE group and everyone chats in their own language. Auto-translates Thai, English, Chinese, Myanmar and 18 more. Free to start.",
        og_title="Foxi Translate: Every language, one chat.",
        og_description="A translator bot for LINE groups. Everyone types in their own language. Free to start.",
        og_image="og-image.png", locale="en_US",
        logo_alt="Foxi Translate logo",
        mascot_alt="Foxi, the yellow fox mascot",
        chat_alt="LINE group chat translated from Thai into Chinese and English by Foxi",
        qr_alt="QR code to add Foxi Translate on LINE",
        pro_button="Get Pro", pro_soon="Coming soon",
        badge="MOST POPULAR", badge_soon="COMING SOON",
        contact_button="Contact us", contact_soon="Contact us soon",
        privacy="Privacy", terms="Terms",
        fixes=[
            ("Messages are translated and not kept. [CONFIRM THIS BEFORE LAUNCH]", "Messages are translated and not kept. Foxi stores only each group's settings."),
            (">+ 90 more<", ">+ 13 more<"),
            ("Over 100 languages, including Thai, English, Chinese, Myanmar, Lao, Khmer, Japanese, Korean and Vietnamese.",
             "22 languages, including Thai, English, Chinese, Myanmar, Lao, Khmer, Japanese, Korean and Vietnamese."),
            ("Prices in Thai baht, VAT included. Pay with PromptPay or card. Cancel any time.",
             "Prices in Thai baht, VAT included. Pro and Business open soon, with payment by PromptPay or card."),
            ("Pay inside LINE with PromptPay or a card. Pro renews each month or year, and you can cancel any time.",
             "The Free plan needs no payment. Pro opens soon: you'll pay inside LINE with PromptPay or a card, and can cancel any time."),
        ],
    ),
    "th": dict(
        out="public/th/index.html",
        title="บอทแปลภาษา LINE แปลในกลุ่มอัตโนมัติ | Foxi Translate",
        description="บอทแปลภาษาในกลุ่ม LINE แปลไทย พม่า ลาว กัมพูชา จีน และภาษาอื่นรวม 22 ภาษาอัตโนมัติ สั่งงานลูกน้องต่างชาติให้เข้าใจตรงกัน เริ่มใช้ฟรี",
        og_title="แชทกลุ่มเดียว เข้าใจกันทุกภาษา | Foxi Translate",
        og_description="บอทแปลภาษาในกลุ่ม LINE สั่งงานลูกน้องพม่า ลาว กัมพูชาให้เข้าใจตรงกัน ใช้ฟรี",
        og_image="og-image-th.png", locale="th_TH",
        logo_alt="โลโก้ Foxi Translate",
        mascot_alt="Foxi จิ้งจอกสีเหลือง มาสคอตของ Foxi Translate",
        chat_alt="แชทกลุ่ม LINE ที่ Foxi แปลจากภาษาไทยเป็นภาษาพม่าและอังกฤษ",
        qr_alt="QR โค้ดเพิ่มเพื่อน Foxi Translate ใน LINE",
        pro_button="สมัคร Pro", pro_soon="เร็วๆ นี้",
        badge="ยอดนิยม", badge_soon="เร็วๆ นี้",
        contact_button="ติดต่อฝ่ายขาย", contact_soon="ติดต่อได้เร็วๆ นี้",
        privacy="นโยบายความเป็นส่วนตัว", terms="ข้อกำหนดการใช้งาน",
        fixes=[
            ("ไม่เก็บข้อความหลังแปลเสร็จ [ยืนยันก่อนเปิดตัว]", "ไม่เก็บข้อความหลังแปลเสร็จ เก็บเฉพาะการตั้งค่าของกลุ่ม"),
            (">+ อีกกว่า 90 ภาษา<", ">+ อีก 13 ภาษา<"),
            ("และอีกกว่า 100 ภาษา ทั้งสองทิศทาง", "รวมทั้งหมด 22 ภาษา ทั้งสองทิศทาง"),
            ("ถ้าใช้เยอะขึ้นอัปเกรดเป็น Pro ได้ในราคา 249 บาทต่อกลุ่มต่อเดือน", "แพ็กเกจ Pro ราคา 249 บาทต่อกลุ่มต่อเดือน เปิดให้ใช้เร็วๆ นี้"),
            ("ชำระผ่านพร้อมเพย์หรือบัตร ยกเลิกได้ทุกเมื่อ", "แพ็กเกจ Pro และ Business เปิดให้ใช้เร็วๆ นี้ ชำระผ่านพร้อมเพย์หรือบัตร"),
        ],
    ),
    "my": dict(
        out="public/my/index.html",
        title="Foxi Translate – LINE Group တွေအတွက် ဘာသာပြန် AI",
        description="Foxi ကို LINE Group ထဲ ထည့်လိုက်ရုံပါပဲ။ ထိုင်း၊ မြန်မာ၊ အင်္ဂလိပ်၊ တရုတ် အပါအဝင် ဘာသာစကား ၂၂ မျိုးကို ချက်ချင်း ဘာသာပြန်ပေးပါတယ်။ အခမဲ့ သုံးနိုင်ပါတယ်။",
        og_title="Foxi Translate – ဘာသာစကား မတူလည်း နားလည်အောင် ပြောနိုင်ပြီ",
        og_description="LINE Group တွေအတွက် ဘာသာပြန် Bot။ အခမဲ့ သုံးနိုင်ပါတယ်။",
        og_image="og-image-my.png", locale="my_MM",
        logo_alt="Foxi Translate လိုဂို",
        mascot_alt="Foxi၊ အဝါရောင် မြေခွေးလေး",
        chat_alt="Foxi က ထိုင်းစာကို မြန်မာနဲ့ အင်္ဂလိပ်လို ဘာသာပြန်ပေးနေတဲ့ LINE Group Chat",
        qr_alt="LINE မှာ Foxi Translate ကို ထည့်ရန် QR ကုဒ်",
        pro_button="Pro ယူမယ်", pro_soon="မကြာမီ",
        badge="လူကြိုက်အများဆုံး", badge_soon="မကြာမီ",
        contact_button="ကျွန်တော်တို့နဲ့ ပြောမယ်", contact_soon="မကြာမီ ဆက်သွယ်နိုင်ပါမယ်",
        privacy="ကိုယ်ရေးအချက်အလက် မူဝါဒ", terms="စည်းမျဉ်းများ",
        fixes=[
            ("ဘာသာပြန်ပြီးရင် Message တွေကို မသိမ်းထားပါဘူး။ [မစတင်မီ အတည်ပြုပါ]", "ဘာသာပြန်ပြီးရင် Message တွေကို မသိမ်းထားပါဘူး။ Group ရဲ့ Setting ကိုပဲ သိမ်းပါတယ်။"),
            (">+ နောက်ထပ် ၉၀ ကျော်<", ">+ နောက်ထပ် ၁၃ မျိုး<"),
            ("ဘာသာစကား ၁၀၀ ကျော် ရပါတယ်။", "ဘာသာစကား ၂၂ မျိုး ရပါတယ်။"),
            ("PromptPay ဒါမှမဟုတ် Card နဲ့ ပေးနိုင်ပါတယ်။ ဘယ်အချိန်မဆို ရပ်လို့ရပါတယ်။",
             "Pro နဲ့ Business ကို မကြာမီ စတင်ပါမယ်။ PromptPay ဒါမှမဟုတ် Card နဲ့ ပေးနိုင်ပါမယ်။"),
            ("LINE ထဲမှာပဲ PromptPay ဒါမှမဟုတ် Card နဲ့ ပေးနိုင်ပါတယ်။ Pro က လစဉ် ဒါမှမဟုတ် နှစ်စဉ် အလိုလို သက်တမ်းတိုးပြီး ဘယ်အချိန်မဆို ရပ်လို့ရပါတယ်။",
             "Free က ငွေပေးစရာ မလိုပါဘူး။ Pro ကို မကြာမီ စတင်ပါမယ်။ LINE ထဲမှာပဲ PromptPay ဒါမှမဟုတ် Card နဲ့ ပေးနိုင်ပြီး ဘယ်အချိန်မဆို ရပ်လို့ရပါမယ်။"),
        ],
    ),
}


FREE_WORDING = {
    "en": [
        (">Try Foxi in one group.<", ">Try Foxi in any group.<"),
        ("</svg>1 group</li>", "</svg>Any number of groups</li>"),
        ("</svg>50 translations a day</li>", "</svg>50 translations a day per group</li>"),
    ],
    "th": [
        (">เหมาะสำหรับลองใช้ 1 กลุ่ม<", ">ลองใช้ได้ทุกกลุ่ม<"),
        ("</svg>1 กลุ่ม</li>", "</svg>ใช้ได้ไม่จำกัดจำนวนกลุ่ม</li>"),
        ("</svg>แปลได้ 50 ข้อความต่อวัน</li>", "</svg>แปลได้ 50 ข้อความต่อวัน ต่อกลุ่ม</li>"),
        ("แพ็กเกจฟรีแปลได้ 50 ข้อความต่อวันใน 1 กลุ่ม", "แพ็กเกจฟรีแปลได้ 50 ข้อความต่อวันในแต่ละกลุ่ม"),
    ],
    "my": [
        (">Group တစ်ခုမှာ စမ်းသုံးကြည့်ပါ။<", ">ဘယ် Group မှာမဆို စမ်းသုံးကြည့်ပါ။<"),
        ("</svg>Group ၁ ခု</li>", "</svg>Group အရေအတွက် အကန့်အသတ်မရှိ</li>"),
        ("</svg>တစ်ရက် ဘာသာပြန် ၅၀ ကြိမ်</li>", "</svg>Group တစ်ခုလျှင် တစ်ရက် ဘာသာပြန် ၅၀ ကြိမ်</li>"),
    ],
}


def once(s, old, new, count=1):
    n = s.count(old)
    if n != count:
        sys.exit(f"expected {count}x, found {n}x: {old[:80]}")
    return s.replace(old, new)


def sub_once(s, pattern, repl, count=1):
    out, n = re.subn(pattern, repl, s)
    if n != count:
        sys.exit(f"expected {count}x, found {n}x: {pattern[:80]}")
    return out


def head(lang, p, fonts, style):
    hreflang = "\n".join(
        f'<link rel="alternate" hreflang="{l}" href="{SITE}{u}">' for l, u in URLS.items()
    ) + f'\n<link rel="alternate" hreflang="x-default" href="{SITE}/">'
    # Only the Free plan is on offer today; add Pro here once it can be bought.
    ld = {
        "@context": "https://schema.org",
        "@type": "SoftwareApplication",
        "name": "Foxi Translate",
        "applicationCategory": "CommunicationApplication",
        "operatingSystem": "LINE (iOS, Android)",
        "description": "A translator bot for LINE groups. Everyone types in their own language and Foxi replies with the translation.",
        "url": f"{SITE}/",
        "inLanguage": ["en", "th", "my"],
        "logo": f"{SITE}/icon-512.webp",
        "offers": [{"@type": "Offer", "name": "Free", "price": "0", "priceCurrency": "THB"}],
    }
    return f"""<!doctype html>
<html lang="{lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{p['title']}</title>
<meta name="description" content="{p['description']}">
<link rel="canonical" href="{SITE}{URLS[lang]}">
{hreflang}
<meta property="og:type" content="website">
<meta property="og:site_name" content="Foxi Translate">
<meta property="og:title" content="{p['og_title']}">
<meta property="og:description" content="{p['og_description']}">
<meta property="og:url" content="{SITE}{URLS[lang]}">
<meta property="og:image" content="{SITE}/{p['og_image']}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:locale" content="{p['locale']}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#0A0A0A">
<link rel="icon" href="/favicon-48.webp" type="image/webp" sizes="48x48">
<link rel="icon" href="/favicon.webp" type="image/webp" sizes="192x192">
<link rel="icon" href="/favicon.png" type="image/png" sizes="192x192">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
{fonts}
<style>
{style}
.fx-hide-sm{{}}
@media (max-width: 900px) {{ .fx-nav-link {{ display: none }} }} @media (max-width: 720px) {{ header {{ gap: 12px !important }} header nav {{ gap: 8px !important; flex-wrap: nowrap !important }} header summary {{ padding: 0 10px !important; gap: 6px !important }} header nav > a:last-child {{ padding: 0 16px !important; font-size: 14px !important }} header {{ position: relative !important }} header details {{ position: static !important }} header details > div {{ left: auto !important; right: 24px !important; top: calc(100% - 14px) !important }} }} @media (max-width: 420px) {{ header summary > svg:first-child {{ display: none }} header nav > a:last-child {{ padding: 0 12px !important }} }} @media (max-width: 360px) {{ header {{ padding-left: 16px !important; padding-right: 16px !important; gap: 8px !important }} header details > div {{ right: 16px !important }} }}
</style>
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>
</head>
<body>
"""


def build(lang, p):
    src = open(os.path.join(ROOT, f"design/landing-{lang}.dc.html"), encoding="utf-8").read()
    helmet = re.search(r"<helmet>([\s\S]*?)</helmet>", src).group(1)
    fonts = re.search(r'<link href="https://fonts\.googleapis\.com[^>]*>', helmet).group(0)
    style = re.search(r"<style>([\s\S]*?)</style>", helmet).group(1).strip()
    logic = re.search(r'<script type="text/x-dc"[\s\S]*?</script>', src).group(0)
    on = re.search(r'const on = "([^"]*)"', logic).group(1)
    off = re.search(r'const off = "([^"]*)"', logic).group(1)
    per_year, per_month = re.search(r"proPer: yearly \? '([^']*)' : '([^']*)'", logic).groups()

    body = src[src.index("</helmet>") + len("</helmet>"):src.index('<script type="text/x-dc"')]
    body = body.replace("</x-dc>", "").strip()

    # Honest copy.
    for old, new in p["fixes"]:
        body = once(body, old, new)

    # Language switcher and footer links.
    for l, u in URLS.items():
        name = {"en": "Landing.dc.html", "th": "Landing_th.dc.html", "my": "Landing_my.dc.html"}[l]
        body = once(body, f'href="{name}"', f'href="{u}"')
    body = once(body, f'href="#top" style="color: #BDBDBD; text-decoration: none">{p["privacy"]}<',
                f'href="/privacy" style="color: #BDBDBD; text-decoration: none">{p["privacy"]}<')
    body = once(body, f'href="#top" style="color: #BDBDBD; text-decoration: none">{p["terms"]}<',
                f'href="/terms" style="color: #BDBDBD; text-decoration: none">{p["terms"]}<')

    # Page width: 1280px containers (the design uses 1200px).
    body = once(body, "max-width: 1200px", "max-width: 1280px", count=10)
    # Free has no group limit: 50 translations a day in each group (src/plans.ts).
    # Language button: short code (EN / TH / MY) instead of the full name.
    body = sub_once(body, r'(<summary aria-label="Language"[^>]*>(?:(?!</summary>).)*?<span[^>]*>)[^<]+(</span>)',
                    lambda m: m.group(1) + lang.upper() + m.group(2))
    # Myanmar header button: shorter so the header fits one row on small phones.
    if lang == "my":
        body = once(body, ">LINE မှာ ထည့်မယ်</a></nav>", ">LINE မှာ ထည့်</a></nav>")
    for old, new in FREE_WORDING[lang]:
        body = once(body, old, new)
    # Pro isn't on sale yet.
    body = once(body, f">{p['badge']}</span>", f">{p['badge_soon']}</span>")
    body = sub_once(body, r'<a href="#start" style="([^"]*)">' + re.escape(p["pro_button"]) + "</a>",
                    lambda m: f'<span style="{m.group(1)}; cursor: default" aria-disabled="true">{p["pro_soon"]}</span>')
    # Business: a mail link once CONTACT_EMAIL is set, otherwise "soon".
    body = sub_once(body, r'<a href="#start" style="([^"]*)">' + re.escape(p["contact_button"]) + "</a>",
                    lambda m: (f'%%IF_CONTACT%%<a href="%%CONTACT_HREF%%" style="{m.group(1)}">{p["contact_button"]}</a>'
                               f'%%ELSE%%<span style="{m.group(1)}; opacity: 0.6; cursor: default" aria-disabled="true">{p["contact_soon"]}</span>%%END_CONTACT%%'))
    # Every other "add" button opens Foxi in LINE.
    body = body.replace('href="#start"', 'href="%%LINE_ADD_URL%%"')
    body = once(body, "[YOUR LINE ID]", "%%LINE_ID%%")
    body = sub_once(body, r'<div style="[^"]*">\[YOUR QR\]</div>', f"%%LINE_QR:{p['qr_alt']}%%")

    # Pricing toggle without the design tool's runtime.
    body = once(body, 'onClick="{{ pickMonthly }}" style="{{ monthlyStyle }}"', f'data-period="month" aria-pressed="true" style="{on}"')
    body = once(body, 'onClick="{{ pickYearly }}" style="{{ yearlyStyle }}"', f'data-period="year" aria-pressed="false" style="{off}"')
    body = sub_once(body, r'(<span style="[^"]*")>\{\{ proPrice \}\}</span>', r'\1 id="pro-price">฿249</span>')
    body = sub_once(body, r'(<span style="[^"]*")>\{\{ proPer \}\}</span>', rf'\1 id="pro-per">{per_month}</span>')
    if "{{" in body:
        sys.exit(f"{lang}: unhandled {{{{ }}}} binding left")

    # Alt text and small-screen header.
    body = once(body, 'href="#top" style="text-decoration: none" aria-label="Foxi Translate"',
                f'href="#top" style="text-decoration: none" aria-label="{p["logo_alt"]}"')
    body = once(body, 'style="position: absolute; right: -18px; top: -78px" aria-hidden="true"',
                f'style="position: absolute; right: -18px; top: -78px" role="img" aria-label="{p["mascot_alt"]}"')
    body = sub_once(body, r'(<svg width="150" height="150" viewBox="0 0 240 240") aria-hidden="true">',
                    rf'\1 role="img" aria-label="{p["mascot_alt"]}">')
    body = once(body, '<div style="position: relative; background: #1C1C1C; border-radius: 28px; padding: 20px; display: flex; flex-direction: column; gap: 14px; border: 1px solid #2E2E2E">',
                f'<div role="img" aria-label="{p["chat_alt"]}" style="position: relative; background: #1C1C1C; border-radius: 28px; padding: 20px; display: flex; flex-direction: column; gap: 14px; border: 1px solid #2E2E2E">')
    for anchor in ("#how", "#features", "#pricing", "#faq"):
        body = body.replace(f'<a href="{anchor}" style="color: #FFFFFF; text-decoration: none"',
                            f'<a href="{anchor}" class="fx-nav-link" style="color: #FFFFFF; text-decoration: none"', 1)

    for leftover in ("[YOUR", "[CONFIRM", "ยืนยันก่อนเปิดตัว", "မစတင်မီ အတည်ပြုပါ", ".dc.html", "_blob"):
        if leftover in body:
            sys.exit(f"{lang}: leftover {leftover!r}")

    script = f"""<script>
// Pro price follows the billing toggle.
(() => {{
  const on = {json.dumps(on)}, off = {json.dumps(off)};
  const text = {{ month: ["฿249", {json.dumps(per_month, ensure_ascii=False)}], year: ["฿2,490", {json.dumps(per_year, ensure_ascii=False)}] }};
  const buttons = document.querySelectorAll("[data-period]");
  for (const b of buttons) b.addEventListener("click", () => {{
    for (const o of buttons) {{ const picked = o === b; o.setAttribute("aria-pressed", String(picked)); o.style.cssText = picked ? on : off; }}
    document.getElementById("pro-price").textContent = text[b.dataset.period][0];
    document.getElementById("pro-per").textContent = text[b.dataset.period][1];
  }});
}})();
</script>
"""
    html = head(lang, p, fonts, style) + body + "\n" + script + "</body>\n</html>\n"
    out = os.path.join(ROOT, p["out"])
    os.makedirs(os.path.dirname(out), exist_ok=True)
    open(out, "w", encoding="utf-8").write(html)
    print(f"{p['out']}: {len(html):,} bytes")


for lang, page in PAGES.items():
    build(lang, page)

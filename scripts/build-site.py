"""Builds the website from the brand kit designs.

Input:  design/landing-{en,th,my}.dc.html, design/page-*.dc.html, design/{privacy,terms}.dc.html
        (exported from the Foxi brand kit canvas), scripts/legal.json
Output: public/index.html, public/th/index.html, public/my/index.html,
        public/{how-it-works,features,use-cases,pricing,faq,privacy,terms}.html

Run:    python3 -I scripts/build-site.py

The pages keep the design's markup and animation. This script adds the <head>
(SEO, hreflang, structured data), swaps the design's placeholders for ones the
Worker fills in (%%LINE_ADD_URL%%, %%LINE_ID%%, %%LINE_QR:...%%, contact button),
and corrects claims that aren't true yet (language count, Pro on sale).
"""
import html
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


# Design files link to each other by file name; these are their paths on the site.
LINKS = {
    "Landing.dc.html": "/", "Landing_th.dc.html": "/th/", "Landing_my.dc.html": "/my/",
    "HowItWorks.dc.html": "/how-it-works", "Features.dc.html": "/features", "UseCases.dc.html": "/use-cases",
    "Pricing.dc.html": "/pricing", "FAQ.dc.html": "/faq", "Privacy.dc.html": "/privacy", "Terms.dc.html": "/terms",
}

# The new header and footer exist only in English in the designs; these are their Thai and Myanmar words.
# Thai and Myanmar menus point at sections of their own home page, since the other pages are English only.
CHROME = {
    "th": dict(
        anchors={"HowItWorks.dc.html": "#how", "Features.dc.html": "#features", "UseCases.dc.html": "#tone",
                 "Pricing.dc.html": "#pricing", "FAQ.dc.html": "#faq"},
        text={"How it works": "วิธีใช้", "Features": "จุดเด่น", "Use cases": "ตามธุรกิจ", "Pricing": "ราคา",
              "FAQ": "คำถามที่พบบ่อย", "Add Foxi on LINE": "เพิ่ม Foxi ใน LINE", "LANGUAGE": "ภาษา",
              "PRODUCT": "ผลิตภัณฑ์", "HELP": "ช่วยเหลือ", "LEGAL": "กฎหมาย",
              "Privacy policy": "นโยบายความเป็นส่วนตัว", "Terms of use": "ข้อกำหนดการใช้งาน",
              "The translator bot for LINE groups. Everyone types in their own language, and Foxi translates for the rest.":
                  "บอทแปลภาษาสำหรับกลุ่ม LINE ทุกคนพิมพ์ภาษาของตัวเอง แล้ว Foxi แปลให้คนอื่นในกลุ่มเข้าใจ",
              "© 2026 Foxi Translate. Made in Thailand.": "© 2026 Foxi Translate ผลิตในประเทศไทย",
              "LINE is a trademark of LY Corporation.": "LINE เป็นเครื่องหมายการค้าของ LY Corporation"},
        aria={"Foxi Translate home": "หน้าแรก Foxi Translate", "Menu": "เมนู", "Main": "เมนูหลัก", "Language": "ภาษา"},
    ),
    "my": dict(
        anchors={"HowItWorks.dc.html": "#how", "Features.dc.html": "#features", "UseCases.dc.html": "#tone",
                 "Pricing.dc.html": "#pricing", "FAQ.dc.html": "#faq"},
        text={"How it works": "သုံးနည်း", "Features": "ဘာတွေလုပ်ပေးလဲ", "Use cases": "လုပ်ငန်းအလိုက်", "Pricing": "ဈေးနှုန်း",
              "FAQ": "မေးလေ့ရှိတာများ", "Add Foxi on LINE": "Foxi ကို LINE မှာ ထည့်မယ်", "LANGUAGE": "ဘာသာစကား",
              "PRODUCT": "Foxi အကြောင်း", "HELP": "အကူအညီ", "LEGAL": "ဥပဒေ",
              "Privacy policy": "ကိုယ်ရေးအချက်အလက် မူဝါဒ", "Terms of use": "စည်းမျဉ်းများ",
              "The translator bot for LINE groups. Everyone types in their own language, and Foxi translates for the rest.":
                  "LINE Group တွေအတွက် ဘာသာပြန် Bot ပါ။ ကိုယ့်ဘာသာစကားနဲ့ ရိုက်ရုံပါပဲ၊ ကျန်တဲ့သူတွေအတွက် Foxi က ဘာသာပြန်ပေးပါတယ်။",
              "© 2026 Foxi Translate. Made in Thailand.": "© 2026 Foxi Translate။ ထိုင်းနိုင်ငံမှာ ဖန်တီးထားပါတယ်။",
              "LINE is a trademark of LY Corporation.": "LINE သည် LY Corporation ၏ ကုန်အမှတ်တံဆိပ် ဖြစ်ပါတယ်။"},
        aria={"Foxi Translate home": "Foxi Translate ပင်မစာမျက်နှာ", "Menu": "မီနူး", "Main": "ပင်မ မီနူး", "Language": "ဘာသာစကား"},
    ),
}


def parts(name):
    """A design file's fonts link, CSS, body markup and (if any) DC logic."""
    src = open(os.path.join(ROOT, f"design/{name}.dc.html"), encoding="utf-8").read()
    helmet = re.search(r"<helmet>([\s\S]*?)</helmet>", src).group(1)
    fonts = re.search(r'<link href="https://fonts\.googleapis\.com[^>]*>', helmet).group(0)
    style = re.search(r"<style>([\s\S]*?)</style>", helmet).group(1).strip()
    m = re.search(r'<script type="text/x-dc"[\s\S]*?</script>', src)
    end = m.start() if m else src.index("</x-dc>")
    body = src[src.index("</helmet>") + len("</helmet>"):end].replace("</x-dc>", "").strip()
    return fonts, style, body, (m.group(0) if m else "")


def header_footer(body):
    h = re.search(r"<header[\s\S]*?</header>", body).group(0)
    f = re.search(r"<footer[\s\S]*?</footer>", body).group(0)
    return h, f


def set_language(chrome, lang):
    """Marks `lang` as the current language in the header's menus, and shows its code on the button."""
    check = re.search(r'lang="en" style="[^"]*background: #2E2E2E">[\s\S]*?(<svg[\s\S]*?</svg>)</a>', chrome).group(1)

    def item(m):
        href, l, style, inner = m.groups()
        style = style.replace("background: #2E2E2E", "").rstrip("; ")
        inner = inner.replace(check, "")
        if l == lang:
            style += "; background: #2E2E2E"
            inner += check
        return f'<a href="{href}" lang="{l}" style="{style}">{inner}</a>'

    chrome, n = re.subn(r'<a href="([^"]*)" lang="(\w+)" style="([^"]*border-radius: 10px[^"]*)">([\s\S]*?)</a>', item, chrome)
    assert n == 3, n
    chrome, n = re.subn(r'(lang="(\w+)" style="[^"]*border: 1px solid )#(?:FFEA00|2E2E2E)',
                        lambda m: m.group(1) + ("#FFEA00" if m.group(2) == lang else "#2E2E2E"), chrome)
    assert n == 3, n
    return sub_once(chrome, r'(<details class="fx-lang"[^>]*><summary[^>]*>[\s\S]*?<span[^>]*>)[^<]+(</span>)',
                    lambda m: m.group(1) + lang.upper() + m.group(2))


def localize(chrome, lang):
    """English header/footer -> Thai or Myanmar."""
    c = CHROME[lang]
    for f, a in c["anchors"].items():
        chrome = chrome.replace(f'href="{f}"', f'href="{a}"')
    chrome = re.sub(r'href="Landing\.dc\.html"(?! lang=)', f'href="{URLS[lang]}"', chrome)
    chrome = chrome.replace('href="Landing.dc.html#start"', 'href="#start"')
    for en, tr in c["text"].items():
        chrome, n = re.subn(">" + re.escape(en) + "(?=<)", ">" + tr, chrome)
        if not n:
            sys.exit(f"{lang}: chrome text not found: {en}")
    # Wide letter spacing suits English capitals but breaks up Thai and Myanmar script.
    for label in ("LANGUAGE", "PRODUCT", "HELP", "LEGAL"):
        chrome = chrome.replace(f'letter-spacing: 0.12em; color: #9A9A9A">{c["text"][label]}<', f'color: #9A9A9A">{c["text"][label]}<')
    for en, tr in c["aria"].items():
        chrome = chrome.replace(f'aria-label="{en}"', f'aria-label="{tr}"')
    return chrome


def fix_links(body, where):
    body = re.sub(r'href="(?:[A-Za-z_]+\.dc\.html)?#start"', 'href="%%LINE_ADD_URL%%"', body)

    def link(m):
        if m.group(1) not in LINKS:
            sys.exit(f"{where}: unknown link {m.group(1)}")
        return f'href="{LINKS[m.group(1)]}{m.group(2) or ""}"'
    return re.sub(r'href="([A-Za-z_]+\.dc\.html)(#[\w-]+)?"', link, body)


def placeholders(body, where, qr_alt):
    body = body.replace("max-width: 1200px", "max-width: 1280px")
    body = body.replace("[YOUR LINE ID]", "%%LINE_ID%%")
    body = re.sub(r'<div style="[^"]*">\[YOUR QR\]</div>', f"%%LINE_QR:{qr_alt}%%", body)
    for leftover in ("[YOUR", "[CONFIRM", "[OWNER", "[ADDRESS", "[PAYMENT", "[REFUND", "ยืนยันก่อนเปิดตัว", "မစတင်မီ အတည်ပြုပါ", ".dc.html", "_blob", "{{"):
        if leftover in body:
            i = body.index(leftover)
            sys.exit(f"{where}: leftover {leftover!r}: {body[i - 60:i + 60]}")
    return body


def pro_not_on_sale(body, button, soon):
    """Pro can't be bought yet: its button is a disabled label."""
    return sub_once(body, r'<a href="#start" style="([^"]*)">' + re.escape(button) + "</a>",
                    lambda m: f'<span style="{m.group(1)}; cursor: default" aria-disabled="true">{soon}</span>')


def business_contact(body, button, soon):
    """Business: a mail link once CONTACT_EMAIL is set, otherwise "soon"."""
    return sub_once(body, r'<a href="#start" style="([^"]*)">' + re.escape(button) + "</a>",
                    lambda m: (f'%%IF_CONTACT%%<a href="%%CONTACT_HREF%%" style="{m.group(1)}">{button}</a>'
                               f'%%ELSE%%<span style="{m.group(1)}; opacity: 0.6; cursor: default" aria-disabled="true">{soon}</span>%%END_CONTACT%%'))


def price_toggle(body, logic):
    """The Pro price follows the Monthly / Yearly toggle, without the design tool's runtime."""
    on = re.search(r'const on = "([^"]*)"', logic).group(1)
    off = re.search(r'const off = "([^"]*)"', logic).group(1)
    per_year, per_month = re.search(r"proPer: yearly \? '([^']*)' : '([^']*)'", logic).groups()
    body = once(body, 'onClick="{{ pickMonthly }}" style="{{ monthlyStyle }}"', f'data-period="month" aria-pressed="true" style="{on}"')
    body = once(body, 'onClick="{{ pickYearly }}" style="{{ yearlyStyle }}"', f'data-period="year" aria-pressed="false" style="{off}"')
    body = sub_once(body, r'(<span style="[^"]*")>\{\{ proPrice \}\}</span>', r'\1 id="pro-price">฿249</span>')
    body = sub_once(body, r'(<span style="[^"]*")>\{\{ proPer \}\}</span>', rf'\1 id="pro-per">{per_month}</span>')
    script = f"""<script>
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
    return body, script


def faq_ld(body):
    """FAQPage structured data from the page's question list."""
    qa = []
    for q, a in re.findall(r"<details[^>]*><summary[^>]*>([\s\S]*?)</summary>\s*<p[^>]*>([\s\S]*?)</p>\s*</details>", body):
        clean = lambda t: html.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", t))).strip()
        qa.append({"@type": "Question", "name": clean(q), "acceptedAnswer": {"@type": "Answer", "text": clean(a)}})
    if not qa:
        sys.exit("no FAQ questions found")
    return {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": qa}


def head(lang, path, meta, fonts, style, ld, alternates=True):
    links = ""
    if alternates:
        links = "\n".join(f'<link rel="alternate" hreflang="{l}" href="{SITE}{u}">' for l, u in URLS.items())
        links += f'\n<link rel="alternate" hreflang="x-default" href="{SITE}/">'
    lds = "\n".join(f'<script type="application/ld+json">{json.dumps(x, ensure_ascii=False)}</script>' for x in ld)
    return f"""<!doctype html>
<html lang="{lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{meta['title']}</title>
<meta name="description" content="{meta['description']}">
<link rel="canonical" href="{SITE}{path}">
{links}
<meta property="og:type" content="website">
<meta property="og:site_name" content="Foxi Translate">
<meta property="og:title" content="{meta.get('og_title', meta['title'])}">
<meta property="og:description" content="{meta.get('og_description', meta['description'])}">
<meta property="og:url" content="{SITE}{path}">
<meta property="og:image" content="{SITE}/{meta.get('og_image', 'og-image.png')}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:locale" content="{meta.get('locale', 'en_US')}">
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
a:focus-visible, summary:focus-visible, button:focus-visible {{ outline: 2px solid #FFEA00; outline-offset: 2px }}
</style>
<script>
// Close the phone menu when one of its links is tapped (it may jump within the same page).
document.addEventListener("click", (e) => {{ const a = e.target.closest(".fx-mob a"); if (a) a.closest("details").open = false; }});
</script>
{lds}
</head>
<body>
"""


def write(out, text):
    path = os.path.join(ROOT, out)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, "w", encoding="utf-8").write(text)
    print(f"{out}: {len(text):,} bytes")


APP_LD = {
    "@context": "https://schema.org", "@type": "SoftwareApplication", "name": "Foxi Translate",
    "applicationCategory": "CommunicationApplication", "operatingSystem": "LINE (iOS, Android)",
    "description": "A translator bot for LINE groups. Everyone types in their own language and Foxi replies with the translation.",
    "url": f"{SITE}/", "inLanguage": ["en", "th", "my"], "logo": f"{SITE}/icon-512.webp",
    # Only the Free plan is on offer today; add Pro here once it can be bought.
    "offers": [{"@type": "Offer", "name": "Free", "price": "0", "priceCurrency": "THB"}],
}

EN_FONTS, EN_STYLE, EN_BODY, _ = parts("landing-en")
EN_HEADER, EN_FOOTER = header_footer(EN_BODY)
CHROME_CSS = EN_STYLE[EN_STYLE.index("/* site chrome"):]


def build_landing(lang, p):
    fonts, style, body, logic = parts(f"landing-{lang}")
    if lang != "en":
        # Same header and footer as the English page, in this language.
        h, f = header_footer(body)
        new_h, new_f = localize(EN_HEADER + "<!--split-->" + EN_FOOTER, lang).split("<!--split-->")
        body = body.replace(h, new_h).replace(f, new_f)
        if "/* site chrome" not in style:
            style += "\n" + CHROME_CSS
    h, _ = header_footer(body)
    body = body.replace(h, set_language(h, lang))

    for old, new in p["fixes"] + FREE_WORDING[lang]:
        body = once(body, old, new)
    body = once(body, f">{p['badge']}</span>", f">{p['badge_soon']}</span>")
    body = pro_not_on_sale(body, p["pro_button"], p["pro_soon"])
    body = business_contact(body, p["contact_button"], p["contact_soon"])
    body, script = price_toggle(body, logic)
    body = fix_links(body, lang)

    # Alt text.
    body = once(body, 'style="position: absolute; right: -18px; top: -78px" aria-hidden="true"',
                f'style="position: absolute; right: -18px; top: -78px" role="img" aria-label="{p["mascot_alt"]}"')
    body = sub_once(body, r'(<svg width="150" height="150" viewBox="0 0 240 240") aria-hidden="true">',
                    rf'\1 role="img" aria-label="{p["mascot_alt"]}">')
    body = once(body, '<div style="position: relative; background: #1C1C1C; border-radius: 28px; padding: 20px; display: flex; flex-direction: column; gap: 14px; border: 1px solid #2E2E2E">',
                f'<div role="img" aria-label="{p["chat_alt"]}" style="position: relative; background: #1C1C1C; border-radius: 28px; padding: 20px; display: flex; flex-direction: column; gap: 14px; border: 1px solid #2E2E2E">')
    body = placeholders(body, lang, p["qr_alt"])
    write(p["out"], head(lang, URLS[lang], p, fonts, style, [APP_LD]) + body + "\n" + script + "</body>\n</html>\n")


# English-only pages. Each one keeps its design; the fixes keep it true to what Foxi does today.
FEEDBACK_ROW = ('<tr><th scope="row" style="padding: 16px 20px; font-size: 16px; line-height: 1.5; text-align: left; vertical-align: top; font-family: ui-monospace, Menlo, monospace; font-weight: 600; color: #FFEA00">/feedback</th>'
                '<td style="padding: 16px 20px; font-size: 16px; line-height: 1.5; color: #D6D6D6; vertical-align: top">Sends a note to the Foxi team. Up to 3 a day per group.</td>'
                '<td style="padding: 16px 20px; font-size: 16px; line-height: 1.5; color: #D6D6D6; vertical-align: top">/feedback the Myanmar was too formal</td></tr>')

SUBPAGES = {
    "how-it-works": dict(
        title="How Foxi Translate works · Translator bot for LINE groups",
        description="Add Foxi to a LINE group in under a minute. See what happens to each message, and the commands for languages, tone and group type.",
        name="How it works",
        fixes=[("Lists all commands.</td><td style=\"padding: 16px 20px; font-size: 16px; line-height: 1.5; color: #D6D6D6; vertical-align: top\">/help</td></tr>",
                "Lists all commands.</td><td style=\"padding: 16px 20px; font-size: 16px; line-height: 1.5; color: #D6D6D6; vertical-align: top\">/help</td></tr>" + FEEDBACK_ROW)],
    ),
    "features": dict(
        title="Features · Foxi Translate, the translator bot for LINE groups",
        description="Automatic language detection, several languages in one reply, tone and business wording, and a free plan with 50 translations a day per group.",
        name="Features", fixes=[],
    ),
    "use-cases": dict(
        title="Use cases · Foxi Translate for factories, hotels, agencies and more",
        description="How factories, building sites, hotels, restaurants, recruitment agencies, logistics teams and families use Foxi to chat across Thai, Myanmar, English and more.",
        name="Use cases",
        fixes=[("business, recruitment, tour, family or friends.", "business, recruitment, logistics, tour, family or friends.")],
    ),
    "pricing": dict(
        title="Pricing · Foxi Translate",
        description="Free in any number of LINE groups, with 50 translations a day per group. Pro, coming soon: ฿249 per group per month, unlimited translations and up to 5 languages.",
        name="Pricing", faq=True,
        fixes=[("Prices in Thai baht, VAT included. Pay with PromptPay or card. Cancel any time.",
                "Prices in Thai baht, VAT included. Pro and Business open soon, with payment by PromptPay or card.")],
    ),
    "faq": dict(
        title="FAQ · Foxi Translate",
        description="Answers about adding Foxi to a LINE group, which languages work, what Foxi keeps, and the Free and Pro plans.",
        name="FAQ", faq=True,
        # Messages sent to Foxi's LINE are translated, not read by a person: /feedback reaches the team.
        fixes=[("Can't find yours? Message Foxi Translate on LINE or email",
                "Can't find yours? Type <strong style=\"color: #FFFFFF\">/feedback</strong> and your question in any chat with Foxi, or email")],
    ),
}


def build_subpage(slug, p):
    fonts, style, body, logic = parts(f"page-{slug}")
    h, _ = header_footer(body)
    body = body.replace(h, set_language(h, "en"))
    for old, new in p["fixes"]:
        body = once(body, old, new)
    script = ""
    if slug == "pricing":
        body = pro_not_on_sale(body, "Coming soon", "Coming soon")
        body = business_contact(body, "Contact us", "Contact us soon")
        body, script = price_toggle(body, logic)
    body = fix_links(body, slug)
    body = placeholders(body, slug, "QR code to add Foxi Translate on LINE")
    ld = [{"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
        {"@type": "ListItem", "position": 1, "name": "Home", "item": f"{SITE}/"},
        {"@type": "ListItem", "position": 2, "name": p["name"], "item": f"{SITE}/{slug}"}]}]
    if p.get("faq"):
        ld.append(faq_ld(body))
    write(f"public/{slug}.html", head("en", f"/{slug}", p, fonts, style, ld, alternates=False) + body + "\n" + script + "</body>\n</html>\n")


# Privacy and terms: the designs already carry the current wording; owner and email come from legal.json.
LEGAL = json.load(open(os.path.join(ROOT, "scripts/legal.json"), encoding="utf-8"))
LI = '<li style="font-size: 17px; line-height: 1.7; color: #D6D6D6">'
LEGAL_PAGES = {
    "privacy": dict(
        title="Privacy policy · Foxi Translate",
        description="What Foxi Translate does with your LINE messages: it translates them and forgets them. What it keeps, for how long, and your rights under Thailand's PDPA.",
        fixes=[(f"{LI}Stickers, images and emoji-only messages are not translated.</li>",
                f"{LI}Stickers, images and emoji-only messages are not translated.</li>"
                f"{LI}If someone types <strong style=\"color: #FFFFFF\">/feedback</strong> and a note, that note is sent to the Foxi team on LINE with the chat's scrambled code, group type and languages. It is not stored by Foxi and is never sent with anyone's name. Up to 3 notes a day per chat.</li>")],
    ),
    "terms": dict(
        title="Terms of use · Foxi Translate",
        description="The rules for using Foxi Translate, the translator bot for LINE groups: the Free plan, fair use, and why AI translations can be wrong.",
        fixes=[],
    ),
}


def build_legal(name, p):
    fonts, style, body, _ = parts(name)
    h, _ = header_footer(body)
    body = body.replace(h, set_language(h, "en"))
    for old, new in p["fixes"]:
        body = once(body, old, new)
    owner = LEGAL.get("owner")
    if not owner:
        sys.exit("scripts/legal.json: fill in owner first")
    body = body.replace("[OWNER OR COMPANY NAME]", html.escape(owner))
    address = LEGAL.get("address")
    body = body.replace("[ADDRESS]", html.escape(address)) if address else body.replace(", [ADDRESS],", ",")
    if 'href="#sharp"' in body and 'id="sharp"' not in body:
        body = re.sub(r'(<div)( style="[^"]*">\s*<div[^>]*>In short)', r'\1 id="sharp"\2', body, count=1)
    body = fix_links(body, name)
    body = placeholders(body, name, "QR code to add Foxi Translate on LINE")
    write(f"public/{name}.html", head("en", f"/{name}", p, fonts, style, [], alternates=False) + body + "\n</body>\n</html>\n")


for lang, page in PAGES.items():
    build_landing(lang, page)
for slug, page in SUBPAGES.items():
    build_subpage(slug, page)
for name, page in LEGAL_PAGES.items():
    build_legal(name, page)

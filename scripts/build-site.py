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
# Their menus link to the same pages as the English menu (those pages are English only for now).
CHROME = {
    "th": dict(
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


def url(page, lang):
    """Site path of a page ("home", "pricing", ...) in a language."""
    if page == "home":
        return URLS[lang]
    return ("" if lang == "en" else f"/{lang}") + f"/{page}"


def fix_links(body, where, lang="en", page="home"):
    """Design file links -> site paths in this language. Language links go to this page in that language."""
    body = re.sub(r'href="(?:[A-Za-z_]+\.dc\.html)?#start"', 'href="%%LINE_ADD_URL%%"', body)
    body = re.sub(r'href="[^"]*" lang="(en|th|my)"', lambda m: f'href="{url(page, m.group(1))}" lang="{m.group(1)}"', body)

    def link(m):
        if m.group(1) not in LINKS:
            sys.exit(f"{where}: unknown link {m.group(1)}")
        target = LINKS[m.group(1)].strip("/") or "home"
        if target in ("th", "my"):
            target = "home"
        return f'href="{url(target, lang)}{m.group(2) or ""}"'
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


def price_toggle(body, logic, tr=lambda t: t):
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
  const text = {{ month: ["฿249", {json.dumps(tr(per_month), ensure_ascii=False)}], year: ["฿2,490", {json.dumps(tr(per_year), ensure_ascii=False)}] }};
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


# Thai and Myanmar letters carry marks above and below the line, so the tight
# line spacing and negative letter spacing of the English headings make lines
# collide. These override the inline styles copied from the English design.
SCRIPT_CSS = {
    "th": """h1, h2, h3, h4 { line-height: 1.35 !important; letter-spacing: 0 !important }
[style*="line-height: 1.2"] { line-height: 1.4 !important }
""",
    "my": """h1, h2, h3, h4 { line-height: 1.6 !important; letter-spacing: 0 !important; overflow-wrap: anywhere }
h1 { font-size: clamp(32px, 5.6vw, 64px) !important }
h1, h2, h3, h4, a, button, summary, span[style*="font-size: 40px"] { word-break: keep-all; overflow-wrap: anywhere }
span[style*="font-size: 40px"] { font-size: clamp(32px, 11vw, 40px) !important; letter-spacing: 0 !important }
[style*="align-self: flex-start; gap: 4px; padding: 4px; border: 1px solid #2E2E2E; border-radius: 999px"] { flex-wrap: wrap; max-width: 100%; border-radius: 26px !important }
h2[style*="clamp(34px"] { font-size: clamp(28px, 4.2vw, 46px) !important }
h2[style*="clamp(30px"] { font-size: clamp(26px, 3.6vw, 38px) !important }
h2[style*="font-size: 32px"] { font-size: 28px !important }
p, li, summary, [style*="line-height: 1.2"], [style*="line-height: 1.4"], [style*="line-height: 1.5"] { line-height: 1.75 !important }
""",
}


def head(lang, path, meta, fonts, style, ld, alternates=None):
    """<head> with SEO tags. `alternates` maps language -> path of this page in that language."""
    links = ""
    if alternates:
        links = "\n".join(f'<link rel="alternate" hreflang="{l}" href="{SITE}{u}">' for l, u in alternates.items())
        links += f'\n<link rel="alternate" hreflang="x-default" href="{SITE}{alternates["en"]}">'
    lds = "\n".join(f'<script type="application/ld+json">{json.dumps(x, ensure_ascii=False)}</script>' for x in ld)
    return f"""<!doctype html>
<html lang="{lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{html.escape(meta['title'], quote=False)}</title>
<meta name="description" content="{html.escape(meta['description'])}">
<link rel="canonical" href="{SITE}{path}">
{links}
<meta property="og:type" content="website">
<meta property="og:site_name" content="Foxi Translate">
<meta property="og:title" content="{html.escape(meta.get('og_title', meta['title']))}">
<meta property="og:description" content="{html.escape(meta.get('og_description', meta['description']))}">
<meta property="og:url" content="{SITE}{path}">
<meta property="og:image" content="{SITE}/{meta.get('og_image', 'og-image.png')}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:locale" content="{meta.get('locale', 'en_US')}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#0A0A0A">
<link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48">
<link rel="icon" href="/favicon-48.png" type="image/png" sizes="48x48">
<link rel="icon" href="/favicon.png" type="image/png" sizes="192x192">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
{fonts}
<style>
{style}
a:focus-visible, summary:focus-visible, button:focus-visible {{ outline: 2px solid #FFEA00; outline-offset: 2px }}
{SCRIPT_CSS.get(lang, "")}</style>
<script>
// Close the phone menu when one of its links is tapped (it may jump within the same page).
document.addEventListener("click", (e) => {{ const a = e.target.closest(".fx-mob a"); if (a) a.closest("details").open = false; }});
</script>
{lds}
</head>
<body>
"""


def narrow_screen_fixes(text):
    """Layout fixes for small phones, applied to every built page.
    - Card grids: a column never asks for more than the screen width (minmax(320px) overflowed 320px phones).
    - The fox + QR code row wraps instead of pushing the QR code off screen.
    - Long email addresses may break after the @."""
    if not text.lstrip().startswith("<!doctype html>"):
        return text
    text = re.sub(r"minmax\((\d+)px, 1fr\)", r"minmax(min(\1px, 100%), 1fr)", text)
    text = text.replace('<div style="display: flex; align-items: center; gap: 24px"><svg',
                        '<div style="display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 24px"><svg')
    text = text.replace(">contact@foxitranslate.com</a>", ">contact@<wbr>foxitranslate.com</a>")
    if '<html lang="my">' in text:
        # Browsers break Myanmar between any two syllables, so a button or heading could split a word
        # ("ပြော / မယ်"). Each space-separated phrase becomes an inline block: it moves to the next line
        # whole, and only breaks inside when it is wider than the line itself (very long words, small phones).
        def keep_phrases(m):
            words = m.group(2).split(" ")
            if len(words) < 2 or not re.search("[\u1000-\u109F]", m.group(2)):
                return m.group(0)
            inner = " ".join(f'<span style="display: inline-block; max-width: 100%">{w}</span>' for w in words)
            # One wrapper, so a flex button sees a single item and the phrases flow and wrap inside it.
            return m.group(1) + f'<span style="text-align: center">{inner}</span></a>'
        text = re.sub(r'(<a [^>]*border-radius: 999px[^>]*>)([^<]+)</a>', keep_phrases, text)
        # Same for headings: wrap each run of text inside h1-h3 (which may contain highlight spans).
        def phrases(run):
            words = run.split(" ")
            if len(words) < 2 or not re.search("[\u1000-\u109F]", run):
                return run
            return " ".join(f'<span style="display: inline-block; max-width: 100%">{w}</span>' if w else w for w in words)
        def heading(m):
            return m.group(1) + re.sub(r">([^<>]+)<", lambda t: ">" + phrases(t.group(1)) + "<", ">" + m.group(2) + "<")[1:-1] + m.group(3)
        text = re.sub(r"(<h[1-3][^>]*>)([\s\S]*?)(</h[1-3]>)", heading, text)
    return text


def write(out, text):
    path = os.path.join(ROOT, out)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    text = narrow_screen_fixes(text) if out.endswith(".html") else text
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
    body = fix_links(body, lang, lang, "home")

    # Alt text.
    body = once(body, 'style="position: absolute; right: -18px; top: -78px" aria-hidden="true"',
                f'style="position: absolute; right: -18px; top: -78px" role="img" aria-label="{p["mascot_alt"]}"')
    body = sub_once(body, r'(<svg width="150" height="150" viewBox="0 0 240 240") aria-hidden="true">',
                    rf'\1 role="img" aria-label="{p["mascot_alt"]}">')
    body = once(body, '<div style="position: relative; background: #1C1C1C; border-radius: 28px; padding: 20px; display: flex; flex-direction: column; gap: 14px; border: 1px solid #2E2E2E">',
                f'<div role="img" aria-label="{p["chat_alt"]}" style="position: relative; background: #1C1C1C; border-radius: 28px; padding: 20px; display: flex; flex-direction: column; gap: 14px; border: 1px solid #2E2E2E">')
    body = placeholders(body, lang, p["qr_alt"])
    write(p["out"], head(lang, URLS[lang], p, fonts, style, [APP_LD], alternates=URLS) + body + "\n" + script + "</body>\n</html>\n")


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


I18N_LOCALE = {"en": ("en_US", "og-image.png"), "th": ("th_TH", "og-image-th.png"), "my": ("my_MM", "og-image-my.png")}
QR_ALT = {l: PAGES[l]["qr_alt"] for l in PAGES}
# Short words Foxi pages keep in English in every language (names, commands, codes).
KEEP_LATIN = re.compile(r"^(\[YOUR .*\]|Foxi( Translate)?|LINE|Pro|Free|Business|PromptPay|PDPA|VAT|EN|TH|MY|English|/\S.*|.*@.*|%%.*|[A-Z]{2,4}|[\d\W]+)$")


def translations(slug):
    path = os.path.join(ROOT, f"scripts/i18n/{slug}.json")
    return json.load(open(path, encoding="utf-8")) if os.path.exists(path) else None


def translate(body, strings, where):
    """Swaps every English text piece (and aria-label) for its translation. Fails if a piece has none."""
    english = json.load(open(os.path.join(ROOT, f"scripts/i18n/{where.split(':')[0]}.en.json"), encoding="utf-8"))
    missing = [t for t in english if t not in strings]
    if missing:
        sys.exit(f"{where}: no translation for {missing[:3]}")
    used = set()

    def node(m):
        raw = m.group(1)
        t = html.unescape(raw).strip()
        if t not in strings:
            return m.group(0)
        used.add(t)
        lead, trail = raw[:len(raw) - len(raw.lstrip())], raw[len(raw.rstrip()):]
        return ">" + lead + html.escape(strings[t], quote=False) + trail + "<"

    body = re.sub(r">([^<]+)<", node, body)
    def label(m):
        t = html.unescape(m.group(1))
        if t not in strings:
            return m.group(0)
        used.add(t)
        return f'aria-label="{html.escape(strings[t])}"'
    body = re.sub(r'aria-label="([^"]+)"', label, body)
    unused = [t for t in english if t not in used and t not in ("per group / year",)]
    if unused:
        sys.exit(f"{where}: text not on the page any more (re-extract scripts/i18n): {unused[:3]}")
    # Anything still in English (outside header/footer) is reported, so nothing slips through untranslated.
    inner = re.sub(r"<(header|footer|script|svg)[\s\S]*?</\1>", "", body)
    left = {html.unescape(t).strip() for t in re.findall(r">([^<]*[A-Za-z]{3}[^<]*)<", inner)}
    left = [t for t in left if t and not KEEP_LATIN.match(t) and not re.search(r"[\u0E00-\u0E7F\u1000-\u109F]", t)]
    if left:
        print(f"  note {where}: left in English: {sorted(left)[:6]}")
    return body


def build_page(slug, p, design, prepare):
    """English page from its design, then Thai and Myanmar versions if scripts/i18n/<slug>.json exists."""
    fonts_en, style, body_en, logic = parts(design)
    body_en = prepare(body_en)
    i18n = translations(slug)
    langs = ["en"] + (["th", "my"] if i18n else [])
    alternates = {l: url(slug, l) for l in langs} if i18n else None
    for lang in langs:
        body, meta, fonts, script = body_en, dict(p), fonts_en, ""
        tr = lambda t: t
        if lang != "en":
            strings = i18n[lang]
            tr = lambda t, strings=strings: strings.get(t, t)
            h, f = header_footer(body)
            new_h, new_f = localize(h + "<!--split-->" + f, lang).split("<!--split-->")
            body = body.replace(h, new_h).replace(f, new_f)
            if "{{ proPrice }}" in body:
                body, script = price_toggle(body, logic, tr)
            body = translate(body, strings, f"{slug}:{lang}")
            if lang == "my" and slug == "use-cases":
                # The example translations are in Myanmar on this page, so their label says MY.
                body = once(body, 'margin-right: 6px">EN</span>', 'margin-right: 6px">MY</span>', count=9)
            # An English full stop after an email link: Thai uses none, Myanmar uses "။".
            body = re.sub(r'(<a href="mailto:[^"]*"[^>]*>[^<]*</a>)\.', lambda m: m.group(1) + ("" if lang == "th" else "။"), body)
            if "__notice__" in strings:
                body = sub_once(body, r"(<h1[\s\S]*?</h1>)", lambda m: m.group(1) +
                                f'<p style="margin: 0; font-size: 15px; line-height: 1.6; color: #9A9A9A">{html.escape(strings["__notice__"], quote=False)}</p>')
            meta.update(i18n["meta"][lang])
            fonts = parts(f"landing-{lang}")[0]
        meta["locale"], meta["og_image"] = I18N_LOCALE[lang]
        h, _ = header_footer(body)
        body = body.replace(h, set_language(h, lang))
        if "{{ proPrice }}" in body:
            body, script = price_toggle(body, logic, tr)
        body = fix_links(body, f"{slug}:{lang}", lang, slug)
        body = placeholders(body, f"{slug}:{lang}", QR_ALT[lang])
        ld = [{"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": tr("Home"), "item": f"{SITE}{URLS[lang]}"},
            {"@type": "ListItem", "position": 2, "name": tr(p["name"]), "item": f"{SITE}{url(slug, lang)}"}]}]
        if p.get("faq"):
            ld.append(faq_ld(body))
        out = f"public/{slug}.html" if lang == "en" else f"public/{lang}/{slug}.html"
        write(out, head(lang, url(slug, lang), meta, fonts, style, ld, alternates) + body + "\n" + script + "</body>\n</html>\n")


def prepare_subpage(p, slug):
    def run(body):
        for old, new in p["fixes"]:
            body = once(body, old, new)
        if slug == "pricing":
            body = pro_not_on_sale(body, "Coming soon", "Coming soon")
            body = business_contact(body, "Contact us", "Contact us soon")
        return body
    return run


def prepare_legal(p):
    def run(body):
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
        return body
    return run


def build_404():
    """Not-found page with the site's header and footer. The Worker doesn't fill it in, so "add" links go to the home page's QR code."""
    body = set_language(EN_HEADER, "en") + """
<main style="max-width: 1280px; margin: 0 auto; padding: 120px 24px 140px; box-sizing: border-box; display: flex; flex-direction: column; gap: 20px; align-items: flex-start">
<h1 style="margin: 0; font-family: Archivo, sans-serif; font-weight: 800; font-size: clamp(44px, 7vw, 80px); line-height: 1; letter-spacing: -0.035em">Page not found.</h1>
<p style="margin: 0; max-width: 620px; font-size: 20px; line-height: 1.55; color: #D6D6D6">Foxi couldn't find that page. It may have moved, or the link has a typo.</p>
<a href="/" style="display: inline-flex; align-items: center; justify-content: center; min-height: 52px; padding: 0 28px; border-radius: 999px; background: #FFEA00; color: #0A0A0A; font: 600 17px Inter, sans-serif; text-decoration: none">Go to the home page</a>
</main>
""" + EN_FOOTER
    body = body.replace('href="Landing.dc.html#start"', 'href="/#start"')
    body = placeholders(fix_links(body, "404", "en", "home"), "404", "")
    meta = dict(title="Page not found · Foxi Translate", description="This page doesn't exist on foxitranslate.com.")
    page = head("en", "/404", meta, EN_FONTS, CHROME_CSS + "\nbody{margin:0;background:#0A0A0A;color:#FFFFFF;font-family:Inter,'Noto Sans Thai','Noto Sans Myanmar',sans-serif}\na{color:#FFEA00}", [])
    page = page.replace(f'<link rel="canonical" href="{SITE}/404">', '<meta name="robots" content="noindex">')
    write("public/404.html", page + body + "\n</body>\n</html>\n")


COMING_SOON = {
    "en": dict(
        title="Foxi Translate – Coming soon",
        description="Foxi Translate's new website is almost here. Foxi already translates LINE group chats: add it to your group and try it free.",
        eyebrow="COMING SOON",
        h1="Our new website is almost here.",
        lead="Foxi already translates LINE group chats. Add it to your group and try it free while we finish the site.",
        button="Add Foxi on LINE",
        scan="Scan with LINE, or search <strong>%%LINE_ID%%</strong>.",
        privacy="Privacy policy", terms="Terms of use", contact="Contact",
    ),
    "th": dict(
        title="Foxi Translate – เร็วๆ นี้",
        description="เว็บไซต์ใหม่ของ Foxi Translate ใกล้เสร็จแล้ว ระหว่างนี้ Foxi แปลแชทกลุ่ม LINE ได้แล้ว เพิ่มเข้ากลุ่มแล้วลองใช้ฟรี",
        eyebrow="เร็วๆ นี้",
        h1="เว็บไซต์ใหม่ใกล้เสร็จแล้ว",
        lead="ระหว่างนี้ Foxi แปลแชทกลุ่ม LINE ได้แล้ว เพิ่ม Foxi เข้ากลุ่มแล้วลองใช้ฟรีได้เลย",
        button="เพิ่ม Foxi ใน LINE",
        scan="สแกน QR ด้วย LINE หรือค้นหา <strong>%%LINE_ID%%</strong>",
        privacy="นโยบายความเป็นส่วนตัว", terms="ข้อกำหนดการใช้งาน", contact="ติดต่อเรา",
    ),
    "my": dict(
        title="Foxi Translate – မကြာမီ",
        description="Foxi Translate ရဲ့ Website အသစ် မကြာမီ ရောက်လာပါမယ်။ Foxi က LINE Group Chat တွေကို အခုကတည်းက ဘာသာပြန်ပေးနေပါပြီ။",
        eyebrow="မကြာမီ",
        h1="Website အသစ် မကြာမီ ရောက်လာပါမယ်။",
        lead="Foxi က LINE Group Chat တွေကို အခုကတည်းက ဘာသာပြန်ပေးနေပါပြီ။ Website ပြီးအောင် လုပ်နေတုန်း Group ထဲ ထည့်ပြီး အခမဲ့ စမ်းသုံးကြည့်ပါ။",
        button="Foxi ကို LINE မှာ ထည့်မယ်",
        scan="LINE နဲ့ QR ကို Scan ဖတ်ပါ၊ ဒါမှမဟုတ် <strong>%%LINE_ID%%</strong> ကို ရှာပါ။",
        privacy="ကိုယ်ရေးအချက်အလက် မူဝါဒ", terms="စည်းမျဉ်းများ", contact="ဆက်သွယ်ရန်",
    ),
}


def build_coming_soon():
    """Coming-soon pages (public/coming-soon.html, /th/, /my/). The Worker serves them in place of every page
    except Privacy and Terms while COMING_SOON is "1" (wrangler.jsonc), filling in the LINE link and QR code."""
    defs = re.search(r'<svg width="0" height="0" style="position: absolute" aria-hidden="true">[\s\S]*?</svg>(?=\s*<)', EN_BODY)
    defs = defs.group(0) if defs else ""
    assert 'id="sharp"' in defs and 'id="hd"' in defs, "logo/fox symbols not found"
    logo = re.search(r'<a href="Landing\.dc\.html" style="text-decoration: none" aria-label="Foxi Translate home">[\s\S]*?</a>', EN_HEADER)
    assert logo, "logo not found"
    for lang, t in COMING_SOON.items():
        fonts = parts(f"landing-{lang}")[0]
        home = URLS[lang]
        CURRENT = ' aria-current="page"'
        langs = "".join(
            f'<a href="{URLS[l]}" lang="{l}" style="display: inline-flex; align-items: center; justify-content: center; min-width: 44px; min-height: 44px; '
            f'border-radius: 999px; font: 600 14px Inter, sans-serif; text-decoration: none; '
            f'{"background: #FFEA00; color: #0A0A0A" if l == lang else "color: #D6D6D6"}"'
            f'{CURRENT if l == lang else ""}>{l.upper()}</a>'
            for l in URLS)
        legal = "" if lang == "en" else f"/{lang}"
        body = f"""{defs}
<div style="min-height: 100vh; display: flex; flex-direction: column">
<header style="max-width: 1280px; width: 100%; margin: 0 auto; padding: 20px 24px; box-sizing: border-box; display: flex; align-items: center; justify-content: space-between; gap: 16px">
{logo.group(0).replace('href="Landing.dc.html"', f'href="{home}"')}
<nav aria-label="Language" style="display: flex; gap: 4px">{langs}</nav>
</header>
<main style="flex: 1; max-width: 1280px; width: 100%; margin: 0 auto; padding: 48px 24px 80px; box-sizing: border-box; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 48px">
<div style="flex: 1 1 440px; display: flex; flex-direction: column; gap: 22px; align-items: flex-start">
<span style="display: inline-flex; padding: 6px 14px; border-radius: 999px; background: #FFEA00; color: #0A0A0A; font: 700 13px Inter, 'Noto Sans Thai', 'Noto Sans Myanmar', sans-serif; letter-spacing: {"0.08em" if lang == "en" else "0"}">{t["eyebrow"]}</span>
<h1 style="margin: 0; font-family: Archivo, 'Noto Sans Thai', 'Noto Sans Myanmar', sans-serif; font-weight: 800; font-size: clamp(40px, 6.4vw, 76px); line-height: 1.05; letter-spacing: -0.03em; text-wrap: balance">{t["h1"]}</h1>
<p style="margin: 0; max-width: 600px; font-size: 20px; line-height: 1.55; color: #D6D6D6">{t["lead"]}</p>
<a href="%%LINE_ADD_URL%%" style="display: inline-flex; align-items: center; justify-content: center; min-height: 52px; padding: 0 28px; border-radius: 999px; background: #FFEA00; color: #0A0A0A; font: 600 17px Inter, 'Noto Sans Thai', 'Noto Sans Myanmar', sans-serif; text-decoration: none; text-align: center">{t["button"]}</a>
</div>
<div style="flex: 0 1 auto; margin: 0 auto; display: flex; flex-direction: column; align-items: center; gap: 18px; padding: 32px; border-radius: 28px; background: #FFEA00; color: #0A0A0A">
<div style="display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 24px"><svg width="150" height="150" viewBox="0 0 240 240" role="img" aria-label="{PAGES[lang]["mascot_alt"]}"><g transform="translate(120 130)"><use href="#hd"></use></g></svg>%%LINE_QR:{PAGES[lang]["qr_alt"]}%%</div>
<p style="margin: 0; max-width: 360px; text-align: center; font-size: 16px; line-height: 1.5">{t["scan"]}</p>
</div>
</main>
<footer style="border-top: 1px solid #2E2E2E">
<div style="max-width: 1280px; margin: 0 auto; padding: 24px; box-sizing: border-box; display: flex; flex-wrap: wrap; gap: 12px 24px; justify-content: space-between; font-size: 14px; color: #9A9A9A">
<nav aria-label="Legal" style="display: flex; flex-wrap: wrap; gap: 12px 24px"><a href="{legal}/privacy" style="color: #D6D6D6">{t["privacy"]}</a><a href="{legal}/terms" style="color: #D6D6D6">{t["terms"]}</a>%%IF_CONTACT%%<a href="mailto:contact@foxitranslate.com" style="color: #D6D6D6">{t["contact"]}: contact@foxitranslate.com</a>%%ELSE%%%%END_CONTACT%%</nav>
<span>© 2026 Foxi Translate</span>
</div>
</footer>
</div>"""
        meta = dict(title=t["title"], description=t["description"], og_image=PAGES[lang]["og_image"], locale=PAGES[lang]["locale"])
        css = ("body{margin:0;background:#0A0A0A;color:#FFFFFF;font-family:Inter,'Noto Sans Thai','Noto Sans Myanmar',sans-serif}"
               "\na{color:#FFEA00}\n@media (max-width: 560px){main{padding-top:24px !important}}")
        page = head(lang, home, meta, fonts, css, [], alternates=URLS)
        out = "public/coming-soon.html" if lang == "en" else f"public/{lang}/coming-soon.html"
        write(out, page + body + "\n</body>\n</html>\n")


for lang, page in PAGES.items():
    build_landing(lang, page)
build_404()
build_coming_soon()
for slug, page in SUBPAGES.items():
    build_page(slug, page, f"page-{slug}", prepare_subpage(page, slug))
for name, page in LEGAL_PAGES.items():
    build_page(name, dict(page, name=page["title"].split(" · ")[0]), name, prepare_legal(page))


def sitemap():
    """Every page, with its language versions (hreflang) where they exist."""
    import datetime
    today = datetime.date.today().isoformat()
    groups = [("home", ["en", "th", "my"])]
    for slug in list(SUBPAGES) + list(LEGAL_PAGES):
        groups.append((slug, ["en", "th", "my"] if translations(slug) else ["en"]))
    out = ['<?xml version="1.0" encoding="UTF-8"?>',
           '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">']
    for page, langs in groups:
        for lang in langs:
            out.append(f"  <url>\n    <loc>{SITE}{url(page, lang)}</loc>\n    <lastmod>{today}</lastmod>")
            if len(langs) > 1:
                for l in langs:
                    out.append(f'    <xhtml:link rel="alternate" hreflang="{l}" href="{SITE}{url(page, l)}"/>')
                out.append(f'    <xhtml:link rel="alternate" hreflang="x-default" href="{SITE}{url(page, "en")}"/>')
            out.append("  </url>")
    out.append("</urlset>")
    write("public/sitemap.xml", "\n".join(out) + "\n")


sitemap()

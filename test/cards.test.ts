import { describe, expect, it } from "vitest";
import { cardLanguages, helpCard, limitCard, lineLanguage, settingsSavedCard, welcomeCard, type Card } from "../src/cards";
import { CARD_TEXT } from "../src/cardText";
import { LANGUAGES } from "../src/languages";

/** Every text shown on a card, in order. */
function texts(card: Card): string[] {
  const out: string[] = [];
  const walk = (node: unknown) => {
    if (Array.isArray(node)) node.forEach(walk);
    else if (node && typeof node === "object") {
      const o = node as Record<string, unknown>;
      if (o.type === "text" && typeof o.text === "string") out.push(o.text);
      Object.values(o).forEach(walk);
    }
  };
  walk(card.flex.contents);
  return out;
}

/** Every link a card opens. */
function links(card: Card): string[] {
  return [...JSON.stringify(card.flex.contents).matchAll(/"uri":"([^"]+)"/g)].map((m) => m[1]);
}

const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();

describe("card text", () => {
  it("is written for every language Foxi speaks, with the same placeholders as English", () => {
    const english = CARD_TEXT.en;
    for (const code of Object.keys(LANGUAGES)) {
      const t = CARD_TEXT[code];
      expect(t, code).toBeDefined();
      for (const key of Object.keys(english) as (keyof typeof english)[]) {
        expect(t[key], `${code}.${key}`).toBeTruthy();
        expect(placeholders(t[key]), `${code}.${key}`).toEqual(placeholders(english[key]));
      }
    }
  });
});

describe("cardLanguages", () => {
  it("keeps the group's order, drops repeats and unknown codes, and stops at 3", () => {
    expect(cardLanguages(["ja", "th", "ja", "xx", "en", "my"])).toEqual(["ja", "th", "en"]);
  });
  it("falls back to English", () => {
    expect(cardLanguages([])).toEqual(["en"]);
  });
});

describe("lineLanguage", () => {
  it("maps a LINE app language to one of Foxi's languages", () => {
    expect(lineLanguage("ja")).toBe("ja");
    expect(lineLanguage("zh-Hant")).toBe("zh-tw");
    expect(lineLanguage("zh-TW")).toBe("zh-tw");
    expect(lineLanguage("zh-Hans")).toBe("zh");
    expect(lineLanguage("pt-BR")).toBe("pt");
    expect(lineLanguage("xx")).toBeNull();
    expect(lineLanguage(undefined)).toBeNull();
  });
});

describe("welcomeCard", () => {
  const card = welcomeCard(["th", "en"]);

  it("speaks English, Thai and Myanmar, since the group hasn't picked languages yet", () => {
    const all = texts(card);
    expect(all).toContain(CARD_TEXT.en.welcomeIntro);
    expect(all).toContain(CARD_TEXT.th.welcomeIntro);
    expect(all).toContain(CARD_TEXT.my.welcomeIntro);
    expect(card.flex.altText).toBe(CARD_TEXT.en.welcomeAlt);
  });

  it("shows the languages it translates now and the commands to change them", () => {
    const all = texts(card).join("\n");
    expect(all).toContain("TH · EN");
    expect(all).toContain("/lang");
    expect(all).toContain("/type");
  });

  it("links to How it works, with the Thai label under the English one", () => {
    expect(links(card)).toEqual(["https://foxitranslate.com/how-it-works"]);
    expect(texts(card)).toContain(CARD_TEXT.th.howItWorks);
  });
});

describe("limitCard", () => {
  const card = limitCard(["th", "my"], 50);

  it("tells the group in each of its languages, with the limit filled in", () => {
    const all = texts(card);
    expect(all).toContain(CARD_TEXT.th.limitBody.replaceAll("{n}", "50"));
    expect(all).toContain(CARD_TEXT.my.limitBody.replaceAll("{n}", "50"));
    expect(card.flex.altText).toBe(CARD_TEXT.th.limitAlt.replaceAll("{n}", "50"));
  });

  it("links to the pricing page in the group's first language", () => {
    expect(links(card)).toEqual(["https://foxitranslate.com/th/pricing"]);
  });

  it("never promises unlimited translations", () => {
    expect(JSON.stringify(card).toLowerCase()).not.toContain("unlimited");
  });
});

describe("helpCard", () => {
  it("lists the commands, labelled in the first language", () => {
    const card = helpCard(["ja", "th"]);
    const all = texts(card);
    expect(all).toContain(CARD_TEXT.ja.helpTitle);
    expect(all).toContain(CARD_TEXT.ja.helpLang);
    for (const command of ["/lang", "/type", "/tone", "/off", "/on", "/feedback"]) {
      expect(all.join("\n")).toContain(command);
    }
    expect(card.flex.altText).toBe(CARD_TEXT.ja.helpAlt);
  });

  it("uses the English site for languages the site doesn't have", () => {
    expect(links(helpCard(["ja"]))).toEqual(["https://foxitranslate.com/how-it-works"]);
    expect(links(helpCard(["my", "th"]))).toEqual(["https://foxitranslate.com/my/how-it-works"]);
  });

  it("opens the Commands page in LINE when there is one, after Group settings", () => {
    expect(links(helpCard(["my", "th"], undefined, "LIFF"))).toEqual(["https://liff.line.me/LIFF?view=commands&lang=my"]);
    expect(links(helpCard(["th"], "https://liff.line.me/LIFF?g=G", "LIFF"))).toEqual([
      "https://liff.line.me/LIFF?g=G",
      "https://liff.line.me/LIFF?view=commands&lang=th",
    ]);
  });
});

describe("every card", () => {
  const cards = [welcomeCard(["th", "en"]), limitCard(["my", "th", "en"], 50), helpCard(["zh-tw", "ko", "ar"])];

  it("fits LINE's limits and carries a plain-text fallback", () => {
    for (const card of cards) {
      expect(card.flex.altText.length).toBeGreaterThan(0);
      expect(card.flex.altText.length).toBeLessThanOrEqual(400);
      expect(JSON.stringify(card.flex.contents).length).toBeLessThan(30_000);
      expect(card.fallback.length).toBeGreaterThan(0);
      expect(card.flex.contents.type).toBe("bubble");
    }
  });

  it("keeps every tap target's label within LINE's 20 characters", () => {
    for (const card of cards) {
      for (const m of JSON.stringify(card.flex.contents).matchAll(/"action":\{[^}]*"label":"([^"]*)"/g)) {
        expect([...m[1]].length).toBeLessThanOrEqual(20);
      }
    }
  });
});

describe("Settings saved card", () => {
  const saved = { langs: ["th", "my"], type: "logistics" as const, tone: "clear" as const, plan: "free" as const };

  it("shows what is set now, labelled in the group's first language", () => {
    const t = texts(settingsSavedCard(["th", "my"], saved));
    expect(t).toContain(CARD_TEXT.th.savedTitle);
    expect(t).toContain("TH · MY");
    expect(t).toContain("logistics");
    expect(t).toContain("clear");
    expect(t).toContain(CARD_TEXT.th.savedFree.replace("{n}", "50"));
    expect(t).toContain(CARD_TEXT.th.savedNote);
    expect(t.join(" ")).not.toMatch(/unlimited/i);
  });

  it("shows Pro, and no type when none is set", () => {
    const t = texts(settingsSavedCard(["en"], { ...saved, type: null, plan: "pro" }));
    expect(t).toContain(CARD_TEXT.en.savedPro);
    expect(t).not.toContain(CARD_TEXT.en.savedType);
  });

  it("opens Group settings only when given a link", () => {
    expect(links(settingsSavedCard(["th"], saved))).toEqual([]);
    expect(links(settingsSavedCard(["th"], saved, "https://liff.line.me/X?g=c"))).toEqual(["https://liff.line.me/X?g=c"]);
  });
});

describe("Group settings button", () => {
  const settings = "https://liff.line.me/X?g=c";

  it("leads the help card, with How it works as a second link", () => {
    expect(links(helpCard(["th"], settings))).toEqual([settings, "https://foxitranslate.com/th/how-it-works"]);
    expect(texts(helpCard(["th"], settings))).toContain(CARD_TEXT.th.groupSettings);
  });

  it("leads the welcome card, with How it works as a second link", () => {
    expect(links(welcomeCard(["th", "en"], settings))).toEqual([settings, "https://foxitranslate.com/how-it-works"]);
  });

  it("keeps the website button when there is no link", () => {
    expect(links(helpCard(["th"]))).toEqual(["https://foxitranslate.com/th/how-it-works"]);
  });
});

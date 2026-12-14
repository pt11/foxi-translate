/**
 * Foxi's cards (LINE Flex messages): Welcome, Free limit reached and /help.
 * Designs: canvas "Foxi Translate brand kit", page "LINE Flex messages". Rules: docs/plans/flex-messages.md.
 *
 * Language: a group card uses the group's /lang languages in order, up to 3. The heading and lists are in
 * the first; the main sentence is stacked in each; a button shows the first with the second under it.
 * Each card keeps Foxi's plain-text message as its fallback, sent if LINE ever rejects the card.
 */
import { CARD_TEXT, type CardText } from "./cardText";
import { LANGUAGES, tag } from "./languages";
import type { OutgoingCard } from "./line";
import * as say from "./messages";
import { GROUP_TYPES, type GroupType } from "./groupType";
import { PLAN_LIMITS, type Plan } from "./plans";
import { commandsUrl } from "./groupLink";
import type { Tone } from "./tone";

export type Card = OutgoingCard;

const SITE = "https://foxitranslate.com";
/** Languages the website has its own pages for; everyone else gets the English site. */
const SITE_LANGUAGES = new Set(["th", "my"]);
const FOX_ICON = `${SITE}/favicon.png`;

const YELLOW = "#FFEA00";
const INK = "#0A0A0A";
const CARD = "#1C1C1C";
const LINE_GREY = "#2E2E2E";
const WHITE = "#FFFFFF";
const SOFT = "#D6D6D6";
const MUTED = "#9A9A9A";

/** The group's languages for a card: in order, known ones only, no repeats, at most 3; English if none. */
export function cardLanguages(langs: string[]): string[] {
  const out: string[] = [];
  for (const l of langs) if (l in LANGUAGES && !out.includes(l)) out.push(l);
  return out.length ? out.slice(0, 3) : ["en"];
}

/** A LINE app language ("ja", "zh-Hant", "pt-BR") as one of Foxi's languages, or null. */
export function lineLanguage(code: string | null | undefined): string | null {
  if (!code) return null;
  const c = code.toLowerCase();
  if (/^zh-(hant|tw|hk|mo)/.test(c)) return "zh-tw";
  if (c === "zh" || c.startsWith("zh-")) return "zh";
  const base = c.split("-")[0];
  if (base === "fil") return "tl";
  return base in LANGUAGES ? base : null;
}

export function siteUrl(lang: string, page: string): string {
  return `${SITE}${SITE_LANGUAGES.has(lang) ? `/${lang}` : ""}/${page}`;
}

const words = (lang: string): CardText => CARD_TEXT[lang] ?? CARD_TEXT.en;
const fill = (s: string, n: number) => s.replaceAll("{n}", String(n));

/* ---------- Flex building blocks ---------- */

type Node = Record<string, unknown>;

function text(s: string, style: Node = {}): Node {
  return { type: "text", text: s, wrap: true, size: "sm", color: WHITE, ...style };
}

const separator: Node = { type: "separator", color: LINE_GREY };

/** The same sentence in each language, the first one brightest. */
function stacked(langs: string[], key: keyof CardText, n = 0): Node[] {
  return langs.map((l, i) => text(fill(words(l)[key], n), i === 0 ? { weight: "bold" } : { color: SOFT }));
}

function yellowHeader(title: string): Node {
  return {
    type: "box",
    layout: "horizontal",
    spacing: "md",
    alignItems: "center",
    backgroundColor: YELLOW,
    paddingAll: "14px",
    contents: [
      { type: "image", url: FOX_ICON, size: "36px", aspectRatio: "1:1", flex: 0 },
      text(title, { size: "lg", weight: "bold", color: INK }),
    ],
  };
}

function plainHeader(label: string, title: string): Node {
  return {
    type: "box",
    layout: "vertical",
    spacing: "xs",
    backgroundColor: CARD,
    paddingStart: "16px",
    paddingEnd: "16px",
    paddingTop: "16px",
    paddingBottom: "0px",
    contents: [text(label, { size: "xs", weight: "bold", color: MUTED }), text(title, { size: "xl", weight: "bold" })],
  };
}

/** A yellow pill that opens a page: label in the first language, the second language small under it. */
function linkButton(langs: string[], key: keyof CardText, uri: string): Node {
  const [first, second] = langs;
  const label = words(first)[key];
  const contents = [text(label, { size: "md", weight: "bold", color: INK, align: "center" })];
  const under = second ? words(second)[key] : "";
  if (under && under !== label) contents.push(text(under, { size: "xs", color: INK, align: "center" }));
  return {
    type: "box",
    layout: "vertical",
    backgroundColor: YELLOW,
    cornerRadius: "24px",
    paddingAll: "10px",
    action: { type: "uri", label: [...label].slice(0, 20).join(""), uri },
    contents,
  };
}

/** A command in yellow with what it does under it. */
function command(cmd: string, what: string): Node {
  return { type: "box", layout: "vertical", spacing: "xs", contents: [text(cmd, { weight: "bold", color: YELLOW }), text(what, { size: "xs", color: SOFT })] };
}

/** A numbered step: yellow circle, then the step and (optionally) the command for it. */
function step(n: number, label: string, cmd?: string): Node {
  const circle = {
    type: "box",
    layout: "vertical",
    width: "22px",
    height: "22px",
    cornerRadius: "11px",
    backgroundColor: YELLOW,
    justifyContent: "center",
    flex: 0,
    contents: [text(String(n), { size: "xs", weight: "bold", color: INK, align: "center" })],
  };
  const lines = [text(label)];
  if (cmd) lines.push(text(cmd, { weight: "bold", color: YELLOW }));
  return { type: "box", layout: "horizontal", spacing: "md", contents: [circle, { type: "box", layout: "vertical", spacing: "xs", contents: lines }] };
}

function progressBar(): Node {
  return {
    type: "box",
    layout: "vertical",
    height: "8px",
    cornerRadius: "4px",
    backgroundColor: LINE_GREY,
    contents: [{ type: "box", layout: "vertical", width: "100%", height: "8px", cornerRadius: "4px", backgroundColor: YELLOW, contents: [{ type: "filler" }] }],
  };
}

/** A label on the left, its value on the right. */
function row(label: string, value: string): Node {
  return { type: "box", layout: "horizontal", spacing: "md", contents: [text(label, { color: MUTED, flex: 2 }), text(value, { weight: "bold", align: "end", flex: 3 })] };
}

/** A plain yellow text link, for a page that comes second to the main button. */
function textLink(label: string, uri: string): Node {
  return text(label, { color: YELLOW, align: "center", action: { type: "uri", label: [...label].slice(0, 20).join(""), uri } });
}

/** Group settings first when there's a link to it, then the website page; otherwise just the website button. */
function buttons(langs: string[], settings: string | undefined, key: keyof CardText, uri: string): Node[] {
  if (!settings) return [linkButton(langs, key, uri)];
  return [linkButton(langs, "groupSettings", settings), textLink(words(langs[0])[key], uri)];
}

function bubble(header: Node, body: Node[], footer: Node[] = []): Card["flex"]["contents"] {
  return {
    type: "bubble",
    size: "mega",
    header,
    body: { type: "box", layout: "vertical", spacing: "md", paddingAll: "16px", contents: body },
    ...(footer.length > 0 && {
      footer: { type: "box", layout: "vertical", spacing: "md", paddingStart: "16px", paddingEnd: "16px", paddingBottom: "16px", paddingTop: "0px", contents: footer },
    }),
    styles: { header: { backgroundColor: CARD }, body: { backgroundColor: CARD }, footer: { backgroundColor: CARD } },
  };
}

/* ---------- The cards ---------- */

/** Card 1: when Foxi joins a group. English, Thai and Myanmar, since the group hasn't picked languages yet. */
/** `settings`: the group's Group settings link, when there is one. */
export function welcomeCard(current: string[], settings?: string): Card {
  const langs = ["en", "th", "my"];
  const en = words("en");
  const now = {
    type: "box",
    layout: "horizontal",
    contents: [text(en.welcomeNow, { color: MUTED }), text(current.map(tag).join(" · "), { weight: "bold", align: "end" })],
  };
  return {
    flex: {
      altText: en.welcomeAlt,
      contents: bubble(
        yellowHeader(en.welcomeTitle),
        [
          ...stacked(langs, "welcomeIntro"),
          separator,
          now,
          separator,
          step(1, en.stepLang, "/lang th my"),
          step(2, en.stepType, "/type factory"),
          step(3, en.stepChat),
        ],
        buttons(langs, settings, "howItWorks", siteUrl("en", "how-it-works")),
      ),
    },
    fallback: say.joined(current),
  };
}

/** Card 2: the group used today's free translations. In the group's languages; links to pricing. */
export function limitCard(groupLangs: string[], limit: number): Card {
  const langs = cardLanguages(groupLangs);
  const first = words(langs[0]);
  return {
    flex: {
      altText: fill(first.limitAlt, limit),
      contents: bubble(
        plainHeader(first.limitLabel, fill(first.limitTitle, limit)),
        [progressBar(), ...stacked(langs, "limitBody", limit), text(first.limitPro, { size: "xs", color: MUTED })],
        [linkButton(langs, "seePro", siteUrl(langs[0], "pricing"))],
      ),
    },
    fallback: say.DAILY_LIMIT,
  };
}

/**
 * Card 5: /help. Commands labelled in the first language. How it works opens the Commands page in LINE
 * when `liffId` is set (every command, explained), otherwise the website's How it works page.
 */
export function helpCard(groupLangs: string[], settings?: string, liffId?: string): Card {
  const langs = cardLanguages(groupLangs);
  const first = words(langs[0]);
  return {
    flex: {
      altText: first.helpAlt,
      contents: bubble(
        plainHeader(first.helpLabel, first.helpTitle),
        [
          ...stacked(langs, "helpIntro"),
          separator,
          command("/lang th my", first.helpLang),
          command("/type factory", first.helpType),
          command("/tone formal", first.helpTone),
          command("/off · /on", first.helpOnOff),
          command("/feedback …", first.helpFeedback),
          separator,
          text(`${first.helpCodes}: th en zh my lo km ja ko vi id ms tl hi …`, { size: "xs", color: MUTED }),
        ],
        buttons(langs, settings, "howItWorks", liffId ? commandsUrl(liffId, langs[0]) : siteUrl(langs[0], "how-it-works")),
      ),
    },
    fallback: say.HELP,
  };
}

/** What a group has set now, shown on the Settings saved card. */
export interface SavedSettings {
  langs: string[];
  type: GroupType | null;
  tone: Tone;
  plan: Plan;
  /** The person's LINE name, when Foxi posts a change made from the menu. */
  changedBy?: string;
}

/** Card 4: after a combined command from Group settings. Labelled in the group's first language. */
export function settingsSavedCard(groupLangs: string[], s: SavedSettings, settings?: string): Card {
  const langs = cardLanguages(groupLangs);
  const first = words(langs[0]);
  const daily = PLAN_LIMITS[s.plan].dailyTranslations;
  const plan = s.plan === "pro" || daily === null ? first.savedPro : fill(first.savedFree, daily);
  const rows = [row(first.savedLanguages, s.langs.map(tag).join(" · "))];
  if (s.type) rows.push(row(first.savedType, GROUP_TYPES[s.type].label));
  rows.push(row(first.savedTone, s.tone), row(first.savedPlan, plan));
  return {
    flex: {
      altText: first.savedAlt,
      contents: bubble(
        plainHeader(first.savedLabel, first.savedTitle),
        [
          ...rows,
          separator,
          // Changes from the menu are posted by Foxi, so the card says who made them.
          ...(s.changedBy ? [text(first.savedBy.replace("{name}", s.changedBy.slice(0, 40)), { size: "xs", color: MUTED })] : []),
          text(first.savedNote, { size: "xs", color: MUTED }),
        ],
        settings ? [linkButton(langs, "changeSettings", settings)] : [],
      ),
    },
    fallback: say.settingsSaved(s.langs, s.type, s.tone),
  };
}

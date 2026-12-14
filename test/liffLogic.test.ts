import { describe, expect, it } from "vitest";
import { canApply, commandFor, commandsLanguage, LANGUAGE_NAMES, linkCode, pickUiLanguage, signedOutAction, toggleLanguage, toneFor, TYPE_TONES } from "../public/liff/logic.js";
import { TEXT } from "../public/liff/text.js";
import { GROUP_TYPES } from "../src/groupType";
import { LANGUAGES } from "../src/languages";
import { parseSettings, parseCommand } from "../src/commands";

const before = { langs: ["th", "en"], type: null, tone: "auto" };

describe("Group settings page logic", () => {
  it("speaks Thai, Myanmar, English, Chinese (both) and Japanese; Lao gets Thai, the rest English", () => {
    expect(pickUiLanguage("th")).toBe("th");
    expect(pickUiLanguage("my")).toBe("my");
    expect(pickUiLanguage("ja-JP")).toBe("ja");
    expect(pickUiLanguage("zh-Hant")).toBe("zh-tw");
    expect(pickUiLanguage("zh-TW")).toBe("zh-tw");
    expect(pickUiLanguage("zh-CN")).toBe("zh");
    expect(pickUiLanguage("lo")).toBe("th");
    expect(pickUiLanguage("ko")).toBe("en");
    expect(pickUiLanguage("")).toBe("en");
  });

  it("posts only what changed, as one command in the order /lang, /type, /tone", () => {
    expect(commandFor(before, { ...before, langs: ["th", "my"] })).toBe("/lang th my");
    expect(commandFor(before, { langs: ["th", "my"], type: "logistics", tone: "formal" })).toBe("/lang th my · /type logistics · /tone formal");
    expect(commandFor({ ...before, type: "hotel", tone: "formal" }, { ...before, type: null, tone: "auto" })).toBe("/type none");
    expect(commandFor(before, before)).toBe("");
  });

  it("leaves out /tone when a new type's own tone is picked, since /type sets it", () => {
    expect(commandFor(before, { ...before, type: "logistics", tone: "clear" })).toBe("/type logistics");
    expect(commandFor({ ...before, type: "hotel", tone: "formal" }, { ...before, type: "hotel", tone: "casual" })).toBe("/tone casual");
  });

  it("posts commands the bot reads back as the same change", () => {
    const text = commandFor(before, { langs: ["zh-tw", "my"], type: "realestate", tone: "casual" });
    expect(parseSettings(text)).toEqual({ langs: ["zh-tw", "my"], type: "realestate", tone: "casual" });
    expect(parseCommand(commandFor(before, { ...before, langs: ["ja"] }))).toEqual({ kind: "setLanguages", langs: ["ja"], unknown: [] });
  });

  it("applies only a change with 1 to the plan's number of languages", () => {
    expect(canApply(before, { ...before, langs: ["th", "my"] }, 2)).toBe(true);
    expect(canApply(before, { ...before, langs: ["th", "my", "en"] }, 2)).toBe(false);
    expect(canApply(before, { ...before, langs: [] }, 2)).toBe(false);
    expect(canApply(before, before, 2)).toBe(false);
    // A Free group left with 3 languages from Pro must come down to 2 first.
    const three = { ...before, langs: ["th", "en", "my"] };
    expect(canApply(three, { ...three, tone: "formal" }, 2)).toBe(false);
  });

  it("waits while LIFF is still redirecting to the real link, then reads the group code", () => {
    expect(linkCode("?liff.state=%3Fg%3Dabc.def")).toBeNull();
    expect(linkCode("?g=abc.def")).toBe("abc.def");
    expect(linkCode("")).toBe("");
  });

  it("opens the Commands page from ?view=commands, in the language the link asks for", () => {
    expect(commandsLanguage("?view=commands&lang=my")).toBe("my");
    expect(commandsLanguage("?view=commands&lang=lo")).toBe("th");
    expect(commandsLanguage("?view=commands")).toBe("");
    expect(commandsLanguage("?g=abc.def")).toBeNull();
    expect(commandsLanguage("?liff.state=%3Fview%3Dcommands")).toBeNull();
  });

  it("signs in again only outside LINE, and only once; inside LINE it shows the error", () => {
    expect(signedOutAction(true, false)).toBe("error");
    expect(signedOutAction(false, false)).toBe("login");
    expect(signedOutAction(false, true)).toBe("error");
  });

  it("puts a language back in its old place when it is tapped off and on again", () => {
    expect(toggleLanguage(["th", "my"], "th", ["th", "my"])).toEqual(["my"]);
    expect(toggleLanguage(["my"], "th", ["th", "my"])).toEqual(["th", "my"]);
    expect(commandFor(before, { ...before, langs: toggleLanguage(toggleLanguage(before.langs, "th", before.langs), "th", before.langs) })).toBe("");
    expect(toggleLanguage(["th"], "ja", ["th", "my"])).toEqual(["th", "ja"]);
  });

  it("shows the tone in effect: the group's own, else its type's, else auto", () => {
    expect(toneFor({ tone: "casual", type: "hotel" })).toBe("casual");
    expect(toneFor({ tone: null, type: "hotel" })).toBe("formal");
    expect(toneFor({ tone: null, type: null })).toBe("auto");
  });

  it("knows every language and group type the bot knows, with the same tones", () => {
    expect(Object.keys(LANGUAGE_NAMES).sort()).toEqual(Object.keys(LANGUAGES).sort());
    expect(TYPE_TONES).toEqual(Object.fromEntries(Object.entries(GROUP_TYPES).map(([k, v]) => [k, v.tone])));
  });

  it("has every word of the page in each of its 6 languages", () => {
    const keys = (o: object) => JSON.stringify(Object.keys(o).sort());
    expect(Object.keys(TEXT).sort()).toEqual(["en", "ja", "my", "th", "zh", "zh-tw"]);
    for (const [lang, t] of Object.entries(TEXT)) {
      expect(keys(t), lang).toBe(keys(TEXT.en));
      expect(keys(t.types), lang).toBe(keys(GROUP_TYPES));
      expect(keys(t.tones), lang).toBe(keys(TEXT.en.tones));
      expect(keys(t.toneHints), lang).toBe(keys(TEXT.en.tones));
    }
  });
});

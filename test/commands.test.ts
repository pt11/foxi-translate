import { describe, expect, it } from "vitest";
import { parseCommand } from "../src/commands";
import { formatTranslations } from "../src/messages";
import { bangkokDay } from "../src/store";

describe("parseCommand", () => {
  it("reads /help and /lang", () => {
    expect(parseCommand("/help")).toEqual({ kind: "help" });
    expect(parseCommand("/off")).toEqual({ kind: "off" });
    expect(parseCommand("/ON")).toEqual({ kind: "on" });
    expect(parseCommand(" /LANG ")).toEqual({ kind: "showLanguages" });
  });
  it("reads language codes, aliases and separators", () => {
    expect(parseCommand("/lang en zh")).toEqual({ kind: "setLanguages", langs: ["en", "zh"], unknown: [] });
    expect(parseCommand("/lang EN,cn, mm")).toEqual({ kind: "setLanguages", langs: ["en", "zh", "my"], unknown: [] });
    expect(parseCommand("/lang en en th")).toEqual({ kind: "setLanguages", langs: ["en", "th"], unknown: [] });
  });
  it("reports unknown codes", () => {
    expect(parseCommand("/lang en xx")).toEqual({ kind: "setLanguages", langs: ["en"], unknown: ["xx"] });
  });
  it("treats ordinary text and unknown commands as messages", () => {
    expect(parseCommand("พรุ่งนี้เข้างาน 8 โมง")).toBeNull();
    expect(parseCommand("/shrug")).toBeNull();
    expect(parseCommand("see /lang later")).toBeNull();
  });
});

describe("parseCommand /tone", () => {
  it("reads tones in English and Thai", () => {
    expect(parseCommand("/tone")).toEqual({ kind: "showTone" });
    expect(parseCommand("/tone formal")).toEqual({ kind: "setTone", tone: "formal" });
    expect(parseCommand("/tone Business")).toEqual({ kind: "setTone", tone: "formal" });
    expect(parseCommand("/tone ทางการ")).toEqual({ kind: "setTone", tone: "formal" });
    expect(parseCommand("/tone กันเอง")).toEqual({ kind: "setTone", tone: "casual" });
    expect(parseCommand("／tone auto")).toEqual({ kind: "setTone", tone: "auto" });
    expect(parseCommand("/tone fancy")).toEqual({ kind: "unknownTone", word: "fancy" });
  });
});

describe("parseCommand /type", () => {
  it("reads group types in English and Thai, including two-word names", () => {
    expect(parseCommand("/type")).toEqual({ kind: "showType" });
    expect(parseCommand("/type hotel")).toEqual({ kind: "setType", type: "hotel" });
    expect(parseCommand("/type real estate")).toEqual({ kind: "setType", type: "realestate" });
    expect(parseCommand("/type Real-Estate")).toEqual({ kind: "setType", type: "realestate" });
    expect(parseCommand("/type โรงงาน")).toEqual({ kind: "setType", type: "factory" });
    expect(parseCommand("/type office")).toEqual({ kind: "setType", type: "business" });
    expect(parseCommand("/type none")).toEqual({ kind: "setType", type: null });
    expect(parseCommand("/type spaceship")).toEqual({ kind: "unknownType" });
    expect(parseCommand("/tone clear")).toEqual({ kind: "setTone", tone: "clear" });
  });
});

describe("formatTranslations", () => {
  it("puts a tag before each translation", () => {
    expect(
      formatTranslations([
        { language: "en", text: "Work starts at 8 am tomorrow." },
        { language: "zh", text: "明天早上8点上班。" },
      ]),
    ).toBe("[EN] Work starts at 8 am tomorrow.\n[ZH] 明天早上8点上班。");
  });
});

describe("bangkokDay", () => {
  it("rolls over at midnight Thailand time", () => {
    expect(bangkokDay(new Date("2026-12-12T16:59:00Z"))).toBe("2026-12-12");
    expect(bangkokDay(new Date("2026-12-12T17:00:00Z"))).toBe("2026-12-13");
  });
});

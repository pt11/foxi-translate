import { describe, expect, it } from "vitest";
import { BACKUP_MODEL, cleanResult, DEFAULT_MODEL, WorkersAiTranslator, type AiRunner } from "../src/translate";
import { guessLanguage, hasTranslatableText } from "../src/text";

class FakeAi implements AiRunner {
  calls: { model: string; inputs: Record<string, unknown> }[] = [];
  constructor(private handler: (model: string, inputs: Record<string, unknown>) => unknown) {}
  async run(model: string, inputs: Record<string, unknown>) {
    this.calls.push({ model, inputs });
    return this.handler(model, inputs);
  }
}

const llmJson = {
  source_language: "th",
  translations: [
    { language: "zh", text: "明天早上8点上班。" },
    { language: "en", text: "Work starts at 8 am tomorrow." },
  ],
};

describe("WorkersAiTranslator", () => {
  it("uses the main model and reads a JSON string from {response}", async () => {
    const ai = new FakeAi(() => ({ response: JSON.stringify(llmJson) }));
    const t = new WorkersAiTranslator(ai);
    const r = await t.translateWithDetails("พรุ่งนี้เข้างาน 8 โมงเช้านะครับ", ["th", "en", "zh"]);
    expect(r.engine).toBe("llm");
    expect(ai.calls[0].model).toBe(DEFAULT_MODEL);
    // Group order is kept: EN before ZH.
    expect(r.result?.translations.map((x) => x.language)).toEqual(["en", "zh"]);
  });

  it("reads OpenAI-style {choices} output and JSON wrapped in extra text", async () => {
    const ai = new FakeAi(() => ({
      choices: [{ message: { content: "Here you go:\n```json\n" + JSON.stringify(llmJson) + "\n```" } }],
    }));
    const r = await new WorkersAiTranslator(ai).translate("x", ["en", "zh"]);
    expect(r?.translations).toHaveLength(2);
  });

  it("falls back to m2m100 when the main model fails, guessing the source from the script", async () => {
    const ai = new FakeAi((model, inputs) => {
      if (model !== BACKUP_MODEL) throw new Error("model overloaded");
      return { translated_text: `<${inputs.source_lang}->${inputs.target_lang}>` };
    });
    const r = await new WorkersAiTranslator(ai).translateWithDetails("พรุ่งนี้เข้างาน", ["th", "en", "zh-tw"]);
    expect(r.engine).toBe("backup");
    expect(r.llmError).toBe("model overloaded");
    expect(r.result).toEqual({
      source_language: "th",
      translations: [
        { language: "en", text: "<th->en>" },
        { language: "zh-tw", text: "<th->zh>" },
      ],
    });
  });

  it("falls back when the main model returns something that isn't JSON", async () => {
    const ai = new FakeAi((model) => (model === BACKUP_MODEL ? { translated_text: "hi" } : { response: "Sorry!" }));
    const r = await new WorkersAiTranslator(ai).translateWithDetails("สวัสดี", ["th", "en"]);
    expect(r.engine).toBe("backup");
  });

  it("returns null when both models fail", async () => {
    const ai = new FakeAi(() => {
      throw new Error("down");
    });
    expect(await new WorkersAiTranslator(ai).translate("สวัสดี", ["th", "en"])).toBeNull();
  });
});

describe("cleanResult", () => {
  it("drops translations into the source language, unknown targets, duplicates and blanks", () => {
    const r = cleanResult(
      {
        source_language: "TH",
        translations: [
          { language: "th", text: "ซ้ำ" },
          { language: "EN", text: " Hello " },
          { language: "en", text: "Hello again" },
          { language: "fr", text: "Bonjour" },
          { language: "zh", text: "" },
        ],
      },
      ["th", "en", "zh"],
    );
    expect(r).toEqual({ source_language: "th", translations: [{ language: "en", text: "Hello" }] });
  });

  it("rejects output with the wrong shape", () => {
    expect(() => cleanResult({ translations: "nope" }, ["en"])).toThrow();
  });
});

describe("text checks", () => {
  it("finds words worth translating", () => {
    expect(hasTranslatableText("OK 👍")).toBe(true);
    expect(hasTranslatableText("ได้ครับ")).toBe(true);
    expect(hasTranslatableText("👨‍👩‍👧 ❤️ 🙏🏽")).toBe(false);
    expect(hasTranslatableText("www.foxi.app 10:30")).toBe(false);
  });

  it("guesses a language from its writing system", () => {
    expect(guessLanguage("พรุ่งนี้เข้างาน")).toBe("th");
    expect(guessLanguage("明天早上8点上班")).toBe("zh");
    expect(guessLanguage("明日は8時に出勤です")).toBe("ja");
    expect(guessLanguage("မနက်ဖြန်")).toBe("my");
    expect(guessLanguage("ພຣຸ່ງນີ້")).toBe("lo");
    expect(guessLanguage("ថ្ងៃស្អែក")).toBe("km");
    expect(guessLanguage("내일 8시")).toBe("ko");
    expect(guessLanguage("See you tomorrow")).toBe("en");
  });
});

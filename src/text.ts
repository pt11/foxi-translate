/** Text checks that run before any AI call. */

const URL_RE = /\bhttps?:\/\/\S+|\bwww\.\S+/giu;
// Emoji, skin tones, joiners and variation selectors, plus all punctuation,
// symbols (LINE emoji arrive as "$" placeholders), numbers and spaces.
const NOT_WORDS_RE = /[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Emoji_Component}‍︎️\p{P}\p{S}\p{N}\s]/gu;

/** False for messages with no words to translate: emoji-only, links, numbers, punctuation. */
export function hasTranslatableText(text: string): boolean {
  return text.replace(URL_RE, "").replace(NOT_WORDS_RE, "").length > 0;
}

const SCRIPTS: [string, RegExp][] = [
  ["th", /[฀-๿]/gu],
  ["lo", /[຀-໿]/gu],
  ["my", /[က-႟]/gu],
  ["km", /[ក-៿]/gu],
  ["ko", /[가-힯ᄀ-ᇿ]/gu],
  ["ja", /[぀-ヿ]/gu],
  ["zh", /[一-鿿]/gu],
  ["ar", /[؀-ۿ]/gu],
  ["hi", /[ऀ-ॿ]/gu],
  ["ru", /[Ѐ-ӿ]/gu],
];

/**
 * Rough language guess from the writing system, used only by the backup
 * translator when the main model is down. Latin script is assumed to be English.
 */
export function guessLanguage(text: string): string {
  let best = "en";
  let bestCount = 0;
  for (const [lang, re] of SCRIPTS) {
    const count = text.match(re)?.length ?? 0;
    // Japanese text mixes kana with kanji: any kana means Japanese.
    if (lang === "ja" && count > 0) return "ja";
    if (count > bestCount) {
      best = lang;
      bestCount = count;
    }
  }
  return best;
}

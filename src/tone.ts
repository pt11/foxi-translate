/**
 * How formal Foxi's translations are, set per group with /tone.
 * auto:   match each speaker, but never more casual than the original (default)
 * formal: polite, professional language for business groups
 * casual: relaxed, friendly chat for friends and family
 * clear:  polite, plain and short, for instructions to workers
 */
export type Tone = "auto" | "formal" | "casual" | "clear";

export const DEFAULT_TONE: Tone = "auto";

const ALIASES: Record<string, Tone> = {
  auto: "auto", default: "auto", normal: "auto", อัตโนมัติ: "auto",
  formal: "formal", business: "formal", polite: "formal", professional: "formal", ทางการ: "formal", สุภาพ: "formal",
  casual: "casual", friendly: "casual", informal: "casual", กันเอง: "casual", ไม่เป็นทางการ: "casual",
  clear: "clear", simple: "clear", plain: "clear", ง่าย: "clear", ชัดเจน: "clear",
};

export function normalizeTone(word: string): Tone | null {
  return ALIASES[word.trim().toLowerCase()] ?? null;
}

export function isTone(value: unknown): value is Tone {
  return value === "auto" || value === "formal" || value === "casual" || value === "clear";
}

/** Tone instructions added to each translation request. */
export const TONE_RULES: Record<Tone, string> = {
  auto:
    "Tone: match the speaker. Formal stays formal, friendly stays friendly. " +
    "Never make a message more casual, blunt or slangy than the original; when unsure, be polite.",
  formal:
    "Tone: FORMAL. This is a business group (clients, employers and staff, partners, guests). " +
    "Write every translation in polite, professional language, even when the original is casual or rough. " +
    "Keep the meaning and the facts exactly; don't add greetings, apologies or extra words.\n" +
    "- Thai: polite business Thai (กรุณา, ขอ…, ได้หรือไม่), no slang. Follow the gender rule for ครับ/ค่ะ: when the gender is unknown, end polite sentences without a particle.\n" +
    "- Chinese: polite business wording (请, 麻烦您, 您 as the subject or object); never tack 您 onto the end of a sentence.\n" +
    "- Japanese: です/ます form; keigo when speaking to a client or guest.\n" +
    "- Korean: 합니다/습니다 style.\n" +
    "- Myanmar, Lao, Khmer, Vietnamese and others: the polite, respectful register used at work.\n" +
    "- English: professional and courteous, no slang.",
  clear:
    "Tone: CLEAR. Instructions between managers and workers. Write short, plain sentences with everyday words " +
    "that someone with basic schooling understands at a glance. Polite and respectful, but no fancy business words. " +
    "Never soften or drop an instruction, a number or a safety warning. " +
    "Follow the gender rule for Thai ครับ/ค่ะ.",
  casual:
    "Tone: CASUAL. This is a group of friends or family. " +
    "Translate in relaxed, warm everyday language, the way people text each other. Never rude.",
};

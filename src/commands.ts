import { normalizeLanguage } from "./languages";
import { normalizeGroupType, type GroupType } from "./groupType";
import { normalizeTone, type Tone } from "./tone";

export type Command =
  | { kind: "help" }
  | { kind: "on" }
  | { kind: "off" }
  | { kind: "showLanguages" }
  | { kind: "showTone" }
  | { kind: "setTone"; tone: Tone }
  | { kind: "unknownTone"; word: string }
  | { kind: "showType" }
  | { kind: "setType"; type: GroupType | null }
  | { kind: "unknownType" }
  | { kind: "setLanguages"; langs: string[]; unknown: string[] }
  /** Owner only, not in /help: "/alerts 123456" links problem alerts, "/alerts off", "/alerts test". */
  | { kind: "alerts"; arg: string }
  /** "/feedback <note>": forwarded to the Foxi team. */
  | { kind: "feedback"; text: string };

/** Parses "/help", "/on", "/off", "/lang", "/lang en zh", "/tone", "/tone formal". Anything else is not a command. */
export function parseCommand(text: string): Command | null {
  const trimmed = text.trim();
  const match = /^[/／](\w+)(?:\s+([\s\S]*))?$/u.exec(trimmed);
  if (!match) return null;
  const name = match[1].toLowerCase();
  const args = (match[2] ?? "").split(/[\s,，、]+/u).filter(Boolean);

  if (name === "help" || name === "start") return { kind: "help" };
  if (name === "on") return { kind: "on" };
  if (name === "feedback" || name === "fb") return { kind: "feedback", text: (match[2] ?? "").trim() };
  if (name === "alerts") return { kind: "alerts", arg: (args[0] ?? "").toLowerCase() };
  if (name === "off") return { kind: "off" };
  if (name === "type") {
    if (args.length === 0) return { kind: "showType" };
    const type = normalizeGroupType(args);
    if (type === null) return { kind: "unknownType" };
    return { kind: "setType", type: type === "none" ? null : type };
  }
  if (name === "tone") {
    if (args.length === 0) return { kind: "showTone" };
    const tone = normalizeTone(args[0]);
    return tone ? { kind: "setTone", tone } : { kind: "unknownTone", word: args[0] };
  }
  if (name === "lang" || name === "langs" || name === "language") {
    if (args.length === 0) return { kind: "showLanguages" };
    const langs: string[] = [];
    const unknown: string[] = [];
    for (const a of args) {
      const code = normalizeLanguage(a);
      if (!code) unknown.push(a);
      else if (!langs.includes(code)) langs.push(code);
    }
    return { kind: "setLanguages", langs, unknown };
  }
  return null;
}

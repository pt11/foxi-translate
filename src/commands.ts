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

export interface SettingsChange {
  langs?: string[];
  /** null: the group type is removed ("/type none"). */
  type?: GroupType | null;
  tone?: Tone;
}

/**
 * Reads the combined command Group settings posts: two or more of /lang, /type and /tone joined by " · ",
 * e.g. "/lang th my · /type logistics · /tone clear". Returns null for anything else (single commands included).
 * If a part is wrong, returns that part's parsed command so the bot sends its usual error, and nothing changes.
 */
export function parseSettings(text: string, minParts = 2): SettingsChange | { error: Command } | null {
  const parts = text.trim().split(/\s+·\s+/u);
  if (parts.length < minParts) return null;
  const change: SettingsChange = {};
  let error: Command | null = null;
  for (const part of parts) {
    const c = parseCommand(part);
    if (!c) return null;
    if (c.kind === "setLanguages") {
      if (c.unknown.length > 0 || c.langs.length === 0) error ??= c;
      else change.langs = c.langs;
    } else if (c.kind === "setType") change.type = c.type;
    else if (c.kind === "setTone") change.tone = c.tone;
    else if (c.kind === "unknownType" || c.kind === "unknownTone") error ??= c;
    else return null;
  }
  return error ? { error } : change;
}

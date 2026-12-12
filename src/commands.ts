import { normalizeLanguage } from "./languages";

export type Command =
  | { kind: "help" }
  | { kind: "on" }
  | { kind: "off" }
  | { kind: "showLanguages" }
  | { kind: "setLanguages"; langs: string[]; unknown: string[] };

/** Parses "/help", "/on", "/off", "/lang", "/lang en zh", "/lang en,zh". Anything else is not a command. */
export function parseCommand(text: string): Command | null {
  const trimmed = text.trim();
  const match = /^[/／](\w+)(?:\s+([\s\S]*))?$/u.exec(trimmed);
  if (!match) return null;
  const name = match[1].toLowerCase();
  const args = (match[2] ?? "").split(/[\s,，、]+/u).filter(Boolean);

  if (name === "help" || name === "start") return { kind: "help" };
  if (name === "on") return { kind: "on" };
  if (name === "off") return { kind: "off" };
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

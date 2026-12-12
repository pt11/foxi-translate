/**
 * /feedback: forwards a note from a chat to the owner's LINE (the same account that gets alerts).
 * The note is not stored. The owner sees the chat's dashboard code, type and languages, never names.
 */
export const FEEDBACK_PER_DAY = 3;
export const FEEDBACK_MAX_CHARS = 1000;

export interface FeedbackNote {
  text: string;
  chatId: string;
  kind: "group" | "room" | "user";
  type: string; // e.g. "Factory" or "Not set"
  languages: string; // e.g. "Thai ↔ Myanmar"
}

export interface FeedbackSender {
  /** Returns false if it couldn't be delivered (no owner linked, or LINE refused). */
  send(note: FeedbackNote): Promise<boolean>;
}

export function feedbackText(note: FeedbackNote, code: string, now: Date): string {
  const where = note.kind === "user" ? "a one-to-one chat" : note.kind === "room" ? "a multi-person chat" : "a group";
  const time = now.toLocaleString("en-GB", { timeZone: "Asia/Bangkok", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const text = note.text.length > FEEDBACK_MAX_CHARS ? `${note.text.slice(0, FEEDBACK_MAX_CHARS - 1)}…` : note.text;
  return [
    "💬 Foxi feedback",
    `From ${where} ${code} · ${note.type} · ${note.languages}`,
    "",
    text,
    "",
    `${time} (Bangkok) · you can't reply through Foxi`,
  ].join("\n");
}

/**
 * Group settings links carry a signed code naming the group, so the LIFF page can't be pointed at
 * another group by editing the link. Code = base64url(groupId) "." base64url(16-byte HMAC).
 * The key is derived from the channel secret for this purpose only. No expiry: cards stay in chat history.
 */
const enc = new TextEncoder();

function toB64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64url(s: string): Uint8Array | null {
  if (!/^[\w-]+$/.test(s)) return null;
  try {
    const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

async function hmac(key: Uint8Array | string, data: string): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey("raw", typeof key === "string" ? enc.encode(key) : key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(data)));
}

async function signature(groupId: string, secret: string): Promise<Uint8Array> {
  const key = await hmac(secret, "foxi-group-link");
  return (await hmac(key, groupId)).slice(0, 16);
}

export async function signGroup(groupId: string, secret: string): Promise<string> {
  return `${toB64url(enc.encode(groupId))}.${toB64url(await signature(groupId, secret))}`;
}

/** The group a code names, or null if the code is malformed or its signature doesn't match. */
export async function readGroup(code: string, secret: string): Promise<string | null> {
  const parts = code.split(".");
  if (parts.length !== 2) return null;
  const idBytes = fromB64url(parts[0]);
  const sig = fromB64url(parts[1]);
  if (!idBytes || !sig || sig.length !== 16) return null;
  const groupId = new TextDecoder().decode(idBytes);
  const expected = await signature(groupId, secret);
  let diff = 0;
  for (let i = 0; i < 16; i++) diff |= expected[i] ^ sig[i];
  return diff === 0 ? groupId : null;
}

export function settingsUrl(liffId: string, code: string): string {
  return `https://liff.line.me/${liffId}?g=${code}`;
}

/** The Commands page (same LIFF app, no group needed): every command, in `lang` when the page speaks it. */
export function commandsUrl(liffId: string, lang: string): string {
  return `https://liff.line.me/${liffId}?view=commands&lang=${encodeURIComponent(lang)}`;
}

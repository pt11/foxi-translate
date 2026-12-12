/**
 * Checks the Cloudflare Access login token (Cf-Access-Jwt-Assertion) on admin requests.
 * Access already blocks anyone who isn't signed in; checking the token here as well means
 * the admin site stays private even if someone reaches the Worker another way.
 */
interface Jwk extends JsonWebKey { kid: string }

let certCache: { team: string; keys: Jwk[]; at: number } | null = null;

async function accessKeys(team: string, f: typeof fetch): Promise<Jwk[]> {
  if (certCache && certCache.team === team && Date.now() - certCache.at < 60 * 60 * 1000) return certCache.keys;
  const res = await f(`https://${team}/cdn-cgi/access/certs`);
  if (!res.ok) throw new Error(`Access certs: ${res.status}`);
  const { keys } = (await res.json()) as { keys: Jwk[] };
  certCache = { team, keys, at: Date.now() };
  return keys;
}

function b64url(s: string): Uint8Array {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}

export interface AccessUser { email: string }

/** Returns the signed-in admin, or null if the token is missing, forged, expired or for another app. */
export async function verifyAccess(
  token: string | undefined,
  team: string,
  aud: string,
  f: typeof fetch = fetch,
): Promise<AccessUser | null> {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const header = JSON.parse(new TextDecoder().decode(b64url(parts[0]))) as { kid?: string; alg?: string };
    if (header.alg !== "RS256") return null;
    const jwk = (await accessKeys(team, f)).find((k) => k.kid === header.kid);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64url(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`));
    if (!ok) return null;
    const claims = JSON.parse(new TextDecoder().decode(b64url(parts[1]))) as { aud?: string | string[]; exp?: number; iss?: string; email?: string };
    const auds = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (!auds.includes(aud)) return null;
    if (!claims.exp || claims.exp * 1000 < Date.now()) return null;
    if (claims.iss !== `https://${team}`) return null;
    return { email: claims.email ?? "" };
  } catch {
    return null;
  }
}

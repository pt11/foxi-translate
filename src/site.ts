import { renderSVG } from "uqr";

/** Foxi's LINE account, as LINE reports it. premiumId is set only for a paid custom ID. */
export interface LineAccount {
  id: string; // e.g. "@123abcde"
  displayName?: string;
}

const CACHE_KEY = "site:line-account";

/** Reads the bot's LINE ID from LINE (cached for 6 hours), so the site's add-friend link is always right. */
export async function getLineAccount(
  kv: Pick<KVNamespace, "get" | "put">,
  token: string,
  f: typeof fetch = fetch,
): Promise<LineAccount | null> {
  const cached = await kv.get(CACHE_KEY);
  if (cached) return JSON.parse(cached) as LineAccount;
  if (!token) return null;
  const res = await f("https://api.line.me/v2/bot/info", { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) {
    console.error(`LINE bot info failed: ${res.status}`);
    return null;
  }
  const info = (await res.json()) as { basicId?: string; premiumId?: string; displayName?: string };
  const id = info.premiumId ?? info.basicId;
  if (!id) return null;
  const account: LineAccount = { id: id.startsWith("@") ? id : `@${id}`, displayName: info.displayName };
  await kv.put(CACHE_KEY, JSON.stringify(account), { expirationTtl: 6 * 60 * 60 });
  return account;
}

export function addFriendUrl(account: LineAccount): string {
  return `https://line.me/R/ti/p/${encodeURIComponent(account.id)}`;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/**
 * Fills a landing page's placeholders (see scripts/build-site.py):
 *   %%LINE_ADD_URL%%   LINE add-friend link
 *   %%LINE_ID%%        the bot's LINE ID, e.g. @786mqooe
 *   %%LINE_QR:alt%%    QR code for the add-friend link, with its alt text
 *   %%IF_CONTACT%%a%%ELSE%%b%%END_CONTACT%%  a when CONTACT_EMAIL is set, else b
 *   %%CONTACT_HREF%%   mailto link for Business enquiries
 */
export function renderHome(template: string, account: LineAccount | null, contactEmail?: string): string {
  const url = account ? addFriendUrl(account) : "/#start";
  const withContact = template.replace(
    /%%IF_CONTACT%%([\s\S]*?)%%ELSE%%([\s\S]*?)%%END_CONTACT%%/g,
    (_m, yes: string, no: string) => (contactEmail ? yes : no),
  );
  return withContact.replace(/%%([A-Z_]+)(?::([^%]*))?%%/g, (m, key: string, arg?: string) => {
    switch (key) {
      case "LINE_ADD_URL":
        return escapeHtml(url);
      case "LINE_ID":
        return escapeHtml(account?.id ?? "Foxi Translate");
      case "LINE_QR":
        return account
          ? `<div role="img" aria-label="${escapeHtml(arg ?? "QR code")}" style="width: 170px; height: 170px; background: #FFFFFF; border-radius: 20px; padding: 14px; box-sizing: border-box; display: flex">` +
              renderSVG(url, { border: 0 }).replace("<svg ", '<svg style="width: 100%; height: 100%" ') +
              "</div>"
          : "";
      case "CONTACT_HREF":
        return contactEmail ? `mailto:${escapeHtml(contactEmail)}?subject=Foxi%20Business` : "#";
      default:
        return m;
    }
  });
}

/**
 * The one public address for every page is https://foxitranslate.com/...
 * Returns where to redirect (http -> https, www. dropped, in one hop), or null when the URL is already right.
 * `visitorScheme` is the scheme the visitor really used, from Cloudflare's cf-visitor header. Without it
 * (local development, where wrangler reports the production host over http) the scheme is left alone.
 */
export function canonicalRedirect(raw: string, visitorScheme?: string | null): string | null {
  const url = new URL(raw);
  let changed = false;
  if (visitorScheme === "http") {
    url.protocol = "https:";
    changed = true;
  }
  if (url.hostname.startsWith("www.")) {
    url.hostname = url.hostname.slice(4);
    url.protocol = "https:";
    changed = true;
  }
  return changed ? url.toString() : null;
}

/** The scheme from Cloudflare's cf-visitor header ({"scheme":"https"}), or null if absent or unreadable. */
export function visitorScheme(header: string | null | undefined): string | null {
  if (!header) return null;
  try {
    const scheme = (JSON.parse(header) as { scheme?: unknown }).scheme;
    return typeof scheme === "string" ? scheme : null;
  } catch {
    return null;
  }
}

/** Pages that stay up while the site is in coming-soon mode: LINE and the law need them reachable. */
const ALWAYS_UP = new Set(["privacy", "terms"]);

/**
 * In coming-soon mode (COMING_SOON = "1"), the page to show instead of `path`: the coming-soon page in the
 * same language. Null for pages that stay up (Privacy, Terms).
 */
export function comingSoonPage(path: string): string | null {
  const [first, second] = path.split("/").filter(Boolean);
  const lang = first === "th" || first === "my" ? first : "";
  const page = lang ? second : first;
  if (page && ALWAYS_UP.has(page)) return null;
  return lang ? `/${lang}/coming-soon` : "/coming-soon";
}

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

/** Fills the home page's %%PLACEHOLDERS%% with the live LINE link and QR code. */
export function renderHome(template: string, account: LineAccount | null, contactEmail?: string): string {
  const url = account ? addFriendUrl(account) : "#start";
  const values: Record<string, string> = {
    LINE_ADD_URL: escapeHtml(url),
    LINE_HOWTO: account
      ? `Scan the code with LINE, or search <strong>${escapeHtml(account.id)}</strong>.`
      : "Search for Foxi Translate in LINE.",
    LINE_QR: account
      ? `<div class="qr" role="img" aria-label="QR code to add Foxi Translate on LINE">${renderSVG(url, { border: 0 })}</div>`
      : "",
    BUSINESS_BUTTON: contactEmail
      ? `<a href="mailto:${escapeHtml(contactEmail)}?subject=Foxi%20Business" class="btn btn-ghost">Contact us</a>`
      : `<span class="btn btn-ghost" aria-disabled="true">Contact us soon</span>`,
  };
  return template.replace(/%%([A-Z_]+)%%/g, (m, key: string) => values[key] ?? m);
}

/**
 * Foxi installs its own rich menu, using the LINE token the Worker already
 * holds, so nobody has to handle the token by hand. It runs after a signed
 * LINE webhook (e.g. the console's Verify button) and only does work when
 * RICH_MENU_VERSION changes. Bump the version after changing the image or tiles.
 */
export const RICH_MENU_VERSION = "1";
export const RICH_MENU_NAME = "foxi-main";

const WIDTHS = [834, 833, 833];
const HEIGHT = 843;
const TILES: [string, string][] = [
  ["add", "Add to group"],
  ["how", "How it works"],
  ["lang", "Languages"],
  ["pricing", "Pricing"],
  ["upgrade", "Upgrade"],
  ["help", "Help"],
];

/** 2500 x 1686, 3 columns x 2 rows, matching assets/line/richmenu.png. Taps send postbacks "menu=<tile>". */
export function richMenuDefinition() {
  return {
    size: { width: 2500, height: 1686 },
    selected: true,
    name: RICH_MENU_NAME,
    chatBarText: "Menu · เมนู",
    areas: TILES.map(([id, label], i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      return {
        bounds: { x: WIDTHS.slice(0, col).reduce((a, b) => a + b, 0), y: row * HEIGHT, width: WIDTHS[col], height: HEIGHT },
        action: { type: "postback", data: `menu=${id}`, displayText: label },
      };
    }),
  };
}

export interface RichMenuDeps {
  kv: Pick<KVNamespace, "get" | "put">;
  token: string;
  image: ArrayBuffer;
  fetch?: typeof fetch;
}

const DONE_KEY = `richmenu:v${RICH_MENU_VERSION}`;
const LOCK_KEY = `richmenu:v${RICH_MENU_VERSION}:working`;

/** Returns "installed", "current" (nothing to do) or "busy" (another request is installing). Throws on LINE errors. */
export async function ensureRichMenu({ kv, token, image, fetch: f = fetch }: RichMenuDeps): Promise<string> {
  if (await kv.get(DONE_KEY)) return "current";
  if (await kv.get(LOCK_KEY)) return "busy";
  await kv.put(LOCK_KEY, "1", { expirationTtl: 120 });

  const auth = { Authorization: `Bearer ${token}` };
  const call = async (method: string, url: string, body?: BodyInit, headers: Record<string, string> = {}) => {
    const res = await f(url, { method, headers: { ...auth, ...headers }, body });
    // Status only in errors: never echo tokens or bodies into logs.
    if (!res.ok) throw new Error(`LINE ${method} ${new URL(url).pathname} failed: ${res.status}`);
    const text = await res.text();
    return text ? JSON.parse(text) : {};
  };

  const { richmenus = [] } = await call("GET", "https://api.line.me/v2/bot/richmenu/list");
  const old = (richmenus as { name: string; richMenuId: string }[]).filter((m) => m.name === RICH_MENU_NAME);

  const { richMenuId } = await call("POST", "https://api.line.me/v2/bot/richmenu", JSON.stringify(richMenuDefinition()), {
    "Content-Type": "application/json",
  });
  await call("POST", `https://api-data.line.me/v2/bot/richmenu/${richMenuId}/content`, image, { "Content-Type": "image/png" });
  await call("POST", `https://api.line.me/v2/bot/user/all/richmenu/${richMenuId}`);
  for (const m of old) await call("DELETE", `https://api.line.me/v2/bot/richmenu/${m.richMenuId}`);

  await kv.put(DONE_KEY, richMenuId);
  console.log(`Rich menu v${RICH_MENU_VERSION} installed (${richMenuId}); removed ${old.length} old.`);
  return "installed";
}

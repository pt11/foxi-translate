/**
 * Foxi's rich menus (the Free set): one per language, English, Thai and Myanmar, from
 * assets/line/richmenu-{en,th,my}.png. English is the default for everyone; each person is linked to
 * the menu in their LINE language when they follow Foxi or write to it (see linkMenu). Nothing is stored per person.
 *
 * Foxi installs them itself with the token the Worker already holds, after a signed LINE webhook
 * (e.g. the console's Verify button), only when RICH_MENU_VERSION changes. Bump it after changing an image or tile.
 */
export const RICH_MENU_VERSION = "3";

export const MENU_LANGUAGES = ["en", "th", "my"] as const;
export type MenuLanguage = (typeof MENU_LANGUAGES)[number];

const WIDTHS = [834, 833, 833];
const HEIGHT = 843;
const TILES = ["add", "settings", "upgrade", "how", "pricing", "help"] as const;

/** What the person "says" when they tap a tile (LINE shows it in the chat), in the menu's language. */
const LABELS: Record<MenuLanguage, Record<(typeof TILES)[number], string>> = {
  en: { add: "Add to group", settings: "Group settings", upgrade: "Upgrade", how: "How it works", pricing: "Pricing", help: "Help" },
  th: { add: "เพิ่มเข้ากลุ่ม", settings: "ตั้งค่ากลุ่ม", upgrade: "อัปเกรด", how: "วิธีใช้", pricing: "ราคา", help: "ช่วยเหลือ" },
  my: { add: "Group ထဲ ထည့်မယ်", settings: "Group ဆက်တင်", upgrade: "Upgrade လုပ်မယ်", how: "သုံးနည်း", pricing: "ဈေးနှုန်း", help: "အကူအညီ" },
};

const CHAT_BAR: Record<MenuLanguage, string> = { en: "Menu · เมนู", th: "เมนู · Menu", my: "Menu · မီနူး" };

/**
 * 2500 x 1686, 3 columns x 2 rows, matching assets/line/richmenu-<lang>.png. Taps send postbacks "menu=<tile>",
 * except Group settings, which opens the LIFF page ("Which group?") when a LIFF ID is set.
 */
export function richMenuDefinition(lang: MenuLanguage, liffId?: string) {
  return {
    size: { width: 2500, height: 1686 },
    selected: true,
    name: `foxi-free-${lang}`,
    chatBarText: CHAT_BAR[lang],
    areas: TILES.map((id, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      return {
        bounds: { x: WIDTHS.slice(0, col).reduce((a, b) => a + b, 0), y: row * HEIGHT, width: WIDTHS[col], height: HEIGHT },
        action:
          id === "settings" && liffId
            ? { type: "uri", uri: `https://liff.line.me/${liffId}`, label: LABELS[lang][id] }
            : { type: "postback", data: `menu=${id}`, displayText: LABELS[lang][id] },
      };
    }),
  };
}

/** The menu for a LINE app language: Thai, Myanmar, or English for everyone else. */
export function menuLanguage(lineLanguage: string | null | undefined): MenuLanguage {
  const base = (lineLanguage ?? "").toLowerCase().split("-")[0];
  return base === "th" || base === "my" ? base : "en";
}

interface LineCallDeps {
  kv: Pick<KVNamespace, "get" | "put">;
  token: string;
  fetch?: typeof fetch;
}

export interface RichMenuDeps extends LineCallDeps {
  images: Record<MenuLanguage, ArrayBuffer>;
  /** Group settings (LIFF) app; without it the Group settings tile answers with instructions. */
  liffId?: string;
}

const DONE_KEY = `richmenu:v${RICH_MENU_VERSION}`;
const LOCK_KEY = `richmenu:v${RICH_MENU_VERSION}:working`;

function lineCaller({ token, fetch: f = fetch }: LineCallDeps) {
  return async (method: string, url: string, body?: BodyInit, headers: Record<string, string> = {}, allow404 = false) => {
    const res = await f(url, { method, headers: { Authorization: `Bearer ${token}`, ...headers }, body });
    if (allow404 && res.status === 404) return null;
    // Status only in errors: never tokens, bodies or LINE user IDs (errors reach logs and the owner's alerts).
    const path = new URL(url).pathname.replace(/\/user\/(?!all\/)[^/]+/, "/user/…");
    if (!res.ok) throw new Error(`LINE ${method} ${path} failed: ${res.status}`);
    const text = await res.text();
    return text ? JSON.parse(text) : {};
  };
}

/** Returns "installed", "current" (nothing to do) or "busy" (another request is installing). Throws on LINE errors. */
export async function ensureRichMenus(deps: RichMenuDeps): Promise<string> {
  const { kv, images } = deps;
  if (await kv.get(DONE_KEY)) return "current";
  if (await kv.get(LOCK_KEY)) return "busy";
  await kv.put(LOCK_KEY, "1", { expirationTtl: 120 });
  const call = lineCaller(deps);

  const { richmenus = [] } = await call("GET", "https://api.line.me/v2/bot/richmenu/list");
  const old = (richmenus as { name: string; richMenuId: string }[]).filter((m) => m.name === "foxi-main" || m.name.startsWith("foxi-free-"));

  const ids = {} as Record<MenuLanguage, string>;
  for (const lang of MENU_LANGUAGES) {
    const { richMenuId } = await call("POST", "https://api.line.me/v2/bot/richmenu", JSON.stringify(richMenuDefinition(lang, deps.liffId)), {
      "Content-Type": "application/json",
    });
    await call("POST", `https://api-data.line.me/v2/bot/richmenu/${richMenuId}/content`, images[lang], { "Content-Type": "image/png" });
    ids[lang] = richMenuId;
  }
  await call("POST", `https://api.line.me/v2/bot/user/all/richmenu/${ids.en}`);
  for (const m of old) await call("DELETE", `https://api.line.me/v2/bot/richmenu/${m.richMenuId}`);

  await kv.put(DONE_KEY, JSON.stringify(ids));
  console.log(`Rich menus v${RICH_MENU_VERSION} installed; removed ${old.length} old.`);
  return "installed";
}

/** Shows this person the menu in their LINE language. Skips the call when they already see the right one. */
export async function linkMenu(userId: string, lineLanguage: string | null, deps: LineCallDeps): Promise<void> {
  const saved = await deps.kv.get(DONE_KEY);
  if (!saved) return;
  const ids = JSON.parse(saved) as Record<MenuLanguage, string>;
  const lang = menuLanguage(lineLanguage);
  const call = lineCaller(deps);
  const user = encodeURIComponent(userId);
  const current = (await call("GET", `https://api.line.me/v2/bot/user/${user}/richmenu`, undefined, {}, true)) as { richMenuId?: string } | null;
  // No menu of their own means they see the default (English).
  if ((current?.richMenuId ?? ids.en) === ids[lang]) return;
  await call("POST", `https://api.line.me/v2/bot/user/${user}/richmenu/${ids[lang]}`);
}

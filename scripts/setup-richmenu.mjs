#!/usr/bin/env node
// Creates Foxi's rich menu from assets/line/richmenu.png and makes it the default for everyone.
// Run:  LINE_CHANNEL_ACCESS_TOKEN=... npm run richmenu
// Re-running creates a new menu, sets it as default, and deletes the previous Foxi menus.
import { readFile } from "node:fs/promises";

const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
if (!token) {
  console.error("Set LINE_CHANNEL_ACCESS_TOKEN first (the same token you gave the Worker).");
  process.exit(1);
}
const auth = { Authorization: `Bearer ${token}` };

async function line(method, url, body, headers = {}) {
  const res = await fetch(url, { method, headers: { ...auth, ...headers }, body });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${url} -> ${res.status} ${text}`);
  return text ? JSON.parse(text) : {};
}

// 2500 x 1686, 3 columns x 2 rows. Tiles match brand kit board 07.
const W = [834, 833, 833];
const H = 843;
const tiles = [
  ["add", "Add to group"], ["how", "How it works"], ["lang", "Languages"],
  ["pricing", "Pricing"], ["upgrade", "Upgrade"], ["help", "Help"],
];
const areas = tiles.map(([id, label], i) => {
  const col = i % 3, row = Math.floor(i / 3);
  return {
    bounds: { x: W.slice(0, col).reduce((a, b) => a + b, 0), y: row * H, width: W[col], height: H },
    action: { type: "postback", data: `menu=${id}`, displayText: label },
  };
});

const NAME = "foxi-main";
const old = (await line("GET", "https://api.line.me/v2/bot/richmenu/list")).richmenus.filter((m) => m.name === NAME);

const { richMenuId } = await line(
  "POST",
  "https://api.line.me/v2/bot/richmenu",
  JSON.stringify({ size: { width: 2500, height: 1686 }, selected: true, name: NAME, chatBarText: "Menu · เมนู", areas }),
  { "Content-Type": "application/json" },
);
const image = await readFile(new URL("../assets/line/richmenu.png", import.meta.url));
await line("POST", `https://api-data.line.me/v2/bot/richmenu/${richMenuId}/content`, image, { "Content-Type": "image/png" });
await line("POST", `https://api.line.me/v2/bot/user/all/richmenu/${richMenuId}`);
for (const m of old) await line("DELETE", `https://api.line.me/v2/bot/richmenu/${m.richMenuId}`);

console.log(`Rich menu ${richMenuId} is live for everyone.${old.length ? ` Removed ${old.length} old one(s).` : ""}`);

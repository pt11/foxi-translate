import { Hono } from "hono";
import { alertOwner, createLinkCode } from "./alerts";
import { verifyAccess } from "./access";
import { groupList, overview, toCsv } from "./admin";
import type { Env } from "./env";
import { bangkokDay } from "./store";
import page from "./admin-page/page.html";

type AdminEnv = { Bindings: Env; Variables: { email: string } };

/** admin.foxitranslate.com: the usage dashboard. Only signed-in admins (Cloudflare Access) get anything. */
export const admin = new Hono<AdminEnv>();

admin.use("*", async (c, next) => {
  c.header("Cache-Control", "no-store");
  c.header("X-Robots-Tag", "noindex, nofollow");
  c.header("X-Frame-Options", "DENY");
  c.header("Referrer-Policy", "no-referrer");

  const host = new URL(c.req.url).hostname;
  // Local testing only (wrangler dev with DEV_ROUTES=1 in .dev.vars, opened at admin.localhost).
  if (c.env.DEV_ROUTES === "1" && host === "admin.localhost") {
    c.set("email", "dev@localhost");
    return next();
  }
  const team = c.env.ACCESS_TEAM_DOMAIN;
  const aud = c.env.ACCESS_AUD;
  if (!team || !aud) {
    return c.text("The admin dashboard is locked until Cloudflare Access is set up.", 503);
  }
  const token = c.req.header("Cf-Access-Jwt-Assertion");
  const user = await verifyAccess(token, team, aud);
  if (!user) return c.text("Not signed in.", 401);
  c.set("email", user.email);
  await next();
});

admin.get("/", (c) => {
  const email = c.get("email");
  const html = page
    .replaceAll("%%EMAIL%%", escapeHtml(email))
    .replaceAll("%%INITIAL%%", escapeHtml((email[0] ?? "A").toUpperCase()));
  c.header("Content-Security-Policy", "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src https://foxitranslate.com data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  return c.html(html);
});

admin.get("/api/overview", async (c) => {
  const db = c.env.STATS;
  if (!db) return c.json({ error: "No stats database" }, 500);
  const asked = Number(c.req.query("days"));
  const days = [1, 7, 30, 90].includes(asked) ? asked : 30;
  const today = bangkokDay();
  const [o, groups] = await Promise.all([overview(db, today, days), groupList(db, today, 8)]);
  return c.json({ updated: Date.now(), overview: o, groups });
});

admin.get("/api/groups", async (c) => {
  const db = c.env.STATS;
  if (!db) return c.json({ error: "No stats database" }, 500);
  const limit = Math.min(5000, Math.max(1, Number(c.req.query("limit")) || 100));
  return c.json(await groupList(db, bangkokDay(), limit));
});

admin.get("/api/groups.csv", async (c) => {
  const db = c.env.STATS;
  if (!db) return c.text("No stats database", 500);
  const { rows } = await groupList(db, bangkokDay(), 5000);
  c.header("Content-Disposition", `attachment; filename="foxi-groups-${bangkokDay()}.csv"`);
  return c.body(toCsv(rows), 200, { "Content-Type": "text/csv; charset=utf-8" });
});

/** Whether problem alerts are linked to a LINE account. */
admin.get("/api/alerts", async (c) => c.json({ linked: !!(await alertOwner(c.env.FOXI_KV)) }));

/** A one-time code to link the owner's LINE. The custom header blocks cross-site form posts. */
admin.post("/api/alerts/code", async (c) => {
  if (c.req.header("X-Foxi-Admin") !== "1") return c.text("Forbidden", 403);
  return c.json({ code: await createLinkCode(c.env.FOXI_KV) });
});

admin.notFound((c) => c.text("Not found", 404));

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch] as string);
}

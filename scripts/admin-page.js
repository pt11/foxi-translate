// Fills the admin page from /api/overview. Built into src/admin-page/page.html by scripts/build-admin.py.
(() => {
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const fmt = (n) => Number(n ?? 0).toLocaleString("en-US");
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const dayLabel = (d) => `${Number(d.slice(8, 10))} ${MONTHS[Number(d.slice(5, 7)) - 1]}`;
  const short = (n) => (n >= 1000 ? `${Math.round(n / 100) / 10}k`.replace(".0k", "k") : String(n));

  let days = Number(localStorage.getItem("foxi-admin-days")) || 30;
  let allGroups = null; // set once "View all" or a search loads every group
  let data = null;

  function niceStep(max) {
    const raw = Math.max(1, max) / 4;
    const p = 10 ** Math.floor(Math.log10(raw));
    return [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw && Number.isInteger(s)) ?? Math.ceil(raw);
  }

  function setText(id, text) { $(id).textContent = text; }

  function renderKpis(o) {
    setText("k-groups", fmt(o.groups.present));
    setText("k-week", `+${fmt(o.groups.joinedThisWeek)}`);
    setText("k-active", fmt(o.active7));
    setText("k-active-pct", o.groups.present ? `${Math.round((o.active7 / o.groups.present) * 100)}%` : "–");
    setText("k-today", fmt(o.translationsToday));
    const last = o.translationsSameDayLastWeek;
    setText("k-today-delta", last ? `${o.translationsToday >= last ? "+" : ""}${Math.round(((o.translationsToday - last) / last) * 100)}%` : "–");
    setText("k-retention", o.retention === null ? "–" : `${o.retention}%`);
    setText("k-retention-note", o.retention === null ? "Shows once groups have had Foxi for a week" : "Average of the last 4 join weeks");
    setText("k-limit", fmt(o.limitHitToday));
  }

  /** This month's LINE replies against the 25,000 free (from 1 Feb 2027); white, then red, as it fills. */
  function renderQuota(o) {
    const q = o.lineMessages;
    $("quota").dataset.ready = q ? "1" : "";
    if (!q) return;
    const colour = q.level === "over" ? "#FF5A4E" : q.level === "warn" ? "#FFFFFF" : "#FFEA00";
    setText("q-used", fmt(q.used));
    setText("q-allowance", `/ ${fmt(q.allowance)} free`);
    setText("q-badge", q.level === "over" ? "Over the free allowance" : q.level === "warn" ? `${q.pct}% · nearly used` : `${q.pct}% used`);
    $("q-badge").style.background = q.level === "ok" ? "#2E2E2E" : colour;
    $("q-badge").style.color = q.level === "ok" ? "#FFFFFF" : "#0A0A0A";
    $("q-fill").style.width = `${Math.min(100, q.pct)}%`;
    $("q-fill").style.background = colour;
    $("q-bar").setAttribute("aria-valuenow", String(Math.min(100, q.pct)));
    setText("q-note", `On track for ~${fmt(q.projected)} by month end · ${fmt(q.replyCalls)} reply calls · ${fmt(q.pushMessages)} push messages · counted since 18 Dec 2026`);
    showView();
  }

  function renderPerDay(o) {
    const vals = o.perDay.map((d) => d.n);
    const step = niceStep(Math.max(...vals));
    const top = step * 4;
    ["y1", "y2", "y3", "y4"].forEach((id, i) => setText(id, short(step * (i + 1))));
    $("perday").innerHTML = o.perDay
      .map((d, i) => {
        const h = Math.round((d.n / top) * 220);
        const c = i === o.perDay.length - 1 ? "#FFEA00" : "#FFFFFF";
        return `<div title="${esc(dayLabel(d.day))}: ${fmt(d.n)}" style="flex: 1; min-width: 0; height: ${h}px; background: ${c}; border-radius: 4px 4px 0 0"></div>`;
      })
      .join("");
    $("perday").setAttribute("aria-label", `Bar chart: translations per day, ${o.perDay.length} days, today ${fmt(vals.at(-1))}`);
    const inPeriod = o.perDay.slice(-o.days).reduce((s, d) => s + d.n, 0);
    setText("perday-note", o.days === 1 ? `Today · ${fmt(inPeriod)} so far` : `Last ${o.days} days · ${fmt(inPeriod)} total`);
    const n = o.perDay.length;
    const ticks = [0, Math.round((n - 1) / 4), Math.round((n - 1) / 2), Math.round(((n - 1) * 3) / 4)];
    $("xlabels").innerHTML = ticks.map((i) => `<span>${esc(dayLabel(o.perDay[i].day))}</span>`).join("") + "<span>Today</span>";
  }

  function renderJoins(o) {
    const max = Math.max(0, ...o.joinsPerDay.map((d) => d.n));
    $("joins").innerHTML = o.joinsPerDay
      .map((d) => `<div title="${esc(dayLabel(d.day))}: ${d.n}" style="flex: 1; min-width: 0; height: ${max ? Math.max(2, Math.round((d.n / max) * 80)) : 2}px; background: #FFFFFF; border-radius: 3px 3px 0 0"></div>`)
      .join("");
    setText("joins-note", `${o.joinsPerDay.length} days`);
    const best = o.joinsPerDay.reduce((a, d) => (d.n > a.n ? d : a), { n: 0, day: "" });
    setText("busiest", best.n ? `Busiest day: ${best.n} group${best.n === 1 ? "" : "s"} on ${dayLabel(best.day)}` : "No new groups in this period yet");
  }

  function bars(rows, color, suffix) {
    if (!rows.length) return '<div class="empty">Nothing counted yet.</div>';
    const top = Math.max(...rows.map((r) => r.v)) || 1;
    return rows
      .map((r) => `<div style="display: flex; flex-direction: column; gap: 6px">
<div style="display: flex; justify-content: space-between; font-size: 14px"><span>${esc(r.name)}</span><span style="color: #D6D6D6; font-weight: 600">${fmt(r.v)}${suffix}</span></div>
<div style="height: 8px; border-radius: 4px; background: #2E2E2E"><div style="height: 8px; width: ${Math.round((r.v / top) * 100)}%; border-radius: 4px; background: ${color}"></div></div>
</div>`)
      .join("");
  }

  function weekLabel(w) {
    const a = dayLabel(w.start), b = dayLabel(w.end);
    return a.split(" ")[1] === b.split(" ")[1] ? `${a.split(" ")[0]}–${b}` : `${a}–${b}`;
  }

  function renderWeeks(o) {
    const rates = o.weeks.map((w) => (!w.tooEarly && w.joined ? Math.round((w.active / w.joined) * 100) : null));
    const best = Math.max(-1, ...rates.filter((r) => r !== null));
    const cell = "text-align: right; padding: 12px 0";
    $("weeks").innerHTML = o.weeks
      .map((w, i) => {
        const head = `<tr><th scope="row" style="text-align: left; padding: 12px 0; font-weight: 500">${esc(weekLabel(w))}</th><td style="${cell}">${fmt(w.joined)}</td>`;
        if (w.tooEarly) return `${head}<td style="${cell}; color: #9A9A9A">–</td><td style="${cell}; color: #9A9A9A">Too early</td></tr>`;
        const r = rates[i];
        return `${head}<td style="${cell}">${w.joined ? fmt(w.active) : "–"}</td><td style="${cell}; font-weight: 600${r !== null && r === best && best > 0 ? "; color: #FFEA00" : ""}">${r === null ? "–" : `${r}%`}</td></tr>`;
      })
      .join("");
  }

  function ago(ms) {
    if (!ms) return "Never";
    const m = Math.round((Date.now() - ms) / 60000);
    if (m < 1) return "Just now";
    if (m < 60) return `${m} min ago`;
    const h = Math.round(m / 60);
    if (h < 24) return `${h} h ago`;
    const d = Math.round(h / 24);
    return `${d} day${d === 1 ? "" : "s"} ago`;
  }

  const STATUS = {
    Active: "background: #FFEA00; color: #0A0A0A",
    "Hit limit": "background: #FFEA00; color: #0A0A0A",
    Quiet: "border: 1px solid #9A9A9A; color: #FFFFFF",
    "Bot removed": "background: #2E2E2E; color: #D6D6D6",
  };

  function groupRow(g) {
    const gone = g.status === "Bot removed";
    const dim = gone ? "; color: #9A9A9A" : "";
    const td = "padding: 14px 12px";
    const plan = g.plan === "Pro"
      ? '<span style="padding: 2px 8px; border-radius: 6px; background: #FFFFFF; color: #0A0A0A; font-size: 12px; font-weight: 600">Pro</span>'
      : `<span style="padding: 2px 8px; border-radius: 6px; border: 1px solid #2E2E2E; color: ${gone ? "#9A9A9A" : "#D6D6D6"}; font-size: 12px; font-weight: 600">Free</span>`;
    return `<tr><th scope="row" style="text-align: left; padding: 14px 12px 14px 0; font-family: ui-monospace, Menlo, monospace; font-weight: 500${dim}">${esc(g.code)}</th><td style="${td}${dim}">${esc(g.type)}</td><td style="${td}${dim}">${esc(g.languages)}</td><td style="${td}">${plan}</td><td style="${td}; color: ${gone ? "#9A9A9A" : "#D6D6D6"}">${g.joined ? esc(dayLabel(g.joined)) : "Before tracking"}</td><td style="text-align: right; ${td}; ${gone ? "color: #9A9A9A" : "font-weight: 600"}">${fmt(g.translations7d)}</td><td style="${td}; color: ${gone ? "#9A9A9A" : "#D6D6D6"}">${esc(ago(g.lastActive))}</td><td style="padding: 14px 0 14px 12px"><span style="display: inline-flex; align-items: center; gap: 6px; padding: 3px 10px; border-radius: 999px; ${STATUS[g.status]}; font-size: 12px; font-weight: 600">${esc(g.status)}</span></td></tr>`;
  }

  function renderGroups() {
    const q = $("gsearch").value.trim().toUpperCase().replace(/^G-?/, "");
    const source = allGroups ?? data.groups.rows;
    const rows = q ? source.filter((g) => g.code.slice(2).includes(q)) : source;
    $("group-rows").innerHTML = rows.length
      ? rows.map(groupRow).join("")
      : `<tr><td colspan="8" class="empty">${q ? "No group with that code." : "No groups yet. Groups show up here once Foxi joins or translates in them."}</td></tr>`;
    const total = data.groups.total;
    setText("groups-note", q ? `${rows.length} match${rows.length === 1 ? "" : "es"} · searching ${allGroups ? "all" : "recent"} groups` : `Showing ${fmt(rows.length)} of ${fmt(total)} · most recent activity first`);
    $("viewall").hidden = !!allGroups || total <= data.groups.rows.length;
  }

  async function api(path) {
    const res = await fetch(path, { credentials: "same-origin", headers: { accept: "application/json" } });
    if (res.status === 401 || res.status === 403) throw new Error("signed-out");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  async function loadAll() {
    if (allGroups) return;
    allGroups = (await api("/api/groups?limit=2000")).rows;
  }

  async function load() {
    try {
      data = await api(`/api/overview?days=${days}`);
      const o = data.overview;
      renderKpis(o);
      renderQuota(o);
      renderPerDay(o);
      renderJoins(o);
      $("langs").innerHTML = bars(o.languages.map((l) => ({ name: l.name, v: l.pct })), "#FFEA00", "%");
      $("types").innerHTML = bars(o.types.map((t) => ({ name: t.name, v: t.n })), "#FFFFFF", "");
      renderWeeks(o);
      if (allGroups) allGroups = null;
      renderGroups();
      const t = new Date(data.updated).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Bangkok" });
      setText("updated", `Updated ${t} (Bangkok)`);
    } catch (err) {
      setText("updated", err.message === "signed-out" ? "Signed out. Reload the page to sign in." : "Couldn't load the numbers. Retrying soon.");
    }
  }

  for (const b of document.querySelectorAll("#range button")) {
    b.setAttribute("aria-pressed", String(Number(b.dataset.days) === days));
    b.addEventListener("click", () => {
      days = Number(b.dataset.days);
      localStorage.setItem("foxi-admin-days", String(days));
      for (const o of document.querySelectorAll("#range button")) o.setAttribute("aria-pressed", String(o === b));
      load();
    });
  }
  $("viewall").addEventListener("click", async () => { await loadAll(); renderGroups(); });
  let searchTimer;
  $("gsearch").addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(async () => { if ($("gsearch").value.trim()) await loadAll().catch(() => {}); renderGroups(); }, 200);
  });

  async function loadAlerts() {
    try {
      const { linked } = await api("/api/alerts");
      const state = $("alerts-state");
      state.textContent = linked ? "On" : "Off";
      state.style.background = linked ? "#FFEA00" : "#2E2E2E";
      state.style.color = linked ? "#0A0A0A" : "#D6D6D6";
      $("alerts-connect").textContent = linked ? "Link a different LINE" : "Connect LINE alerts";
    } catch {
      setText("alerts-state", "Unknown");
    }
  }
  $("alerts-connect").addEventListener("click", async () => {
    const res = await fetch("/api/alerts/code", { method: "POST", credentials: "same-origin", headers: { "X-Foxi-Admin": "1" } });
    if (!res.ok) return setText("alerts-state", "Couldn't get a code");
    const { code } = await res.json();
    setText("alerts-cmd", `/alerts ${code}`);
    $("alerts-code").hidden = false;
  });

  // The sidebar shows one view at a time instead of jumping down the page.
  const r4 = document.querySelector("section.r4");
  const charts = r4.nextElementSibling;
  const info = $("alerts").nextElementSibling;
  const [langs, groups, alerts, retention] = [$("languages"), $("groups"), $("alerts"), $("retention")];
  const quota = $("quota");
  const blocks = [quota, r4, charts, langs, groups, alerts, info];
  const VIEWS = {
    overview: [quota, r4, charts, info],
    groups: [groups],
    languages: [langs],
    retention: [langs],
    alerts: [alerts, info],
  };
  const links = [...document.querySelectorAll('#sidebar nav a[href^="#"]')];
  function showView() {
    const name = VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : "overview";
    blocks.forEach((b) => { b.hidden = !VIEWS[name].includes(b) || (b === quota && !quota.dataset.ready); });
    // Languages shows languages and business types; Retention shows only its table.
    [...langs.children].forEach((c) => { c.hidden = name === "retention" ? c !== retention : c === retention; });
    langs.style.gridTemplateColumns = name === "retention" ? "minmax(0, 1fr)" : "repeat(2, minmax(0, 1fr))";
    links.forEach((a) => {
      const on = a.getAttribute("href") === `#${name}`;
      if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
      a.style.background = on ? "#FFEA00" : "transparent";
      a.style.color = on ? "#0A0A0A" : "#D6D6D6";
      a.style.fontWeight = on ? "600" : "500";
    });
  }
  links.forEach((a) => a.addEventListener("click", (e) => {
    e.preventDefault();
    history.pushState(null, "", a.getAttribute("href"));
    showView();
    window.scrollTo(0, 0);
  }));
  window.addEventListener("popstate", showView);
  showView();

  load();
  loadAlerts();
  setInterval(load, 5 * 60 * 1000);
})();

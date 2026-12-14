// Group settings (LIFF). Opened from a Foxi card in a group: https://liff.line.me/<LIFF ID>?g=<signed group code>.
// Opened from the rich menu (no g): "Which group?" lists the person's groups first.
// Apply asks the Worker to save the change; Foxi then posts the Settings saved card in the group, naming who changed it.
// The Worker checks who is asking and which group (src/liffApi.ts); this page never decides that.
import { canApply, commandFor, commandsLanguage, LANGUAGE_NAMES, linkCode, pickUiLanguage, signedOutAction, TONES, toggleLanguage, toneFor, TYPE_TONES } from "./logic.js";
import { TEXT } from "./text.js";

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
// Read again after liff.init(), which may move the page from ?liff.state=... to ?g=...
let code = linkCode(location.search) || "";
const fill = (s, vars) => s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));

// Local preview only: ?mock=ok|notMember|removed|badLink|error|outside|nogroup|nosend fakes LINE and the API.
const mock = ["localhost", "127.0.0.1"].includes(location.hostname) ? params.get("mock") : null;

let ui = "en";
let t = TEXT.en;
let config = { liffId: "", addUrl: null };
let view = null; // what is on screen, so a language switch can redraw it
let before = null; // the group's settings as loaded
let after = null; // as the person has changed them
let maxLanguages = 2;
let plan = "free";
let showAll = false;
let fromMenu = false; // opened from the rich menu: Apply goes through the Worker
let groupName = "";

/* ---------- language ---------- */

function setUi(lang) {
  ui = TEXT[lang] ? lang : "en";
  t = TEXT[ui];
  document.documentElement.lang = ui === "zh-tw" ? "zh-Hant" : ui === "zh" ? "zh-Hans" : ui;
  document.body.className = ui;
  document.title = `${t.title} · Foxi Translate`;
  $("ui-lang").value = ui;
  $("ui-lang").setAttribute("aria-label", t.uiLanguage);
}

$("ui-lang").addEventListener("change", (e) => {
  try { localStorage.setItem("foxi-ui", e.target.value); } catch {}
  setUi(e.target.value);
  if (view) view();
});

/* ---------- message screens (C, D, E and the rest) ---------- */

function button(label, onClick, cls = "primary") {
  const b = document.createElement("button");
  b.type = "button";
  b.className = cls;
  b.textContent = label;
  b.addEventListener("click", onClick);
  return b;
}

function link(label, href, cls = "primary") {
  const a = document.createElement("a");
  a.className = cls;
  a.href = href;
  a.textContent = label;
  return a;
}

function closeButton() {
  return liffReady() && window.liff.isInClient() ? button(t.close, () => window.liff.closeWindow(), "secondary") : null;
}

function message(title, body, actions = [], extra = {}) {
  view = () => message(title, body, actions, extra);
  $("screen-settings").hidden = true;
  $("screen-commands").hidden = true;
  $("screen-message").hidden = false;
  $("msg-title").textContent = typeof title === "function" ? title() : title;
  $("msg-body").textContent = typeof body === "function" ? body() : body;
  $("msg-qr").hidden = !extra.qr;
  if (extra.qr) $("msg-qr-img").src = extra.qr;
  $("msg-list").hidden = !extra.list;
  $("msg-list").replaceChildren(...(extra.list ? extra.list() : []));
  $("msg-copy").hidden = !extra.copy;
  if (extra.copy) $("msg-copy").textContent = extra.copy;
  $("msg-actions").replaceChildren(...actions.map((a) => a()).filter(Boolean));
}

const show = {
  loading: () => message(() => t.loading, ""),
  outside: () =>
    message(() => t.outsideTitle, () => `${t.outsideBody} ${t.outsideComputer}`, [() => link(t.openInLine, settingsLink())], {
      qr: code ? `/liff/api/qr?g=${encodeURIComponent(code)}` : null,
    }),
  noGroups: () => message(() => t.noGroupsTitle, () => t.noGroupsBody, [closeButton]),
  pick: (groups) => message(() => t.pickTitle, () => t.pickBody, [closeButton], { list: () => groups.map(groupRow) }),
  done: () =>
    message(() => t.doneTitle, () => fill(t.doneBody, { group: groupName }), [
      () => button(t.otherGroup, () => loadGroups(), "secondary"),
      closeButton,
    ]),
  badLink: () => message(() => t.badLinkTitle, () => t.badLinkBody, [closeButton]),
  notMember: () => message(() => t.notMemberTitle, () => t.notMemberBody, [closeButton]),
  removed: () => message(() => t.removedTitle, () => t.removedBody, [() => (config.addUrl ? link(t.addFoxi, config.addUrl) : null), closeButton]),
  error: () => message(() => t.errorTitle, () => t.errorBody, [() => button(t.retry, () => (code ? load() : loadGroups())), closeButton]),
  copy: (text) =>
    message(() => t.copyTitle, () => t.copyBody, [
      () =>
        button(t.copy, async (e) => {
          try {
            await navigator.clipboard.writeText(text);
            e.target.textContent = t.copied;
          } catch {
            getSelection()?.selectAllChildren($("msg-copy"));
          }
        }),
      closeButton,
    ], { copy: text }),
};

function settingsLink() {
  return `https://liff.line.me/${config.liffId}${code ? `?g=${encodeURIComponent(code)}` : ""}`;
}

/* ---------- the Commands page (?view=commands), from the help card's How it works ---------- */

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

/** One command in yellow, with what it does under it. */
function cmdRow(command, what) {
  const row = el("div", "cmd");
  row.append(el("code", "", command), el("span", "", what));
  return row;
}

function cmdSection(title, rows, extra) {
  const s = el("section", "cmd-section");
  s.append(el("h2", "", title), ...rows);
  if (extra) s.append(extra);
  return s;
}

/** Every command, explained in the page's language. Commands stay in English: that is what people type. */
function renderCommands() {
  view = renderCommands;
  document.title = `${t.cmdTitle} · Foxi Translate`;
  $("screen-message").hidden = true;
  $("screen-settings").hidden = true;
  $("screen-commands").hidden = false;

  const codes = el("div", "codes");
  codes.setAttribute("aria-label", t.cmdCodes);
  for (const [c, name] of Object.entries(LANGUAGE_NAMES)) {
    const item = el("div");
    item.lang = c === "zh-tw" ? "zh-Hant" : c;
    item.append(el("b", "", c), name);
    codes.append(item);
  }
  const types = el("div", "codes types");
  for (const k of Object.keys(TYPE_TONES)) {
    const item = el("div");
    item.append(el("b", "", k), t.types[k]);
    types.append(item);
  }

  const site = ["th", "my"].includes(ui) ? `https://foxitranslate.com/${ui}/how-it-works` : "https://foxitranslate.com/how-it-works";
  const actions = el("div", "actions");
  actions.append(...[link(t.cmdWebsite, site, "secondary"), closeButton()].filter(Boolean));

  $("screen-commands").replaceChildren(
    el("h1", "", t.cmdTitle),
    el("p", "intro", t.cmdIntro),
    cmdSection(t.languages, [cmdRow("/lang", t.cmdShow), cmdRow("/lang th my", t.cmdLangSet)], codes),
    cmdSection(t.tone, [cmdRow("/tone", t.cmdShow), ...TONES.map((tone) => cmdRow(`/tone ${tone}`, `${t.tones[tone]}: ${t.toneHints[tone]}`))]),
    cmdSection(t.type, [cmdRow("/type", t.cmdShow), cmdRow("/type factory", t.cmdTypeSet), cmdRow("/type none", t.cmdTypeNone)], types),
    cmdSection(t.cmdPause, [cmdRow("/off", t.cmdOff), cmdRow("/on", t.cmdOn)]),
    cmdSection(t.cmdOther, [cmdRow("/feedback …", t.cmdFeedback), cmdRow("/help", t.cmdHelp)]),
    el("p", "hint", fill(t.cmdTip, { settings: t.title })),
    actions,
  );
}

/* ---------- screen 1: the settings ---------- */

function groupRow(g) {
  const row = document.createElement("button");
  row.type = "button";
  row.className = "grouprow";
  const avatar = document.createElement("div");
  avatar.className = "avatar";
  avatar.setAttribute("aria-hidden", "true");
  avatar.textContent = initials(g.name);
  const text = document.createElement("div");
  text.className = "group-text";
  const name = document.createElement("div");
  name.className = "group-name";
  name.textContent = g.name;
  const members = document.createElement("div");
  members.className = "hint";
  members.textContent = g.members === null ? "" : fill(t.members, { n: g.members });
  text.append(name, members);
  row.append(avatar, text);
  row.addEventListener("click", () => {
    code = g.code;
    load();
  });
  return row;
}

function initials(name) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? [words[0], words[1]].map((w) => [...w][0]) : [...(words[0] || "?")].slice(0, 2);
  return letters.join("").toUpperCase();
}

function renderSettings(group) {
  view = () => renderSettings(group);
  $("screen-message").hidden = true;
  $("screen-commands").hidden = true;
  $("screen-settings").hidden = false;

  $("group-initials").textContent = initials(group.name);
  $("group-name").textContent = group.name;
  $("group-members").textContent = group.members === null ? "" : fill(t.members, { n: group.members });
  $("group-plan").textContent = plan === "pro" ? t.pro : t.free;
  $("group-plan").className = `badge${plan === "pro" ? " pro" : ""}`;

  $("t-languages").textContent = t.languages;
  $("t-tone").textContent = t.tone;
  $("t-type").textContent = t.type;
  $("t-willpost").textContent = t.willPost;

  renderLanguages();
  renderTones();
  renderTypes();
  renderFooter();
}

function renderLanguages() {
  const planName = plan === "pro" ? t.pro : t.free;
  const count = fill(t.countHint, { n: after.langs.length, max: maxLanguages, plan: planName });
  $("lang-count").replaceChildren(count);
  if (plan !== "pro") {
    const a = document.createElement("a");
    a.href = "https://foxitranslate.com/pricing";
    a.textContent = t.proHint;
    $("lang-count").append(" · ", a);
  }

  // The group's saved languages first, then the rest in LANGUAGE_NAMES order. The order doesn't change while
  // someone taps, so a chip never moves under their finger. 8 at first (plus any picked), all after "+ more".
  const codes = [...before.langs, ...Object.keys(LANGUAGE_NAMES).filter((c) => !before.langs.includes(c))];
  const visible = showAll ? codes : codes.filter((c, i) => i < Math.max(8, before.langs.length) || after.langs.includes(c));
  const chips = visible.map((c) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "chip";
    b.setAttribute("aria-pressed", String(after.langs.includes(c)));
    b.lang = c === "zh-tw" ? "zh-Hant" : c;
    const tagEl = document.createElement("small");
    tagEl.textContent = c.toUpperCase();
    b.append(LANGUAGE_NAMES[c], tagEl);
    b.addEventListener("click", () => {
      after.langs = toggleLanguage(after.langs, c, before.langs);
      renderLanguages();
      renderFooter();
    });
    return b;
  });
  if (codes.length > visible.length || showAll) {
    const more = document.createElement("button");
    more.type = "button";
    more.className = "chip more";
    more.textContent = showAll ? t.fewer : fill(t.more, { n: codes.length - visible.length });
    more.addEventListener("click", () => {
      showAll = !showAll;
      renderLanguages();
    });
    chips.push(more);
  }
  $("lang-chips").replaceChildren(...chips);
  $("lang-chips").setAttribute("aria-label", t.languages);

  $("lang-warn").textContent =
    after.langs.length === 0 ? t.pickOne : after.langs.length > maxLanguages ? fill(t.tooMany, { plan: planName, max: maxLanguages }) : "";
}

function renderTones() {
  $("tones").setAttribute("aria-label", t.tone);
  $("tones").replaceChildren(
    ...TONES.map((tone) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = t.tones[tone];
      b.setAttribute("aria-pressed", String(after.tone === tone));
      b.addEventListener("click", () => {
        after.tone = tone;
        renderTones();
        renderFooter();
      });
      return b;
    }),
  );
  $("tone-hint").textContent = t.toneHints[after.tone];
}

function renderTypes() {
  const select = $("type-select");
  const option = (value, label) => Object.assign(document.createElement("option"), { value, textContent: label });
  select.replaceChildren(option("", t.typeNone), ...Object.keys(TYPE_TONES).map((k) => option(k, t.types[k])));
  select.value = after.type || "";
}

$("type-select").addEventListener("change", (e) => {
  after.type = e.target.value || null;
  after.tone = toneFor({ tone: null, type: after.type }); // a new type brings its own tone, as /type does
  renderTones();
  renderFooter();
});

function renderFooter() {
  const cmd = commandFor(before, after);
  $("command").textContent = cmd || "—";
  $("t-willpost").textContent = cmd ? t.willPostMenu : t.noChanges;
  const apply = $("apply");
  apply.textContent = t.applyMenu;
  apply.disabled = !canApply(before, after, maxLanguages);
}

$("apply").addEventListener("click", async () => {
  if (!canApply(before, after, maxLanguages)) return;
  const text = commandFor(before, after);
  const apply = $("apply");
  apply.disabled = true;
  apply.textContent = t.sending;
  return applyThroughFoxi(text);
});

/** The Worker checks the person again, saves the change and posts Foxi's card in the group. */
async function applyThroughFoxi(text) {
  let res;
  try {
    const r = mock
      ? mockApply()
      : await fetch("/liff/api/apply", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${window.liff.getAccessToken() || ""}` },
          body: JSON.stringify({ g: code, command: text }),
        });
    res = await r.json();
  } catch {
    return show.copy(text);
  }
  if (res.state === "applied") return fromMenu ? show.done() : window.liff.closeWindow();
  if (res.state === "tooMany") {
    maxLanguages = res.max;
    return renderSettings({ name: groupName, members: null });
  }
  if (res.state === "badCommand" || res.state === "error") return show.copy(text);
  return (show[res.state] || show.error)();
}

/** "Which group?": the groups Foxi has seen this person write in, checked with LINE by the Worker. */
async function loadGroups() {
  fromMenu = true;
  show.loading();
  let res;
  try {
    const r = mock ? mockGroups() : await fetch("/liff/api/groups", { headers: { Authorization: `Bearer ${window.liff.getAccessToken() || ""}` } });
    res = await r.json();
  } catch {
    return show.error();
  }
  if (res.state !== "ok") return show.error();
  if (res.groups.length === 0) return show.noGroups();
  return show.pick(res.groups);
}

/* ---------- start ---------- */

function liffReady() {
  return Boolean(window.liff && config.liffId);
}

async function load() {
  show.loading();
  const token = window.liff.getAccessToken();
  let res;
  try {
    const r = mock ? mockApi() : await fetch(`/liff/api/group?g=${encodeURIComponent(code)}`, { headers: { Authorization: `Bearer ${token || ""}` } });
    res = await r.json();
  } catch {
    return show.error();
  }
  if (res.state === "signedOut") {
    // Inside LINE, LIFF signs in by itself (liff.login() can't be used there); outside, try once.
    if (signedOutAction(window.liff.isInClient(), Boolean(sessionStorage.getItem("foxi-login"))) === "login") {
      sessionStorage.setItem("foxi-login", "1");
      return window.liff.login({ redirectUri: location.href });
    }
    return show.error();
  }
  sessionStorage.removeItem("foxi-login");
  if (res.state !== "ok") return (show[res.state] || show.error)();

  const s = res.settings;
  plan = s.plan;
  maxLanguages = s.maxLanguages;
  before = { langs: s.langs, type: s.type, tone: toneFor(s) };
  after = { ...before, langs: [...before.langs] };
  groupName = res.group.name;
  renderSettings(res.group);
}

async function start() {
  let saved = null;
  try { saved = localStorage.getItem("foxi-ui"); } catch {}
  setUi(saved || pickUiLanguage(navigator.language));
  show.loading();

  try {
    config = mock ? { liffId: "0000000000-mock", addUrl: "https://line.me/R/ti/p/%40foxi" } : await (await fetch("/liff/api/config")).json();
    if (mock) installMockLiff();
    await window.liff.init({ liffId: config.liffId });
  } catch {
    return show.error();
  }
  if (!saved) setUi(pickUiLanguage(window.liff.getLanguage?.() || navigator.language));
  const found = linkCode(location.search);
  if (found === null) return; // LIFF is moving the page to its real address; it loads again there
  // The Commands page needs no group and no sign-in, so it works in any browser too.
  const commandsLang = commandsLanguage(location.search);
  if (commandsLang !== null) {
    if (commandsLang && !saved) setUi(commandsLang);
    return renderCommands();
  }
  code = found;

  if (!window.liff.isInClient()) return show.outside();
  if (!window.liff.isLoggedIn()) return window.liff.login({ redirectUri: location.href });
  // No group in the link: opened from Foxi's menu, so ask which group.
  if (!code) return loadGroups();
  await load();
}

/* ---------- local preview (localhost only) ---------- */

function installMockLiff() {
  window.liff = {
    init: async () => {},
    isInClient: () => mock !== "outside",
    isLoggedIn: () => true,
    login: () => {},
    getLanguage: () => navigator.language,
    getAccessToken: () => "mock-token",
    getContext: () => ({ type: mock === "nosend" ? "utou" : "group" }),
    sendMessages: async (m) => console.log("sendMessages", JSON.stringify(m)),
    closeWindow: () => message("closeWindow()", "Sent. In LINE the page closes here."),
  };
}

function mockGroups() {
  const groups = mock === "nogroups" ? [] : [
    { code: "mock.1", name: "Bang Na Warehouse Team", members: 24 },
    { code: "mock.2", name: "Family 🏠", members: 6 },
  ];
  return { json: async () => ({ state: "ok", groups }) };
}

function mockApply() {
  console.log("apply", code);
  return { json: async () => ({ state: "applied" }) };
}

function mockApi() {
  const body =
    mock === "ok" || mock === "nosend" || mock === "groups"
      ? { state: "ok", group: { name: "Bang Na Warehouse Team", members: 24 }, settings: { langs: ["th", "my"], tone: null, type: "logistics", plan: "free", maxLanguages: 2 } }
      : mock === "error"
        ? null
        : { state: mock };
  return { json: async () => { if (!body) throw new Error("mock error"); return body; } };
}

start();

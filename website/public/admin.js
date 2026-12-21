// Hourmark admin page. Every action goes to the server, which checks the person's role each time;
// this page only shows what the server allows.
import { subscribeMember, getMemberState } from "/js/wix/member-store.js";
import { avatarHTML } from "/session.js";
import { api, myInfo } from "/admin-api.js";
import { loggedInHint } from "/js/wix/auth.js";
import { BADGES, BADGE_NAMES, badgeHTML, badgeSVG, badgeList, badgeNames } from "/badge.js";

const $ = (s, r = document) => r.querySelector(s);
const esc = (v) => String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const SECTIONS = ["overview", "traffic", "errors", "members", "announcement", "previews", "admins", "seasons"];
const OWNER_ONLY = ["admins", "seasons"];
const CATS = [["gaming", "Gaming"], ["study", "Studies"], ["focus", "Focus"], ["series", "Series"], ["youtube", "YouTube"]];
const catName = (id) => (CATS.find((c) => c[0] === id) || [id, id])[1];
const fmtHM = (m) => { m = Math.max(0, Math.round(m || 0)); const h = Math.floor(m / 60), mm = m % 60; return h ? `${h}h ${String(mm).padStart(2, "0")}m` : `${mm}m`; };
const fmtDate = (t) => (t ? new Date(t).toLocaleDateString([], { year: "numeric", month: "short", day: "numeric" }) : "–");
const fmtWhen = (t) => (t ? new Date(t).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "–");
const gate = $("#adm-gate"), shell = $("#adm-shell"), panel = $("#adm-panel");
let role = null, myBadge = null, section = null, started = false, openMember = null, lastCode = null, gen = 0;

// ---------- opening fast ----------
// The header remembers who was signed in here last (name, badge, role). If that was an owner or admin, the
// panel opens straight away and the first section's numbers are asked for at the same moment as the role
// check, instead of one after the other. The server still checks the role on every request, so this only
// changes what shows first; someone who isn't an admin any more sees the "for admins" card a moment later.
const lastAcct = (() => { try { return JSON.parse(localStorage.getItem("hm-acct") || "null"); } catch (e) { return null; } })();
const staffHere = !!(lastAcct && (lastAcct.r === "owner" || lastAcct.r === "admin"));
// Overview and Traffic are only totals (no one's details), so the last copy is kept in this browser and
// shown at once next time while the fresh numbers load.
const NUMBERS = { overview: "/api/admin/overview", traffic: "/api/admin/traffic" };
const cacheGet = (sec) => { try { const c = JSON.parse(localStorage.getItem("hm-adm:" + sec) || "null"); return c && Date.now() - c.t < 14 * 864e5 ? c : null; } catch (e) { return null; } };
const cacheSet = (sec, d) => { try { localStorage.setItem("hm-adm:" + sec, JSON.stringify({ t: Date.now(), d })); } catch (e) {} };
const cacheClear = () => { try { Object.keys(localStorage).filter((k) => k.startsWith("hm-adm:")).forEach((k) => localStorage.removeItem(k)); } catch (e) {} };
const early = {};
// Every section: what was loaded last shows at once, then the server's fresh copy is swapped in quietly.
// Sections with no one's personal details are also kept in this browser for next time; the member list
// (names and emails) only stays in memory for this visit.
const LOADERS = {
  overview: () => api("GET", NUMBERS.overview),
  traffic: () => api("GET", NUMBERS.traffic),
  errors: () => api("GET", "/api/admin/errors"),
  members: () => api("GET", "/api/admin/members"),
  announcement: () => api("GET", "/api/admin/announcement"),
  previews: () => api("GET", "/api/admin/previews"),
  admins: () => Promise.all([api("GET", "/api/admin/admins"), api("GET", "/api/admin/codes")]).then(([a, c]) => ({ a, c })),
  seasons: () => Promise.all([seasonsReady(), api("GET", "/api/site-theme")]).then(([, r]) => r),
};
const KEEP = new Set(["overview", "traffic", "errors", "announcement", "previews", "admins", "seasons"]);
const mem = {}, inflight = {};
function load(sec) { // one request per section at a time: a click and the background load share it
  if (!inflight[sec]) {
    const p = early[sec] || LOADERS[sec](); delete early[sec];
    inflight[sec] = p.then((d) => { mem[sec] = { t: Date.now(), d }; if (KEEP.has(sec)) cacheSet(sec, d); return d; })
      .finally(() => { delete inflight[sec]; });
  }
  return inflight[sec];
}
const known = (sec) => mem[sec] || (KEEP.has(sec) ? cacheGet(sec) : null);
// After the panel opens, every section loads in the background, two at a time, so the first click on any
// tab already has its data. The one on screen asked first.
let preloaded = false;
function preloadAll() {
  if (preloaded) return; preloaded = true;
  const queue = ["members", "errors", "announcement", "previews", ...(role === "owner" ? ["admins", "seasons"] : []), "overview", "traffic"].filter((x) => x !== section);
  const next = () => { const sec = queue.shift(); if (!sec) return; (mem[sec] ? Promise.resolve() : load(sec)).catch(() => {}).then(next); };
  setTimeout(() => { next(); next(); }, 250);
}
let skipKept = null; // set by again(): after a change, show the fresh copy, never the old one first
function again(sec) { delete mem[sec]; skipKept = sec; return ({ announcement, previews, admins, seasons, errors })[sec](); }
const signedInHere = (() => { try { return !!loggedInHint(); } catch (e) { return false; } })();
// The role check starts now, while the sign-in is still being read (it uses the saved sign-in directly).
if (signedInHere) myInfo();
if (staffHere || signedInHere) {
  const h = location.hash.replace("#", ""), sec = SECTIONS.includes(h) ? h : "overview";
  if (NUMBERS[sec]) { early[sec] = api("GET", NUMBERS[sec]); early[sec].catch(() => {}); }
}

// ---------- who's here ----------
function gateCard(title, text, actions = "") {
  shell.hidden = true; gate.hidden = false;
  gate.innerHTML = `<div class="acct-card" style="max-width:560px"><h1 style="font-size:2rem">${title}</h1><p class="lede" style="margin-top:10px;font-size:1rem">${text}</p>${actions ? `<div class="acct-actions">${actions}</div>` : ""}</div>`;
}
function openShell(name, badge, r) {
  gate.hidden = true; shell.hidden = false;
  document.title = "Admin · Hourmark";
  const html = `${avatarHTML(name, "", "avatar set-who-av")}<div><strong>${esc(name)}${badgeHTML(badge, r, { focusable: true })}</strong><span>${r === "owner" ? "Owner" : "Admin"}</span></div>`;
  const who = $("#adm-who"); if (who._html !== html) { who._html = html; who.innerHTML = html; }
  document.querySelectorAll("[data-owner-only]").forEach((el) => { el.hidden = r !== "owner"; });
}
async function start(s) {
  if (s.loading || started) return;
  if (!s.loggedIn) { cacheClear(); gateCard("Sign in first", "This page is for Hourmark admins.", `<a class="btn btn-primary" href="/login.html?returnTo=/admin.html">Sign in</a>`); return; }
  started = true;
  const info = await myInfo(); // the same answer the header asked for, not a second request
  const was = role;
  role = info.role; myBadge = info.badge;
  if (role !== "owner" && role !== "admin") {
    if (info.failed && was) { role = was; return; } // couldn't reach the server: keep what's showing; each section reports its own error
    cacheClear();
    gateCard("This page is for Hourmark admins", "If the owner gave you an admin code, enter it in Settings under Account &amp; security.", `<a class="btn btn-primary" href="/account.html#account">Go to Settings</a><a class="btn btn-ghost" href="/tracker.html">Open your tracker</a>`);
    return;
  }
  try { localStorage.setItem("hm-nocount", "1"); } catch (e) {} // the owner's and admins' own visits aren't counted in Traffic
  const name = (s.member && (s.member.nickname || s.member.displayName)) || "Admin";
  openShell(name, myBadge, role);
  // Shown from memory already, as the same role: nothing to redo. Otherwise (first visit here, or the role changed) draw now.
  if (was !== role) { preloaded = false; draw(fromHash(), true); }
  preloadAll();
}
function fromHashFor(r) { const h = location.hash.replace("#", ""); return SECTIONS.includes(h) && (!OWNER_ONLY.includes(h) || r === "owner") ? h : "overview"; }
const fromHash = () => fromHashFor(role);
window.addEventListener("hashchange", () => { if (role) { openMember = null; draw(fromHash(), true); panel.focus({ preventScroll: true }); } });

// ---------- sections ----------
function draw(sec, force) {
  if (sec === section && !force) return;
  section = sec; gen++;
  document.querySelectorAll(".set-nav [data-sec]").forEach((a) => { if (a.dataset.sec === sec) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
  panel.innerHTML = `<div class="adm-loading"><span class="skel" style="width:60%;height:32px"></span><span class="skel" style="width:100%;height:120px;margin-top:18px"></span></div>`;
  if (window.hourmarkSeasons && sec !== "seasons") window.hourmarkSeasons.preview(null);
  ({ overview, traffic, errors, members, announcement, previews, admins, seasons })[sec]();
}
const show = (html) => { panel.innerHTML = html; panel.classList.remove("in"); void panel.offsetWidth; panel.classList.add("in"); };
// Fresh numbers replacing the copy from last time: swapped in place, no second entrance animation.
const refresh = (html) => { panel.innerHTML = html; };
const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
const staleNote = (t) => `<p class="help adm-stale" data-stale>Numbers from ${ago(t)} · updating…</p>`;
// Shows a numbers section: last copy at once (if there is one), then the server's fresh one.
async function showSection(sec, title, render) {
  const g = gen, c = skipKept === sec ? null : known(sec);
  if (skipKept === sec) skipKept = null;
  const thisVisit = c && c === mem[sec];
  let shown = false;
  if (c) { try { show(render(c.d, thisVisit ? "" : staleNote(c.t))); shown = true; } catch (e) { /* a copy from an older release: wait for the fresh one */ } }
  if (thisVisit && Date.now() - c.t < 15000) return; // loaded moments ago (in the background): nothing newer to fetch
  try {
    const d = await load(sec);
    if (g !== gen) return; // they moved to another section meanwhile
    (shown ? refresh : show)(render(d, ""));
  } catch (e) {
    if (g !== gen) return;
    if (shown) { const n = panel.querySelector("[data-stale]"); if (n) n.textContent = `Numbers from ${ago(c.t)}. ${e.message}`; }
    else show(head(title, "") + errorCard(e));
  }
}
const errorCard = (e) => `<div class="set-card"><p class="err" style="margin:0">${esc(e.message)}</p><button class="btn btn-ghost btn-sm" type="button" data-reload style="margin-top:12px">Try again</button></div>`;
const head = (t, p) => `<header class="set-head"><h1>${t}</h1><p>${p}</p></header>`;
const say = (id, text, ok = true) => { const el = $("#" + id); if (!el) return; el.textContent = text; el.classList.toggle("ok", ok); el.classList.toggle("bad", !ok); };
function busy(btn, on, label) { if (!btn) return; if (on) { btn.dataset.label = btn.innerHTML; btn.disabled = true; btn.textContent = label; } else { btn.disabled = false; if (btn.dataset.label) btn.innerHTML = btn.dataset.label; } }

function overview() { return showSection("overview", "Overview", renderOverview); }
function renderOverview(o, note) {
    const maxW = Math.max(1, ...o.members.weeks.map((w) => w.signups));
    const cats = CATS.map(([id, n]) => ({ id, n, m: o.minutes.byCategory30[id] || 0 }));
    const totalCat = Math.max(1, cats.reduce((a, c) => a + c.m, 0));
    return head("Overview", "How Hourmark is doing. Totals cover everyone; open a member to see their own time.") + note + `
      <div class="adm-stats">
        <div class="adm-stat"><span>Members</span><strong>${o.members.total}</strong><small>${o.members.blocked ? `${o.members.blocked} blocked` : "none blocked"}</small></div>
        <div class="adm-stat"><span>Active this week</span><strong>${o.active.last7}</strong><small>${o.active.last30} in the last 30 days</small></div>
        <div class="adm-stat"><span>Tracked this week</span><strong>${fmtHM(o.minutes.last7)}</strong><small>${fmtHM(o.minutes.last30)} in 30 days</small></div>
        <div class="adm-stat"><span>From the Windows app</span><strong>${o.minutes.desktopShare30}%</strong><small>of tracked time, 30 days</small></div>
      </div>
      <div class="set-card"><h2>New members per week</h2><div class="adm-bars" role="img" aria-label="New members per week for the last 8 weeks">${o.members.weeks.map((w) => `<div title="${esc(fmtDate(w.from))}: ${w.signups}"><i style="height:${Math.max(3, w.signups / maxW * 100).toFixed(0)}%"></i><b>${w.signups}</b><span>${esc(new Date(w.from).toLocaleDateString([], { month: "numeric", day: "numeric" }))}</span></div>`).join("")}</div></div>
      <div class="set-card"><h2>Where the time went (30 days)</h2><div class="adm-mix" aria-hidden="true">${cats.filter((c) => c.m > 0).map((c) => `<span style="width:${(c.m / totalCat * 100).toFixed(2)}%;background:var(--c-${c.id})"></span>`).join("")}</div>
        <ul class="adm-legend">${cats.map((c) => `<li><i style="background:var(--c-${c.id})"></i>${c.n}<span>${fmtHM(c.m)}</span></li>`).join("")}</ul>
        <p class="help" style="margin-top:12px">${o.sessions30} sessions in the last 30 days · ${o.admins} ${o.admins === 1 ? "person runs" : "people run"} Hourmark (owner and admins).</p></div>`;
}

function traffic() { return showSection("traffic", "Traffic", renderTraffic); }
function renderTraffic(t, note) {
  const hasV = t.visitorsFrom != null;
  const maxD = Math.max(1, ...t.days.map((d) => d.views));
  const maxP = Math.max(1, ...t.topPages.map((x) => x.views));
  const maxR = Math.max(1, ...t.topRefs.map((x) => x.views));
  const rank = (items, max, empty) => items.length
    ? `<ul class="adm-rank">${items.map((x) => `<li><span class="adm-rank-n" title="${esc(x.name)}">${esc(x.name)}</span><span class="adm-rank-bar" aria-hidden="true"><i style="width:${Math.max(4, x.views / max * 100).toFixed(0)}%"></i></span><b>${x.views}</b></li>`).join("")}</ul>`
    : `<p class="help" style="margin:0">${empty}</p>`;
  const dayLabel = (d) => esc(new Date(d.day + "T12:00:00").toLocaleDateString([], { month: "numeric", day: "numeric" }));
  const bar = (d) => {
    const vis = d.visitors == null ? "" : `<i class="adm-bar-v" style="height:${Math.max(d.visitors ? 3 : 0, d.visitors / maxD * 100).toFixed(0)}%"></i>`;
    const tip = `${fmtDate(d.day + "T12:00:00")}: ${d.visitors == null ? "" : `${d.visitors} ${d.visitors === 1 ? "visitor" : "visitors"}, `}${d.views} ${d.views === 1 ? "view" : "views"}`;
    return `<div title="${esc(tip)}"><div class="adm-stack"><i class="adm-pv${d.visitors == null ? " solid" : ""}" style="height:${Math.max(3, d.views / maxD * 100).toFixed(0)}%"></i>${vis}</div><b>${d.visitors == null ? d.views : d.visitors}</b><span>${dayLabel(d)}</span></div>`;
  };
  const mine = (() => { try { return localStorage.getItem("hm-nocount") === "1"; } catch (e) { return false; } })();
  const since = hasV ? new Date(t.visitorsFrom + "T12:00:00").toLocaleDateString([], { month: "long", day: "numeric" }) : "";
  const pct = (a, b) => (b ? Math.round(a / b * 100) : 0);
  return head("Traffic", "Who visits your public pages, counted privately: no cookies, no IDs, nothing that identifies a person. Your own visits, other admins' visits, robots and the Hourmark app's sign-in window aren't counted.") + note + `
    <div class="adm-stats adm-stats-3">
      <div class="adm-stat"><span>Visitors today</span><strong>${hasV ? t.visitorsToday : "–"}</strong><small>${t.today} ${t.today === 1 ? "page view" : "page views"}</small></div>
      <div class="adm-stat"><span>Visitors this month</span><strong>${hasV ? t.visitorsMonth : "–"}</strong><small>${hasV ? `counted since ${esc(since)}` : "counting starts with the next visit"}</small></div>
      <div class="adm-stat"><span>Page views · 30 days</span><strong>${t.total30}</strong><small>${pct(t.direct, t.total30)}% came directly</small></div>
    </div>
    <div class="set-card"><h2>${hasV ? "Visitors and page views" : "Page views"} · last 14 days</h2>${hasV ? `<p class="adm-key"><span><i class="adm-key-v"></i>Visitors</span><span><i class="adm-key-p"></i>Page views</span></p>` : ""}
      <div class="adm-bars adm-bars-v" role="img" aria-label="${hasV ? "Visitors and page views" : "Page views"} per day for the last 14 days">${t.days.map(bar).join("")}</div>
      ${hasV ? `<p class="help" style="margin:12px 0 0">A visitor is one browser on one day. Days before ${esc(since)} only have page views.</p>` : ""}</div>
    <div class="set-card"><h2>Top pages (30 days)</h2>${rank(t.topPages, maxP, "No page views counted yet.")}</div>
    <div class="set-card"><h2>Where visitors came from (30 days)</h2>${rank(t.topRefs, maxR, "No outside sites yet. Visitors typed the address or used a bookmark.")}</div>
    <div class="set-card set-split"><div><h2>This browser</h2><p class="help" style="margin:0">${mine ? "Your visits from this browser aren't counted." : "Visits from this browser are counted. Turn this off on devices you use to check the site."}</p></div><button class="btn btn-ghost" type="button" data-count-me="${mine ? "on" : "off"}">${mine ? "Count my visits" : "Don't count me"}</button></div>
    ${role === "owner" ? `<div class="set-card set-danger set-split"><div><h2>Start counting fresh</h2><p class="help" style="margin:0">Clears every page view counted so far, for example the visits made while testing the site. This can't be undone.</p><p class="set-msg" id="traffic-msg" role="status"></p></div><button class="btn btn-danger-ghost" type="button" data-traffic-reset>Clear the numbers</button></div>` : ""}`;
}

// ---------- errors (website and app) ----------
function errors() { return showSection("errors", "Errors", renderErrors); }
function renderErrors(d, note) {
  const where = (e) => e.where === "app" ? `Windows/Linux app${e.version ? " " + esc(e.version) : ""}${e.page ? " · " + esc(e.page) : ""}` : `Website · ${esc(e.page || "/")}`;
  const when = (e) => (e.lastAt ? fmtWhen(e.lastAt) : esc(e.firstDay));
  const row = (e) => `<li class="adm-err"><div class="adm-err-top"><span class="adm-badge ${e.where === "app" ? "admin" : "active"}">${e.where === "app" ? "App" : "Website"}</span><strong>${esc(e.message)}</strong><b title="Times it happened in the last 14 days">${e.count}×</b></div>
    <small>${where(e)}${e.source ? ` · <code>${esc(e.source)}</code>` : ""}</small><small>Last ${esc(when(e))}${e.browsers.length ? " · " + e.browsers.map(esc).join(", ") : ""}${e.version && e.where === "site" ? " · release " + esc(e.version) : ""}</small></li>`;
  return head("Errors", "When something breaks for a visitor or in the app, a short anonymous note lands here: what broke, where, and on which kind of browser or computer. Never who.") + note + `
    <div class="adm-stats adm-stats-3">
      <div class="adm-stat"><span>This week</span><strong>${d.week}</strong><small>${d.week === 1 ? "time something broke" : "times something broke"}</small></div>
      <div class="adm-stat"><span>Different errors</span><strong>${d.distinct}</strong><small>in the last 14 days</small></div>
      <div class="adm-stat"><span>Where</span><strong>${d.site} · ${d.app}</strong><small>website · app</small></div>
    </div>
    <div class="set-card"><h2>Latest first</h2>${d.errors.length ? `<ul class="adm-errs">${d.errors.map(row).join("")}</ul>` : '<p class="help" style="margin:0">Nothing has broken in the last 14 days.</p>'}</div>
    ${role === "owner" && d.errors.length ? `<div class="set-card set-split"><div><h2>Fixed them?</h2><p class="help" style="margin:0">Clears the list. Anything that still breaks shows up again.</p><p class="set-msg" id="errors-msg" role="status"></p></div><button class="btn btn-ghost" type="button" data-errors-clear>Clear the list</button></div>` : ""}`;
}

let memberCache = [];
// Swaps the panel's content without replaying its fade-in (for a refresh of what's already showing).
const swap = (html) => { if (panel.innerHTML === html) return; panel.classList.remove("in"); panel.innerHTML = html; };
const membersHTML = (list, q) => head("Members", "Everyone with a Hourmark account. Open a member to see their tracked time or block them.") + `
      <form class="adm-search" id="f-msearch" role="search"><label class="sr" for="msearch">Search members</label><svg aria-hidden="true"><use href="#i-search"/></svg><input class="input" id="msearch" placeholder="Search by name or email" value="${esc(q || "")}" autocomplete="off"></form>
      <div class="set-card adm-list">${list.length ? list.map((m) => `<button type="button" class="adm-row" data-member="${esc(m.id)}">${avatarHTML(m.name || m.email || "?", m.photo, "avatar")}<span class="adm-row-main"><span class="adm-namerow"><strong>${esc(m.name || "(no name)")}</strong>${badgeHTML(m.badges || m.badge, m.role)}</span><small>${esc(m.email)}</small></span><span class="adm-row-meta">${m.role !== "member" ? `<span class="adm-badge ${m.role}">${m.role === "owner" ? "Owner" : "Admin"}</span>` : ""}${m.status === "BLOCKED" ? '<span class="adm-badge blocked">Blocked</span>' : ""}<small>Joined ${esc(fmtDate(m.joined))}</small></span></button>`).join("") : `<p class="help" style="margin:0">No members match "${esc(q)}".</p>`}</div>`;
async function members(q) {
  if (openMember) return memberDetail(openMember);
  // The list shows straight away (loaded in the background, or from earlier this visit); the server's
  // fresh copy replaces it quietly.
  if (!q && mem.members) memberCache = mem.members.d.members;
  const cached = !q && memberCache.length;
  if (cached && mem.members && Date.now() - mem.members.t < 15000) { show(membersHTML(memberCache, "")); return; }
  if (cached) show(membersHTML(memberCache, ""));
  try {
    const r = q ? await api("GET", "/api/admin/members", { q }) : await load("members");
    if (openMember || section !== "members") return; // they moved on meanwhile
    if (!q) memberCache = r.members;
    const typing = $("#msearch");
    if (cached && typing && (typing.value || document.activeElement === typing)) return; // never wipe a search being typed
    const html = membersHTML(r.members, q);
    if (cached) swap(html); else show(html);
    const input = $("#msearch"); if (q && input) { input.focus(); input.setSelectionRange(q.length, q.length); }
  } catch (e) { if (!cached) show(head("Members", "") + errorCard(e)); }
}
const memberHead = (m) => `<button type="button" class="textbtn adm-back" data-member-back>← All members</button>
      <header class="set-head adm-mhead">${avatarHTML(m.name || m.email || "?", m.photo, "avatar adm-mav")}<div><h1>${esc(m.name || "(no name)")}<span id="adm-mbadge">${badgeHTML(m.badges || m.badge, m.role, { focusable: true })}</span></h1><p>${esc(m.email)}${m.role !== "member" ? ` · <span class="adm-badge ${m.role}">${m.role === "owner" ? "Owner" : "Admin"}</span>` : ""}${m.status === "BLOCKED" ? ' · <span class="adm-badge blocked">Blocked</span>' : ""}</p></div></header>`;
async function memberDetail(id) {
  // Their name, photo and badge show at once (known from the list); the details fill in when they arrive.
  const known = memberCache.find((x) => x.id === id);
  if (known) show(memberHead(known) + `<div class="adm-loading"><span class="skel" style="width:100%;height:110px"></span><span class="skel" style="width:100%;height:220px;margin-top:18px"></span></div>`);
  try {
    const d = await api("GET", "/api/admin/members/" + encodeURIComponent(id));
    if (openMember !== id) return; // they opened someone else or went back meanwhile
    const m = d.member, maxDay = Math.max(30, ...d.days.map((x) => x.minutes));
    const total = (span) => Object.values(d.totals[span]).reduce((a, b) => a + b, 0);
    const blockable = m.role === "member";
    mb = { id: m.id, role: m.role, saved: badgeKey(m.badges || m.badge), wanted: null, saving: false };
    (known ? swap : show)(memberHead(m) + `
      <div class="set-card"><dl class="rows set-rows"><div><dt>Joined</dt><dd>${esc(fmtDate(m.joined))}</dd></div><div><dt>Last sign-in</dt><dd>${esc(m.lastLogin ? fmtWhen(m.lastLogin) : "–")}</dd></div><div><dt>Sessions (90 days)</dt><dd>${d.sessionCount90}</dd></div></dl></div>
      <div class="set-card"><h2>Tracked time</h2>
        <table class="adm-table"><thead><tr><th scope="col">Category</th><th scope="col">7 days</th><th scope="col">30 days</th><th scope="col">90 days</th></tr></thead>
        <tbody>${CATS.map(([id, n]) => `<tr><th scope="row"><i style="background:var(--c-${id})"></i>${n}</th><td>${fmtHM(d.totals[7][id])}</td><td>${fmtHM(d.totals[30][id])}</td><td>${fmtHM(d.totals[90][id])}</td></tr>`).join("")}
        <tr class="tot"><th scope="row">Total</th><td>${fmtHM(total(7))}</td><td>${fmtHM(total(30))}</td><td>${fmtHM(total(90))}</td></tr></tbody></table>
        <p class="lbl" style="margin:20px 0 8px">Last 14 days</p>
        <div class="adm-bars small" role="img" aria-label="Tracked time per day, last 14 days">${d.days.map((x) => `<div title="${esc(fmtDate(x.day))}: ${fmtHM(x.minutes)}"><i style="height:${Math.max(3, x.minutes / maxDay * 100).toFixed(0)}%"></i><span>${new Date(x.day).getUTCDate()}</span></div>`).join("")}</div></div>
      <div class="set-card"><h2>Recent sessions</h2>${d.recent.length ? `<ul class="adm-sessions">${d.recent.slice(0, 10).map(sessionRow).join("")}</ul>${d.recent.length > 10 ? `<details class="adm-more"><summary>Show ${d.recent.length - 10} more</summary><ul class="adm-sessions">${d.recent.slice(10).map(sessionRow).join("")}</ul></details>` : ""}` : '<p class="help" style="margin:0">Nothing tracked in the last 90 days.</p>'}</div>
      ${badgeCard(m)}
      ${blockable ? `<div class="set-card set-danger set-split"><div><h2>${m.status === "BLOCKED" ? "Unblock this member" : "Block this member"}</h2><p class="help">${m.status === "BLOCKED" ? "They'll be able to sign in again. Their tracked time was kept." : "They won't be able to sign in. Their tracked time is kept, and you can unblock them later."}</p><p class="set-msg" id="block-msg" role="status"></p></div><button class="btn ${m.status === "BLOCKED" ? "btn-ghost" : "btn-danger-ghost"}" type="button" data-block="${m.status === "BLOCKED" ? "unblock" : "block"}" data-id="${esc(m.id)}" data-name="${esc(m.name || m.email)}">${m.status === "BLOCKED" ? "Unblock" : "Block"}</button></div>`
        : `<div class="set-card"><p class="help" style="margin:0">${m.role === "owner" ? "The owner can't be blocked." : "Admins can't be blocked. The owner can remove their admin role first, under Admins &amp; codes."}</p></div>`}`);
  } catch (e) { if (openMember === id) show(`<button type="button" class="textbtn adm-back" data-member-back>← All members</button>` + errorCard(e)); }
}

// Owner only: which verified badge this person shows. Diamond is the owner's alone; admins always
// have one (they start on Blue); members can have one or none.
function badgeCard(m) {
  if (role !== "owner") return "";
  if (m.role === "owner") return `<div class="set-card set-split"><div><h2>Verified badges</h2><p class="help">You show ${esc(badgeNames(m.badges || m.badge) || "the Founder crown")}. Change them in Settings, under Badges.</p></div><a class="btn btn-ghost" href="/account.html#badges">Open Badges</a></div>`;
  const keys = BADGES.filter((k) => k !== "crown"), multi = m.role === "admin";
  const opts = (m.role === "member" ? ["none", ...keys] : keys);
  const cur = badgeKey(m.badges || m.badge).split(",");
  const opt = (k) => `<button type="button" class="badge-opt" role="${multi ? "checkbox" : "radio"}" aria-checked="${cur.includes(k)}" data-set-badge="${k}" data-id="${esc(m.id)}" data-role="${m.role}">${k === "none" ? "" : `<span class="vbadge vb-${k}" aria-hidden="true">${badgeSVG(k)}</span>`}<span>${k === "none" ? "No badge" : BADGE_NAMES[k]}</span></button>`;
  return `<div class="set-card"><h2 id="mbadge-h">${m.role === "admin" ? "Verified badges" : "Verified badge"}</h2><p class="help">${m.role === "admin" ? "Admins can show several badges (up to three next to their name, highest first). With none picked they show Blue, as new admins do." : "Give this member one badge, or leave them without one. Make them an admin to give more."} Badges show next to their name on the website and in the app, with "Verified · ${m.role === "admin" ? "Admin" : "Member"}" when someone points at it.</p>
    <div class="badge-grid" role="${multi ? "group" : "radiogroup"}" aria-labelledby="mbadge-h">${opts.map(opt).join("")}</div><p class="set-msg" id="mbadge-msg" role="status"></p></div>`;
}

function sessionRow(s) {
  return `<li><i style="background:var(--c-${esc(s.category)})"></i><span><strong>${esc(catName(s.category))}</strong>${s.title ? ` · ${esc(s.title)}` : ""}<small>${esc(fmtWhen(s.startedAt))}${s.source === "desktop" ? " · Windows app" : ""}${s.running ? " · running" : ""}</small></span><b>${fmtHM(s.minutes)}</b></li>`;
}
function announcement() {
  return showSection("announcement", "Announcement", renderAnnouncement);
}
function renderAnnouncement(d, note) {
  const a = d.announcement;
    return head("Announcement", "A short message shown at the top of every page on the website. One at a time; people can close it.") + note + `
    <div class="set-card"><h2>Showing now</h2>${a ? `<div class="announce adm-preview ${a.level}"><p>${esc(a.text)}</p></div><p class="help">Since ${esc(fmtWhen(a.since))}.</p><button class="btn btn-ghost btn-sm" type="button" data-clear-news>Take it down</button>` : '<p class="help" style="margin:0">No announcement right now.</p>'}<p class="set-msg" id="news-clear-msg" role="status"></p></div>
    <form class="set-card" id="f-news" novalidate><h2>${a ? "Replace it" : "Post one"}</h2>
      <div class="field"><label for="news-text">Message</label><textarea class="input" id="news-text" maxlength="240" rows="3" placeholder="For example: Hourmark will be down for a few minutes on Saturday at 9:00."></textarea><p class="help"><span id="news-count">0</span> / 240</p></div>
      <fieldset class="adm-seg"><legend class="lbl">Style</legend><label><input type="radio" name="level" value="info" checked> Calm</label><label><input type="radio" name="level" value="warning"> Important</label></fieldset>
      <p class="set-msg" id="news-msg" role="status"></p><button class="btn btn-primary" type="submit">Post announcement</button></form>`;
}

function previews() {
  return showSection("previews", "Previews", renderPreviews);
}
function renderPreviews(d, note) {
  const r = d;
    const sel = (p) => `<label class="sr" for="aud-${esc(p.key)}">Who sees ${esc(p.label)}</label><select class="input adm-aud" id="aud-${esc(p.key)}" data-preview="${esc(p.key)}" data-label="${esc(p.label)}">${[["off", "Off"], ["admins", "Admins only"], ["everyone", "Everyone"]].map(([v, l]) => `<option value="${v}"${p.audience === v ? " selected" : ""}>${l}</option>`).join("")}</select>`;
  return head("Previews", "Features that are still being tested. Turn one on for admins first, then for everyone when it's ready.") + note + `
    <div class="set-card">${r.previews.length ? `<ul class="adm-previews">${r.previews.map((p) => `<li><span><strong>${esc(p.label)}</strong><small>${esc(p.key)}</small></span>${sel(p)}<button type="button" class="textbtn" data-del-preview="${esc(p.key)}">Remove</button></li>`).join("")}</ul>` : '<p class="help" style="margin:0">No previews yet. When a new feature (like premium) is built, it gets a switch here.</p>'}<p class="set-msg" id="prev-msg" role="status"></p></div>
    <form class="set-card" id="f-preview" novalidate><h2>Add a preview switch</h2><p class="help">Only useful for a feature that's been built to check this switch.</p>
      <div class="adm-two"><div class="field"><label for="pv-label">Name</label><input class="input" id="pv-label" maxlength="80" placeholder="Premium"></div><div class="field"><label for="pv-key">Key</label><input class="input" id="pv-key" maxlength="40" placeholder="premium" autocomplete="off" spellcheck="false"></div></div>
      <p class="set-msg" id="pv-msg" role="status"></p><button class="btn btn-ghost" type="submit">Add switch</button></form>`;
}

function admins() {
  if (role !== "owner") { draw("overview", true); return; }
  return showSection("admins", "Admins &amp; codes", renderAdmins);
}
function renderAdmins(d, note) {
  const a = d.a, c = d.c;
    const stateLabel = { active: "Unused", used: "Used", expired: "Expired", revoked: "Revoked" };
  return head("Admins &amp; codes", "Only you, the owner, can see this. Give someone a one-time code to make them an admin.") + note + `
    <div class="set-card"><h2>People who run Hourmark</h2><ul class="adm-people">${a.admins.map((p) => `<li>${avatarHTML(p.name || "?", "", "avatar")}<span><span class="adm-namerow"><strong>${esc(p.name || "(no name)")}</strong>${badgeHTML(p.badges || p.badge, p.role, { focusable: true })}</span><small>${p.role === "owner" ? "Owner · that's you" : "Admin since " + esc(fmtDate(p.addedAt))}</small></span>${p.role === "owner" ? "" : `<button type="button" class="btn btn-danger-ghost btn-sm" data-remove-admin="${esc(p.id)}" data-name="${esc(p.name)}">Remove</button>`}</li>`).join("")}</ul><p class="set-msg" id="admins-msg" role="status"></p></div>
    <form class="set-card" id="f-code" novalidate><h2>Make an admin code</h2><p class="help">The code works once and expires after 7 days. The person enters it in Settings, under Account &amp; security.</p>
      <div class="field"><label for="code-label">Who it's for (optional, only you see this)</label><input class="input" id="code-label" maxlength="60" placeholder="For example: Sam"></div>
      ${lastCode ? `<div class="adm-code" role="status"><span>New code</span><code id="new-code">${esc(lastCode)}</code><button type="button" class="btn btn-ghost btn-sm" data-copy-code><svg aria-hidden="true"><use href="#i-copy"/></svg>Copy</button><p class="help">Copy it now. For safety it won't be shown again.</p></div>` : ""}
      <p class="set-msg" id="code-msg" role="status"></p><button class="btn btn-primary" type="submit">Make a code</button></form>
    <div class="set-card"><h2>Codes</h2>${c.codes.length ? `<ul class="adm-codes">${c.codes.map((x) => `<li><span><strong>${esc(x.label || "Admin code")}</strong><small>Made ${esc(fmtDate(x.createdAt))}${x.state === "active" ? " · expires " + esc(fmtDate(x.expiresAt)) : x.state === "used" ? " · used " + esc(fmtDate(x.usedAt)) : ""}</small></span><span class="adm-badge ${x.state}">${stateLabel[x.state]}</span>${x.state === "active" ? `<button type="button" class="textbtn" data-revoke="${esc(x.id)}">Revoke</button>` : "<span></span>"}</li>`).join("")}</ul>` : '<p class="help" style="margin:0">No codes yet.</p>'}</div>`;
}

// ---------- seasonal looks (owner only) ----------
// Light-mode accent of each look, for the little colour dots in the calendar.
const SEASON_DOT = { spring: "#3B7A4E", summer: "#0E6F7E", autumn: "#9A4A1C", winter: "#2D5A86", newyear: "#7A5F14", valentines: "#A8355A", stpatricks: "#2C7438", easter: "#6B4E99", july4: "#284A88", halloween: "#B04E0C", thanksgiving: "#8E5418", christmas: "#A12A2A" };
let previewing = null;
const seasonsReady = () => window.hourmarkSeasons || new Promise((ok) => window.addEventListener("DOMContentLoaded", () => ok(window.hourmarkSeasons), { once: true }));
function seasons() {
  if (role !== "owner") { draw("overview", true); return; }
  return showSection("seasons", "Seasonal looks", renderSeasons);
}
function renderSeasons(d, note) {
  const S = window.hourmarkSeasons, r = d;
  if (!S) throw new Error("not ready");
    const st = r.theme, T = S.THEMES, today = new Date();
  const live = S.resolve(st, today);
  const hemi = st.hemisphere || "north";
  const when = (k) => T[k].when || S.SEASON_DATES[hemi][k];
  const nowText = st.mode === "off" ? "Seasonal looks are turned off for everyone."
    : live && st.mode === "fixed" && st.theme === live ? `You picked <strong>${esc(T[live].name)}</strong>${st.until ? `, until ${esc(fmtDate(st.until + "T12:00:00"))}` : ""}.`
    : live ? `<strong>${esc(T[live].name)}</strong>, picked by today's date.` : "No seasonal look right now.";
  const order = ["winter", "spring", "summer", "autumn", "newyear", "valentines", "stpatricks", "easter", "july4", "halloween", "thanksgiving", "christmas"];
  const row = (k) => `<li><i style="background:${SEASON_DOT[k]}"></i><span><strong>${esc(T[k].name)}</strong><small>${esc(when(k))}</small></span>${k === live ? '<span class="adm-badge active">Showing</span>' : ""}<a class="textbtn adm-cal-link" href="/?season-preview=${k}" target="_blank" rel="noopener">On the homepage</a><button type="button" class="btn btn-ghost btn-sm" data-season-preview="${k}" aria-pressed="${previewing === k}">${previewing === k ? "Previewing" : "Preview"}</button></li>`;
  const radio = (v, label) => `<label><input type="radio" name="mode" value="${v}"${st.mode === v ? " checked" : ""}> ${label}</label>`;
  return head("Seasonal looks", "Only you, the owner, can change this. It's the same for everyone; each person can still turn seasonal looks off for themselves in Settings.") + note + `
    <div class="set-card adm-season-now"><span class="adm-season-ic" aria-hidden="true"></span><div><h2>Showing now</h2><p class="help" style="margin:0">${nowText}</p></div></div>
    <form class="set-card" id="f-season" novalidate><h2>Choose</h2>
      <fieldset class="adm-seg"><legend class="help">What the website shows</legend>${radio("auto", "Automatic, by date")}${radio("fixed", "One look")}${radio("off", "Off")}</fieldset>
      <div class="adm-two" data-for-mode="fixed"${st.mode === "fixed" ? "" : " hidden"}>
        <div class="field"><label for="ss-theme">Look</label><select class="input" id="ss-theme">${order.map((k) => `<option value="${k}"${(st.theme || live) === k ? " selected" : ""}>${esc(T[k].name)}</option>`).join("")}</select></div>
        <div class="field"><label for="ss-until">Until (optional)</label><input class="input" type="date" id="ss-until" value="${esc(st.until || "")}" min="${today.toISOString().slice(0, 10)}"><p class="help" style="margin:6px 0 0">After this day it goes back to automatic.</p></div>
      </div>
      <div class="field" data-for-mode="auto"${st.mode === "off" ? " hidden" : ""}><label for="ss-hemi">Seasons follow</label><select class="input" id="ss-hemi"><option value="north"${hemi === "north" ? " selected" : ""}>The northern half of the world (winter in December)</option><option value="south"${hemi === "south" ? " selected" : ""}>The southern half of the world (summer in December)</option></select></div>
      <p class="set-msg" id="season-msg" role="status"></p><button class="btn btn-primary" type="submit">Save for everyone</button></form>
    <div class="set-card"><h2>Calendar</h2><p class="help">Holidays come first; in between, the season shows. Preview changes only this tab, and nobody else sees it. "On the homepage" opens a new tab with the garland and gentle motion visitors get.</p>
      <h3 class="adm-sub">Seasons</h3><ul class="adm-cal">${order.slice(0, 4).map(row).join("")}</ul>
      <h3 class="adm-sub">Holidays</h3><ul class="adm-cal">${order.slice(4).map(row).join("")}</ul>
      ${previewing ? '<button type="button" class="btn btn-ghost btn-sm" data-season-preview="" style="margin-top:12px">Stop preview</button>' : ""}</div>`;
}

// ---------- confirm dialog ----------
const dlg = $("#adm-dlg");
let onConfirm = null;
function confirmAction(title, text, go, fn) {
  $("#adm-dlg-title").textContent = title; $("#adm-dlg-text").textContent = text; $("#adm-dlg-go").textContent = go;
  onConfirm = fn; dlg.showModal();
}
$("#adm-dlg-form").addEventListener("submit", async (e) => { e.preventDefault(); const fn = onConfirm; onConfirm = null; dlg.close(); if (fn) await fn(); });
dlg.addEventListener("click", (e) => { if (e.target === dlg || e.target.closest("[data-cancel]")) dlg.close(); });

// ---------- a member's badge (owner) ----------
// The choice shows at once and saves behind it; tapping again while it saves keeps the latest tap.
let mb = null; // { id, saved, wanted, saving } for the member being shown
// A choice as a short key: "none", one badge ("gold"), or an admin's several ("diamond,gold").
function badgeKey(b) { const l = badgeList(b).filter((k) => k !== "crown"); return l.length ? l.join(",") : "none"; }
const markMemberBadge = (key) => { const on = key.split(","); panel.querySelectorAll("[data-set-badge]").forEach((b) => b.setAttribute("aria-checked", String(on.includes(b.dataset.setBadge)))); };
function pickMemberBadge(id, k) {
  if (!mb || mb.id !== id) return;
  let key = k;
  if (mb.role === "admin") { const cur = (mb.wanted || mb.saved).split(",").filter((x) => x !== "none"); key = badgeKey(cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k]); }
  if (key === (mb.wanted || mb.saved)) return;
  mb.wanted = key; markMemberBadge(key);
  const msg = $("#mbadge-msg"); if (msg) { msg.textContent = "Saving…"; msg.classList.remove("ok", "bad"); }
  if (!mb.saving) saveMemberBadges(mb);
}
async function saveMemberBadges(st) {
  st.saving = true;
  try {
    // At most a few rounds, so an unexpected answer can't make it re-send forever.
    for (let round = 0; st.wanted && st.wanted !== st.saved; round++) {
      const want = st.wanted;
      try {
        if (round >= 4) throw new Error("Couldn't save that badge. Try again.");
        const r = await api("POST", "/api/admin/badges/" + encodeURIComponent(st.id), st.role === "admin" ? { badges: want === "none" ? [] : want.split(",") } : { badge: want });
        const got = r.badges || r.badge;
        // an admin with nothing picked shows Blue; keep the picker on what they chose
        st.saved = st.role === "admin" && want === "none" ? "none" : badgeKey(got);
        const m = memberCache.find((x) => x.id === st.id); if (m) { m.badge = r.badge; m.badges = r.badges; }
        // the "People who run Hourmark" list shows badges too: fetch it fresh next time
        delete mem.admins; try { localStorage.removeItem("hm-adm:admins"); } catch (e) {}
        if (mb === st) { const slot = $("#adm-mbadge"); if (slot) slot.innerHTML = badgeHTML(got, r.role, { focusable: true }); }
      } catch (err) {
        st.wanted = null;
        if (mb === st) { markMemberBadge(st.saved); say("mbadge-msg", err.message, false); }
        return;
      }
    }
    st.wanted = null;
    if (mb === st) say("mbadge-msg", st.saved !== "none" ? `Saved. They now show ${badgeNames(st.saved.split(","))}.` : st.role === "admin" ? "Saved. They show Blue, as admins do without a pick." : "Saved. They don't show a badge now.", true);
  } finally { st.saving = false; }
}

// ---------- events ----------
document.addEventListener("click", async (e) => {
  const t = e.target;
  if (t.closest("[data-reload]")) { draw(section, true); return; }
  const sp = t.closest("[data-season-preview]");
  if (sp && window.hourmarkSeasons) { const k = sp.dataset.seasonPreview; previewing = k && k !== previewing ? k : null; window.hourmarkSeasons.preview(previewing); seasons(); return; }
  const mb = t.closest("[data-member]"); if (mb) { openMember = mb.dataset.member; memberDetail(openMember); return; }
  if (t.closest("[data-member-back]")) { openMember = null; members(); return; }
  const sb = t.closest("[data-set-badge]");
  if (sb) { pickMemberBadge(sb.dataset.id, sb.dataset.setBadge); return; }
  const bl = t.closest("[data-block]");
  if (bl) {
    const block = bl.dataset.block === "block", id = bl.dataset.id;
    const run = async () => { busy(bl, true, block ? "Blocking…" : "Unblocking…"); try { await api("POST", `/api/admin/members/${encodeURIComponent(id)}/${block ? "block" : "unblock"}`, {}); memberDetail(id); } catch (err) { busy(bl, false); say("block-msg", err.message, false); } };
    if (block) confirmAction(`Block ${bl.dataset.name}?`, "They won't be able to sign in until someone unblocks them. Their tracked time is kept.", "Block", run); else run();
    return;
  }
  if (t.closest("[data-clear-news]")) { try { await api("DELETE", "/api/admin/announcement"); again("announcement"); } catch (err) { say("news-clear-msg", err.message, false); } return; }
  const cm = t.closest("[data-count-me]");
  if (cm) { try { if (cm.dataset.countMe === "on") localStorage.removeItem("hm-nocount"); else localStorage.setItem("hm-nocount", "1"); } catch (err) {} const c = cacheGet("traffic"); if (c) refresh(renderTraffic(c.d, "")); else draw("traffic", true); return; }
  if (t.closest("[data-errors-clear]")) {
    confirmAction("Clear the error list?", "Every report so far is removed. Anything that still breaks shows up again.", "Clear the list", async () => {
      try { await api("POST", "/api/admin/errors/clear", {}); await again("errors"); say("errors-msg", "Cleared."); }
      catch (err) { say("errors-msg", err.message, false); }
    });
    return;
  }
  if (t.closest("[data-traffic-reset]")) {
    confirmAction("Clear all traffic numbers?", "Every page view counted so far is removed, and counting starts again from now. This can't be undone.", "Clear the numbers", async () => {
      try { const r = await api("POST", "/api/admin/traffic/reset", {}); cacheClear(); await traffic(); say("traffic-msg", `Cleared ${r.removed} page ${r.removed === 1 ? "view" : "views"}. Counting starts again now.`); }
      catch (err) { say("traffic-msg", err.message, false); }
    });
    return;
  }
  const dp = t.closest("[data-del-preview]"); if (dp) { try { await api("DELETE", "/api/admin/previews/" + encodeURIComponent(dp.dataset.delPreview)); again("previews"); } catch (err) { say("prev-msg", err.message, false); } return; }
  const ra = t.closest("[data-remove-admin]");
  if (ra) { confirmAction(`Remove ${ra.dataset.name || "this admin"}?`, "They'll go back to being a regular member. You can give them a new code later.", "Remove", async () => { try { await api("DELETE", "/api/admin/admins/" + encodeURIComponent(ra.dataset.removeAdmin)); again("admins"); } catch (err) { say("admins-msg", err.message, false); } }); return; }
  const rv = t.closest("[data-revoke]"); if (rv) { try { await api("DELETE", "/api/admin/codes/" + encodeURIComponent(rv.dataset.revoke)); lastCode = null; again("admins"); } catch (err) { say("code-msg", err.message, false); } return; }
  const cp = t.closest("[data-copy-code]"); if (cp) { try { await navigator.clipboard.writeText($("#new-code").textContent); cp.lastChild.textContent = "Copied"; } catch (err) { say("code-msg", "Select the code and copy it.", false); } }
});
document.addEventListener("change", async (e) => {
  if (e.target.name === "mode" && e.target.form && e.target.form.id === "f-season") {
    const m = e.target.value;
    e.target.form.querySelectorAll("[data-for-mode]").forEach((el) => { el.hidden = el.dataset.forMode === "fixed" ? m !== "fixed" : m === "off"; });
    return;
  }
  const s = e.target.closest("[data-preview]");
  if (!s) return;
  try { await api("POST", "/api/admin/previews", { key: s.dataset.preview, label: s.dataset.label, audience: s.value }); say("prev-msg", "Saved."); }
  catch (err) { say("prev-msg", err.message, false); }
});
document.addEventListener("input", (e) => { if (e.target.id === "news-text") $("#news-count").textContent = e.target.value.length; });
let searchTimer;
document.addEventListener("input", (e) => { if (e.target.id !== "msearch") return; clearTimeout(searchTimer); const q = e.target.value; searchTimer = setTimeout(() => members(q), 300); });
document.addEventListener("submit", async (e) => {
  const f = e.target; if (f.id === "adm-dlg-form") return;
  e.preventDefault();
  const btn = f.querySelector("button[type=submit]");
  if (f.id === "f-msearch") { members($("#msearch").value); return; }
  if (f.id === "f-news") {
    const text = $("#news-text").value.trim();
    if (text.length < 3) { say("news-msg", "Write a short message first.", false); return; }
    busy(btn, true, "Posting…");
    try { await api("POST", "/api/admin/announcement", { text, level: f.level.value }); again("announcement"); }
    catch (err) { busy(btn, false); say("news-msg", err.message, false); }
  }
  if (f.id === "f-preview") {
    const label = $("#pv-label").value.trim(), key = $("#pv-key").value.trim().toLowerCase();
    busy(btn, true, "Adding…");
    try { await api("POST", "/api/admin/previews", { key, label, audience: "off" }); again("previews"); }
    catch (err) { busy(btn, false); say("pv-msg", err.message, false); }
  }
  if (f.id === "f-season") {
    const mode = f.mode.value, body = { mode, hemisphere: $("#ss-hemi").value };
    if (mode === "fixed") { body.theme = $("#ss-theme").value; body.until = $("#ss-until").value || null; }
    busy(btn, true, "Saving…");
    try {
      const r = await api("POST", "/api/admin/site-theme", body);
      previewing = null;
      if (window.hourmarkSeasons) { window.hourmarkSeasons.preview(null); window.hourmarkSeasons.setSetting(r.theme); }
      await again("seasons"); say("season-msg", "Saved. Everyone sees it on their next page, within half a minute.");
    } catch (err) { busy(btn, false); say("season-msg", err.message, false); }
  }
  if (f.id === "f-code") {
    busy(btn, true, "Making…");
    try { const r = await api("POST", "/api/admin/codes", { label: $("#code-label").value.trim() }); lastCode = r.code; await again("admins"); const el = $("#new-code"); if (el) el.closest(".adm-code").scrollIntoView({ block: "center", behavior: "smooth" }); }
    catch (err) { busy(btn, false); say("code-msg", err.message, false); }
  }
});

// From memory, before the sign-in has even been read: the panel and the first section appear at once.
if (staffHere) {
  role = lastAcct.r; myBadge = lastAcct.b || null;
  openShell(lastAcct.n || "Admin", myBadge, role);
  draw(fromHashFor(role), true);
  preloadAll();
}
subscribeMember(start);
start(getMemberState());

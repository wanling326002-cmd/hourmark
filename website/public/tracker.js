// The member's own tracker, saved to their account in the Wix CMS (collection TrackedSessions,
// readable and editable only by the member who created each entry).
import { subscribeMember, getMemberState } from "/js/wix/member-store.js";
import { queryItems, insertItem, patchItemFields, removeItem } from "/js/wix/items.js";
import { loadProfile, saveProfile } from "/profile-store.js";
import { loggedInHint } from "/js/wix/auth.js";
import { renderInsights, cleanLibrary, GSTATUS } from "/insights.js";

const COL = "TrackedSessions";
const CATS = [
  { id: "gaming", name: "Gaming", icon: "i-gaming", manual: true },
  { id: "study", name: "Studies", icon: "i-study", ask: "What are you studying?" },
  { id: "focus", name: "Focus", icon: "i-focus", ask: "What are you working on?" },
  { id: "series", name: "Series", icon: "i-series", ask: "Which show?" },
  { id: "youtube", name: "YouTube", icon: "i-youtube", ask: "Which channel or video?" }
];
const BLOCKS = [[0, "Open"], [25, "25m"], [50, "50m"], [90, "90m"]];
const GOALS = [30, 60, 90, 120, 180, 240, 300, 360];
const MIN = 60000, DAY = 86400000;
const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const catVar = (id) => `var(--c-${id})`;
const cat = (id) => CATS.find((c) => c.id === id) || CATS[2];
const startOfDay = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const addDays = (t, n) => { const d = new Date(t); d.setDate(d.getDate() + n); return d.getTime(); };
const fmtHM = (m) => { m = Math.max(0, Math.round(m)); const h = Math.floor(m / 60), mm = m % 60; return h ? `${h}h ${String(mm).padStart(2, "0")}m` : `${mm}m`; };
const fmtShort = (m) => { m = Math.round(m); return m >= 60 ? (m % 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m / 60}h`) : `${m}m`; };
const fmtClock = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((n) => String(n).padStart(2, "0")).join(":"); };
// Date formatters are made once and reused: building one for every call is slow with many entries.
const TIME_FMT = new Intl.DateTimeFormat([], { hour: "numeric", minute: "2-digit" });
const DAY_FMTS = new Map();
const fmtTime = (t) => TIME_FMT.format(t);
const fmtDay = (t, opts = { month: "short", day: "numeric" }) => { const k = JSON.stringify(opts); let f = DAY_FMTS.get(k); if (!f) DAY_FMTS.set(k, (f = new Intl.DateTimeFormat([], opts))); return f.format(t); };
const isoDay = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const hhmm = (t) => { const d = new Date(t); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const toMs = (v) => { if (!v) return null; const x = typeof v === "string" ? v : (v.$date || v); const t = new Date(x).getTime(); return isNaN(t) ? null : t; };
const safeGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const safeSet = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
// History covers this month and the two before it (the same as the Windows app).
const windowStart = (now = Date.now()) => { const d = new Date(now); d.setDate(1); d.setHours(0, 0, 0, 0); d.setMonth(d.getMonth() - 2); return d.getTime(); };

const st = {
  ready: false, loading: false, error: "", sessions: [], busy: false, goals: {},
  sel: safeGet("hourmark-tracker-cat") || "focus",
  len: Number(safeGet("hourmark-tracker-len")) || 0,
  week: 0, goal: 120, memberId: null,
  // Week or month view. In the month view, one day can be picked to list its entries.
  view: ["month", "insights"].includes(safeGet("hourmark-tracker-view")) ? safeGet("hourmark-tracker-view") : "week", month: 0, day: null,
  // Insights: time older than the 3 months above (a year, and every game), read once when Insights opens.
  older: null, olderLoading: false, library: {}, ifilter: "", gstatus: "",
  member: null, goalSaved: false
};
let lastRemoved = null, panelFor = null, loadedFor = null, editing = null;
// Inside the Hourmark Windows app, games are detected automatically and handed to this page.
const desk = window.hourmarkDesktop || null;
let deskStatus = null;

const norm = (it) => ({ id: it._id, c: it.category, title: it.title || "", s: toMs(it.startedAt), e: toMs(it.endedAt), m: Number(it.minutes) || 0, running: !!it.running, source: it.source || "", planned: Number(it.planned) || 0 });
const running = () => st.sessions.find((x) => x.running);
const minutesOf = (x, now) => (x.running ? (now - x.s) / MIN : (x.m || ((x.e || x.s) - x.s) / MIN));
const minutesIn = (catId, from, to, now) => st.sessions.reduce((a, x) => (x.s >= from && x.s < to && (!catId || x.c === catId) ? a + minutesOf(x, now) : a), 0);
// The period being looked at: the last 7 days or an earlier week, or a calendar month.
const monthStart = (now, back) => { const d = new Date(now); d.setDate(1); d.setHours(0, 0, 0, 0); d.setMonth(d.getMonth() - back); return d.getTime(); };
function range(now = Date.now()) {
  if (st.view === "month") { const from = monthStart(now, st.month), to = monthStart(now, st.month - 1); return { from, to, end: addDays(to, -1) }; }
  const end = addDays(startOfDay(now), -7 * st.week); return { from: addDays(end, -6), end, to: addDays(end, 1) };
}
const isCurrent = () => (st.view === "month" ? st.month === 0 : st.week === 0);
const earliestWeek = () => Math.max(0, Math.floor((startOfDay(Date.now()) - windowStart()) / (7 * DAY)) - 0);

async function load() {
  st.loading = true; st.error = ""; renderAll();
  try {
    const from = new Date(windowStart());
    const seen = new Map();
    // A running timer is asked for at the same time as the sessions, not after them.
    const liveP = queryItems(COL, { filters: [{ field: "running", op: "eq", value: true }], limit: 5 });
    liveP.catch(() => {});
    let skip = 0;
    for (let i = 0; i < 30; i++) {
      const page = await queryItems(COL, { filters: [{ field: "startedAt", op: "ge", value: from }], sort: [{ field: "startedAt", direction: "desc" }], limit: 100, skip });
      page.items.forEach((it) => seen.set(it._id, it));
      if (!page.hasNext) break;
      skip += 100;
    }
    const live = await liveP;
    live.items.forEach((it) => seen.set(it._id, it));
    st.sessions = applyBox([...seen.values()].map(norm).filter((x) => x.s));
    st.ready = true; st.offline = false;
    keepSnapshot(); flush(); setTimeout(renderSync, 0);
    if (desk) setTimeout(() => desk.ready(), 0);
    finishExpiredBlock();
  } catch (e) {
    const c = snap();
    if (c && (!getMemberState().member || c.id === who())) {
      // Offline: open from the copy kept on this device; changes wait and go to the account later.
      st.sessions = applyBox(c.sessions.slice()); st.ready = true; st.offline = true;
      setTimeout(renderSync, 0);
      toast("You're offline. Your tracker opened from this device; changes are saved when you're back.", false);
      scheduleFlush(30000);
    } else st.error = "We couldn't load your tracker. Check your connection and try again.";
  }
  st.loading = false;
  renderAll();
}
// ---------- Insights (see insights.js) ----------
async function loadOlder() {
  if (st.older || st.olderLoading) return;
  st.olderLoading = true;
  const from = new Date(addDays(startOfDay(Date.now()), -371)), to = new Date(windowStart());
  const all = new Map();
  const pages = async (filters) => {
    for (let skip = 0, i = 0; i < 40; i++, skip += 100) {
      const page = await queryItems(COL, { filters, sort: [{ field: "startedAt", direction: "desc" }], limit: 100, skip });
      page.items.forEach((it) => all.set(it._id, it));
      if (!page.hasNext) break;
    }
  };
  try {
    await Promise.all([
      pages([{ field: "startedAt", op: "ge", value: from }, { field: "startedAt", op: "lt", value: to }]),
      pages([{ field: "category", op: "eq", value: "gaming" }, { field: "startedAt", op: "lt", value: from }])
    ]);
    st.older = [...all.values()].map(norm).filter((x) => x.s && !x.running);
  } catch (e) { st.older = null; toast("Older days couldn't be loaded right now. Insights shows the last three months.", false); }
  st.olderLoading = false;
  renderIns();
}
function insSessions() {
  if (!st.older) return st.sessions;
  const ids = new Set(st.sessions.map((x) => x.id));
  return st.sessions.concat(st.older.filter((x) => !ids.has(x.id)));
}
function renderIns() {
  const el = $("#insights"); if (!el || st.view !== "insights") return;
  renderInsights(el, { sessions: insSessions(), library: st.library, filter: st.ifilter, gstatus: st.gstatus, loadingOlder: st.olderLoading });
}
async function setGame(key, fields) {
  const before = st.library, next = { ...before }, cur = { ...(next[key] || {}) };
  if ("s" in fields) { if (GSTATUS.some(([id]) => id === fields.s)) cur.s = fields.s; else delete cur.s; }
  if ("h" in fields) { const h = Number(fields.h); if (h >= 1 && h <= 5000) cur.h = Math.round(h); else delete cur.h; }
  if (cur.s || cur.h) next[key] = cur; else delete next[key];
  st.library = cleanLibrary(next); renderIns();
  try { if (st.memberId) await saveProfile(st.memberId, { library: JSON.stringify(st.library) }); announce("Saved."); }
  catch (e) { st.library = before; renderIns(); toast("That couldn't be saved to your account right now. Try again.", false); }
}

// ---------- Weekly goals for each category ----------
// Saved on the account (the profile the app shares), as hours a week per category and whether that's a
// minimum ("at least") or a limit ("at most"). Measured over the week on screen.
const GOAL_KINDS = { gaming: "max", study: "min", focus: "min", series: "max", youtube: "max" };
function cleanGoals(raw) {
  let g = raw;
  if (typeof g === "string") { try { g = JSON.parse(g); } catch (e) { g = null; } }
  const out = {};
  if (g && typeof g === "object") for (const c of CATS) {
    const x = g[c.id]; const h = x && Number(x.h);
    if (h >= 0.5 && h <= 100) out[c.id] = { h: Math.round(h * 4) / 4, k: x.k === "max" ? "max" : "min" };
  }
  return out;
}
function renderWeekGoals(now = Date.now()) {
  const el = $("#wgoals"); if (!el) return;
  if (st.view === "month") { el.hidden = true; return; }
  el.hidden = false;
  const { from, to } = range(now), set = CATS.filter((c) => st.goals[c.id]);
  if (!set.length) {
    el.innerHTML = `<div class="wg-empty"><div><strong id="wg-h">Weekly goals</strong><span>Set hours for each kind of time: at least for studies, at most for gaming, and so on.</span></div><button type="button" class="btn btn-ghost btn-sm" data-goals-edit>Set goals</button></div>`;
    return;
  }
  const rows = set.map((c) => {
    const g = st.goals[c.id], done = minutesIn(c.id, from, to, now), target = g.h * 60, pct = Math.min(1, done / target);
    const max = g.k === "max", over = max && done > target, met = !max && done >= target;
    const left = Math.max(0, target - done);
    const note = max ? (over ? `${fmtHM(done - target)} over` : `${fmtHM(left)} left`) : (met ? "Reached" : `${fmtHM(left)} to go`);
    const tone = over ? "over" : met ? "met" : max && pct >= 0.85 ? "near" : "";
    return `<li class="wg-row ${tone}" style="--cat:${catVar(c.id)}"><span class="wg-name"><i></i>${c.name}<small>${max ? "at most" : "at least"} ${target % 60 ? fmtHM(target) : fmtShort(target)}</small></span>
      <span class="wg-bar" role="img" aria-label="${c.name}: ${fmtHM(done)} of ${fmtShort(target)}"><b style="width:${(pct * 100).toFixed(1)}%"></b></span>
      <span class="wg-num"><strong>${fmtHM(done)}</strong><small>${note}</small></span></li>`;
  }).join("");
  el.innerHTML = `<div class="wg-head"><h3 id="wg-h">Weekly goals <span>· ${isCurrent() ? "this week" : "that week"}</span></h3><button type="button" class="textbtn" data-goals-edit>Change</button></div><ul class="wg-list">${rows}</ul>`;
}
const goalsDlg = $("#goals-dlg");
function openGoals() {
  $("#goals-err").textContent = "";
  $("#wg-edit").innerHTML = CATS.map((c) => {
    const g = st.goals[c.id] || { h: "", k: GOAL_KINDS[c.id] };
    return `<div class="wg-edit-row" style="--cat:${catVar(c.id)}"><span class="wg-name"><i></i>${c.name}</span>
      <label class="sr" for="wg-k-${c.id}">${c.name}: at least or at most</label><select class="input" id="wg-k-${c.id}" data-wg-k="${c.id}"><option value="min"${g.k === "min" ? " selected" : ""}>At least</option><option value="max"${g.k === "max" ? " selected" : ""}>At most</option></select>
      <label class="sr" for="wg-h-${c.id}">${c.name}: hours a week</label><span class="wg-h"><input class="input" id="wg-h-${c.id}" data-wg-h="${c.id}" type="number" min="0.5" max="100" step="0.5" inputmode="decimal" placeholder="–" value="${g.h}"><span>h / week</span></span></div>`;
  }).join("");
  goalsDlg.showModal();
  setTimeout(() => { const f = goalsDlg.querySelector("input"); if (f) f.focus(); }, 30);
}
$("#goals-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const next = {};
  for (const c of CATS) {
    const v = $(`#wg-h-${c.id}`).value.trim();
    if (!v) continue;
    const h = Number(v);
    if (!(h >= 0.5 && h <= 100)) { $("#goals-err").textContent = `${c.name}: enter between 0.5 and 100 hours, or leave it empty.`; $(`#wg-h-${c.id}`).focus(); return; }
    next[c.id] = { h: Math.round(h * 4) / 4, k: $(`#wg-k-${c.id}`).value === "max" ? "max" : "min" };
  }
  const before = st.goals;
  st.goals = next; goalsDlg.close(); renderWeekGoals();
  try { if (st.memberId) await saveProfile(st.memberId, { goals: JSON.stringify(next) }); announce("Weekly goals saved."); toast(Object.keys(next).length ? "Weekly goals saved." : "Weekly goals cleared.", false); }
  catch (err) { st.goals = before; renderWeekGoals(); toast("Your goals couldn't be saved to your account right now. Try again.", false); }
});
goalsDlg.addEventListener("click", (e) => { if (e.target === goalsDlg || e.target.closest("[data-close]")) goalsDlg.close(); });
document.addEventListener("click", (e) => { if (e.target.closest("[data-goals-edit]")) openGoals(); });

async function loadGoal(memberId) {
  st.memberId = memberId;
  const p = await loadProfile(memberId).catch(() => null);
  if (p && Number(p.goal) >= 15) { st.goal = Number(p.goal); st.goalSaved = true; if (st.ready) { renderGoal(); renderWelcome(); } }
  if (p) { st.goals = cleanGoals(p.goals); st.library = cleanLibrary(p.library); if (st.ready) { renderWeekGoals(); if (st.view === "insights") renderIns(); } }
}

async function write(fn, okMsg) {
  if (st.busy) return;
  st.busy = true; renderPanel(true); renderCats();
  try { await fn(); if (okMsg) announce(okMsg); keepSnapshot(); }
  catch (e) { toast("That didn't save. Check your connection and try again.", false); }
  st.busy = false;
  renderAll();
}
// ---------- Saving that survives a lost connection ----------
// Every change goes to your account straight away. If the connection is down (or earlier changes are still
// waiting), the change is kept on this device, shown at once, and sent in order when you're back online,
// even if the page was closed in between. Waiting changes are kept per account, so they only ever go to
// the account that made them. A copy of your recent sessions is also kept, so the tracker opens offline.
const DATE_KEYS = ["startedAt", "endedAt"];
const pack = (d) => { const o = { ...d }; DATE_KEYS.forEach((k) => { if (o[k] instanceof Date) o[k] = { $date: o[k].toISOString() }; }); return o; };
const unpack = (d) => { const o = { ...d }; DATE_KEYS.forEach((k) => { if (o[k] && o[k].$date) o[k] = new Date(o[k].$date); }); return o; };
const SNAP = "hm-trk-cache";
const snap = () => { try { return JSON.parse(localStorage.getItem(SNAP) || "null"); } catch (e) { return null; } };
const who = () => { const m = getMemberState().member; return (m && m.id) || st.memberId || (snap() && snap().id) || ""; };
const boxKey = () => "hm-outbox:" + who();
let outbox = null, outboxFor = null, flushing = false, retryTimer = 0, toldOffline = false;
function box() {
  if (outboxFor !== who()) { outboxFor = who(); try { outbox = JSON.parse(localStorage.getItem(boxKey()) || "[]"); } catch (e) { outbox = []; } }
  return outbox;
}
function saveBox() { try { if (box().length) localStorage.setItem(boxKey(), JSON.stringify(box())); else localStorage.removeItem(boxKey()); } catch (e) {} renderSync(); }
// A lost connection (or a busy server) is worth retrying; a refusal (the entry is gone, say) is not.
const retryable = (e) => !navigator.onLine || !e || !e.status || e.status >= 500 || e.status === 408 || e.status === 429;
const localId = () => "local-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const isLocal = (id) => String(id).startsWith("local-");
function queued() {
  saveBox(); scheduleFlush(navigator.onLine ? 4000 : 30000);
  if (!toldOffline) { toldOffline = true; toast("Saved on this device. It goes to your account when you're back online.", false); }
}
async function saveInsert(data) {
  if (!box().length && navigator.onLine) { try { return await insertItem(COL, data); } catch (e) { if (!retryable(e)) throw e; } }
  const id = localId(); box().push({ op: "insert", id, data: pack(data) }); queued();
  return { _id: id, ...data };
}
async function savePatch(id, fields) {
  const ins = isLocal(id) && box().find((o) => o.op === "insert" && o.id === id);
  if (ins) { Object.assign(ins.data, pack(fields)); saveBox(); return; } // not sent yet: just send the newer version
  if (!box().length && navigator.onLine) { try { await patchItemFields(COL, id, fields); return; } catch (e) { if (!retryable(e)) throw e; } }
  box().push({ op: "patch", id, data: pack(fields) }); queued();
}
async function saveRemove(id) {
  if (isLocal(id)) { outbox = box().filter((o) => o.id !== id); saveBox(); return; } // never reached the account: just forget it
  if (!box().length && navigator.onLine) { try { await removeItem(COL, id); return; } catch (e) { if (e && e.status === 404) return; if (!retryable(e)) throw e; } }
  box().push({ op: "remove", id }); queued();
}
async function flush() {
  if (flushing || !box().length || !navigator.onLine) return;
  flushing = true; clearTimeout(retryTimer);
  try {
    while (box().length) {
      const o = box()[0];
      try {
        if (o.op === "insert") {
          const it = await insertItem(COL, unpack(o.data)), was = o.id;
          // the account's id replaces the device's stand-in, on screen and in the changes still waiting
          st.sessions.forEach((x) => { if (x.id === was) x.id = it._id; });
          box().forEach((later) => { if (later.id === was) later.id = it._id; });
        } else if (o.op === "patch") await patchItemFields(COL, o.id, unpack(o.data));
        else await removeItem(COL, o.id);
      } catch (e) {
        if (retryable(e)) { scheduleFlush(30000); return; }
        // refused for good (for example the entry was deleted on another device): skip it
      }
      box().shift(); saveBox();
    }
    toldOffline = false;
    toast("Back online. Everything is saved to your account.", false);
    keepSnapshot();
  } finally { flushing = false; renderSync(); }
}
function scheduleFlush(ms) { clearTimeout(retryTimer); retryTimer = setTimeout(flush, ms); }
addEventListener("online", () => flush());
document.addEventListener("visibilitychange", () => { if (!document.hidden) flush(); });
// Changes still waiting, applied on top of what the account sent, so the page always shows them.
function applyBox(list) {
  for (const o of box()) {
    if (o.op === "insert") { if (!list.some((x) => x.id === o.id)) list.push(norm({ _id: o.id, ...unpack(o.data) })); }
    else if (o.op === "remove") list = list.filter((x) => x.id !== o.id);
    else { const x = list.find((y) => y.id === o.id); if (x) { const d = unpack(o.data), n = norm({ _id: x.id, category: d.category ?? x.c, title: d.title ?? x.title, startedAt: d.startedAt ?? new Date(x.s), endedAt: "endedAt" in d ? d.endedAt : (x.e ? new Date(x.e) : null), minutes: d.minutes ?? x.m, running: "running" in d ? d.running : x.running, source: x.source, planned: x.planned }); Object.assign(x, n); } }
  }
  return list;
}
function keepSnapshot() { const id = who(); if (!id) return; try { localStorage.setItem(SNAP, JSON.stringify({ id, at: Date.now(), sessions: st.sessions.filter((x) => !isLocal(x.id)) })); } catch (e) {} }
function renderSync() {
  const n = (outbox || []).length; let el = $("#trk-sync");
  if (!n) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement("p"); el.id = "trk-sync"; el.className = "trk-sync"; el.setAttribute("role", "status"); const app = $("#trk-app"); if (!app) return; app.prepend(el); }
  el.textContent = `${n} ${n === 1 ? "change is" : "changes are"} saved on this device and will go to your account when you're back online.`;
}
async function stopTimer(x, at = Date.now()) {
  const minutes = Math.round((at - x.s) / MIN);
  if (minutes < 1) { await saveRemove(x.id); st.sessions = st.sessions.filter((y) => y.id !== x.id); return; }
  await savePatch(x.id, { endedAt: new Date(at), minutes, running: false });
  Object.assign(x, { e: at, m: minutes, running: false });
}
function startOrStop() {
  const c = st.sel, r = running();
  const len = r && r.c === c ? 0 : st.len;
  if (len && "Notification" in window && Notification.permission === "default") Notification.requestPermission().catch(() => {});
  write(async () => {
    if (r) { await stopTimer(r); if (r.c === c) return; }
    const title = ($("#t-title")?.value || "").trim().slice(0, 80);
    const data = { category: c, title, startedAt: new Date(), running: true, source: "timer" };
    if (len) data.planned = len;
    const it = await saveInsert(data);
    st.sessions.push(norm(it));
  }, r && r.c === c ? `${cat(c).name} stopped.` : len ? `${cat(c).name} block of ${fmtShort(len)} started.` : `${cat(c).name} timer started.`);
}
// A timed block stops itself at its planned end (also when the page was closed in the meantime).
let finishing = false;
function finishExpiredBlock() {
  const r = running();
  if (!r || !r.planned || finishing || st.busy || Date.now() < r.s + r.planned * MIN) return;
  finishing = true;
  const end = r.s + r.planned * MIN, name = cat(r.c).name;
  write(async () => { await stopTimer(r, end); }).finally(() => { finishing = false; });
  const msg = `${name} block done · ${fmtShort(r.planned)} saved.`;
  toast(msg, false); announce(msg);
  if (!document.hidden) return;
  try { if ("Notification" in window && Notification.permission === "granted") new Notification("Hourmark", { body: msg, icon: "/favicon-32.png" }); } catch (e) {}
}
function quickLog(m) {
  const c = st.sel, now = Date.now();
  const title = ($("#t-title")?.value || "").trim().slice(0, 80);
  write(async () => {
    const it = await saveInsert({ category: c, title, startedAt: new Date(now - m * MIN), endedAt: new Date(now), minutes: m, running: false, source: "quick" });
    st.sessions.push(norm(it));
  }, `Logged ${fmtHM(m)} of ${cat(c).name}.`);
}
function logGame(form) {
  const err = form.querySelector(".form-err");
  const game = form.game.value.trim(), h = Number(form.hours.value || 0), mi = Number(form.mins.value || 0), day = form.day.value;
  const minutes = Math.round(h * 60 + mi);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const picked = day ? new Date(day + "T00:00:00") : null;
  const problems = [];
  if (!game) problems.push("Enter the game you played.");
  if (mi > 59 || mi < 0) problems.push("Minutes go from 0 to 59.");
  else if (!(minutes >= 1 && minutes <= 1440) || h < 0) problems.push("Enter a playtime between 1 minute and 24 hours.");
  if (!picked || isNaN(picked) || picked > today || today - picked > 365 * DAY) problems.push("Pick a date from the past year, up to today.");
  err.textContent = problems.join(" ");
  if (problems.length) { (game ? form.hours : form.game).focus(); return; }
  const end = picked.getTime() === today.getTime() ? Date.now() : picked.getTime() + 20 * 3600000;
  write(async () => {
    const it = await saveInsert({ category: "gaming", title: game.slice(0, 60), startedAt: new Date(end - minutes * MIN), endedAt: new Date(end), minutes, running: false, source: "manual" });
    st.sessions.push(norm(it));
    form.reset(); form.day.value = isoDay(Date.now());
  }, `Logged ${fmtHM(minutes)} of ${game}.`);
}
function removeEntry(id) {
  const x = st.sessions.find((y) => y.id === id); if (!x) return;
  write(async () => {
    await saveRemove(id);
    st.sessions = st.sessions.filter((y) => y.id !== id);
    lastRemoved = x;
    toast(`Removed ${x.title || cat(x.c).name}.`, true);
  });
}
function undoRemove() {
  const x = lastRemoved; lastRemoved = null; hideToast(); if (!x) return;
  write(async () => {
    const it = await saveInsert({ category: x.c, title: x.title, startedAt: new Date(x.s), endedAt: x.e ? new Date(x.e) : null, minutes: x.m, running: false, source: x.source });
    st.sessions.push(norm(it));
  }, "Entry restored.");
}

// ---------- Edit an entry ----------
const dlg = $("#edit-dlg"), ef = $("#edit-form");
function openEdit(id) {
  const x = st.sessions.find((y) => y.id === id); if (!x || x.running) return;
  editing = { id, c: x.c };
  ef.reset(); $("#edit-err").textContent = "";
  ef.title.value = x.title; ef.day.value = isoDay(x.s); ef.start.value = hhmm(x.s);
  const m = Math.round(x.m || ((x.e || x.s) - x.s) / MIN);
  ef.hours.value = Math.floor(m / 60) || ""; ef.mins.value = m % 60 || (m >= 60 ? "0" : "");
  ef.day.max = isoDay(Date.now()); ef.day.min = isoDay(addDays(startOfDay(Date.now()), -365));
  drawEditCats(); dlg.showModal(); setTimeout(() => ef.title.focus(), 30);
}
function drawEditCats() {
  $("#edit-cats").innerHTML = `<legend class="lbl">Category</legend>` + CATS.map((c) => `<button type="button" role="radio" aria-checked="${editing.c === c.id}" data-editcat="${c.id}" style="--cat:${catVar(c.id)}"><svg aria-hidden="true"><use href="#${c.icon}"/></svg>${c.name}</button>`).join("");
}
ef.addEventListener("submit", (e) => {
  e.preventDefault();
  const x = st.sessions.find((y) => y.id === editing.id); if (!x) { dlg.close(); return; }
  const h = Number(ef.hours.value || 0), mi = Number(ef.mins.value || 0), minutes = Math.round(h * 60 + mi);
  const start = new Date(`${ef.day.value}T${ef.start.value || "00:00"}:00`).getTime();
  const title = ef.title.value.trim().slice(0, editing.c === "gaming" ? 60 : 80);
  const problems = [];
  if (editing.c === "gaming" && !title) problems.push("Enter the game you played.");
  if (mi > 59 || mi < 0) problems.push("Minutes go from 0 to 59.");
  else if (!(minutes >= 1 && minutes <= 1440) || h < 0) problems.push("Enter a length between 1 minute and 24 hours.");
  if (isNaN(start)) problems.push("Pick a date and start time.");
  else if (start + minutes * MIN > Date.now() + MIN) problems.push("That ends in the future. Pick an earlier time.");
  else if (Date.now() - start > 366 * DAY) problems.push("Pick a date from the past year.");
  $("#edit-err").textContent = problems.join(" ");
  if (problems.length) return;
  const end = start + minutes * MIN, c = editing.c;
  dlg.close();
  write(async () => {
    await savePatch(x.id, { category: c, title, startedAt: new Date(start), endedAt: new Date(end), minutes });
    Object.assign(x, { c, title, s: start, e: end, m: minutes });
  }, "Entry updated.");
});
dlg.addEventListener("click", (e) => {
  if (e.target === dlg || e.target.closest("[data-close]")) { dlg.close(); return; }
  const b = e.target.closest("[data-editcat]"); if (b) { editing.c = b.dataset.editcat; drawEditCats(); }
});

// ---------- Rendering ----------
function renderCats(now = Date.now()) {
  const day = startOfDay(now), r = running();
  $("#cats").innerHTML = CATS.map((c) => `<button class="cat-btn" type="button" data-cat="${c.id}" aria-pressed="${st.sel === c.id}" style="--cat:${catVar(c.id)}"${st.busy ? " disabled" : ""}>
    <span class="dot"><svg aria-hidden="true"><use href="#${c.icon}"/></svg></span><span>${c.name}</span>${r && r.c === c.id ? '<span class="live" aria-label="running"></span>' : ""}
    <span class="t">${fmtHM(minutesIn(c.id, day, day + DAY, now))}</span></button>`).join("");
}
function renderPanel(force) {
  const c = cat(st.sel), r = running();
  const key = c.id + "|" + (r ? r.id + r.planned : "") + "|" + st.busy + "|" + st.len;
  if (!force && panelFor === key) return;
  panelFor = key;
  const panel = $("#panel");
  panel.style.setProperty("--cat", catVar(c.id));
  if (c.manual) {
    const keep = panel.querySelector("#g-form") && panel.dataset.kind === "gaming";
    panel.dataset.kind = "gaming";
    if (!keep) {
      panel.innerHTML = (desk ? `<div class="notice notice-app" role="note"><svg aria-hidden="true"><use href="#i-gaming"/></svg><div><strong>Games are tracked automatically.</strong><p id="desk-line">Checking for games…</p><button type="button" class="textbtn" data-desk-settings>Manage games</button></div></div><p class="quick-label">Played somewhere else? Log it by hand.</p>`
        : `<div class="notice notice-warn" role="note"><svg aria-hidden="true"><use href="#i-gaming"/></svg><div><strong>Game time is typed in by you.</strong><p>A website can't see which games are running. On a Windows PC, the Hourmark app tracks them for you. Otherwise, log your playtime here.</p><a class="textbtn" href="/download.html">Get the Windows app</a></div></div>`) + `
      <form id="g-form" novalidate>
        <div class="form-err" role="alert"></div>
        <div class="field"><label for="g-game">Game</label><input class="input" id="g-game" name="game" type="text" maxlength="60" autocomplete="off" required></div>
        <fieldset class="g-row"><legend>Playtime</legend>
          <div class="field"><label for="g-hours">Hours</label><input class="input" id="g-hours" name="hours" type="number" inputmode="numeric" min="0" max="24" step="1" placeholder="0"></div>
          <div class="field"><label for="g-mins">Minutes</label><input class="input" id="g-mins" name="mins" type="number" inputmode="numeric" min="0" max="59" step="1" placeholder="0"></div>
        </fieldset>
        <div class="field"><label for="g-day">Date</label><input class="input" id="g-day" name="day" type="date" required></div>
        <button class="btn btn-start" type="submit">Log playtime</button>
      </form>`;
      const f = $("#g-form"); f.day.value = isoDay(Date.now()); f.day.max = isoDay(Date.now());
      renderDesk();
    }
    const btn = panel.querySelector("button[type=submit]");
    btn.disabled = st.busy; btn.textContent = st.busy ? "Saving…" : "Log playtime";
    return;
  }
  panel.dataset.kind = "timer";
  const mine = r && r.c === c.id;
  const label = mine ? `Stop ${c.name}` : r ? `Switch to ${c.name}` : st.len ? `Start a ${fmtShort(st.len)} block` : `Start ${c.name}`;
  const prevTitle = $("#t-title")?.value || "";
  panel.innerHTML = `<div class="timer">
    <div class="timer-cat">${mine ? esc(r.title ? `${c.name} · ${r.title}` : `${c.name} · started ${fmtTime(r.s)}`) : esc(c.name)}</div>
    <div class="timer-time" id="t-time">${mine ? fmtClock(Date.now() - r.s) : "00:00:00"}</div>
    ${mine && r.planned ? `<div class="blk-prog" aria-hidden="true"><i id="t-prog"></i></div><p class="blk-note">${fmtShort(r.planned)} block · ends at ${fmtTime(r.s + r.planned * MIN)}</p>` : ""}
    ${mine ? "" : `<label class="sr" for="t-title">${esc(c.ask)}</label><input class="input t-title" id="t-title" type="text" maxlength="80" autocomplete="off" placeholder="${esc(c.ask)} (optional)" value="${esc(prevTitle)}">
    <div class="seg" role="radiogroup" aria-label="How long">${BLOCKS.map(([m, l]) => `<button type="button" role="radio" aria-checked="${st.len === m}" data-len="${m}">${l}</button>`).join("")}</div>`}
    <button class="btn btn-start" type="button" id="t-start"${st.busy ? " disabled" : ""}><svg aria-hidden="true"><use href="#${mine ? "i-stop" : "i-play"}"/></svg>${st.busy ? "Saving…" : label}</button>
    <p class="quick-label">Or log time that already happened</p>
    <div class="quick" id="quick"><button type="button" data-min="15"${st.busy ? " disabled" : ""}>+15m</button><button type="button" data-min="30"${st.busy ? " disabled" : ""}>+30m</button><button type="button" data-min="60"${st.busy ? " disabled" : ""}>+1h</button></div>
  </div>`;
  tickProgress();
}
function renderRange(now = Date.now()) {
  const { from, end } = range(now), month = st.view === "month", cur = isCurrent(), ins = st.view === "insights";
  document.querySelectorAll("[data-view]").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.view === st.view)));
  for (const el of [$("#wk-chart"), $("#month"), $("#review"), document.querySelector(".app-main > .stats"), document.querySelector(".app-main > .log")]) if (el) el.hidden = ins;
  const insEl = $("#insights"); if (insEl) insEl.hidden = !ins;
  if (ins) { $("#trk-range").textContent = "Insights · the last year"; $("#wk-prev").disabled = true; $("#wk-next").disabled = true; return; }
  if (month) $("#trk-range").textContent = `${cur ? "This month · " : ""}${fmtDay(from, { month: "long", year: "numeric" })}`;
  else {
    const label = st.week === 0 ? "This week" : st.week === 1 ? "Last week" : `Week of ${fmtDay(from)}`;
    $("#trk-range").textContent = `${label} · ${fmtDay(from)} – ${fmtDay(end)}`;
  }
  $("#wk-prev").disabled = addDays(from, -1) < windowStart();
  $("#wk-next").disabled = cur;
  $("#wk-prev").setAttribute("aria-label", month ? "Previous month" : "Previous week");
  $("#wk-next").setAttribute("aria-label", month ? "Next month" : "Next week");
  document.querySelectorAll("[data-view]").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.view === st.view)));
  const span = month ? "month" : "week";
  const k = document.querySelector("#s-week")?.closest(".stat")?.querySelector(".k"); if (k) k.textContent = `${cur ? "This" : "That"} ${span}`;
  const gd = document.querySelector("#s-games + .d"); if (gd) gd.textContent = desk ? `${cur ? "this" : "that"} ${span}` : `typed in ${cur ? "this" : "that"} ${span}`;
  $("#wk-chart").hidden = month; $("#month").hidden = !month; $("#review").hidden = month;
}
function renderStats(now = Date.now()) {
  const { from, to } = range(now);
  const week = minutesIn(null, from, to, now), focus = minutesIn("focus", from, to, now), games = minutesIn("gaming", from, to, now);
  $("#s-week").textContent = fmtHM(week);
  $("#s-focus").textContent = week ? Math.round(focus / week * 100) + "%" : "0%";
  $("#s-games").textContent = fmtHM(games);
}
function renderChart(now = Date.now()) {
  const { from } = range(now), today = startOfDay(now), cols = [];
  for (let i = 0; i < 7; i++) {
    const d = addDays(from, i);
    const per = CATS.map((c) => ({ c: c.id, m: minutesIn(c.id, d, addDays(d, 1), now) }));
    cols.push({ d, per, total: per.reduce((a, b) => a + b.m, 0) });
  }
  const maxH = Math.max(4, Math.ceil(Math.max(...cols.map((c) => c.total)) / 60 / 2) * 2);
  let grid = '<div class="grid-lines" aria-hidden="true">';
  for (let h = 0; h <= maxH; h += 2) grid += `<div style="bottom:${(h / maxH * 100).toFixed(2)}%"><span>${h}h</span></div>`;
  $("#chart").innerHTML = grid + "</div>" + cols.map((col) => {
    const dayName = new Date(col.d).toLocaleDateString([], { weekday: "long" });
    const parts = col.per.filter((p) => p.m >= 1).map((p) => `${cat(p.c).name} ${fmtHM(p.m)}`);
    return `<div class="col${col.d === today ? " today" : ""}" tabindex="0" role="img" aria-label="${esc(dayName)}: ${fmtHM(col.total)} total. ${esc(parts.join(", "))}">
      <div class="tip"><strong>${esc(dayName)} · ${fmtHM(col.total)}</strong><br>${parts.map(esc).join("<br>") || "Nothing logged"}</div>
      <div class="stack" style="height:${(col.total / 60 / maxH * 100).toFixed(2)}%">${col.per.filter((p) => p.m > 0).map((p) => `<span style="height:${(p.m / col.total * 100).toFixed(2)}%;background:${catVar(p.c)}"></span>`).join("")}</div></div>`;
  }).join("");
  $("#days").innerHTML = cols.map((c) => `<span class="${c.d === today ? "today" : ""}">${c.d === today ? "Today" : new Date(c.d).toLocaleDateString([], { weekday: "short" })}</span>`).join("");
}
// A calm calendar of the month: each day is shaded by how much was tracked, with a thin line
// showing the mix of categories. Picking a day lists its entries below.
const LEVELS = [0, 60, 120, 240];
function renderMonth(now = Date.now()) {
  const el = $("#month"); if (!el) return;
  const { from, to } = range(now), today = startOfDay(now);
  const days = [];
  for (let d = from; d < to; d = addDays(d, 1)) {
    const per = CATS.map((c) => ({ c: c.id, m: minutesIn(c.id, d, addDays(d, 1), now) }));
    days.push({ d, per, total: per.reduce((a, b) => a + b.m, 0), future: d > today });
  }
  const lead = (new Date(from).getDay() + 6) % 7; // weeks start on Monday
  const names = [];
  for (let i = 0; i < 7; i++) names.push(new Date(2024, 0, 1 + i).toLocaleDateString([], { weekday: "narrow" }));
  const cells = Array.from({ length: lead }, () => '<span class="cal-pad" aria-hidden="true"></span>').concat(days.map((x) => {
    const lvl = x.total < 1 ? 0 : LEVELS.filter((l) => x.total >= l).length;
    const parts = x.per.filter((p) => p.m >= 1).map((p) => `${cat(p.c).name} ${fmtHM(p.m)}`);
    const label = `${fmtDay(x.d, { weekday: "long", month: "long", day: "numeric" })}: ${x.future ? "not here yet" : x.total < 1 ? "nothing tracked" : fmtHM(x.total) + ". " + parts.join(", ")}`;
    const mix = x.total >= 1 ? `<span class="cal-mix" aria-hidden="true">${x.per.filter((p) => p.m > 0).map((p) => `<i style="width:${(p.m / x.total * 100).toFixed(2)}%;background:${catVar(p.c)}"></i>`).join("")}</span>` : "";
    return `<button type="button" class="cal-day lv${lvl}${x.d === today ? " today" : ""}" data-day="${x.d}" aria-pressed="${st.day === x.d}" aria-label="${esc(label)}"${x.future ? " disabled" : ""}><span class="cal-n">${new Date(x.d).getDate()}</span><span class="cal-t">${x.total >= 1 ? fmtShort(x.total) : ""}</span>${mix}</button>`;
  }));
  // Month summary
  const past = days.filter((x) => !x.future), total = past.reduce((a, x) => a + x.total, 0);
  const tracked = past.filter((x) => x.total >= 1).length;
  const best = past.reduce((b, x) => (!b || x.total > b.total ? x : b), null);
  const per = CATS.map((c) => ({ ...c, m: minutesIn(c.id, from, to, now) })).filter((p) => p.m >= 1).sort((a, b) => b.m - a.m);
  const summary = total < 1 ? `<p class="mo-empty">${isCurrent() ? "Nothing tracked yet this month. Each day you track fills in here." : "Nothing was tracked that month."}</p>`
    : `<dl class="mo-sum"><div><dt>Daily average</dt><dd>${fmtHM(total / Math.max(1, past.length))}</dd></div><div><dt>Days tracked</dt><dd>${tracked} of ${past.length}</dd></div><div><dt>Biggest day</dt><dd>${best ? `${fmtDay(best.d)} · ${fmtShort(best.total)}` : "–"}</dd></div></dl>
      <div class="rv-bar" aria-hidden="true">${per.map((p) => `<span style="width:${(p.m / total * 100).toFixed(2)}%;background:${catVar(p.id)}"></span>`).join("")}</div>
      <ul class="mo-legend">${per.map((p) => `<li><i style="background:${catVar(p.id)}"></i>${esc(p.name)} <span>${fmtHM(p.m)}</span></li>`).join("")}</ul>`;
  el.innerHTML = `<div class="chart-head"><h3>Your month</h3><span class="eyebrow" style="font-size:.7rem">Pick a day to see its entries</span></div>
    <div class="cal" role="group" aria-label="Days of ${esc(fmtDay(from, { month: "long" }))}">${names.map((n) => `<span class="cal-wd" aria-hidden="true">${esc(n)}</span>`).join("")}${cells.join("")}</div>
    <div class="cal-key" aria-hidden="true">Less<i class="lv0"></i><i class="lv1"></i><i class="lv2"></i><i class="lv3"></i><i class="lv4"></i>More</div>
    ${summary}`;
}
function renderPeriod(now = Date.now()) { if (st.view === "month") renderMonth(now); else renderChart(now); }
function renderGoal(now = Date.now()) {
  const el = $("#goal"); if (!el) return;
  const day = startOfDay(now), done = minutesIn("study", day, day + DAY, now) + minutesIn("focus", day, day + DAY, now);
  const pct = Math.min(1, done / st.goal), C = 2 * Math.PI * 22;
  el.innerHTML = `<svg class="goal-ring" viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="22" class="g-track"/><circle cx="28" cy="28" r="22" class="g-val" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - pct)).toFixed(1)}"/></svg>
    <div class="goal-txt"><strong>${done >= st.goal ? "Daily goal reached" : "Daily goal"}</strong><span><span data-goal-done>${fmtHM(done)}</span> of studies and focus today, out of ${fmtShort(st.goal)}.</span></div>
    <label class="sr" for="goal-sel">Daily goal</label><select class="goal-sel" id="goal-sel">${GOALS.map((m) => `<option value="${m}"${m === st.goal ? " selected" : ""}>${fmtShort(m)}</option>`).join("")}</select>`;
}
function renderLog(now = Date.now()) {
  const { from, to } = range(now), today = startOfDay(now);
  if (st.view === "month") {
    if (st.day === null || st.day < from || st.day >= to) {
      $("#log-h").textContent = "Entries";
      $("#log").innerHTML = `<li class="empty">Pick a day in the calendar to see what you tracked.</li>`;
      return;
    }
    const d = st.day, items = st.sessions.filter((x) => (x.s >= d && x.s < addDays(d, 1)) || (d === today && x.running)).sort((a, b) => b.s - a.s);
    $("#log-h").textContent = `Entries on ${fmtDay(d, { weekday: "long", month: "long", day: "numeric" })}`;
    if (!items.length) { $("#log").innerHTML = `<li class="empty">${d === today ? "Nothing tracked yet today." : "Nothing was tracked that day."}</li>`; return; }
    return logRows(items, now, today);
  }
  const items = st.sessions.filter((x) => (x.s >= from && x.s < to) || (st.week === 0 && x.running)).sort((a, b) => b.s - a.s);
  $("#log-h").textContent = st.week === 0 ? "This week's entries" : "Entries that week";
  if (!items.length) {
    $("#log").innerHTML = `<li class="empty">${st.week === 0 ? "Nothing tracked yet this week. Start a timer, use +15m, or log a game to see your week fill in." : "Nothing was tracked that week."}</li>`;
    return;
  }
  logRows(items, now, today);
}
function logRows(items, now, today) {
  let html = "", lastDay = null;
  for (const x of items) {
    const d = startOfDay(x.s);
    if (d !== lastDay) {
      lastDay = d;
      const dayTotal = items.filter((y) => startOfDay(y.s) === d).reduce((a, y) => a + minutesOf(y, now), 0);
      html += `<li class="day-h"><span>${d === today ? "Today" : d === addDays(today, -1) ? "Yesterday" : fmtDay(d, { weekday: "long", month: "short", day: "numeric" })}</span><span class="day-t">${fmtHM(dayTotal)}</span></li>`;
    }
    const c = cat(x.c);
    const range_ = x.running ? `since ${fmtTime(x.s)}${x.planned ? ` · ${fmtShort(x.planned)} block` : ""}` : x.source === "manual" ? "typed in" : x.source === "desktop" ? `${fmtTime(x.s)}–${fmtTime(x.e || x.s)} · detected` : `${fmtTime(x.s)}–${fmtTime(x.e || x.s)}`;
    const label = esc(c.name) + (x.title ? ", " + esc(x.title) : "");
    html += `<li><i style="background:${catVar(x.c)}"></i><span class="entry"><span>${esc(c.name)}${x.running ? ' <span class="muted">· running</span>' : ""}</span>${x.title ? `<span class="entry-title">${esc(x.title)}</span>` : ""}</span><span class="when">${range_}</span><span class="dur"${x.running ? ' data-live="1"' : ""}>${fmtHM(minutesOf(x, now))}</span>${x.running ? '<span style="width:68px"></span>' : `<button type="button" data-edit="${esc(x.id)}" aria-label="Edit ${label}"${st.busy ? " disabled" : ""}><svg aria-hidden="true"><use href="#i-edit"/></svg></button><button type="button" data-rm="${esc(x.id)}" aria-label="Remove ${label}"${st.busy ? " disabled" : ""}><svg aria-hidden="true"><use href="#i-x"/></svg></button>`}</li>`;
  }
  $("#log").innerHTML = html;
}
// A short, plain-language review of the week being looked at, written from the member's own data.
function renderReview(now = Date.now()) {
  const el = $("#review"); if (!el) return;
  const { from, to, end } = range(now);
  const per = CATS.map((c) => ({ ...c, m: minutesIn(c.id, from, to, now) })).sort((a, b) => b.m - a.m);
  const total = per.reduce((a, b) => a + b.m, 0);
  const head = `<p class="eyebrow">${st.week === 0 ? "Your week so far" : "Your review of that week"}</p>`;
  if (total < 30) {
    el.innerHTML = head + `<h3>Your weekly review appears here.</h3><p>Track at least half an hour and Hourmark writes you a short summary of where your time went, compared with the week before.</p>`;
    return;
  }
  const get = (id) => per.find((p) => p.id === id).m;
  const prev = minutesIn(null, addDays(from, -7), from, now);
  const top = per[0], deep = get("focus") + get("study");
  let best = null;
  for (let i = 0; i < 7; i++) { const d = addDays(from, i), m = minutesIn("focus", d, addDays(d, 1), now) + minutesIn("study", d, addDays(d, 1), now); if (!best || m > best.m) best = { d, m }; }
  const gameDays = new Set(st.sessions.filter((x) => x.c === "gaming" && x.s >= from && x.s < to).map((x) => startOfDay(x.s))).size;
  const lines = [];
  lines.push(`Most of it went to <mark>${top.name === "YouTube" ? "YouTube" : top.name.toLowerCase()}</mark>, at ${fmtHM(top.m)}. Studies and focus together came to ${fmtHM(deep)}, about ${Math.round(deep / total * 100)}% of everything you tracked.`);
  if (best && best.m >= 15) lines.push(`Your deepest day was <mark>${fmtDay(best.d, { weekday: "long" })}</mark>, with ${fmtHM(best.m)} of studies and focus.${get("gaming") >= 15 ? ` Gaming took ${fmtHM(get("gaming"))} over ${gameDays} day${gameDays === 1 ? "" : "s"}.` : ""}`);
  else if (get("gaming") >= 15) lines.push(`Gaming took ${fmtHM(get("gaming"))} over ${gameDays} day${gameDays === 1 ? "" : "s"}.`);
  if (prev >= 30) { const diff = total - prev, pct = Math.round(Math.abs(diff) / prev * 100); lines.push(pct < 8 ? `That's about the same as the week before (${fmtHM(prev)}).` : `That's ${pct}% ${diff > 0 ? "more" : "less"} than the week before, which had ${fmtHM(prev)}.`); }
  const yt = get("youtube"), tip = yt / total > 0.18 ? `YouTube was ${Math.round(yt / total * 100)}% of your week. Next week, try picking one or two videos on purpose instead of letting autoplay choose.`
    : get("gaming") > deep && get("gaming") >= 60 ? `Gaming outweighed studies and focus this time. If that's not what you wanted, try a 25-minute focus block before you play.`
    : best && best.m >= 30 ? `Something worked on ${fmtDay(best.d, { weekday: "long" })}. Try protecting the same hours next week.`
    : `A short 25-minute focus block a day is an easy way to build momentum next week.`;
  el.innerHTML = head + `<h3>You tracked ${fmtHM(total)} ${st.week === 0 ? "in the last 7 days" : `from ${fmtDay(from)} to ${fmtDay(end)}`}.</h3>
    <div class="rv-bar" aria-hidden="true">${per.filter((p) => p.m > 0).map((p) => `<span style="width:${(p.m / total * 100).toFixed(2)}%;background:${catVar(p.id)}"></span>`).join("")}</div>
    ${lines.map((l) => `<p>${l}</p>`).join("")}<p class="rv-tip"><strong>One idea:</strong> ${tip}</p>`;
}
// ---------- First days: a short welcome card ----------
// Shown to new accounts (first two weeks) until its steps are done or it's hidden.
let installPrompt = null;
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installPrompt = e; renderWelcome(); });
window.addEventListener("appinstalled", () => { safeSet("hm-welcome-phone", "1"); installPrompt = null; renderWelcome(); });
const standalone = () => { try { return matchMedia("(display-mode: standalone)").matches || navigator.standalone === true; } catch { return false; } };
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const onPhone = () => { try { return matchMedia("(pointer: coarse)").matches && innerWidth < 900; } catch { return false; } };
const hideKey = () => "hm-welcome-hidden-" + (st.memberId || "");
function welcomeSteps() {
  const steps = [
    { id: "goal", done: st.goalSaved, title: "Pick a daily goal", text: "How much studies and focus time you'd like each day. You can change it any time.",
      act: `<label class="sr" for="wl-goal">Daily goal</label><select class="goal-sel" id="wl-goal">${GOALS.map((m) => `<option value="${m}"${m === st.goal ? " selected" : ""}>${fmtShort(m)} a day</option>`).join("")}</select>` },
    { id: "track", done: st.sessions.length > 0, title: "Track your first session", text: "Pick a category, then press Start. For time that already happened, use +15m or +30m." }
  ];
  if (!desk) {
    steps.push({ id: "app", done: safeGet("hm-welcome-app") === "1", title: "Get the Windows app", text: "It notices the games you play, so you don't have to type them in.",
      act: `<a class="btn btn-ghost btn-sm" href="/download.html" data-welcome-app>Download</a>` });
    const phone = standalone() || safeGet("hm-welcome-phone") === "1";
    steps.push({ id: "phone", done: phone, title: "Add Hourmark to your phone", text: installPrompt ? "Open it from your home screen like any other app." : isIOS() ? "In Safari, tap the Share button, then Add to Home Screen." : onPhone() ? "Open your browser's menu, then choose Add to Home screen." : "Open this page on your phone, then choose Add to Home screen in your browser's menu.",
      act: installPrompt ? `<button type="button" class="btn btn-ghost btn-sm" data-install>Add to home screen</button>` : "" });
  }
  return steps;
}
function renderWelcome() {
  const el = $("#welcome"); if (!el || !st.ready) return;
  const m = st.member, since = m ? toMs(m.memberSince || m._createdDate || m.createdDate) : null;
  const fresh = since ? Date.now() - since < 14 * DAY : st.sessions.length < 3;
  const steps = welcomeSteps(), left = steps.filter((s) => !s.done).length;
  if (!fresh || !left || safeGet(hideKey()) === "1") { el.hidden = true; el.innerHTML = ""; return; }
  const focused = document.activeElement && el.contains(document.activeElement) ? document.activeElement.id : "";
  el.hidden = false;
  el.innerHTML = `<div class="wl-head"><div><p class="eyebrow">Welcome to Hourmark</p><h2 id="wl-title">A few small steps to get set up</h2></div><button type="button" class="textbtn" data-welcome-hide>Hide</button></div>
    <ol class="wl-steps">${steps.map((s, i) => `<li class="${s.done ? "done" : ""}"><span class="wl-mark" aria-hidden="true">${s.done ? '<svg><use href="#i-check"/></svg>' : i + 1}</span><div class="wl-txt"><strong>${esc(s.title)}${s.done ? '<span class="sr"> (done)</span>' : ""}</strong><p>${esc(s.text)}</p></div>${s.done || !s.act ? "" : `<div class="wl-act">${s.act}</div>`}</li>`).join("")}</ol>`;
  if (focused) document.getElementById(focused)?.focus();
}

// While a timer runs, the browser tab shows it, so it can be seen from other tabs.
const BASE_TITLE = document.title;
function renderTitle(now = Date.now()) {
  const r = st.ready ? running() : null;
  let t = BASE_TITLE;
  if (r) t = r.planned ? `${fmtClock(Math.max(0, r.s + r.planned * MIN - now)).replace(/^00:/, "")} left · ${cat(r.c).name}` : `${fmtClock(now - r.s)} · ${cat(r.c).name}`;
  if (document.title !== t) document.title = t;
}

function renderAll() {
  const ms = getMemberState();
  const gate = $("#trk-gate"), app = $("#trk-app");
  if (ms.loading) { gate.hidden = false; app.hidden = true; gate.innerHTML = '<div class="skel" style="height:420px;border-radius:28px"></div>'; return; }
  if (!ms.loggedIn) {
    gate.hidden = false; app.hidden = true;
    gate.innerHTML = `<div class="acct-card" style="max-width:600px"><h2>Sign in to use your tracker</h2><p class="lede" style="font-size:1rem;margin-top:8px">Your tracker saves to your account, so your hours follow you to any device.</p><div class="acct-actions"><a class="btn btn-primary" href="/login.html?returnTo=/tracker.html">Sign in</a><a class="btn btn-ghost" href="/login.html?mode=signup&amp;returnTo=/tracker.html">Create an account</a></div></div>`;
    return;
  }
  if (!st.ready) {
    gate.hidden = false; app.hidden = true;
    gate.innerHTML = st.error ? `<div class="acct-card" style="max-width:600px"><p>${esc(st.error)}</p><div class="acct-actions"><button class="btn btn-primary" type="button" data-retry>Try again</button></div></div>` : '<div class="skel" style="height:420px;border-radius:28px"></div>';
    return;
  }
  gate.hidden = true; app.hidden = false;
  const now = Date.now();
  renderCats(now); renderPanel(); renderRange(now); renderGoal(now); renderWeekGoals(now);
  if (st.view === "insights") { renderIns(); loadOlder(); }
  else { renderStats(now); renderPeriod(now); renderReview(now); renderLog(now); }
  renderDesk(); renderWelcome(); renderTitle(now);
}
function tickProgress(now = Date.now()) {
  const r = running(), el = $("#t-prog");
  if (r && r.planned && el) el.style.width = Math.min(100, (now - r.s) / (r.planned * MIN) * 100).toFixed(2) + "%";
}

// ---------- Hourmark Windows app ----------
function renderDesk() {
  if (!desk) return;
  const s = deskStatus;
  const line = !s ? "Checking for games…"
    : !s.supported ? "Game detection works on Windows only."
    : s.paused ? "Game detection is paused. Turn it back on under Manage games."
    : s.playing.length ? "Playing " + s.playing.map((g) => `${g.name} since ${fmtTime(g.since)}`).join(", ") + ". It's saved here when you close the game."
    : "No game running. When you close a game, the session is saved here.";
  const el = $("#desk-line"); if (el) el.textContent = line;
  let chip = $("#desk-chip");
  if (!chip) {
    const head = document.querySelector(".trk-head > div");
    if (!head) return;
    chip = document.createElement("p"); chip.id = "desk-chip"; chip.className = "desk-chip";
    head.appendChild(chip);
  }
  const live = s && s.supported && !s.paused && s.playing.length;
  chip.innerHTML = `<span class="desk-dot${live ? " on" : ""}" aria-hidden="true"></span>${esc(live ? "Playing " + s.playing.map((g) => g.name).join(", ") : "Hourmark app · game detection " + (s && s.paused ? "paused" : "on"))}`;
}
let importing = false;
async function importDesktop(list) {
  if (!desk || !st.ready || importing || !Array.isArray(list) || !list.length) return;
  importing = true;
  const done = [];
  try {
    for (const s of list) {
      if (!s || !s.id || !s.title || !s.startedAt || !s.endedAt) continue;
      const dup = st.sessions.some((x) => x.source === "desktop" && x.title === s.title && Math.abs(x.s - s.startedAt) < 1000);
      if (!dup) {
        const it = await insertItem(COL, { category: "gaming", title: String(s.title).slice(0, 60), startedAt: new Date(s.startedAt), endedAt: new Date(s.endedAt), minutes: Math.max(1, Math.round(s.minutes)), running: false, source: "desktop" });
        st.sessions.push(norm(it));
      }
      done.push(s.id);
    }
  } catch (e) { /* not saved: the app keeps it queued and offers it again */ }
  importing = false;
  if (done.length) { desk.ack(done); announce(`Saved ${done.length} game session${done.length > 1 ? "s" : ""} from the Hourmark app.`); renderAll(); }
}
if (desk) {
  desk.onStatus((s) => { deskStatus = s; renderDesk(); });
  desk.onSessions(importDesktop);
  desk.hello().then((s) => { deskStatus = s; renderDesk(); }).catch(() => {});
}

// ---------- Events ----------
document.addEventListener("click", (e) => {
  const c = e.target.closest("[data-cat]"); if (c) { st.sel = c.dataset.cat; safeSet("hourmark-tracker-cat", st.sel); renderAll(); return; }
  if (e.target.closest("#t-start")) { startOrStop(); return; }
  const ln = e.target.closest("[data-len]"); if (ln) { st.len = Number(ln.dataset.len); safeSet("hourmark-tracker-len", String(st.len)); renderPanel(true); return; }
  const q = e.target.closest("[data-min]"); if (q) { quickLog(+q.dataset.min); return; }
  const ed = e.target.closest("[data-edit]"); if (ed) { openEdit(ed.dataset.edit); return; }
  const rm = e.target.closest("[data-rm]"); if (rm) { removeEntry(rm.dataset.rm); return; }
  const wk = e.target.closest("[data-week]");
  if (wk && !wk.disabled) {
    const step = wk.dataset.week === "prev" ? 1 : -1;
    if (st.view === "month") { st.month = Math.max(0, st.month + step); st.day = st.month === 0 ? startOfDay(Date.now()) : null; }
    else st.week = Math.max(0, st.week + step);
    renderAll(); return;
  }
  const vw = e.target.closest("[data-view]");
  if (vw) {
    st.view = ["month", "insights"].includes(vw.dataset.view) ? vw.dataset.view : "week"; safeSet("hourmark-tracker-view", st.view);
    // Open the month that holds the week being looked at.
    if (st.view === "month") { const a = new Date(), b = new Date(addDays(startOfDay(Date.now()), -7 * st.week)); st.month = Math.max(0, (a.getFullYear() - b.getFullYear()) * 12 + a.getMonth() - b.getMonth()); st.day = st.month === 0 ? startOfDay(Date.now()) : null; }
    renderAll(); return;
  }
  const ifl = e.target.closest("[data-ifilter]"); if (ifl) { st.ifilter = ifl.dataset.ifilter; renderIns(); return; }
  const gfl = e.target.closest("[data-gfilter]"); if (gfl) { st.gstatus = gfl.dataset.gfilter; renderIns(); return; }
  const gst = e.target.closest("[data-gst]"); if (gst) { const k = gst.dataset.gst, cur = (st.library[k] || {}).s; setGame(k, { s: cur === gst.dataset.gs ? "" : gst.dataset.gs }); return; }
  const dy = e.target.closest("[data-day]"); if (dy && !dy.disabled) { const d = Number(dy.dataset.day); st.day = st.day === d ? null : d; renderMonth(); renderLog(); return; }
  if (e.target.closest("[data-welcome-hide]")) { safeSet(hideKey(), "1"); renderWelcome(); announce("Welcome steps hidden."); return; }
  if (e.target.closest("[data-welcome-app]")) safeSet("hm-welcome-app", "1");
  if (e.target.closest("[data-install]") && installPrompt) {
    const p = installPrompt; installPrompt = null;
    p.prompt(); (p.userChoice || Promise.resolve({})).then((c) => { if (c.outcome === "accepted") safeSet("hm-welcome-phone", "1"); renderWelcome(); });
    return;
  }
  if (e.target.closest("[data-retry]")) { load(); return; }
  if (e.target.closest("[data-desk-settings]") && desk) { desk.openSettings(); return; }
  if (e.target.closest("#toast-undo")) undoRemove();
});
document.addEventListener("change", (e) => {
  if (e.target.dataset && e.target.dataset.ghours !== undefined) {
    const t = e.target, v = t.value.trim(), h = Math.round(Number(v));
    if (v && !(h >= 1 && h <= 5000)) { t.value = (st.library[t.dataset.ghours] || {}).h || ""; return; }
    t.blur(); setGame(t.dataset.ghours, { h: v ? h : 0 }); return;
  }
  if (e.target.id !== "goal-sel" && e.target.id !== "wl-goal") return;
  st.goal = Number(e.target.value); st.goalSaved = true; renderGoal(); renderWelcome();
  if (st.memberId) saveProfile(st.memberId, { goal: st.goal }).then(() => announce("Daily goal saved.")).catch(() => toast("Your goal couldn't be saved to your account right now.", false));
});
document.addEventListener("submit", (e) => { if (e.target.id === "g-form") { e.preventDefault(); logGame(e.target); } });

let toastTimer;
function toast(msg, undo) { $("#toast-msg").textContent = msg; $("#toast-undo").hidden = !undo; $("#toast").classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(hideToast, 5000); }
function hideToast() { $("#toast").classList.remove("show"); }
function announce(t) { $("#sr-status").textContent = t; }

setInterval(() => {
  if (!st.ready) return;
  finishExpiredBlock();
  renderTitle();
  if (document.hidden) return;
  const r = running(), now = Date.now();
  if (r) {
    const t = $("#t-time"); if (t && st.sel === r.c) t.textContent = fmtClock(now - r.s);
    document.querySelectorAll("[data-live]").forEach((el) => { el.textContent = fmtHM((now - r.s) / MIN); });
    tickProgress(now);
  }
}, 1000);
setInterval(() => { if (!document.hidden && st.ready && running()) { renderCats(); renderStats(); renderPeriod(); renderGoal(); renderWeekGoals(); } }, 30000);

subscribeMember((s) => {
  st.member = s.member || null;
  if (!s.loading && s.loggedIn && loadedFor !== "member") { loadedFor = "member"; load(); }
  if (!s.loading && s.member && st.memberId !== s.member.id) loadGoal(s.member.id);
  renderAll();
});
const first = getMemberState();
st.member = first.member || null;
if (st.view === "month") st.day = startOfDay(Date.now());
if (!first.loading && first.loggedIn) { loadedFor = "member"; load(); }
// Signed in on this device: ask for the sessions now, while the sign-in is still being confirmed, instead
// of after it. Nothing shows until it's confirmed (renderAll checks), and a sign-in that turns out to be
// stale just shows the sign-in card as before.
else if (first.loading && (() => { try { return loggedInHint(); } catch (e) { return false; } })()) { loadedFor = "member"; load(); }
if (!first.loading && first.member) loadGoal(first.member.id);
renderAll();
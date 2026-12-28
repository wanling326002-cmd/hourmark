// Insights on the website, the same as the Hourmark app's Insights tab: streaks, a year of days, the last
// 7 days next to the 7 before, when in the day and week your time goes, and your games with their status
// (Playing, Finished, On hold, Dropped) and your own time to finish. The game library is kept in the
// member's profile ("library"), shared with the app.
const MIN = 60000, DAY = 86400000, YEAR = 364;
const CATS = [
  { id: "gaming", name: "Gaming" }, { id: "study", name: "Studies" }, { id: "focus", name: "Focus" },
  { id: "series", name: "Series" }, { id: "youtube", name: "YouTube" }
];
export const GSTATUS = [["playing", "Playing"], ["finished", "Finished"], ["hold", "On hold"], ["dropped", "Dropped"]];
const esc = (v) => String(v ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const startOfDay = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const addDays = (t, n) => { const d = new Date(t); d.setDate(d.getDate() + n); return d.getTime(); };
const isoDay = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const fmtHM = (m) => { m = Math.max(0, Math.round(m)); const h = Math.floor(m / 60), mm = m % 60; return h ? `${h}h ${String(mm).padStart(2, "0")}m` : `${mm}m`; };
const fmtShort = (m) => { m = Math.max(0, Math.round(m)); if (m < 60) return `${m}m`; const h = m / 60; return (h >= 10 ? Math.round(h) : Math.round(h * 10) / 10) + "h"; };
const FMTS = new Map();
const fmtDay = (t, o = { month: "short", day: "numeric" }) => { const k = JSON.stringify(o); let f = FMTS.get(k); if (!f) FMTS.set(k, (f = new Intl.DateTimeFormat([], o))); return f.format(t); };
const plural = (n, one) => `${n} ${n === 1 ? one : one + "s"}`;
const catName = (id) => (CATS.find((c) => c.id === id) || CATS[2]).name;
const gameKey = (t) => String(t || "").trim().toLowerCase();
const endOf = (x, now) => (x.running ? now : (x.e || x.s + (x.m || 0) * MIN));
/** Minutes of a session inside [from, to). */
const inside = (x, from, to, now) => { const s = Math.max(x.s, from), e = Math.min(endOf(x, now), to); return e > s ? (e - s) / MIN : 0; };
const sumIn = (list, from, to, now, id) => list.reduce((a, x) => (!id || x.c === id ? a + inside(x, from, to, now) : a), 0);

/** The library as the app keeps it: { "game name": { s: status, h: hours } }. */
export function cleanLibrary(raw) {
  let g = raw;
  if (typeof g === "string") { try { g = JSON.parse(g || "{}"); } catch (e) { g = null; } }
  const out = {};
  if (g && typeof g === "object") for (const [k, v] of Object.entries(g).slice(0, 1000)) {
    const key = gameKey(k).slice(0, 80);
    if (!key || !v || typeof v !== "object") continue;
    const e = {};
    if (GSTATUS.some(([id]) => id === v.s)) e.s = v.s;
    const h = Number(v.h); if (h >= 1 && h <= 5000) e.h = Math.round(h);
    if (e.s || e.h) out[key] = e;
  }
  return out;
}

function perDay(list, now, id) {
  const out = new Map();
  for (const x of list) {
    if (id && x.c !== id) continue;
    const end = endOf(x, now);
    for (let d = startOfDay(x.s); d < end; d = addDays(d, 1)) {
      const m = inside(x, d, addDays(d, 1), now);
      if (m > 0) { const k = isoDay(d); out.set(k, (out.get(k) || 0) + m); }
    }
  }
  return out;
}
function streaks(days, today) {
  const has = (t) => (days.get(isoDay(t)) || 0) >= 1, todayDone = has(today);
  let cur = 0;
  for (let d = todayDone ? today : addDays(today, -1); has(d) && cur <= YEAR; d = addDays(d, -1)) cur++;
  let best = 0, run = 0, bestEnd = 0;
  for (let i = YEAR; i >= 0; i--) { const t = addDays(today, -i); if (has(t)) { run++; if (run > best) { best = run; bestEnd = t; } } else run = 0; }
  return { cur, todayDone, best, bestEnd };
}
function heatHTML(days, today, id) {
  const monday = (t) => addDays(t, -((new Date(t).getDay() + 6) % 7));
  const start = addDays(monday(today), -52 * 7);
  const vals = [...days.values()].filter((m) => m >= 1).sort((a, b) => a - b);
  const ref = vals.length ? vals[Math.min(vals.length - 1, Math.floor(vals.length * 0.9))] : 60;
  const level = (m) => (m < 1 ? 0 : m < ref * 0.25 ? 1 : m < ref * 0.5 ? 2 : m < ref * 0.8 ? 3 : 4);
  let cells = "", last = -1; const labels = [];
  for (let w = 0; w < 53; w++) {
    const wk = addDays(start, w * 7), mo = new Date(wk).getMonth();
    if (mo !== last && w < 51) { labels.push([w, fmtDay(wk, { month: "short" })]); last = mo; }
    for (let d = 0; d < 7; d++) {
      const t = addDays(wk, d);
      if (t > today) { cells += '<i class="fut"></i>'; continue; }
      const m = days.get(isoDay(t)) || 0;
      cells += `<i class="lv${level(m)}${t === today ? " today" : ""}" title="${esc(fmtDay(t, { weekday: "short", month: "short", day: "numeric", year: "numeric" }))}: ${m >= 1 ? fmtHM(m) : "nothing tracked"}"></i>`;
    }
  }
  // a month that only just shows at the start would squeeze its label against the next one: keep the later
  const months = labels.filter((l, i) => !labels[i + 1] || labels[i + 1][0] - l[0] >= 3).map(([w, n]) => `<span style="grid-column:${w + 1}">${n}</span>`).join("");
  const what = id ? catName(id).toLowerCase() : "tracked time";
  return `<div class="heat"><div class="heat-months" aria-hidden="true">${months}</div><div class="heat-body"><div class="heat-wd" aria-hidden="true"><span>Mon</span><span></span><span>Wed</span><span></span><span>Fri</span><span></span><span></span></div>
    <div class="heat-grid" role="img" aria-label="Every day of the last year, darker on days with more ${esc(what)}.">${cells}</div></div>
    <div class="cal-key" aria-hidden="true">Less<i class="lv0"></i><i class="lv1"></i><i class="lv2"></i><i class="lv3"></i><i class="lv4"></i>More</div></div>`;
}
function weekHTML(list, today, now) {
  const a0 = addDays(today, -6), a1 = addDays(today, 1), b0 = addDays(today, -13);
  const rows = CATS.map((c) => ({ c, now: sumIn(list, a0, a1, now, c.id), before: sumIn(list, b0, a0, now, c.id) })).filter((x) => x.now >= 1 || x.before >= 1);
  const tN = rows.reduce((s, x) => s + x.now, 0), tB = rows.reduce((s, x) => s + x.before, 0);
  const diff = (n, b) => { const d = Math.round(n - b); return Math.abs(d) < 5 ? "about the same" : `${fmtHM(Math.abs(d))} ${d > 0 ? "more" : "less"}`; };
  const mx = Math.max(60, ...rows.map((x) => Math.max(x.now, x.before)));
  if (!rows.length) return `<h3>Your week</h3><p class="ins-empty">Nothing tracked in the last two weeks yet.</p>`;
  return `<div class="ins-head"><h3>Your week</h3><span class="eyebrow">Last 7 days · the 7 before</span></div>
    <p class="ins-say"><strong>${fmtHM(tN)}</strong> in the last 7 days, ${diff(tN, tB)}${Math.abs(Math.round(tN - tB)) < 5 ? " as" : " than"} the 7 days before.</p>
    <ul class="ins-wk">${rows.map((x) => `<li style="--cat:var(--c-${x.c.id})"><span class="ins-name"><i></i>${x.c.name}</span>
      <span class="ins-bars" role="img" aria-label="${x.c.name}: ${fmtHM(x.now)} in the last 7 days, ${fmtHM(x.before)} in the 7 before"><b style="width:${(x.now / mx * 100).toFixed(1)}%"></b><s style="width:${(x.before / mx * 100).toFixed(1)}%"></s></span>
      <span class="ins-num"><strong>${fmtHM(x.now)}</strong><small>${diff(x.now, x.before)}</small></span></li>`).join("")}</ul>`;
}
function rhythmHTML(list, today, now, id) {
  const from = addDays(today, -83), to = addDays(today, 1);
  const hours = Array(24).fill(0), wd = Array(7).fill(0);
  for (const x of list) {
    if (id && x.c !== id) continue;
    const s = Math.max(x.s, from), e = Math.min(endOf(x, now), to);
    for (let t = s; t < e; ) {
      const d = new Date(t), next = new Date(d); next.setMinutes(0, 0, 0); next.setHours(d.getHours() + 1);
      const m = (Math.min(e, next.getTime()) - t) / MIN; hours[d.getHours()] += m; wd[(d.getDay() + 6) % 7] += m; t = next.getTime();
    }
  }
  const head = `<div class="ins-head"><h3>When your time goes</h3><span class="eyebrow">Last 12 weeks</span></div>`;
  if (hours.reduce((a, b) => a + b, 0) < 30) return head + `<p class="ins-empty">Once you've tracked a little more, this shows the hours and days you're most active.</p>`;
  let peak = 0, at = 0;
  for (let h = 0; h < 24; h++) { const m = hours[h] + hours[(h + 1) % 24] + hours[(h + 2) % 24]; if (m > peak) { peak = m; at = h; } }
  const hh = (h) => String(h % 24).padStart(2, "0") + ":00", names = ["Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays", "Sundays"];
  const hm = Math.max(...hours), wm = Math.max(...wd), top = wd.indexOf(wm);
  return head + `<p class="ins-say">Busiest between <strong>${hh(at)} and ${hh(at + 3)}</strong>, and on <strong>${names[top]}</strong> (${fmtHM(wm / 12)} on average).</p>
    <div class="ins-hours" role="img" aria-label="Time by hour of the day">${hours.map((m, h) => `<i class="${m < 1 ? "z" : ""}" style="height:${m < 1 ? 3 : Math.max(6, (m / hm) * 100).toFixed(0)}%" title="${hh(h)} – ${hh(h + 1)}: ${fmtHM(m / 12)} a week on average"></i>`).join("")}</div>
    <div class="ins-axis" aria-hidden="true"><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></div>
    <div class="ins-days" role="img" aria-label="Time by day of the week">${wd.map((m, i) => `<div title="${names[i]}: ${fmtHM(m / 12)} on average"><i class="${m < 1 ? "z" : ""}" style="height:${m < 1 ? 3 : Math.max(6, (m / wm) * 100).toFixed(0)}%"></i><span>${names[i].slice(0, 3)}</span></div>`).join("")}</div>`;
}
function gamesHTML(list, lib, now, ui) {
  const map = new Map();
  for (const x of list) {
    if (x.c !== "gaming" || !x.title) continue;
    const k = gameKey(x.title);
    if (!map.has(k)) map.set(k, { key: k, name: x.title.trim(), total: 0, n: 0, last: 0 });
    const g = map.get(k); g.total += inside(x, 0, Infinity, now); g.n++; g.last = Math.max(g.last, endOf(x, now));
  }
  const games = [...map.values()].sort((a, b) => b.last - a.last);
  const head = `<div class="ins-head"><h3>Your games</h3><span class="eyebrow">Status and time to finish</span></div>`;
  if (!games.length) return head + `<p class="ins-empty">Games you play show up here, with a place to mark them finished or on hold.</p>`;
  const counts = Object.fromEntries(GSTATUS.map(([id]) => [id, games.filter((g) => (lib[g.key] || {}).s === id).length]));
  const f = ui.gstatus && counts[ui.gstatus] ? ui.gstatus : "";
  const shown = f ? games.filter((g) => (lib[g.key] || {}).s === f) : games;
  const filters = `<div class="ins-filters" role="group" aria-label="Show"><button type="button" data-gfilter="" aria-pressed="${!f}">All games</button>${GSTATUS.filter(([id]) => counts[id]).map(([id, n]) => `<button type="button" data-gfilter="${id}" aria-pressed="${f === id}">${n} <small>${counts[id]}</small></button>`).join("")}</div>`;
  const rows = shown.slice(0, 60).map((g) => {
    const e = lib[g.key] || {}, h = e.h || 0, pct = h ? Math.min(1, g.total / (h * 60)) : 0;
    const note = !h ? `${fmtShort(g.total)} played` : e.s === "finished" ? `Finished in ${fmtShort(g.total)}` : g.total >= h * 60 ? `${fmtShort(g.total)} played, past your ${h}h estimate` : `${fmtShort(g.total)} of about ${h}h · ${Math.round(pct * 100)}%`;
    return `<li><div class="ig-top"><b>${esc(g.name)}</b><span class="ig-note">${esc(note)} · ${plural(g.n, "session")}</span></div>
      ${h ? `<div class="ig-prog" aria-hidden="true"><i style="width:${(pct * 100).toFixed(1)}%"></i></div>` : ""}
      <div class="ig-ctl"><div class="seg ig-seg" role="radiogroup" aria-label="Status of ${esc(g.name)}">${GSTATUS.map(([id, n]) => `<button type="button" role="radio" aria-checked="${e.s === id}" data-gst="${esc(g.key)}" data-gs="${id}">${n}</button>`).join("")}</div>
      <label class="ig-len"><span>Time to finish</span><input class="input" type="number" min="1" max="5000" step="1" inputmode="numeric" placeholder="–" value="${h || ""}" data-ghours="${esc(g.key)}" aria-label="Hours to finish ${esc(g.name)}"><span>h</span></label></div></li>`;
  }).join("");
  return head + filters + `<ul class="ig-list">${rows}</ul>`;
}

/** Draws Insights into `host`. ctx: { sessions (all loaded), library, filter, gstatus, loadingOlder } */
export function renderInsights(host, ctx) {
  const now = Date.now(), today = startOfDay(now), f = ctx.filter || "", list = ctx.sessions;
  const days = perDay(list, now, f), st = streaks(days, today);
  const yearFrom = addDays(today, -YEAR);
  const keys = [...days.keys()].filter((k) => days.get(k) >= 1 && startOfDay(new Date(k + "T00:00")) >= yearFrom).sort();
  const first = keys.length ? startOfDay(new Date(keys[0] + "T00:00")) : today;
  const span = Math.round((today - first) / DAY) + 1, active = keys.length;
  const avg = active ? keys.reduce((a, k) => a + days.get(k), 0) / active : 0;
  const name = f ? catName(f).toLowerCase() : "tracked time";
  const editing = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.ghours;
  if (editing && host.contains(document.activeElement)) return; // don't redraw under the cursor while an estimate is typed
  host.innerHTML = `<div class="ins-filters" role="group" aria-label="Show"><button type="button" data-ifilter="" aria-pressed="${!f}">Everything</button>${CATS.map((c) => `<button type="button" data-ifilter="${c.id}" aria-pressed="${f === c.id}" style="--cat:var(--c-${c.id})"><i></i>${c.name}</button>`).join("")}</div>
    <div class="stats ins-stats">
      <div class="stat"><div class="k">Current streak</div><div class="v num" style="font-family:var(--font-display)">${plural(st.cur, "day")}</div><div class="d">${!st.cur ? "None going right now" : st.todayDone ? "In a row, including today" : "In a row, up to yesterday"}</div></div>
      <div class="stat"><div class="k">Best streak</div><div class="v num" style="font-family:var(--font-display)">${plural(st.best, "day")}</div><div class="d">${!st.best ? "In the last year" : st.best === st.cur && st.cur ? "That's this one" : "Ended " + fmtDay(st.bestEnd)}</div></div>
      <div class="stat"><div class="k">Active days</div><div class="v num" style="font-family:var(--font-display)">${active}</div><div class="d">${span > YEAR ? "of the last 365" : `of ${plural(span, "day")} since you started`}</div></div>
      <div class="stat"><div class="k">Daily average</div><div class="v num" style="font-family:var(--font-display)">${fmtHM(avg)}</div><div class="d">On days with ${esc(name)}</div></div></div>
    <section class="ins-card"><div class="ins-head"><h3>The last year</h3><span class="eyebrow">${ctx.loadingOlder ? "Loading older days…" : f ? esc(catName(f)) : "Everything"}</span></div>${heatHTML(days, today, f)}</section>
    <div class="ins-grid"><section class="ins-card">${weekHTML(list, today, now)}</section><section class="ins-card">${rhythmHTML(list, today, now, f)}</section></div>
    <section class="ins-card">${gamesHTML(list, ctx.library || {}, now, ctx)}</section>`;
}

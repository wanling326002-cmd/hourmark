(() => {
"use strict";
const WAITLIST_ENDPOINT = "";
const STORE_KEY = "hourmark-demo-v1";
const CATS = [
{ id: "gaming",  name: "Gaming",  icon: "i-gaming"  },
{ id: "study",   name: "Studies", icon: "i-study"   },
{ id: "focus",   name: "Focus",   icon: "i-focus"   },
{ id: "series",  name: "Series",  icon: "i-series"  },
{ id: "youtube", name: "YouTube", icon: "i-youtube" },
];
const catVar = id => `var(--c-${id})`;
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const $ = s => document.querySelector(s);
const MIN = 60000, DAY = 86400000;
const safeGet = k => { try { return localStorage.getItem(k); } catch { return null; } };
const safeSet = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
const startOfDay = t => { const d = new Date(t); d.setHours(0,0,0,0); return d.getTime(); };
function rng(seed) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
function sampleState() {
const now = Date.now(), today = startOfDay(now), r = rng(42);
const ranges = { gaming:[0,150], study:[30,170], focus:[50,190], series:[0,110], youtube:[15,85] };
const hours  = { gaming:20, study:15, focus:9, series:21, youtube:13 };
const sessions = [];
for (let back = 6; back >= 1; back--) {
const day = today - back * DAY;
for (const c of CATS) {
let [lo, hi] = ranges[c.id];
const weekend = [0,6].includes(new Date(day).getDay());
if (weekend && (c.id === "gaming" || c.id === "series")) { lo += 40; hi += 60; }
if (weekend && c.id === "study") { hi -= 60; }
let mins = Math.round(lo + r() * (hi - lo));
if (mins < 12) continue;
const s = day + (hours[c.id] + r() * 1.5) * 3600000;
sessions.push({ c: c.id, s, e: s + mins * MIN });
}
}
const t = (h, m) => today + (h * 60 + m) * MIN;
const h = new Date(now).getHours();
if (h >= 2) {
sessions.push({ c: "study", s: Math.min(t(8, 40), now - 200*MIN), e: Math.min(t(9, 35), now - 140*MIN) });
sessions.push({ c: "youtube", s: Math.min(t(12, 50), now - 90*MIN), e: Math.min(t(13, 14), now - 66*MIN) });
}
const active = { c: "focus", s: Math.max(today, now - 37 * MIN - 12000) };
return { v: 1, made: today, sessions: sessions.filter(x => x.e > x.s && x.s >= today - 6*DAY), active, sel: "focus" };
}
let state;
try { state = JSON.parse(safeGet(STORE_KEY)); } catch { state = null; }
// The example week is made fresh each day: a copy saved on an earlier visit would sit in a past week and
// show an empty "this week". What someone tries out today stays until tomorrow.
if (!state || state.v !== 1 || !Array.isArray(state.sessions) || state.made !== startOfDay(Date.now())) state = sampleState();
const save = () => safeSet(STORE_KEY, JSON.stringify(state));
function minutesIn(cat, from, to, now = Date.now()) {
let ms = 0;
for (const x of state.sessions) if (!cat || x.c === cat) ms += Math.max(0, Math.min(x.e, to) - Math.max(x.s, from));
if (state.active && (!cat || state.active.c === cat)) ms += Math.max(0, Math.min(now, to) - Math.max(state.active.s, from));
return ms / MIN;
}
const fmtHM = m => { m = Math.round(m); const h = Math.floor(m / 60), mm = m % 60; return h ? `${h}h ${String(mm).padStart(2,"0")}m` : `${mm}m`; };
const fmtClock = ms => { const s = Math.floor(ms / 1000); return [Math.floor(s/3600), Math.floor(s/60)%60, s%60].map(n => String(n).padStart(2,"0")).join(":"); };
const TIME_FMT = new Intl.DateTimeFormat([], { hour: "2-digit", minute: "2-digit" }); // made once: building it per call is slow
const fmtTime = t => TIME_FMT.format(t);
const catName = id => CATS.find(c => c.id === id).name;
const R = 112, CIRC = 2 * Math.PI * R;
const ticksG = $("#ticks"), arcsG = $("#arcs");
(function buildTicks() {
let html = "";
for (let i = 0; i < 96; i++) {
const a = (i / 96) * 2 * Math.PI, major = i % 12 === 0, hourT = i % 4 === 0;
const r1 = 132, r2 = major ? 144 : hourT ? 139 : 136;
const x1 = Math.sin(a)*r1, y1 = -Math.cos(a)*r1, x2 = Math.sin(a)*r2, y2 = -Math.cos(a)*r2;
html += `<line class="tick${major ? " major" : ""}" x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`;
if (major) {
const lr = 154, hh = (i / 4);
html += `<text class="hour-label" x="${(Math.sin(a)*lr).toFixed(1)}" y="${(-Math.cos(a)*lr + 3.5).toFixed(1)}" text-anchor="middle">${String(hh).padStart(2,"0")}</text>`;
}
}
ticksG.innerHTML = html;
})();
function dialSegments(now) {
const day = startOfDay(now), segs = [];
const push = (c, s, e) => { s = Math.max(s, day); e = Math.min(e, now); if (e > s) segs.push({ c, a: (s - day) / DAY, b: (e - day) / DAY }); };
state.sessions.forEach(x => push(x.c, x.s, x.e));
if (state.active) push(state.active.c, state.active.s, now);
return segs;
}
let dialHover = false;
let dialProgress = reduceMotion ? 1 : 0;
function renderDial(now = Date.now()) {
const segs = dialSegments(now);
const p = dialProgress;
let html = "";
for (const sg of segs) {
const len = Math.max(0, (sg.b - sg.a) * CIRC * p);
if (len < .3) continue;
const off = -sg.a * CIRC;
html += `<circle r="${R}" fill="none" stroke="${catVar(sg.c)}" stroke-width="22" stroke-dasharray="${len.toFixed(2)} ${CIRC.toFixed(2)}" stroke-dashoffset="${off.toFixed(2)}"/>`;
}
arcsG.innerHTML = html;
const frac = (now - startOfDay(now)) / DAY;
$("#hand").setAttribute("transform", `rotate(${(frac * 360 * Math.min(1, p * 1.2)).toFixed(2)})`);
const total = minutesIn(null, startOfDay(now), now + 1, now);
if (!dialHover) $("#dial-total").textContent = fmtHM(total * p);
const fc = document.getElementById("foot-count"); if (fc) fc.textContent = `Demo today: ${fmtHM(total)} tracked`;
$("#hero-legend").innerHTML = CATS.map(c =>
`<div><i style="background:${catVar(c.id)}"></i>${c.name}<b>${fmtHM(minutesIn(c.id, startOfDay(now), now + 1, now))}</b></div>`).join("");
if (state.active) {
$("#now-label").textContent = `Now tracking · ${catName(state.active.c)}`;
$("#now-time").textContent = fmtClock(now - state.active.s);
$("#now-dot").style.background = catVar(state.active.c);
$("#now-dot").style.color = catVar(state.active.c);
$("#now-dot").style.visibility = "visible";
} else {
$("#now-label").textContent = "Nothing running";
$("#now-time").textContent = "--:--:--";
$("#now-dot").style.visibility = "hidden";
}
}
function animateDial() {
if (reduceMotion) { renderDial(); return; }
const t0 = performance.now(), dur = 1400;
const step = t => {
const k = Math.min(1, (t - t0) / dur);
dialProgress = 1 - Math.pow(1 - k, 3);
renderDial();
if (k < 1) requestAnimationFrame(step);
};
requestAnimationFrame(step);
}
const catsEl = $("#cats");
function renderCats(now = Date.now()) {
const day = startOfDay(now);
catsEl.innerHTML = CATS.map(c => {
const on = state.sel === c.id, live = state.active && state.active.c === c.id;
return `<button class="cat-btn" type="button" data-cat="${c.id}" aria-pressed="${on}" style="--cat:${catVar(c.id)}">
<span class="dot"><svg aria-hidden="true"><use href="#${c.icon}"/></svg></span>
<span>${c.name}</span>${live ? '<span class="live" aria-label="running"></span>' : ""}
<span class="t">${fmtHM(minutesIn(c.id, day, now + 1, now))}</span></button>`;
}).join("");
}
catsEl.addEventListener("click", e => {
const b = e.target.closest("[data-cat]"); if (!b) return;
state.sel = b.dataset.cat; save(); renderAll();
});
function renderTimer(now = Date.now()) {
const sel = state.sel, running = state.active && state.active.c === sel;
const timer = $("#timer"); timer.style.setProperty("--cat", catVar(sel));
$("#timer-cat").textContent = running ? `${catName(sel)} · started ${fmtTime(state.active.s)}` : catName(sel);
$("#timer-time").textContent = running ? fmtClock(now - state.active.s) : "00:00:00";
const btn = $("#start-btn");
const label = running ? `Stop ${catName(sel)}` : (state.active ? `Switch to ${catName(sel)}` : `Start ${catName(sel)}`);
if (btn.dataset.label !== label) {
btn.dataset.label = label;
btn.innerHTML = `<svg aria-hidden="true"><use href="#${running ? "i-stop" : "i-play"}"/></svg>${label}`;
}
}
let lastRemoved = null;
$("#start-btn").addEventListener("click", () => {
const now = Date.now(), sel = state.sel;
if (state.active) {
const a = state.active;
if (now - a.s > 5000) state.sessions.push({ c: a.c, s: a.s, e: now });
state.active = null;
announce(`${catName(a.c)} stopped after ${fmtHM((now - a.s) / MIN)}.`);
if (a.c === sel) { save(); renderAll(true); return; }
}
state.active = { c: sel, s: now };
announce(`${catName(sel)} timer started.`);
const tm = $("#timer"); tm.classList.remove("pulse-in"); void tm.offsetWidth; tm.classList.add("pulse-in");
save(); renderAll(true);
});
$("#quick").addEventListener("click", e => {
const b = e.target.closest("[data-min]"); if (!b) return;
const now = Date.now(), m = +b.dataset.min;
const s = Math.max(startOfDay(now), now - m * MIN);
state.sessions.push({ c: state.sel, s, e: now - (state.active ? 0 : 0) });
save(); renderAll(true);
announce(`Logged ${fmtHM((now - s)/MIN)} of ${catName(state.sel)}.`);
const chip = document.createElement("span");
chip.className = "float-chip"; chip.textContent = b.textContent; chip.setAttribute("aria-hidden", "true");
chip.style.setProperty("--cat", catVar(state.sel));
b.appendChild(chip); chip.addEventListener("animationend", () => chip.remove());
const t = catsEl.querySelector('[aria-pressed="true"] .t'); if (t) t.classList.add("bump");
});
const prevNum = new WeakMap();
function setNum(el, val, fmt) {
const from = prevNum.has(el) ? prevNum.get(el) : val; prevNum.set(el, val);
cancelAnimationFrame(el._raf);
if (reduceMotion || Math.abs(from - val) < 0.5) { el.textContent = fmt(val); return; }
const t0 = performance.now(), d = 750;
const st = t => { const k = Math.min(1, (t - t0) / d), e = 1 - Math.pow(1 - k, 4); el.textContent = fmt(from + (val - from) * e); if (k < 1) el._raf = requestAnimationFrame(st); };
el._raf = requestAnimationFrame(st);
}
function renderStats(now = Date.now()) {
const today = startOfDay(now), from = today - 6 * DAY;
const week = minutesIn(null, from, now + 1, now);
const prevApprox = 38 * 60; // reference "typical week" for the sample
setNum($("#s-week"), week, fmtHM);
const diff = Math.round((week - prevApprox) / prevApprox * 100);
$("#s-week-d").textContent = `${diff >= 0 ? "+" : ""}${diff}% vs typical`;
const focus = minutesIn("focus", from, now + 1, now);
setNum($("#s-focus"), week ? focus / week * 100 : 0, v => Math.round(v) + "%");
let streak = 0;
for (let i = 0; i < 7; i++) {
const d = today - i * DAY;
if (minutesIn("focus", d, d + DAY, now) >= 60) streak++; else if (i > 0) break; else continue;
}
setNum($("#s-streak"), streak, v => String(Math.round(v)));
}
const chart = $("#chart"), daysEl = $("#days");
function renderChart(now = Date.now()) {
const today = startOfDay(now);
const cols = [];
for (let i = 6; i >= 0; i--) {
const d = today - i * DAY;
const per = CATS.map(c => ({ c: c.id, m: minutesIn(c.id, d, d + DAY, now) }));
cols.push({ d, per, total: per.reduce((a, b) => a + b.m, 0) });
}
const maxH = Math.max(4, Math.ceil(Math.max(...cols.map(c => c.total)) / 60 / 2) * 2);
let grid = '<div class="grid-lines" aria-hidden="true">';
for (let h = 0; h <= maxH; h += 2) grid += `<div style="bottom:${(h / maxH * 100).toFixed(2)}%"><span>${h}h</span></div>`;
grid += "</div>";
chart.innerHTML = grid + cols.map((col, idx) => {
const isToday = col.d === today;
const dayName = new Date(col.d).toLocaleDateString([], { weekday: "long" });
const tip = col.per.filter(p => p.m >= 1).map(p => `${catName(p.c)} ${fmtHM(p.m)}`).join("<br>") || "Nothing logged";
const aria = `${dayName}: ${fmtHM(col.total)} total. ` + col.per.filter(p => p.m >= 1).map(p => `${catName(p.c)} ${fmtHM(p.m)}`).join(", ");
return `<div class="col${isToday ? " today" : ""}" tabindex="0" role="img" aria-label="${aria}">
<div class="tip"><strong>${dayName} · ${fmtHM(col.total)}</strong><br>${tip}</div>
<div class="stack" style="height:${(col.total / 60 / maxH * 100).toFixed(2)}%;animation-delay:${idx * 45}ms">
${col.per.filter(p => p.m > 0).map(p => `<span style="height:${(p.m / col.total * 100).toFixed(2)}%;background:${catVar(p.c)}"></span>`).join("")}
</div></div>`;
}).join("");
daysEl.innerHTML = cols.map(c => `<span class="${c.d === today ? "today" : ""}">${c.d === today ? "Today" : new Date(c.d).toLocaleDateString([], { weekday: "short" })}</span>`).join("");
const f = new Date(today - 6 * DAY), t = new Date(today);
$("#week-range").textContent = `${f.toLocaleDateString([], { month: "short", day: "numeric" })} – ${t.toLocaleDateString([], { month: "short", day: "numeric" })}`;
}
let seenLog = null;
function renderLog(now = Date.now()) {
const today = startOfDay(now);
const items = state.sessions.map((x, i) => ({ ...x, i })).filter(x => x.e > today).sort((a, b) => b.e - a.e).slice(0, 6);
const keys = new Set(), cls = k => { keys.add(k); return seenLog && !seenLog.has(k) ? ' class="new"' : ""; };
let html = "";
if (state.active) html += `<li${cls("a" + state.active.c + state.active.s)}><i style="background:${catVar(state.active.c)}"></i><span>${catName(state.active.c)} <span style="color:var(--ink-2)">· running</span></span><span class="when">since ${fmtTime(state.active.s)}</span><span class="dur" id="log-live">${fmtHM((now - state.active.s)/MIN)}</span><span style="width:32px"></span></li>`;
html += items.map(x => `<li${cls(x.c + x.s + "-" + x.e)}><i style="background:${catVar(x.c)}"></i><span>${catName(x.c)}</span><span class="when">${fmtTime(x.s)}–${fmtTime(x.e)}</span><span class="dur">${fmtHM((x.e - x.s)/MIN)}</span><button type="button" data-rm="${x.i}" aria-label="Remove ${catName(x.c)} entry, ${fmtTime(x.s)} to ${fmtTime(x.e)}"><svg aria-hidden="true"><use href="#i-x"/></svg></button></li>`).join("");
$("#log").innerHTML = html || `<li class="empty">Nothing logged today yet. Start a timer or tap +15m to add your first entry.</li>`;
seenLog = keys;
}
$("#log").addEventListener("click", e => {
const b = e.target.closest("[data-rm]"); if (!b) return;
const i = +b.dataset.rm;
lastRemoved = { item: state.sessions[i], i };
state.sessions.splice(i, 1); save(); renderAll(true);
toast(`Removed ${catName(lastRemoved.item.c)} entry.`, true);
});
function renderLetter(now = Date.now()) {
if (!$("#l-title")) return; // the weekly letter section is optional
const today = startOfDay(now), from = today - 6 * DAY;
const per = CATS.map(c => ({ ...c, m: minutesIn(c.id, from, now + 1, now) })).sort((a, b) => b.m - a.m);
const total = per.reduce((a, b) => a + b.m, 0) || 1;
$("#l-date").textContent = new Date(today).toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" }).toUpperCase();
$("#l-bars").innerHTML = per.filter(p => p.m > 0).map(p => `<span style="width:${(p.m/total*100).toFixed(2)}%;background:${catVar(p.id)}"></span>`).join("");
const top = per[0], focus = per.find(p => p.id === "focus"), yt = per.find(p => p.id === "youtube"), games = per.find(p => p.id === "gaming");
let best = { d: today, m: 0 };
for (let i = 0; i < 7; i++) { const d = today - i * DAY, m = minutesIn("focus", d, d + DAY, now); if (m > best.m) best = { d, m }; }
const bestName = new Date(best.d).toLocaleDateString([], { weekday: "long" });
$("#l-title").textContent = `You tracked ${fmtHM(total)} this week.`;
$("#l-p1").innerHTML = `Most of it went to <mark>${top.name.toLowerCase() === "youtube" ? "YouTube" : top.name.toLowerCase()}</mark>, at ${fmtHM(top.m)}. Focus came to ${fmtHM(focus.m)}, about ${Math.round(focus.m/total*100)}% of everything you counted.`;
$("#l-p2").innerHTML = `Your deepest focus day was <mark>${bestName}</mark>, with ${fmtHM(best.m)}. Gaming took ${fmtHM(games.m)}, most of it on the weekend, which is about what a usual week looks like for you.`;
const ytShare = Math.round(yt.m / total * 100);
$("#l-p3").innerHTML = ytShare > 12
? `One idea for next week: YouTube was ${ytShare}% of your time. Try turning off autoplay on weekday evenings and see whether that number moves.`
: `One idea for next week: protect the morning window that worked on ${bestName}. Block it out before the week fills up.`;
}
let chartShown = false;
function renderAll(changed) {
const now = Date.now();
renderCats(now); renderTimer(now); renderStats(now); renderChart(now); renderLog(now); renderLetter(now); renderDial(now);
if (chartShown || reduceMotion) chart.classList.remove("pre");
}
renderAll();
animateDial();
let n = 0;
setInterval(() => {
if (document.hidden) return;
const now = Date.now();
if (dialProgress >= 1) renderDial(now);
renderTimer(now);
const live = document.getElementById("log-live");
if (live && state.active) live.textContent = fmtHM((now - state.active.s) / MIN);
if (++n % 30 === 0 && state.active) { renderCats(now); renderStats(now); renderChart(now); if (chartShown) chart.classList.remove("pre"); }
}, 1000);
$("#reset").addEventListener("click", () => {
state = sampleState(); save(); renderAll(true);
if (!reduceMotion) { chart.classList.remove("grow"); void chart.offsetWidth; chart.classList.add("grow"); }
toast("Sample week restored.", false);
});
let toastTimer;
function toast(msg, undo) {
$("#toast-msg").textContent = msg;
$("#toast-undo").hidden = !undo;
$("#toast").classList.add("show");
clearTimeout(toastTimer); toastTimer = setTimeout(() => $("#toast").classList.remove("show"), 4500);
}
$("#toast-undo").addEventListener("click", () => {
if (lastRemoved) { state.sessions.splice(lastRemoved.i, 0, lastRemoved.item); lastRemoved = null; save(); renderAll(true); }
$("#toast").classList.remove("show");
});
function announce(t) { $("#sr-status").textContent = t; }
const nav = $("#nav");
const onScroll = () => nav.classList.toggle("scrolled", scrollY > 8);
addEventListener("scroll", onScroll, { passive: true }); onScroll();
function splitWords(el) {
el.setAttribute("aria-label", el.textContent.replace(/\s+/g, " ").trim());
let i = 0;
const walk = node => [...node.childNodes].forEach(n => {
if (n.nodeType === 1) return walk(n);
if (n.nodeType !== 3) return;
const frag = document.createDocumentFragment();
n.textContent.split(/(\s+)/).forEach(part => {
if (!part) return;
if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
const w = document.createElement("span"), inner = document.createElement("span");
w.className = "w"; w.setAttribute("aria-hidden", "true");
inner.style.setProperty("--i", i++); inner.textContent = part;
w.appendChild(inner); frag.appendChild(w);
});
n.replaceWith(frag);
});
walk(el); el.classList.remove("reveal"); el.classList.add("split");
}
const letter = document.querySelector(".letter");
if (!reduceMotion && "IntersectionObserver" in window) {
const vh = innerHeight;
const below = el => el.getBoundingClientRect().top > vh;
const io = new IntersectionObserver(entries => {
for (const en of entries) {
if (!en.isIntersecting) continue;
const el = en.target;
if (el === chart) { chartShown = true; chart.classList.add("grow"); }
else el.classList.add("in");
if (el === letter) letter.classList.add("inked");
io.unobserve(el);
}
}, { rootMargin: "0px 0px 10% 0px" });
document.querySelectorAll("main section:not(.hero) h2").forEach(h => { if (below(h)) { splitWords(h); io.observe(h); } });
document.querySelectorAll(".reveal, .step, .principle, .ledger li").forEach(el => { if (below(el)) io.observe(el); });
if (letter && !below(letter)) letter.classList.add("inked");
if (below(chart)) io.observe(chart); else chartShown = true;
document.querySelectorAll(".specimen .bar span").forEach(sp => {
const box = sp.closest("li");
if (!below(box)) return;
sp.style.transform = "scaleX(0)";
const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { sp.style.transition = "transform 1.1s var(--ease-out) .3s"; sp.style.transform = "none"; o.disconnect(); } });
o.observe(box);
});
} else { chartShown = true; if (letter) letter.classList.add("inked"); }
const wlForm = $("#wl");
if (wlForm) wlForm.addEventListener("submit", async e => {
e.preventDefault();
const input = $("#wl-email"), msg = $("#wl-msg"), btn = $("#wl-btn");
const v = input.value.trim();
msg.className = "wl-msg";
if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) {
msg.textContent = "Enter an email address like name@example.com.";
msg.classList.add("err"); input.setAttribute("aria-invalid", "true"); input.focus();
const row = input.parentElement; row.classList.remove("shake"); void row.offsetWidth; row.classList.add("shake"); return;
}
input.removeAttribute("aria-invalid");
btn.disabled = true; btn.textContent = "Joining…";
try {
if (WAITLIST_ENDPOINT) {
const r = await fetch(WAITLIST_ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: v }) });
if (!r.ok) throw new Error();
msg.textContent = `You're on the list. We'll write to ${v} when your spot opens.`;
} else {
msg.textContent = "Preview only: sign-ups aren't being collected yet.";
}
msg.classList.add("ok"); input.value = "";
} catch {
msg.textContent = "That didn't go through. Check your connection and try again.";
msg.classList.add("err");
} finally { btn.disabled = false; btn.textContent = "Join the waitlist"; }
});
// The theme is chosen in Settings (Appearance); the page head applies it before anything is drawn.
const navLinks = [...document.querySelectorAll(".nav-links a")];
const ind = document.createElement("span"); ind.className = "nav-ind"; ind.setAttribute("aria-hidden", "true");
$(".nav-links").appendChild(ind);
const setActive = a => {
navLinks.forEach(l => l === a ? l.setAttribute("aria-current", "true") : l.removeAttribute("aria-current"));
if (a) { ind.style.width = a.offsetWidth + "px"; ind.style.transform = `translateX(${a.offsetLeft}px)`; ind.style.opacity = 1; }
else ind.style.opacity = 0;
};
if ("IntersectionObserver" in window) {
const spy = new IntersectionObserver(es => es.forEach(e => {
if (e.isIntersecting) setActive(navLinks.find(l => l.getAttribute("href") === "#" + e.target.id));
else if (e.target.id === "what" && e.boundingClientRect.top > 0) setActive(null);
}), { rootMargin: "-45% 0px -50% 0px" });
["what", "demo", "review", "faq"].map(id => document.getElementById(id)).filter(Boolean).forEach(el => spy.observe(el));
}
const dialSvg = $("#dial"), probe = $("#probe"), dTotal = $("#dial-total"), dSub = $("#dial-sub");
function dialLeave() {
if (!dialHover) return;
dialHover = false; probe.style.opacity = 0; dTotal.style.color = ""; dSub.textContent = "tracked today"; renderDial();
}
function dialAt(e) {
const r = dialSvg.getBoundingClientRect();
const x = (e.clientX - r.left) / r.width * 320 - 160, y = (e.clientY - r.top) / r.height * 320 - 160;
const rad = Math.hypot(x, y);
if (rad < 88 || rad > 162) return dialLeave();
let ang = Math.atan2(x, -y); if (ang < 0) ang += 2 * Math.PI;
const frac = ang / (2 * Math.PI), now = Date.now(), day = startOfDay(now), t = day + frac * DAY;
dialHover = true;
probe.setAttribute("transform", `rotate(${(frac * 360).toFixed(1)})`); probe.style.opacity = .85;
const all = state.sessions.slice(); if (state.active) all.push({ c: state.active.c, s: state.active.s, e: now, live: true });
const hit = all.find(x => t >= x.s && t <= x.e);
if (hit) {
dTotal.textContent = fmtHM((Math.min(hit.e, now) - Math.max(hit.s, day)) / MIN);
dTotal.style.color = catVar(hit.c);
dSub.textContent = `${catName(hit.c)} · ${fmtTime(Math.max(hit.s, day))}–${hit.live ? "now" : fmtTime(hit.e)}`;
} else {
dTotal.textContent = fmtTime(t); dTotal.style.color = "";
dSub.textContent = t > now ? "later today" : "nothing logged";
}
}
dialSvg.addEventListener("pointermove", dialAt);
dialSvg.addEventListener("pointerdown", dialAt);
dialSvg.addEventListener("pointerleave", dialLeave);
document.querySelectorAll(".row-link").forEach(a => a.addEventListener("click", () => {
state.sel = a.dataset.cat; save(); renderAll();
}));
let demoVisible = false;
if ("IntersectionObserver" in window) new IntersectionObserver(([e]) => { demoVisible = e.isIntersecting; }, { threshold: .2 }).observe($("#app"));
addEventListener("keydown", e => {
if (!demoVisible || e.metaKey || e.ctrlKey || e.altKey || e.target.closest("input, textarea, select, [contenteditable]")) return;
const n = parseInt(e.key, 10);
if (n >= 1 && n <= 5) { state.sel = CATS[n - 1].id; save(); renderAll(); announce(`${CATS[n - 1].name} selected.`); e.preventDefault(); }
else if (e.key === "s" || e.key === "S") { $("#start-btn").click(); e.preventDefault(); }
});
const mbtn = $("#menu-btn"), mnav = $("#mnav");
const behind = [document.querySelector("main"), document.querySelector(".site-foot")];
const isOpen = () => mbtn.getAttribute("aria-expanded") === "true";
function openMenu() {
mnav.hidden = false; requestAnimationFrame(() => requestAnimationFrame(() => mnav.classList.add("open")));
mbtn.setAttribute("aria-expanded", "true"); mbtn.setAttribute("aria-label", "Close menu");
document.documentElement.style.overflow = "hidden"; behind.forEach(el => el.inert = true);
mnav.querySelector("a").focus({ preventScroll: true });
}
function closeMenu(restore = true) {
mnav.classList.remove("open");
mbtn.setAttribute("aria-expanded", "false"); mbtn.setAttribute("aria-label", "Open menu");
document.documentElement.style.overflow = ""; behind.forEach(el => el.inert = false);
setTimeout(() => { if (!isOpen()) mnav.hidden = true; }, 200);
if (restore) mbtn.focus();
}
mbtn.addEventListener("click", () => isOpen() ? closeMenu() : openMenu());
mnav.addEventListener("click", e => { if (e.target.closest("a")) closeMenu(false); });
addEventListener("keydown", e => { if (e.key === "Escape" && isOpen()) closeMenu(); });
matchMedia("(min-width: 900px)").addEventListener("change", m => { if (m.matches && isOpen()) closeMenu(false); });
if (!reduceMotion && matchMedia("(hover: hover) and (pointer: fine)").matches) {
document.querySelectorAll(".btn-primary, .btn-ghost, .wl-row .btn").forEach(btn => {
btn.addEventListener("pointermove", e => {
const r = btn.getBoundingClientRect();
btn.style.setProperty("--mx", (((e.clientX - r.left) / r.width - .5) * 8).toFixed(2) + "px");
btn.style.setProperty("--my", (((e.clientY - r.top) / r.height - .5) * 6).toFixed(2) + "px");
});
btn.addEventListener("pointerleave", () => { btn.style.setProperty("--mx", "0px"); btn.style.setProperty("--my", "0px"); });
});
}
})();
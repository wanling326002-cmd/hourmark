// App check-up: every view under every seasonal look, as member and owner, then Settings and the main actions in depth.
// Runs the app in demo mode (no account, no network). Needs xvfb on Linux and Playwright on NODE_PATH.
//   xvfb-run -a node tools/app-check.cjs                 # the source in desktop/
//   HM_BIN=desktop/dist/linux-unpacked/hourmark xvfb-run -a node tools/app-check.cjs   # a packaged build
//   DEPTH_ONLY=1 ...                                      # skip the 26 look runs
const { chromium } = require("playwright");
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path"), os = require("os");
const DIR = path.resolve(__dirname, "..", "desktop"), EL = path.join(DIR, "node_modules", "electron", "dist", "electron");
const BIN = process.env.HM_BIN ? path.resolve(process.env.HM_BIN) : null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const LOOKS = ["none", "christmas", "newyear", "winter", "spring", "summer", "autumn", "valentines", "stpatricks", "easter", "july4", "halloween", "thanksgiving"];
const VIEWS = ["today", "games", "history", "insights", "profile", "settings"];
let port = 9700;
async function launch(role, look) {
  const PORT = port++, home = fs.mkdtempSync(path.join(os.tmpdir(), "hm-check-"));
  const proc = spawn(BIN || EL, [...(BIN ? [] : [DIR]), "--no-sandbox", `--remote-debugging-port=${PORT}`], { env: { ...process.env, HOME: home, XDG_CONFIG_HOME: home, HOURMARK_DEMO: "cu-" + PORT, HOURMARK_DEMO_ROLE: role, HOURMARK_DEMO_SEASON: look }, stdio: ["ignore", "ignore", "pipe"] });
  let b, m; for (let i = 0; i < 80 && !m; i++) { try { b = b || await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`); m = b.contexts().flatMap((c) => c.pages()).find((p) => p.url().endsWith("app.html")); } catch (e) {} await sleep(400); }
  const errs = []; m.on("pageerror", (e) => errs.push(e.message)); m.on("console", (c) => { if (c.type() === "error") errs.push("console: " + c.text()); });
  await m.setViewportSize({ width: 1240, height: 860 }).catch(() => {}); await sleep(2500);
  return { m, b, proc, errs, close: async () => { proc.kill(); await b.close().catch(() => {}); fs.rmSync(home, { recursive: true, force: true }); } };
}
const go = async (m, v) => { await m.keyboard.press("Control+" + (VIEWS.indexOf(v) + 1)); await sleep(450); };
(async () => {
  const lines = [];
  for (const role of (process.env.DEPTH_ONLY ? [] : ["member", "owner"])) for (const look of LOOKS) {
    const a = await launch(role, look), empty = [], ms = [];
    for (const v of VIEWS) { const t = Date.now(); await go(a.m, v); ms.push(Date.now() - t - 450); const n = await a.m.evaluate((v) => (document.querySelector("#v-" + v) || {}).innerText?.trim().length || 0, v); if (n < 20) empty.push(v); }
    lines.push(`${role.padEnd(6)} ${look.padEnd(12)} errors ${a.errs.length}${a.errs.length ? " " + JSON.stringify(a.errs.slice(0, 2)) : ""}${empty.length ? " EMPTY " + empty : ""}`);
    await a.close();
  }
  console.log(lines.join("\n"));
  // depth run
  const a = await launch("member", "none"), m = a.m, r = {};
  await m.evaluate(() => window.hm.do("setPref", "seasonal", false)); await go(m, "settings");
  r.sections = {}; for (const s of ["tracking", "goals", "notifications", "appearance", "system", "about"]) { const t = Date.now(); await m.click(`[data-set-sec="${s}"]`); await m.waitForSelector(`.set-sec[data-sec="${s}"]`); r.sections[s] = (Date.now() - t) + "ms/" + (await m.$$eval(".set-sec .setrow", (l) => l.length)) + " rows"; }
  for (const [t, on, sec] of [["awayOn", false, "tracking"], ["awayOn", true, "tracking"], ["breaksOn", false, "notifications"], ["breaksOn", true, "notifications"], ["nightOn", true, "notifications"], ["nightOn", false, "notifications"], ["weekly", false, "notifications"], ["weekly", true, "notifications"], ["keys", true, "system"], ["keys", false, "system"]]) {
    await m.click(`[data-set-sec="${sec}"]`); await sleep(120); await m.evaluate(([t, on]) => { const el = document.querySelector(`[data-toggle="${t}"]`); if (el.checked !== on) el.click(); }, [t, on]); await sleep(200);
  }
  for (const [p, v, sec] of [["awayMinutes", "15", "tracking"], ["breaksMinutes", "90", "notifications"], ["nightHour", "0", "notifications"]]) { await m.click(`[data-set-sec="${sec}"]`); await sleep(120); await m.selectOption(`[data-pref="${p}"]`, v, { timeout: 3000 }).catch(() => {}); await sleep(250); }
  // the late-night time can only be changed while the note is on, as in the app
  r.nightMenuLockedWhenOff = await m.$eval('[data-pref="nightHour"]', (x) => x.disabled);
  const pr = await m.evaluate(async () => (await window.hm.get()).prefs); r.prefs = JSON.stringify({ away: pr.away, breaks: pr.breaks, night: pr.night, weekly: pr.weekly, keys: pr.keys });
  const check = () => m.evaluate(() => [...document.querySelectorAll("#set-body select")].filter((x) => x.offsetParent).map((x) => { const w = x.querySelector("option[selected]") || x.options[0]; return x.value === w.value ? null : x.getAttribute("aria-label"); }).filter(Boolean));
  const secs = Object.keys(r.sections); let bad = 0, n = 0; for (const x of secs) for (const z of secs) { await m.click(`[data-set-sec="${x}"]`); await sleep(50); await m.click(`[data-set-sec="${z}"]`); await sleep(50); n++; if ((await check()).length) bad++; }
  r.menuChecks = `${n} switches, ${bad} wrong`;
  r.search = {}; for (const q of ["remind", "dark", "startup", "fps", "zzzz"]) { await m.fill("#set-q", q); await sleep(220); r.search[q] = await m.evaluate(() => [...document.querySelectorAll(".set-sec:not(.set-hidden) .setrow:not(.set-hidden) strong")].map((x) => x.textContent).join(", ") || document.querySelector("#set-none").textContent); }
  await m.keyboard.press("Escape"); await sleep(250); r.escBackTo = await m.$eval(".set-sec", (x) => x.dataset.sec);
  const order = []; for (let i = 1; i <= 6; i++) { await m.keyboard.press("Control+" + i); await sleep(250); order.push(await m.evaluate(() => document.querySelector('.nav [aria-current="page"]').dataset.view)); } r.ctrlKeys = order.join(",");
  await go(m, "insights"); r.insightsCells = await m.$$eval(".heat-grid i", (l) => l.length);
  await go(m, "today"); await m.click("#s-start"); await sleep(900);
  r.timerStarted = !!(await m.$("#t-stop")) && await m.evaluate(async () => (await window.hm.get()).sessions.some((x) => x.running));
  await m.click("#t-stop"); await sleep(900);
  r.timerStopped = await m.evaluate(async () => !(await window.hm.get()).sessions.some((x) => x.running));
  r.toast = await m.evaluate(() => (document.querySelector(".toast") || {}).textContent || "");
  r.popupOk = !!a.b.contexts().flatMap((c) => c.pages()).find((p) => p.url().endsWith("popup.html"));
  r.version = await m.evaluate(async () => (await window.hm.get()).version);
  r.errors = a.errs;
  await a.close();
  for (const [k, v] of Object.entries(r)) console.log(k + ":", typeof v === "string" ? v : JSON.stringify(v));
  process.exit(0);
})();

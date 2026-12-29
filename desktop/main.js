// Hourmark for Windows: its own tracker screens, automatic game tracking, and a tray pop-up.
// Uses the same Hourmark account as the website; sessions are saved locally first and synced.
const { app, BrowserWindow, Tray, Menu, ipcMain, shell, dialog, nativeImage, nativeTheme, Notification, screen, safeStorage, session, powerMonitor, globalShortcut } = require("electron");
// Render crisply at fractional display scales (e.g. 125%). With GPU acceleration on, Chromium
// composites the window to a texture and scales it with filtering, which makes the whole app look
// soft/blurry at non-100% scales even though it is per-monitor DPI-aware. Rasterizing on the CPU
// renders directly at the real device scale, so text and lines stay sharp. Must run before app ready.
app.disableHardwareAcceleration();
const fs = require("fs");
const path = require("path");
const Store = require("./store");
const detector = require("./detector");
const { Icons } = require("./icons");
const { Updater } = require("./updater");
const activity = require("./activity");
const crypto = require("crypto");
const http = require("http");
const { Foreground, support: frontSupport } = require("./foreground");
const { ProcessWatch } = require("./procwatch");
const { PadWatch } = require("./padwatch");
const wellbeing = require("./wellbeing");
const { createStartup } = require("./startup");
const { Wix, CLIENT_ID, ApiError } = require("./wix");
const { Data, startOfDay, lastWeekSummary, weeklyDue, MIN, DAY } = require("./data");

const IS_LINUX = process.platform === "linux";
const OS = process.platform === "win32" ? "win" : IS_LINUX ? "linux" : "mac"; // the screens use this for wording only
const SITE = "https://headless-vkzwccudvyd-wanling326002-140d.wix-site-host.com";
const SUPPORT = "hourmarksupport@gmail.com";
const TICK_MS = 10000;        // how often running programs are checked
const GONE_MS = 25000;        // a game counts as closed after this long unseen (when its processes can't be checked)
const EXIT_CHECK_MS = 2000;   // how often the processes of running games are checked for having closed
const LIBRARY_MS = 10 * 60000;
const SYNC_MS = 2 * 60000;
const DEMO = !!process.env.HOURMARK_DEMO;
// In the installed app there's no built-in inspector, and the renderer can't be opened for poking at.
const DEVTOOLS = !app.isPackaged;
const CATS = { gaming: "Gaming", study: "Studies", focus: "Focus", series: "Series", youtube: "YouTube" };
const PREFS = { goal: 120, goals: {}, reminder: { on: false, minutes: 180 }, theme: "system", seasonal: true, cursor: true, fpsAuto: true, fpsLimit: 60, away: { on: true, minutes: 10 }, weekly: true, breaks: { on: true, minutes: 120 }, night: { on: false, hour: 23 }, keys: false };
const AWAY_CHOICES = [5, 10, 15, 30];
// Frame rate: by default the screens animate at the refresh rate of the screen the window is on (detected, and
// followed when the window moves to another screen). With "automatic" off, a limit from 15 to 720 frames a second.
const FPS_MIN = 15, FPS_MAX = 720;
let screenHz = 60;
function detectHz() {
  try {
    const d = win && !win.isDestroyed() ? screen.getDisplayMatching(win.getBounds()) : screen.getPrimaryDisplay();
    const hz = Math.round(Number(d && d.displayFrequency) || 0);
    const next = hz >= 20 && hz <= 1000 ? hz : 60;
    if (next !== screenHz) { screenHz = next; scheduleSend(); }
  } catch (e) { /* keep the last one */ }
  return screenHz;
}
// Weekly goals per category, shared with the website through the account: hours a week, and whether that's
// a minimum ("min", like studies) or a limit ("max", like gaming).
const GOAL_CATS = ["gaming", "study", "focus", "series", "youtube"];
function cleanGoals(raw) {
  let g = raw;
  if (typeof g === "string") { try { g = JSON.parse(g); } catch (e) { g = null; } }
  const out = {};
  if (g && typeof g === "object") for (const c of GOAL_CATS) { const x = g[c], h = x && Number(x.h); if (h >= 0.5 && h <= 100) out[c] = { h: Math.round(h * 4) / 4, k: x.k === "max" ? "max" : "min" }; }
  return out;
}

// Your game library: a status for each game (playing, finished, on hold, dropped) and how long you think it
// takes to finish, in hours. Kept with the account like weekly goals, so it follows you to another computer.
const GAME_STATUS = ["playing", "finished", "hold", "dropped"];
function cleanLibrary(raw) {
  let g = raw;
  if (typeof g === "string") { try { g = JSON.parse(g || "{}"); } catch (e) { g = null; } }
  const out = {};
  if (g && typeof g === "object") for (const [k, v] of Object.entries(g).slice(0, 1000)) {
    const key = String(k).trim().toLowerCase().slice(0, 80);
    if (!key || !v || typeof v !== "object") continue;
    const e = {};
    if (GAME_STATUS.includes(v.s)) e.s = v.s;
    const h = Number(v.h); if (h >= 1 && h <= 5000) e.h = Math.round(h);
    if (e.s || e.h) out[key] = e;
  }
  return out;
}

if (DEMO) app.setPath("userData", path.join(require("os").tmpdir(), "hourmark-demo-" + process.env.HOURMARK_DEMO));
if (!app.requestSingleInstanceLock()) { app.quit(); }

let win = null, popup = null, signWin = null, tray = null, store = null, api = null, data = null;
let icons = null, updater = null, updateNotified = "";
// Tests only: HOURMARK_TEST_SMALL_UPDATE=1 lets the small-update path run on Linux (PowerShell 7 as "pwsh"), with
// HOURMARK_TEST_EXE as the program to reopen and HOURMARK_TEST_FILES as a local port serving the update files.
const SMALL_TEST = process.env.HOURMARK_TEST_SMALL_UPDATE === "1";
let auto = null, front = null, screenLocked = false;
let library = [], playing = new Map(), quitting = false, trayHintShown = false, popupHiddenAt = 0, lastSent = "", sendTimer = null;

const asset = (f) => path.join(__dirname, "assets", f);
const ui = (f) => path.join(__dirname, "ui", f);
const bg = () => (nativeTheme.shouldUseDarkColors ? "#121110" : "#F7F5F0");
const prefs = () => ({ ...PREFS, ...(store.get("prefs") || {}), reminder: { ...PREFS.reminder, ...((store.get("prefs") || {}).reminder || {}) }, away: { ...PREFS.away, ...((store.get("prefs") || {}).away || {}) }, breaks: { ...PREFS.breaks, ...((store.get("prefs") || {}).breaks || {}) }, night: { ...PREFS.night, ...((store.get("prefs") || {}).night || {}) } });
const notify = (title, body) => { if (process.env.HOURMARK_TEST_NOTIFY) try { require("fs").appendFileSync(process.env.HOURMARK_TEST_NOTIFY, JSON.stringify({ title, body }) + "\n"); } catch (e) {} if (Notification.isSupported()) new Notification({ title, body, icon: asset("icon.png") }).show(); };
const fmtHM = (m) => { m = Math.round(m); const h = Math.floor(m / 60), mm = m % 60; return h ? (mm ? `${h}h ${mm}m` : `${h}h`) : `${mm}m`; };

// ---------- Account tokens (encrypted with Windows' own protection) ----------
const tokenFile = () => path.join(app.getPath("userData"), "account.bin");
let tokenCache;
const tokens = {
  load() {
    if (tokenCache !== undefined) return tokenCache;
    tokenCache = null;
    try {
      const raw = fs.readFileSync(tokenFile());
      const text = safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(raw) : raw.toString("utf8");
      tokenCache = JSON.parse(text);
    } catch (e) {}
    return tokenCache;
  },
  save(t) {
    tokenCache = t;
    try {
      if (!t) { fs.rmSync(tokenFile(), { force: true }); }
      else {
        const text = JSON.stringify(t);
        const buf = safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(text) : Buffer.from(text, "utf8");
        // Write atomically (temp + rename) so a force-kill mid-write — e.g. the installer's taskkill
        // during an auto-update — can never leave a half-written, unreadable token file.
        const tmp = tokenFile() + ".tmp";
        fs.writeFileSync(tmp, buf);
        fs.renameSync(tmp, tokenFile());
      }
    } catch (e) {}
    if (!t) { store.set("member", null); scheduleSend(); }
  }
};

// ---------- State shared with the screens ----------
function detectState() {
  return {
    supported: detector.IS_WIN || detector.IS_LINUX || DEMO,
    paused: !!store.get("paused"),
    playing: [...playing.values()].filter((g) => !g.away).map((g) => ({ name: g.name, source: g.source, since: g.startedAt })),
    away: [...playing.values()].filter((g) => g.away).map((g) => ({ name: g.name, source: g.source, since: g.away })),
    auto: auto && auto.cur ? [{ cat: auto.cur.cat, name: auto.cur.name, since: auto.cur.start }] : [],
    autoTrack: activity.normalize(store.get("autoTrack")),
    autoSupported: DEMO || frontSupport().ok,
    autoReason: DEMO ? "" : frontSupport().reason, // "wayland", "noxprop", … when it can't work here
    autoCatalog: activity.catalog(),
    library: library.map((g) => ({ name: g.name, source: g.source })),
    custom: store.get("custom"),
    ignored: store.get("ignored")
  };
}
// ---------- Seasonal looks (Christmas, New Year) ----------
// Which look shows comes from Hourmark's website: the owner's choice in Admin (automatic, one look, or off)
// plus the date, worked out the same way the website does. So a new look, or turning one off, reaches the
// app without an update. The app draws Christmas and New Year; other dates show nothing.
const seasons = require("./seasons");
const APP_LOOKS = new Set(["christmas", "newyear", "winter", "spring", "summer", "autumn", "valentines", "stpatricks", "easter", "july4", "halloween", "thanksgiving"]);
function seasonLook() {
  if (prefs().seasonal === false) return null;
  const forced = DEMO && process.env.HOURMARK_DEMO_SEASON;
  if (forced) return APP_LOOKS.has(forced) ? forced : null;
  const k = seasons.resolve(store.get("seasonSetting") || { mode: "auto" }, new Date());
  return APP_LOOKS.has(k) ? k : null;
}
let seasonAt = 0;
async function refreshSeason(force) {
  if (DEMO || (!force && Date.now() - seasonAt < 10 * 60000)) return;
  seasonAt = Date.now();
  try {
    const r = await fetch(SITE + "/api/site-theme", { cache: "no-store" });
    if (r.ok) { const j = await r.json(); if (j && j.theme) store.set("seasonSetting", j.theme); }
  } catch (e) { /* offline: keep the last known setting */ }
  scheduleSend();
}

// Previews only (demo runs): the update screen in a chosen state.
function demoUpdate() {
  const { formatSize } = require("./updater");
  const st = process.env.HOURMARK_DEMO_UPDATE, kind = process.env.HOURMARK_DEMO_UPDATE_KIND === "full" ? "full" : "small", size = kind === "small" ? 726158 : 84301490;
  const base = { version: "0.2.65", notes: ["Smaller updates: when only Hourmark itself changes, the update is well under 1 MB.", "Your tracked time is kept."], kind, size, sizeText: formatSize(size), gotText: "0 KB", error: "" };
  if (st === "downloading") return { ...base, status: "downloading", progress: .46, got: Math.round(size * .46), gotText: formatSize(Math.round(size * .46)) };
  if (st === "installing") return { ...base, status: "installing", progress: 1, got: size, gotText: base.sizeText };
  if (st === "error") return { ...base, status: "error", error: "The update couldn't be downloaded. Check your connection and try again." };
  return { ...base, status: "available", progress: 0, got: 0 };
}
function state() {
  const m = store.get("member");
  return {
    version: app.getVersion(),
    os: DEMO && process.env.HOURMARK_DEMO_OS ? process.env.HOURMARK_DEMO_OS : OS, // (wording previews in demo runs)
    account: { signedIn: api.signedIn(), name: m ? m.name : "", email: m ? m.email : "", photo: m ? store.get("photo") || "" : "", signingIn: !!signWin, ...verified() },
    sync: { online: data.online, syncing: !!data.syncing, lastSync: data.lastSync, waiting: data.outbox.length, error: data.lastError },
    sessions: data.view(),
    older: data.olderDays(),
    library: store.get("library") || {},
    detect: detectState(),
    iconsV: icons ? icons.version : 0,
    update: DEMO && process.env.HOURMARK_DEMO_UPDATE ? demoUpdate() : updater ? { ...updater.state } : null,
    prefs: { ...prefs(), openAtLogin: loginOn() },
    shortcuts: { ...SHORTCUTS, taken: keysTaken },
    display: { hz: screenHz },
    season: seasonLook()
  };
}
function scheduleSend() {
  clearTimeout(sendTimer);
  sendTimer = setTimeout(sendState, 30);
}
function sendState() {
  if (!store || !data) return;
  const s = state(), json = JSON.stringify(s);
  if (json === lastSent) return;
  lastSent = json;
  for (const w of [win, popup]) if (w && !w.isDestroyed()) w.webContents.send("hm:state", s);
  buildTray();
}

// ---------- Windows ----------
function lockDown(w) {
  w.webContents.on("will-navigate", (e) => e.preventDefault());
  w.webContents.setWindowOpenHandler(({ url }) => { openOutside(url); return { action: "deny" }; });
  // Keep the UI pinned at 100%. Electron remembers page zoom, so an accidental Ctrl+scroll or Ctrl+=
  // (easy to hit while using the app) sticks and shifts the fixed layout — which can push a stat card's
  // label and number onto the same line. Reset on load and block the zoom gestures/keys.
  const fixZoom = () => { try { w.webContents.setZoomFactor(1); w.webContents.setVisualZoomLevelLimits(1, 1); } catch (e) {} };
  w.webContents.on("did-finish-load", fixZoom);
  w.webContents.on("zoom-changed", fixZoom);
  w.webContents.on("before-input-event", (e, input) => {
    if (input.control && !input.alt && (input.key === "+" || input.key === "-" || input.key === "=" || input.key === "0")) e.preventDefault();
  });
}
// Sharp on every screen. With two screens at different scaling (say a laptop at 125% and a monitor at 100%),
// a window that was made or moved while hidden can keep the other screen's scale and look blurry once shown.
// So windows are placed on the right screen before they show, then nudged so Windows redraws them at that
// screen's scale; the same happens whenever screens or their scaling change.
function crisp(w) {
  if (!w || w.isDestroyed() || !w.isVisible()) return;
  const b = w.getBounds();
  w.setBounds({ ...b, width: b.width + 1 });
  setTimeout(() => { if (w.isDestroyed()) return; w.setBounds(b); w.webContents.invalidate(); }, 30);
}
let crispTimer = null;
function crispAll() { clearTimeout(crispTimer); crispTimer = setTimeout(() => { crisp(win); crisp(popup); crisp(signWin); }, 250); }
function showCrisp(w) { w.show(); setTimeout(() => crisp(w), 60); }
function onCursorScreen(width, height) {
  const area = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
  const w = Math.min(width, area.width - 40), h = Math.min(height, area.height - 40);
  return { x: Math.round(area.x + (area.width - w) / 2), y: Math.round(area.y + (area.height - h) / 2), width: w, height: h };
}
function createWindow(show) {
  win = new BrowserWindow({
    ...onCursorScreen(1180, 800), minWidth: 760, minHeight: 560, show: false,
    backgroundColor: bg(), title: "Hourmark", icon: asset("icon.png"), autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false, sandbox: true, devTools: DEVTOOLS }
  });
  win.loadFile(ui("app.html"));
  lockDown(win);
  win.once("ready-to-show", () => { if (show) showCrisp(win); });
  win.on("focus", () => { if (Date.now() - (data.lastSync || 0) > 20000) data.kick(); detectHz(); });
  win.on("moved", detectHz); // dragged to another screen (e.g. from a 144 Hz laptop screen to a 240 Hz monitor)
  win.once("ready-to-show", detectHz);
  win.webContents.once("did-finish-load", () => { if (updater) updater.started(app.getVersion()); }); // confirms a small update worked
  win.on("close", (e) => {
    if (quitting) return;
    e.preventDefault(); win.hide();
    if (!trayHintShown) {
      trayHintShown = true;
      notify("Hourmark is still running", IS_LINUX ? "Games are still tracked. Open Hourmark from your apps menu (or its tray icon, if your desktop shows one) to bring it back."
        : "Games are still tracked. Click Hourmark next to the clock for a quick view.");
    }
  });
}
function openOutside(url) { if (/^(https?:|mailto:)/i.test(url)) shell.openExternal(url); }
function showWindow(view) {
  if (!win) createWindow(true); else { if (win.isMinimized()) win.restore(); showCrisp(win); win.focus(); }
  if (view) win.webContents.send("hm:go", view);
  hidePopup();
}

// Tray pop-up: a small window next to the clock.
function createPopup() {
  popup = new BrowserWindow({
    width: 340, height: 460, show: false, frame: false, resizable: false, movable: false, minimizable: false, maximizable: false,
    fullscreenable: false, skipTaskbar: true, alwaysOnTop: true, backgroundColor: bg(), title: "Hourmark",
    webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false, sandbox: true, devTools: DEVTOOLS }
  });
  popup.loadFile(ui("popup.html"));
  lockDown(popup);
  popup.on("blur", () => { if (!popup.webContents.isDevToolsOpened()) hidePopup(); });
}
function placePopup() {
  const w = 340, h = 460; // fixed size (the redraw nudge briefly changes it by a pixel)
  const b = tray ? tray.getBounds() : { x: 0, y: 0, width: 0, height: 0 };
  const point = b.width ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : screen.getCursorScreenPoint();
  const area = screen.getDisplayNearestPoint(point).workArea;
  let x = Math.round(point.x - w / 2), y;
  if (point.y > area.y + area.height / 2) y = area.y + area.height - h - 10; else y = area.y + 10;
  if (b.width && (point.x < area.x || point.x > area.x + area.width)) x = point.x < area.x ? area.x + 10 : area.x + area.width - w - 10; // taskbar on the side
  x = Math.min(Math.max(x, area.x + 10), area.x + area.width - w - 10);
  popup.setBounds({ x, y, width: w, height: h }); // bounds, not just a position, so it takes that screen's scale
}
function togglePopup() {
  if (!popup) createPopup();
  if (popup.isVisible()) { hidePopup(); return; }
  if (Date.now() - popupHiddenAt < 250) return; // the click that closed it
  placePopup(); showCrisp(popup); popup.focus();
  popup.webContents.send("hm:shown");
}
function hidePopup() { if (popup && popup.isVisible()) { popup.hide(); popupHiddenAt = Date.now(); } }

// Sign-in happens on the website's own sign-in page, in a private window; the app keeps the member's tokens.
function openSignIn(mode) {
  if (signWin) { signWin.show(); signWin.focus(); return; }
  if (DEMO) { tokens.save({ accessToken: "demo", refreshToken: "demo", expiresAt: Date.now() + 3600e3 }); afterSignIn(); return; }
  const part = "hm-signin-" + Date.now();
  signWin = new BrowserWindow({
    ...onCursorScreen(1000, 780), minWidth: 420, minHeight: 560, title: "Sign in to Hourmark", icon: asset("icon.png"),
    parent: win && win.isVisible() ? win : undefined, backgroundColor: bg(), autoHideMenuBar: true,
    webPreferences: { partition: part, contextIsolation: true, nodeIntegration: false, sandbox: true, devTools: DEVTOOLS }
  });
  const allowed = (u) => { try { const h = new URL(u).hostname; return u.startsWith(SITE) || /(^|\.)(wix\.com|wixapis\.com|wix-site-host\.com|google\.com|gstatic\.com|recaptcha\.net)$/.test(h); } catch (e) { return false; } };
  signWin.webContents.on("will-navigate", (e, url) => {
    if (url.startsWith(SITE) && /[?&]app-google=1\b/.test(url)) { e.preventDefault(); googleInBrowser(); return; } // "Continue with Google"
    if (!allowed(url)) { e.preventDefault(); openOutside(url); }
  });
  signWin.webContents.setWindowOpenHandler(({ url }) => { openOutside(url); return { action: "deny" }; });
  signWin.webContents.once("did-finish-load", () => crisp(signWin));
  signWin.loadURL(`${SITE}/login.html?from=app&returnTo=/account.html${mode === "signup" ? "&mode=signup" : ""}`);
  const key = `wix-visitor-${CLIENT_ID}`;
  const poll = setInterval(async () => {
    if (!signWin || signWin.isDestroyed()) return;
    try {
      if (!signWin.webContents.getURL().startsWith(SITE)) return;
      const raw = await signWin.webContents.executeJavaScript(`localStorage.getItem(${JSON.stringify(key)})`, true);
      const t = raw ? JSON.parse(raw) : null;
      if (t && t.role === "member" && t.refreshToken) {
        clearInterval(poll);
        tokens.save({ accessToken: t.accessToken, refreshToken: t.refreshToken, expiresAt: t.expiresAt || 0 });
        signWin.close();
        afterSignIn();
      }
    } catch (e) {}
  }, 700);
  signWin.on("closed", () => { clearInterval(poll); signWin = null; session.fromPartition(part).clearStorageData().catch(() => {}); scheduleSend(); });
  scheduleSend();
}
// ---------- Continue with Google ----------
// Google doesn't allow signing in inside an app's own window, so the app opens the person's browser for it.
// The website runs the Google sign-in there and hands the finished sign-in back to the app through a
// one-time address on this computer (127.0.0.1, a random port, a random code that only this sign-in
// knows). Nothing else can use it: it only answers that code, only from this computer, and closes after
// one sign-in or ten minutes. The browser itself isn't left signed in by it.
let googleLoop = null;
const DONE_PAGE = (ok) => `<!doctype html><meta charset="utf-8"><title>Hourmark</title><meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{font:16px/1.5 system-ui,sans-serif;display:grid;place-items:center;min-height:90vh;margin:0;background:#F5F3EE;color:#1C1B19}main{max-width:420px;padding:24px;text-align:center}h1{font-weight:500;font-size:1.5rem;margin:0 0 8px}p{margin:0;color:#5B5A55}@media (prefers-color-scheme:dark){body{background:#151412;color:#F0ECE4}p{color:#B5B1A8}}</style>
<main><h1 id="t">${ok ? "Signing you in…" : "This sign-in link has expired"}</h1><p id="p">${ok ? "One moment." : "Go back to Hourmark and choose Continue with Google again."}</p></main>
${ok ? `<script>(function(){var h=location.hash.slice(1);history.replaceState(null,"",location.pathname+location.search);
fetch(location.pathname+location.search,{method:"POST",headers:{"Content-Type":"text/plain"},body:h}).then(function(r){
document.getElementById("t").textContent=r.ok?"You're signed in":"That didn't work";
document.getElementById("p").textContent=r.ok?"Hourmark is open and signed in. You can close this tab.":"Go back to Hourmark and try again.";}).catch(function(){});})();</script>` : ""}`;
let googleStarting = false;
function googleInBrowser() {
  if (googleLoop) { openOutside(googleLoop.url); return; }
  if (googleStarting) return; // a second click while the first is still starting
  googleStarting = true;
  const n = crypto.randomBytes(24).toString("base64url");
  const server = http.createServer((req, res) => {
    let u; try { u = new URL(req.url, "http://127.0.0.1"); } catch (e) { res.writeHead(400); res.end(); return; }
    const ok = u.pathname === "/hourmark-signin" && u.searchParams.get("n") === n;
    if (!ok) { res.writeHead(404, { "Content-Type": "text/plain" }); res.end("Not found"); return; }
    const headers = { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "Content-Security-Policy": "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'" };
    if (req.method === "GET") { res.writeHead(200, headers); res.end(DONE_PAGE(true)); return; }
    if (req.method !== "POST") { res.writeHead(405); res.end(); return; }
    let body = "";
    req.on("data", (c) => { body += c; if (body.length > 20000) req.destroy(); });
    req.on("end", () => {
      let t = null;
      try { t = JSON.parse(decodeURIComponent(body)); } catch (e) {}
      if (!t || t.role !== "member" || typeof t.refreshToken !== "string" || !t.refreshToken) { res.writeHead(400); res.end(); return; }
      res.writeHead(204); res.end();
      tokens.save({ accessToken: String(t.accessToken || ""), refreshToken: t.refreshToken, expiresAt: Number(t.expiresAt) || 0 });
      stopGoogleLoop();
      if (signWin && !signWin.isDestroyed()) signWin.close();
      afterSignIn();
    });
  });
  server.on("error", () => { googleStarting = false; stopGoogleLoop(); });
  server.listen(0, "127.0.0.1", () => {
    googleStarting = false;
    const port = server.address().port;
    googleLoop = { server, url: `${SITE}/login.html?google=1&app=${port}&n=${n}`, timer: setTimeout(stopGoogleLoop, 10 * 60e3) };
    openOutside(googleLoop.url);
  });
}
// Development-only test hook (never in an installed app): start the handoff and print its address.
if (process.env.HOURMARK_TEST_GOOGLE && !app.isPackaged) app.whenReady().then(() => setTimeout(() => { googleInBrowser(); setTimeout(() => console.log("GOOGLE_LOOP " + (googleLoop ? googleLoop.url : "none")), 300); }, 1500));
function stopGoogleLoop() {
  if (!googleLoop) return;
  clearTimeout(googleLoop.timer);
  try { googleLoop.server.close(); } catch (e) {}
  googleLoop = null;
}
async function afterSignIn() {
  showWindow("today");
  scheduleSend();
  await refreshMember();
  await data.sync().catch(() => {});
  scheduleSend();
}
async function refreshMember() {
  if (!api.signedIn()) return;
  try { store.set("member", await api.me()); await refreshProfile(); await refreshBadge(); }
  catch (e) {
    // The account no longer exists (for example, deleted in the Wix dashboard): sign out, keeping unsaved games.
    if (e instanceof ApiError && (e.status === 403 || e.status === 404)) signOut();
  }
  scheduleSend();
}
// The verified badges next to the name: decided by the website's server (the owner sets them there or here).
// The owner and admins can carry several, highest first; the Founder crown is the owner's alone.
const BADGES = ["crown", "diamond", "red", "gold", "silver", "bronze", "blue"];
const badgeList = (b) => { const l = Array.isArray(b) ? b : b ? [b] : []; return BADGES.filter((k) => l.includes(k)); };
let badgeWant = null, badgeBusy = false; // the owner's badge choice while it saves
// The owner's chosen plate under their name: their own ("hq") or any premium rank plate (premium is the owner's alone for now).
const PLATES = ["none", "hq", "nova", "bloom", "frost", "ember", "crescent", "sigil", "lantern", "tome", "hourglass", "astrolabe", "laurel"];
// saved as { id, text: { title, division } } (older versions saved just the id)
const plateSaved = () => { const v = store.get("plate"); return v && typeof v === "object" ? v : v ? { id: v, text: null } : null; };
let plateWant = null, plateBusy = false;
function verified() {
  const v = api.signedIn() ? store.get("badge") : null;
  const l = v ? badgeList(v.badge) : [];
  const role = (v && v.role) || "member", pl = plateSaved();
  const premium = api.signedIn() && !!store.get("premium"); // rank plates: every signed-in member, as the server says
  const ok = premium && pl && PLATES.includes(pl.id) && (role === "owner" || !["hq", "nova"].includes(pl.id));
  return { role, badge: l.length ? l : null, premium, plate: ok ? pl.id : role === "owner" ? "hq" : "none", plateText: ok ? pl.text || null : null };
}
async function refreshBadge() {
  try {
    const r = await api.role(SITE);
    if (r && r.role && !badgeBusy) { const l = badgeList(r.badges || r.badge); store.set("badge", { role: r.role, badge: l.length ? l : null }); }
    if (r && r.role) store.set("premium", !!r.premium);
    if (r && r.premium && PLATES.includes(r.plate) && !plateBusy) store.set("plate", { id: r.plate, text: r.plateText || null });
  } catch (e) {} // offline or the website is busy: keep showing the last known badge
  scheduleSend();
}
// The goal and photo set on the website (Settings and the tracker) show up here too.
// Weekly goals changed here are kept as "unsaved" until the account has them, so a check of the account
// in between (or while offline) never puts the older goals back.
let goalsSave = null;
function saveGoals(goals) {
  if (!api.signedIn()) return Promise.resolve(false);
  const json = JSON.stringify(goals);
  const run = (goalsSave || Promise.resolve()).catch(() => {}).then(() => api.saveProfile({ goals: json }))
    .then(() => { if (JSON.stringify(prefs().goals || {}) === json) store.set("goalsUnsaved", false); return true; }, () => false);
  goalsSave = run;
  return run;
}
let librarySave = null;
function saveLibrary(lib) {
  if (!api.signedIn()) return Promise.resolve(false);
  const json = JSON.stringify(lib);
  const run = (librarySave || Promise.resolve()).catch(() => {}).then(() => api.saveProfile({ library: json }))
    .then(() => { if (JSON.stringify(store.get("library") || {}) === json) store.set("libraryUnsaved", false); return true; }, () => false);
  librarySave = run;
  return run;
}
let profileAt = 0;
async function refreshProfile() {
  profileAt = Date.now();
  try {
    if (store.get("goalsUnsaved")) await saveGoals(prefs().goals || {});
    if (store.get("libraryUnsaved")) await saveLibrary(store.get("library") || {});
    const p = await api.profile();
    store.set("photo", p.photo || "");
    if (p.goal >= 15 && p.goal <= 720 && p.goal !== prefs().goal) store.set("prefs", { ...(store.get("prefs") || {}), goal: p.goal });
    const goals = cleanGoals(p.goals);
    if (!store.get("goalsUnsaved") && JSON.stringify(goals) !== JSON.stringify(prefs().goals || {})) store.set("prefs", { ...(store.get("prefs") || {}), goals });
    const lib = cleanLibrary(p.library);
    if (!store.get("libraryUnsaved") && JSON.stringify(lib) !== JSON.stringify(store.get("library") || {})) store.set("library", lib);
  } catch (e) {}
  scheduleSend();
}
function signOut() {
  tokens.save(null);
  store.set("photo", "");
  // Weekly goals belong to the account: the next person to sign in here starts from their own.
  store.set("goalsUnsaved", false);
  if (Object.keys(prefs().goals || {}).length) store.set("prefs", { ...(store.get("prefs") || {}), goals: {} });
  store.set("badge", null); store.set("plate", null); store.set("premium", null);
  store.set("library", {}); store.set("libraryUnsaved", false);
  data.signOut();
  store.set("member", null);
  scheduleSend();
}

// ---------- Game tracking ----------
function closeSession(g, endedAt) {
  if (g.away) return; // that part was already saved when you went away
  const minutes = Math.round((endedAt - g.startedAt) / MIN);
  if (minutes >= 1) data.add({ c: "gaming", title: g.name.slice(0, 60), s: g.startedAt, e: endedAt, m: minutes, source: "desktop" });
}
function persistPlaying() { store.set("open", [...playing.values()]); }

// Is this process still running? Signal 0 only asks; nothing is sent to the program.
function alive(pid) { try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; } }
// A game found in a process list counts only while one of its processes is still running (the list can be
// up to 10 seconds old). Hits without process ids are taken as they are.
const liveHit = (hit) => !hit.pids || !hit.pids.length || hit.pids.some(alive);

let ticking = false;
// Running programs come from one helper that stays open (cheap). If it isn't reporting, ask the slow way,
// at most once a minute, so a blocked helper never turns into a PowerShell start every 10 seconds.
// The helper reports as soon as a program starts or closes (within about 2 seconds); games are checked then,
// so a game's timer starts right away instead of waiting for the next 10-second tick.
const procWatch = new ProcessWatch({ onChange: () => { clearTimeout(scanSoon); scanSoon = setTimeout(() => scanGames().then(scheduleSend).catch(() => {}), 100); } });
let scanSoon = null;
let slowList = [], slowAt = 0;
async function runningNow() {
  const l = procWatch.latest();
  if (l) return l;
  if (Date.now() - slowAt > 60000) { slowAt = Date.now(); slowList = await detector.runningProcesses(); }
  return slowList;
}
let scanning = false, scanAgain = false;
let lastPersistSig = "", lastPersistAt = 0;
async function scanGames() {
  if (scanning) { scanAgain = true; return; } // one at a time; a change that comes in meanwhile is looked at next
  scanning = true;
  try {
    do {
      scanAgain = false;
      if (store.get("paused") || DEMO) return;
      const procs = await runningNow();
      const found = detector.identify(procs, library, store.get("custom"), store.get("ignored"));
      for (const [name, hit] of found) if (!liveHit(hit)) found.delete(name);
      const now = Date.now();
      for (const [name, hit] of found) {
        icons.want({ name, image: hit.image, exe: hit.iconExe !== undefined ? hit.iconExe : hit.exe });
        let g = playing.get(name);
        // Still running, but not seen for a long while (the PC slept, or Hourmark was closed or crashed):
        // the earlier session ended when the game was last seen, and a new one starts now.
        if (g && now - g.lastSeen > 2 * 60 * 1000) { closeSession(g, g.lastSeen); playing.delete(name); g = null; }
        if (g) { g.lastSeen = now; g.pids = hit.pids; delete g.deadAt; }
        else playing.set(name, { name, source: hit.source, startedAt: now, lastSeen: now, pids: hit.pids });
      }
      for (const [name, g] of playing) {
        if (!found.has(name) && now - g.lastSeen > GONE_MS) { closeSession(g, g.lastSeen); playing.delete(name); }
      }
      // Saved when a game starts or stops, and otherwise every 10 seconds (so a crash loses little).
      const sig = [...playing.keys()].join("|");
      if (sig !== lastPersistSig || now - lastPersistAt >= TICK_MS) { persistPlaying(); lastPersistSig = sig; lastPersistAt = now; }
    } while (scanAgain);
  } finally { scanning = false; }
}
async function tick() {
  if (ticking) return;
  ticking = true;
  try {
    await scanGames().catch(() => {});
    awayTick(Date.now());
    autoTick(Date.now());
    checkReminder();
    checkWellbeing();
    checkWeekly();
    scheduleSend();
  } finally { ticking = false; }
}
// A closed game stops right away: every 2 seconds the processes of running games are checked. When all of a
// game's processes are gone, one fresh look at the running programs makes sure it didn't just hand over to
// another of its programs (a launcher starting the game, say); if not, the session ends when it closed.
let exitCheck = false;
async function watchExits() {
  if (exitCheck || DEMO || !playing.size || store.get("paused")) return;
  const gone = [...playing.values()].filter((g) => g.pids && g.pids.length && !g.pids.some(alive));
  if (!gone.length) return;
  exitCheck = true;
  try {
    const now = Date.now();
    for (const g of gone) if (!g.deadAt) g.deadAt = now;
    const procs = await detector.runningProcesses();
    if (!procs.length) return; // couldn't look: the regular check ends it a little later
    const found = detector.identify(procs, library, store.get("custom"), store.get("ignored"));
    let changed = false;
    for (const g of gone) {
      if (playing.get(g.name) !== g) continue; // already ended by the regular check
      const hit = found.get(g.name);
      if (hit && liveHit(hit)) { g.pids = hit.pids; g.lastSeen = Date.now(); delete g.deadAt; continue; }
      // Normally it ended when it was noticed gone (within 2 seconds). If it was last seen long before that
      // (Hourmark was closed, or the PC slept), it ended when it was last seen.
      const end = g.deadAt - g.lastSeen > 30000 ? g.lastSeen : g.deadAt;
      closeSession(g, Math.max(g.startedAt, end));
      playing.delete(g.name);
      changed = true;
    }
    if (changed) { persistPlaying(); scheduleSend(); }
  } catch (e) {} finally { exitCheck = false; }
}
// ---------- Time away from a game ----------
// With "Don't count time away" on (Settings), a game stops counting after some minutes without the keyboard,
// the mouse or a controller (see padwatch.js), or as soon as the screen locks. What was played is saved then,
// ending when you were last active; it counts again from the moment you're back, as a new session.
const pads = new PadWatch();
function inputIdleSeconds(now) {
  if (process.env.HOURMARK_TEST_IDLE) { try { return Number(require("fs").readFileSync(process.env.HOURMARK_TEST_IDLE, "utf8")) || 0; } catch (e) { return 0; } }
  if (DEMO) return 0;
  let idle = 0;
  try { idle = powerMonitor.getSystemIdleTime(); } catch (e) {}
  return Math.min(idle, pads.idleSeconds(now));
}
function awayTick(now) {
  const a = prefs().away, on = a.on && playing.size > 0;
  if (on) pads.start(); else pads.stop();
  if (!a.on) { // turned off while away: count from now on
    for (const g of playing.values()) if (g.away) { delete g.away; g.startedAt = now; }
    return;
  }
  if (!playing.size) return;
  const idle = screenLocked ? Infinity : inputIdleSeconds(now), limit = (AWAY_CHOICES.includes(a.minutes) ? a.minutes : 10) * 60;
  let changed = false;
  for (const g of playing.values()) {
    if (!g.away && idle >= limit) {
      const lastActive = screenLocked ? now : now - idle * 1000;
      closeSession(g, Math.max(g.startedAt, Math.min(now, lastActive)));
      g.away = Math.max(g.startedAt, Math.min(now, lastActive));
      changed = true;
    } else if (g.away && idle < 30) {
      g.startedAt = Math.min(now, Math.max(g.away, now - idle * 1000));
      delete g.away; delete g.breaksShown; // a break: the next stretch starts from here
      changed = true;
    }
  }
  if (changed) { persistPlaying(); scheduleSend(); }
}

// ---------- Automatic tracking for YouTube, series, studies and focus ----------
// Off until the person turns a category on. Only the front window counts; a timer they start
// themselves, a locked screen or sleep stops it, so nothing is counted twice.
function autoOn() { const on = activity.normalize(store.get("autoTrack")).on; return Object.values(on).some(Boolean); }
function demoFront() {
  return process.env.HOURMARK_DEMO === "auto" ? { proc: "Code", title: "tracker.js - hourmark - Visual Studio Code" } : null;
}
function autoTick(now) {
  const on = autoOn();
  if (!DEMO) { if (on) front.start(); else front.stop(); }
  const win = DEMO ? demoFront() : front.latest();
  const match = on ? activity.matchWindow(win, store.get("autoTrack")) : null;
  let idleSeconds = 0;
  try { idleSeconds = powerMonitor.getSystemIdleTime(); } catch (e) {}
  auto.update(now, match, { idleSeconds, blocked: !on || screenLocked || !!data.running() });
  store.set("autoOpen", auto.snapshot());
}
function saveAuto(s) {
  const minutes = Math.round((s.end - s.start) / MIN);
  if (minutes >= 1 && CATS[s.cat]) data.add({ c: s.cat, title: s.name.slice(0, 60), s: s.start, e: s.end, m: minutes, source: "desktop" });
  scheduleSend();
}
function setAutoTrack(fn) {
  const cur = activity.normalize(store.get("autoTrack"));
  store.set("autoTrack", fn(cur) || cur);
  auto.revalidate(store.get("autoTrack"));
  autoTick(Date.now());
  scheduleSend();
  return { ok: true };
}

function setPaused(p) {
  store.set("paused", p);
  if (!DEMO) { if (p) procWatch.stop(); else procWatch.start(); }
  if (p) { for (const g of playing.values()) closeSession(g, Math.max(g.startedAt, g.lastSeen)); playing.clear(); persistPlaying(); }
  scheduleSend();
}
async function refreshLibrary() {
  library = DEMO ? require("./demo").library : await detector.scanLibrary();
  for (const g of library) icons.want(g);
  for (const c of store.get("custom") || []) icons.want({ name: c.name, exe: c.exe });
  scheduleSend();
}

// A newer version on the website: the window asks right away; if it's hidden, a notification says so once.
let lastUpdateCheck = 0;
async function checkForUpdate() {
  if (DEMO && !process.env.HOURMARK_UPDATE_URL) return;
  lastUpdateCheck = Date.now();
  if (!(await updater.check()) || updater.state.status !== "available") return;
  const v = updater.state.version;
  if (updateNotified === v || (win && win.isVisible() && !win.isMinimized())) return;
  updateNotified = v;
  if (!Notification.isSupported()) return;
  const n = new Notification({ title: "Hourmark update ready", body: `Version ${v} is available. Click to update.`, icon: asset("icon.png") });
  n.on("click", () => showWindow());
  n.show();
}

// A planned focus block ends on its own, with a notification.
function checkTimer() {
  const r = data.running();
  if (r && r.planned && Date.now() >= r.s + r.planned * MIN) {
    data.stop(r.lid, r.s + r.planned * MIN);
    notify(`${CATS[r.c] || "Timer"} block done`, `${fmtHM(r.planned)}${r.title ? " of " + r.title : ""} saved. Nice work.`);
    scheduleSend();
  }
}
// Optional nudge after a set amount of gaming in one day.
function checkReminder() {
  const p = prefs();
  if (!p.reminder.on) return;
  const today = startOfDay(Date.now()), key = new Date(today).toDateString();
  if (store.get("remindedDay") === key) return;
  let min = data.sessions.filter((r) => r.c === "gaming" && r.s >= today).reduce((a, r) => a + (r.running ? (Date.now() - r.s) / MIN : r.m), 0);
  for (const g of playing.values()) if (!g.away) min += (Date.now() - Math.max(g.startedAt, today)) / MIN;
  if (min >= p.reminder.minutes) {
    store.set("remindedDay", key);
    notify(`You've played ${fmtHM(min)} today`, "Maybe time for a break? Hourmark keeps tracking either way.");
  }
}

// ---------- Break reminders and the late-night note (see wellbeing.js) ----------
function checkWellbeing(now = Date.now()) {
  if (DEMO && !process.env.HOURMARK_DEMO_WELLBEING) return;
  const p = prefs(), games = [...playing.values()].filter((g) => !g.away);
  if (!games.length) return;
  if (p.breaks.on) {
    const due = wellbeing.breakDue(games, now, p.breaks.minutes);
    if (due) {
      due.game.breaksShown = due.count;
      persistPlaying();
      notify(`${fmtHM((now - due.game.startedAt) / MIN)} of ${due.game.name}`, "Maybe a short break? Stand up, have some water, rest your eyes. Hourmark keeps tracking either way.");
    }
  }
  if (p.night.on) {
    const key = wellbeing.nightDue(now, p.night.hour, store.get("nightFor"));
    if (key) {
      store.set("nightFor", key);
      notify(`It's past ${wellbeing.hourText(p.night.hour)}`, `Still playing ${games[0].name}. Just letting you know, in case you'd like to wind down soon.`);
    }
  }
}

// ---------- Keyboard shortcuts (off until turned on in Settings) ----------
// They work from anywhere, even in a game, so they use three keys that games and other apps rarely take.
const SHORTCUTS = { show: "Ctrl+Alt+Shift+H", timer: "Ctrl+Alt+Shift+T" };
let keysTaken = [];
function lastTimerCat() {
  const r = data.sessions.filter((x) => x.source === "timer" && x.c !== "gaming").sort((a, b) => b.s - a.s)[0];
  return r ? r.c : "focus";
}
function toggleTimerByKey() {
  if (!api || !api.signedIn()) return;
  const r = data.running();
  if (r) { data.stop(r.lid); notify(`${CATS[r.c]} stopped`, `${fmtHM((Date.now() - r.s) / MIN)} saved.`); }
  else { const c = lastTimerCat(); data.start(c, "", 0); notify(`${CATS[c]} started`, `Press ${SHORTCUTS.timer.replace(/\+/g, " + ")} again to stop it.`); }
  scheduleSend();
}
function applyShortcuts() {
  try { globalShortcut.unregisterAll(); } catch (e) {}
  keysTaken = [];
  if (!prefs().keys) return;
  const add = (acc, fn) => { let ok = false; try { ok = globalShortcut.register(acc, fn); } catch (e) {} if (!ok) keysTaken.push(acc); };
  add(SHORTCUTS.show, () => { if (win && win.isVisible() && win.isFocused()) win.hide(); else showWindow(); });
  add(SHORTCUTS.timer, toggleTimerByKey);
}

// ---------- Weekly summary ----------
// Once a week (on Monday morning, or the first time Hourmark runs before Thursday), one quiet notification sums
// up last week, Monday to Sunday. Clicking it opens Insights. It can be turned off in Settings.
function checkWeekly(now = Date.now()) {
  if (!prefs().weekly || !api || !api.signedIn() || DEMO && !process.env.HOURMARK_DEMO_WEEKLY) return;
  const key = weeklyDue(now, store.get("weeklyFor"));
  if (!key) return;
  if (!data.lastSync && !DEMO) return; // wait until the account's time is here
  const w = lastWeekSummary(data.sessions, now);
  store.set("weeklyFor", key);
  if (w.total < 30) return; // a quiet week: nothing to say
  const order = ["study", "focus", "gaming", "series", "youtube"].filter((c) => (w.per[c] || 0) >= 1);
  const name = (c) => (c === "gaming" ? "Games" : CATS[c]);
  const body = order.map((c) => `${name(c)} ${fmtHM(w.per[c])}`).join(" · ") + ". See more in Insights.";
  if (!Notification.isSupported()) return;
  const n = new Notification({ title: `Your week: ${fmtHM(w.total)} tracked`, body, icon: asset("icon.png") });
  n.on("click", () => showWindow("insights"));
  n.show();
}

// ---------- Tray ----------
function buildTray() {
  if (!tray) {
    tray = new Tray(nativeImage.createFromPath(asset("tray.png")));
    tray.on("click", togglePopup);
    tray.on("double-click", () => showWindow());
  }
  const d = detectState(), r = data.running();
  const nowLine = d.playing.length ? "Playing " + d.playing.map((g) => g.name).join(", ")
    : d.away.length ? `${d.away.map((g) => g.name).join(", ")} open · away, not counting`
    : r ? `${CATS[r.c]}${r.title ? " · " + r.title : ""} running`
    : d.auto.length ? `${CATS[d.auto[0].cat]} · ${d.auto[0].name}, noticed automatically`
    : d.paused ? "Game detection paused" : "Nothing running";
  tray.setToolTip("Hourmark · " + nowLine);
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: nowLine, enabled: false },
    ...(r ? [{ label: `Stop ${CATS[r.c]}`, click: () => { data.stop(r.lid); scheduleSend(); } }] : []),
    { type: "separator" },
    { label: "Open Hourmark", click: () => showWindow() },
    { label: "Pause game detection", type: "checkbox", checked: d.paused, click: (i) => setPaused(i.checked) },
    { label: IS_LINUX ? "Start when I sign in" : "Start with Windows", type: "checkbox", checked: loginOn(), click: (i) => setOpenAtLogin(i.checked) },
    { type: "separator" },
    { label: "Quit Hourmark", click: quit }
  ]));
}
// Start at sign-in: see startup.js.
let startup = null;
const loginOn = () => (startup ? startup.isOn() : false);
function setOpenAtLogin(on) {
  const now = startup ? startup.set(!!on) : false;
  scheduleSend();
  return now;
}
function quit() {
  quitting = true;
  for (const g of playing.values()) closeSession(g, g.lastSeen);
  playing.clear(); persistPlaying();
  if (auto) { auto.flush(); store.set("autoOpen", null); }
  if (front) front.stop();
  procWatch.stop();
  const done = data.syncing || (api.signedIn() && data.outbox.length ? data.sync() : null);
  if (done) Promise.race([done, new Promise((r) => setTimeout(r, 3000))]).finally(() => app.quit()); else app.quit();
}

// ---------- Actions from the screens ----------
const clean = (v, n) => String(v == null ? "" : v).trim().slice(0, n);
const isCat = (c) => Object.prototype.hasOwnProperty.call(CATS, c);
const actions = {
  // an app window reporting something that broke (see "Error reports" below)
  report(message, source, page) { reportError(message, source, page); return { ok: true }; },
  // Only the owner picks their own badge; the server checks that again. The choice shows at once; saves
  // run one at a time, and taps made while one saves are folded into the next (the latest tap wins).
  async setBadge(badges) {
    const cur = verified(), want0 = ["crown", ...badgeList(badges).filter((k) => k !== "crown")];
    if (cur.role !== "owner" || !Array.isArray(badges)) return { ok: false };
    badgeWant = want0;
    store.set("badge", { role: "owner", badge: want0 });
    sendState();
    if (badgeBusy) return { ok: true, badge: want0, queued: true };
    badgeBusy = true;
    let confirmed = cur.badge || ["crown"];
    try {
      while (badgeWant && badgeWant.join() !== badgeList(confirmed).join()) { const want = badgeWant; const r = await api.setMyBadge(SITE, want.filter((k) => k !== "crown")); confirmed = badgeList(r.badges || r.badge); }
      return { ok: true, badge: confirmed };
    } catch (e) {
      return { ok: false, error: e.message || "Couldn't save your badge. Try again." };
    } finally {
      badgeWant = null; badgeBusy = false;
      store.set("badge", { role: "owner", badge: confirmed });
    }
  },
  // The owner's plate choice shows at once and is saved to their account (the website shows the same one).
  // Taps made while one saves are folded into the next save (the latest tap wins).
  async setPlate(plate, title, division) {
    const me = verified();
    if (!me.premium || !PLATES.includes(plate) || (me.role !== "owner" && ["hq", "nova"].includes(plate))) return { ok: false };
    const text = title ? { title: String(title).slice(0, 20), division: String(division || "").slice(0, 6) } : null;
    plateWant = plate; store.set("plate", { id: plate, text }); sendState();
    if (plateBusy) return { ok: true, plate, queued: true };
    plateBusy = true;
    let saved = null;
    try {
      for (let round = 0; plateWant && plateWant !== saved && round < 4; round++) {
        const want = plateWant, r = await api.setMyPlate(SITE, want); saved = r.plate;
        if (plateWant === want) { plateWant = null; store.set("plate", { id: r.plate, text: r.title ? { title: r.title, division: r.division || "" } : null }); }
      }
      return { ok: true, plate: saved };
    } catch (e) {
      return { ok: false, error: e.message || "Couldn't save your plate. Try again." };
    } finally { plateWant = null; plateBusy = false; }
  },
  // Premium rank plates: for subscribers in future; for now only the owner has premium features.
  async ranks() {
    if (!verified().premium) return { ok: false };
    try { return { ok: true, ranks: await api.ranks(SITE) }; } catch (e) { return { ok: false, error: e.message || "Couldn't load your ranks." }; }
  },
  start(c, title, planned) {
    if (!isCat(c) || c === "gaming") return { ok: false };
    const p = Number(planned) || 0;
    data.start(c, clean(title, 80), p > 0 && p <= 600 ? Math.round(p) : 0);
    return { ok: true };
  },
  stop() { const r = data.running(); if (r) data.stop(r.lid); return { ok: true }; },
  logTime(c, title, minutes, day) {
    minutes = Math.round(Number(minutes));
    const picked = new Date(String(day) + "T00:00:00").getTime(), today = startOfDay(Date.now());
    if (!isCat(c)) return { ok: false, error: "Pick what you spent the time on." };
    if (c === "gaming" && !clean(title, 60)) return { ok: false, error: "Enter the game you played." };
    if (!(minutes >= 1 && minutes <= 1440)) return { ok: false, error: "Enter a time between 1 minute and 24 hours." };
    if (isNaN(picked) || picked > today || today - picked > 365 * DAY) return { ok: false, error: "Pick a date from the past year, up to today." };
    const end = picked === today ? Date.now() : picked + 20 * 3600000;
    data.logTime(c, clean(title, c === "gaming" ? 60 : 80), minutes, end);
    return { ok: true };
  },
  remove(lid) {
    const r = data.remove(String(lid));
    return r ? { ok: true, removed: { c: r.c, title: r.title, s: r.s, e: r.e, m: r.m, source: r.source } } : { ok: false };
  },
  restore(r) {
    if (!r || !isCat(r.c) || !Number.isFinite(r.s) || !Number.isFinite(r.e) || !(r.m >= 1)) return { ok: false };
    data.add({ c: r.c, title: clean(r.title, 80), s: r.s, e: r.e, m: Math.round(r.m), source: clean(r.source, 20) });
    return { ok: true };
  },
  rename(lid, title) { const r = data.find(String(lid)); if (!r || r.running) return { ok: false }; data.update(r.lid, { title: clean(title, r.c === "gaming" ? 60 : 80) }); return { ok: true }; },
  signIn(mode) { openSignIn(mode === "signup" ? "signup" : "signin"); return { ok: true }; },
  signOut() { signOut(); return { ok: true }; },
  syncNow() { data.kick(); return { ok: true }; },
  // The sidebar's refresh button: refresh the whole app, not just the session sync. Re-detect what's
  // running now, rescan the installed games, pull the account + profile (name, photo, goal) from the
  // website, and push/pull sessions. Each step is guarded so one failing part never fails the rest.
  async refreshAll() {
    await tick().catch(() => {});
    await refreshLibrary().catch(() => {});
    if (api.signedIn()) {
      await refreshMember().catch(() => {});
      await data.sync().catch(() => {});
    }
    scheduleSend();
    return { ok: true };
  },
  setPaused(p) { setPaused(!!p); return { ok: true }; },
  setLogin(on) { const now = setOpenAtLogin(!!on); return { ok: now === !!on, on: now }; },
  setGame(key, fields) {
    const k = String(key || "").trim().toLowerCase().slice(0, 80);
    if (!k || !fields || typeof fields !== "object") return { ok: false };
    const lib = { ...(store.get("library") || {}) }, cur = { ...(lib[k] || {}) };
    if ("s" in fields) { if (GAME_STATUS.includes(fields.s)) cur.s = fields.s; else delete cur.s; }
    if ("h" in fields) { const h = Number(fields.h); if (h >= 1 && h <= 5000) cur.h = Math.round(h); else delete cur.h; }
    if (cur.s || cur.h) lib[k] = cur; else delete lib[k];
    const clean = cleanLibrary(lib);
    store.set("library", clean); store.set("libraryUnsaved", true);
    saveLibrary(clean);
    scheduleSend();
    return { ok: true };
  },
  setPref(key, value) {
    const p = { ...(store.get("prefs") || {}) };
    if (key === "goal" && Number(value) >= 15 && Number(value) <= 720) { p.goal = Math.round(Number(value)); if (api.signedIn()) api.saveProfile({ goal: p.goal }).catch(() => {}); }
    else if (key === "reminderOn") p.reminder = { ...prefs().reminder, on: !!value };
    else if (key === "reminderMinutes" && Number(value) >= 30 && Number(value) <= 720) { p.reminder = { ...prefs().reminder, minutes: Math.round(Number(value)) }; store.set("remindedDay", null); }
    else if (key === "theme" && ["system", "light", "dark"].includes(value)) { p.theme = value; nativeTheme.themeSource = value; }
    else if (key === "seasonal") p.seasonal = !!value;
    else if (key === "cursor") p.cursor = !!value;
    else if (key === "cursorStyle" && ["auto", "calm", "ink", "sky", "pixel", "system", "kawaii"].includes(value)) { if (value === "kawaii" && verified().role !== "owner") return { ok: false }; p.cursorStyle = value; }
    else if (key === "fpsAuto") p.fpsAuto = !!value;
    else if (key === "fpsLimit" && Number(value) >= FPS_MIN && Number(value) <= FPS_MAX) p.fpsLimit = Math.round(Number(value));
    else if (key === "awayOn") p.away = { ...prefs().away, on: !!value };
    else if (key === "awayMinutes" && AWAY_CHOICES.includes(Number(value))) p.away = { ...prefs().away, minutes: Number(value) };
    else if (key === "weekly") p.weekly = !!value;
    else if (key === "keys") { p.keys = !!value; store.set("prefs", p); applyShortcuts(); return { ok: true, taken: keysTaken }; }
    else if (key === "breaksOn") p.breaks = { ...prefs().breaks, on: !!value };
    else if (key === "breaksMinutes" && wellbeing.BREAK_CHOICES.includes(Number(value))) p.breaks = { ...prefs().breaks, minutes: Number(value) };
    else if (key === "nightOn") { p.night = { ...prefs().night, on: !!value }; store.set("nightFor", null); }
    else if (key === "nightHour" && wellbeing.NIGHT_CHOICES.includes(Number(value))) { p.night = { ...prefs().night, hour: Number(value) }; store.set("nightFor", null); }
    else if (key === "goals") { p.goals = cleanGoals(value); store.set("goalsUnsaved", true); saveGoals(p.goals); }
    else return { ok: false };
    store.set("prefs", p);
    return { ok: true };
  },
  async addProgram() {
    const r = await dialog.showOpenDialog(win, { title: "Choose the game's program", properties: ["openFile"], filters: IS_LINUX ? [] : [{ name: "Programs", extensions: ["exe"] }] });
    if (r.canceled || !r.filePaths[0]) return { ok: false };
    const exe = r.filePaths[0];
    const name = path.basename(exe).replace(/\.exe$/i, "").replace(/[-_]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()).slice(0, 60);
    store.set("custom", store.get("custom").filter((c) => c.exe.toLowerCase() !== exe.toLowerCase()).concat({ name, exe }));
    return { ok: true };
  },
  renameProgram(exe, name) { const n = clean(name, 60); if (n) store.set("custom", store.get("custom").map((c) => (c.exe === exe ? { ...c, name: n } : c))); return { ok: true }; },
  removeProgram(exe) { store.set("custom", store.get("custom").filter((c) => c.exe !== exe)); return { ok: true }; },
  setIgnored(name, ignored) {
    if (typeof name !== "string") return { ok: false };
    store.set("ignored", store.get("ignored").filter((n) => n !== name).concat(ignored ? [name] : []));
    return { ok: true };
  },
  async rescan() { await refreshLibrary(); return { ok: true }; },
  open(where) {
    const to = { account: SITE + "/account.html", website: SITE + "/", download: SITE + "/download.html", support: "mailto:" + SUPPORT }[where];
    if (to) openOutside(to);
    return { ok: !!to };
  },
  openMain(view) { showWindow(typeof view === "string" ? view : undefined); return { ok: true }; },
  hidePopup() { hidePopup(); return { ok: true }; },
  icons() { return { ok: true, icons: icons.all() }; },
  updateNow() { return updater.install(); },
  setAuto(cat, on) { if (!activity.CATS.includes(cat)) return { ok: false }; return setAutoTrack((s) => ({ ...s, on: { ...s.on, [cat]: !!on } })); },
  setAutoRule(id, on) { const ids = new Set(activity.catalog().flatMap((c) => c.rules.map((r) => r.id))); if (!ids.has(id)) return { ok: false }; return setAutoTrack((s) => ({ ...s, off: on ? s.off.filter((x) => x !== id) : [...new Set([...s.off, id])] })); },
  addAutoSite(cat, value) {
    const v = clean(value, 40).replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/.*$/, "");
    if (!activity.CATS.includes(cat) || v.length < 2) return { ok: false, error: "Type the site's name as it appears in the tab, like Moodle." };
    const name = v.replace(/\.(com|org|net|edu|io|app|co)(\.[a-z]{2})?$/i, "");
    return setAutoTrack((s) => (s.custom.length >= 50 ? s : { ...s, custom: [...s.custom, { id: crypto.randomUUID(), cat, kind: "site", value: name, name }] }));
  },
  async addAutoApp(cat) {
    if (!activity.CATS.includes(cat)) return { ok: false };
    const r = await dialog.showOpenDialog(win, { title: "Choose the app's program", properties: ["openFile"], filters: IS_LINUX ? [] : [{ name: "Programs", extensions: ["exe"] }] });
    if (r.canceled || !r.filePaths[0]) return { ok: false, canceled: true };
    const exe = path.basename(r.filePaths[0]);
    const name = exe.replace(/\.exe$/i, "");
    return setAutoTrack((s) => (s.custom.length >= 50 ? s : { ...s, custom: [...s.custom, { id: crypto.randomUUID(), cat, kind: "app", value: exe, name }] }));
  },
  removeAutoCustom(id) { return setAutoTrack((s) => ({ ...s, custom: s.custom.filter((c) => c.id !== id) })); },
  updateLater() { return updater.later(); },
  // Clear cache: the screens' saved files, and the pictures of games that are still installed (found again
  // right away). Tracked time, sign-in and settings aren't touched.
  async clearCache() {
    try { await session.defaultSession.clearCache(); } catch (e) {}
    icons.forget(library.map((g) => g.name).concat((store.get("custom") || []).map((c) => c.name)));
    await refreshLibrary();
    for (const w of [win, popup]) if (w && !w.isDestroyed()) w.webContents.reloadIgnoringCache();
    return { ok: true };
  },
  async checkUpdate() { const found = await updater.check(true); return { ok: true, found, failed: !found && !!updater.lastFailed }; },
  popupHeight(h) { if (popup && Number(h) > 200 && Number(h) < 900) { popup.setSize(340, Math.round(Number(h))); if (popup.isVisible()) placePopup(); } return { ok: true }; }
};
ipcMain.handle("hm:get", (e) => (fromUs(e) ? state() : null));
// ---------- Error reports ----------
// When something breaks in the app (a window or its background part), a short anonymous note goes to
// Hourmark's website so it can be fixed: the error, the app version, which screen, and the file and line.
// No IDs and nothing personal: file paths become just the file name (a full path holds the computer's user
// name), folder paths inside messages are removed, and the website strips emails and the like again before
// keeping anything. Only real installs report (not development or demo runs); at most 10 per run, each once.
const reported = new Set();
let reportsLeft = 10;
const unpath = (t) => String(t || "")
  .replace(/(?:[A-Za-z]:\\|\\\\)[^'"`\n)]*/g, (m) => "[path]\\" + m.trim().split("\\").pop()) // Windows (user names can hold spaces)
  .replace(/\/(?:home|Users|root|tmp|var|opt|mnt|media|private)\/[^'"`\n)]*/g, (m) => "[path]/" + m.trim().split("/").pop());
const spot = (stack) => { const m = String(stack || "").split("\n").slice(1).join("\n").match(/([^\s()\\/]+\.js):(\d+):(\d+)/); return m ? `${m[1]}:${m[2]}:${m[3]}` : ""; };
function reportError(message, source, page) {
  try {
    if (DEMO || !app.isPackaged) return;
    message = unpath(message).slice(0, 300); source = unpath(source).replace(/^.*[\\/]/, "").slice(0, 120);
    const key = message + "|" + source;
    if (!message || reported.has(key) || reportsLeft <= 0) return;
    reported.add(key); reportsLeft--;
    // says it's the Hourmark app and which kind of computer, so the report is labelled "Hourmark app · Windows"
    const ua = `Mozilla/5.0 (${process.platform === "win32" ? "Windows NT 10.0" : process.platform === "darwin" ? "Macintosh; Mac OS X" : "X11; Linux x86_64"}) Electron/${process.versions.electron} Hourmark/${app.getVersion()}`;
    fetch(SITE + "/api/error", { method: "POST", headers: { "Content-Type": "application/json", "User-Agent": ua }, body: JSON.stringify({ where: "app", page: String(page || "").slice(0, 40), message, source, version: `${app.getVersion()} ${OS}` }) }).catch(() => {});
  } catch (e) { /* reporting must never cause trouble of its own */ }
}
process.on("uncaughtException", (err) => {
  reportError(err ? `${err.name || "Error"}: ${err.message}` : "Unknown error", spot(err && err.stack), "background");
  // Keep Electron's usual behaviour for a broken background part: tell the person.
  try { dialog.showErrorBox("A JavaScript error occurred in the main process", unpath(String((err && err.stack) || err))); } catch (e) {}
});
process.on("unhandledRejection", (err) => { reportError(err ? `${err.name || "Error"}: ${err.message || err}` : "Unknown error", spot(err && err.stack), "background"); });

ipcMain.handle("hm:do", async (e, name, ...args) => {
  if (!fromUs(e) || !Object.prototype.hasOwnProperty.call(actions, name)) return { ok: false };
  try { const r = await actions[name](...args); if (name === "report") return r; clearTimeout(sendTimer); sendState(); return r; } // show the result right away
  catch (err) { return { ok: false, error: "Something went wrong. Try again." }; }
});
function fromUs(e) { return (win && e.sender === win.webContents) || (popup && e.sender === popup.webContents); }

// ---------- Start ----------
app.on("second-instance", () => showWindow());
app.whenReady().then(async () => {
  app.setAppUserModelId("dev.hourmark.desktop");
  startup = createStartup({ app, isLinux: IS_LINUX });
  if (!DEMO) startup.repair();
  store = new Store(path.join(app.getPath("userData"), "hourmark.json"), { queue: [], custom: [], ignored: [], open: [], paused: false, sessions: [], outbox: [], prefs: {}, member: null, icons: {}, autoTrack: { on: {}, off: [], custom: [] }, autoOpen: null });
  front = new Foreground();
  if (!DEMO && !store.get("paused")) procWatch.start();
  auto = new activity.AutoTracker({ onClose: saveAuto, restore: store.get("autoOpen") });
  if (DEMO && process.env.HOURMARK_DEMO === "auto") store.set("autoTrack", { on: { youtube: true, series: true, study: true, focus: true }, off: [], custom: [] });
  icons = new Icons({ app, nativeImage }, store, scheduleSend);
  // One-off: earlier builds cached javaw.exe's generic Java icon for Minecraft. Forget it once so the
  // Minecraft Launcher's own icon is picked up instead.
  if (store.get("mcIconFix") !== 2) { icons.forget(["Minecraft"]); store.set("mcIconFix", 2); }
  updater = new Updater({
    current: app.getVersion(),
    manifestUrl: process.env.HOURMARK_UPDATE_URL || SITE + "/app-version.json",
    isWin: detector.IS_WIN || SMALL_TEST,
    // The small installer writes to the folder the full installer uses (build/installer.nsi, InstallDir).
    small: { electron: process.versions.electron, resources: process.resourcesPath, userData: app.getPath("userData"), packaged: app.isPackaged,
      expectRes: SMALL_TEST ? process.env.HOURMARK_TEST_EXPECT_RES || process.resourcesPath : path.join(process.env.LOCALAPPDATA || "", "Programs", "Hourmark", "resources"),
      ...(SMALL_TEST && process.env.HOURMARK_TEST_SPAWNLOG ? { spawn: (cmd, args) => { require("fs").writeFileSync(process.env.HOURMARK_TEST_SPAWNLOG, JSON.stringify({ cmd, args })); const { EventEmitter } = require("events"); const c = new EventEmitter(); c.unref = () => {}; setTimeout(() => c.emit("spawn"), 50); return c; } } : {}) },
    onFail: (msg) => reportError(msg, "updater", "background"),
    ...(SMALL_TEST && process.env.HOURMARK_TEST_FILES ? { fetch: (url, o) => globalThis.fetch(String(url).replace(/^https:\/\/[^/]*usrfiles\.com\//, "http://127.0.0.1:" + process.env.HOURMARK_TEST_FILES + "/"), o) } : {}),
    onChange: scheduleSend,
    quit: () => { quitting = true; app.quit(); },
    openPage: (page) => openOutside(page || SITE + "/download.html")
  });
  nativeTheme.themeSource = prefs().theme;
  nativeTheme.on("updated", scheduleSend);
  api = DEMO ? require("./demo").api(tokens) : new Wix(tokens);
  data = new Data(store, api, scheduleSend);
  if (DEMO) require("./demo").seed(data, playing);
  // Games from version 0.1 that were waiting for the tracker page.
  for (const q of store.get("queue") || []) data.add({ c: "gaming", title: q.title, s: q.startedAt, e: q.endedAt, m: q.minutes, source: "desktop" });
  store.set("queue", []);
  // Games that were running when the app last stopped: keep them if still running, else close them at the last time seen.
  for (const g of store.get("open") || []) playing.set(g.name, g);
  createWindow(!process.argv.includes("--hidden"));
  applyShortcuts();
  createPopup();
  for (const ev of ["display-metrics-changed", "display-added", "display-removed"]) screen.on(ev, crispAll);
  for (const ev of ["display-metrics-changed", "display-added", "display-removed"]) screen.on(ev, () => detectHz());
  detectHz();
  buildTray();
  refreshMember();
  data.kick();
  await refreshLibrary();
  tick();
  setInterval(tick, TICK_MS);
  setInterval(watchExits, EXIT_CHECK_MS);
  setInterval(checkTimer, 2000);
  setInterval(refreshLibrary, LIBRARY_MS);
  setInterval(() => data.kick(), SYNC_MS);
  setInterval(refreshMember, 30 * 60000);
  setTimeout(checkForUpdate, 15000);
  setInterval(checkForUpdate, 3600e3); // every hour while it runs in the background
  // Also when you open the window (at most every 15 minutes) and after the computer wakes or unlocks.
  const checkSoon = (minGap) => { if (Date.now() - lastUpdateCheck > minGap) setTimeout(checkForUpdate, 1500); };
  win && win.on("show", () => checkSoon(15 * 60e3));
  win && win.on("focus", () => checkSoon(15 * 60e3));
  powerMonitor.on("resume", () => setTimeout(() => checkSoon(0), 20000));
  powerMonitor.on("unlock-screen", () => checkSoon(15 * 60e3));
  setInterval(() => { if (api.signedIn()) { refreshProfile(); refreshBadge(); } }, 5 * 60000);
  refreshSeason(true);
  setInterval(() => refreshSeason(true), 30 * 60000);
  win && win.on("focus", () => refreshSeason(false));
  // Goals or the daily goal changed on the website show up when you come back to the app.
  win && win.on("focus", () => { if (api.signedIn() && Date.now() - profileAt > 60e3) refreshProfile(); });
  powerMonitor.on("resume", () => setTimeout(() => refreshSeason(true), 8000));
  powerMonitor.on("resume", () => { screenLocked = false; setTimeout(() => data.kick(), 5000); });
  powerMonitor.on("lock-screen", () => { screenLocked = true; autoTick(Date.now()); });
  powerMonitor.on("unlock-screen", () => { screenLocked = false; });
  powerMonitor.on("suspend", () => { screenLocked = true; autoTick(Date.now()); });
});
app.on("window-all-closed", () => { /* stay in the tray */ });
app.on("before-quit", () => { quitting = true; });
app.on("will-quit", () => { procWatch.stop(); pads.stop(); try { globalShortcut.unregisterAll(); } catch (e) {} if (front) front.stop(); });

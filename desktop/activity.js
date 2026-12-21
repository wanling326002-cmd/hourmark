// Automatic tracking for everything besides games: YouTube, series, studies and focus.
// It looks only at the window in front (the one you're using) and recognises it by its program or,
// in a browser, by the site name at the end of the window's title. Only the category and a short
// name ("YouTube", "VS Code") are ever saved: never window titles, video names or web addresses.

const BROWSERS = new Set(["chrome", "msedge", "firefox", "brave", "opera", "opera_gx", "vivaldi", "arc", "librewolf", "waterfox", "zen", "iexplore", "chromium", "thorium", "yandex"]);
// Separators browsers and sites put between the page title and the site name.
const SEP = "\\s[-–—|·•]\\s";

// Each rule: id, category, name, and how to recognise it: `apps` (program names, without .exe)
// and/or `site` (a word that appears as its own part of a browser tab title, e.g. "… - YouTube - Google Chrome").
// `appTitle` also accepts a store app's window whose title is exactly the name (Netflix, Disney+).
const RULES = [
  { id: "youtube", cat: "youtube", name: "YouTube", site: "YouTube", appTitle: true },
  { id: "netflix", cat: "series", name: "Netflix", site: "Netflix", appTitle: true },
  { id: "disney", cat: "series", name: "Disney+", site: "Disney\\+", appTitle: true },
  { id: "prime", cat: "series", name: "Prime Video", site: "Prime Video|Amazon\\.com: Prime Video", appTitle: true },
  { id: "max", cat: "series", name: "Max", site: "Max|HBO Max", appTitle: false },
  { id: "hulu", cat: "series", name: "Hulu", site: "Hulu", appTitle: true },
  { id: "crunchyroll", cat: "series", name: "Crunchyroll", site: "Crunchyroll", appTitle: true },
  { id: "appletv", cat: "series", name: "Apple TV", site: "Apple TV\\+?", appTitle: true },
  { id: "plex", cat: "series", name: "Plex", site: "Plex", apps: ["plex", "plex htpc"] },
  { id: "anki", cat: "study", name: "Anki", apps: ["anki"] },
  { id: "quizlet", cat: "study", name: "Quizlet", site: "Quizlet" },
  { id: "duolingo", cat: "study", name: "Duolingo", site: "Duolingo" },
  { id: "khan", cat: "study", name: "Khan Academy", site: "Khan Academy" },
  { id: "coursera", cat: "study", name: "Coursera", site: "Coursera" },
  { id: "brilliant", cat: "study", name: "Brilliant", site: "Brilliant" },
  { id: "vscode", cat: "focus", name: "VS Code", apps: ["code", "cursor", "vscodium"] },
  { id: "visualstudio", cat: "focus", name: "Visual Studio", apps: ["devenv"] },
  { id: "jetbrains", cat: "focus", name: "JetBrains IDE", apps: ["idea64", "pycharm64", "webstorm64", "rider64", "clion64", "goland64", "phpstorm64", "studio64"] },
  { id: "word", cat: "focus", name: "Word", apps: ["winword"] },
  { id: "excel", cat: "focus", name: "Excel", apps: ["excel"] },
  { id: "powerpoint", cat: "focus", name: "PowerPoint", apps: ["powerpnt"] },
  { id: "onenote", cat: "focus", name: "OneNote", apps: ["onenote"] },
  { id: "notion", cat: "focus", name: "Notion", apps: ["notion"], site: "Notion" },
  { id: "obsidian", cat: "focus", name: "Obsidian", apps: ["obsidian"] },
  { id: "figma", cat: "focus", name: "Figma", apps: ["figma"], site: "Figma" },
  { id: "adobe", cat: "focus", name: "Adobe apps", apps: ["photoshop", "illustrator", "afterfx", "adobe premiere pro", "indesign", "lightroom"] },
  { id: "blender", cat: "focus", name: "Blender", apps: ["blender"] },
  { id: "resolve", cat: "focus", name: "DaVinci Resolve", apps: ["resolve"] },
  { id: "gdocs", cat: "focus", name: "Google Docs", site: "Google Docs|Google Sheets|Google Slides" }
];
const CATS = ["youtube", "series", "study", "focus"];
// How long the window can be elsewhere (checking a message, looking something up) before the session ends.
const GRACE = { youtube: 90000, series: 120000, study: 180000, focus: 180000 };
// Studies and focus stop when you've been away from the keyboard and mouse this long. Watching a video doesn't.
const AWAY_SECONDS = 300;
// Checks run every few seconds; going this long without one means the PC slept or Hourmark wasn't running.
const GAP_MS = 15 * 60 * 1000;

const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Linux names some programs differently; map them to the names the rules use (no effect on Windows names).
const LINUX_NAMES = { "firefox-bin": "firefox", "firefox-esr": "firefox", "chromium-browser": "chromium", "google-chrome": "chrome",
  "google-chrome-stable": "chrome", "microsoft-edge": "msedge", "microsoft-edge-stable": "msedge", "brave-browser": "brave",
  "vivaldi-bin": "vivaldi", "vivaldi-stable": "vivaldi", "opera-stable": "opera", "code-oss": "code", "codium": "vscodium",
  "zen-bin": "zen", "librewolf-bin": "librewolf", "obsidian.bin": "obsidian", "anki.bin": "anki" };
const procOf = (p) => { const n = String(p || "").toLowerCase().replace(/\.exe$/, "").trim(); return LINUX_NAMES[n] || n; };
const compiled = new Map();
function siteRe(pattern) {
  if (!compiled.has(pattern)) compiled.set(pattern, new RegExp(`(^|${SEP})(${pattern})(${SEP}|$)`, "i"));
  return compiled.get(pattern);
}

/** settings: { on: { youtube, series, study, focus }, off: [rule ids], custom: [{ id, cat, kind: "app"|"site", value, name }] } */
function normalize(settings) {
  const s = settings || {};
  return { on: { ...Object.fromEntries(CATS.map((c) => [c, false])), ...(s.on || {}) }, off: Array.isArray(s.off) ? s.off : [], custom: Array.isArray(s.custom) ? s.custom : [] };
}

/** Which activity the front window is, if any. win: { proc, title }. */
function matchWindow(win, settings) {
  if (!win) return null;
  const st = normalize(settings);
  const proc = procOf(win.proc), title = String(win.title || "").trim();
  if (!proc && !title) return null;
  const isBrowser = BROWSERS.has(proc);
  // What you added yourself comes first.
  for (const c of st.custom) {
    if (!st.on[c.cat] || !c.value) continue;
    if (c.kind === "app" && procOf(c.value) === proc) return { key: "custom:" + c.id, cat: c.cat, name: c.name || c.value };
    if (c.kind === "site" && isBrowser && siteRe(esc(c.value)).test(title)) return { key: "custom:" + c.id, cat: c.cat, name: c.name || c.value };
  }
  for (const r of RULES) {
    if (!st.on[r.cat] || st.off.includes(r.id)) continue;
    if (r.apps && r.apps.includes(proc)) return { key: r.id, cat: r.cat, name: r.name };
    if (r.site && isBrowser && siteRe(r.site).test(title)) return { key: r.id, cat: r.cat, name: r.name };
    if (r.appTitle && !isBrowser && new RegExp(`^(${r.site})$`, "i").test(title)) return { key: r.id, cat: r.cat, name: r.name };
  }
  return null;
}

/**
 * Turns "what's in front every few seconds" into sessions. One activity at a time: switching to
 * another recognised activity ends the previous one; a short look elsewhere doesn't.
 * onClose({ cat, name, start, end }) is called when a session ends (the caller keeps it if it's 1 minute or more).
 */
class AutoTracker {
  constructor({ onClose, restore }) {
    this.onClose = onClose;
    this.cur = restore && restore.key ? { ...restore } : null;
  }
  close(end) {
    const c = this.cur;
    this.cur = null;
    if (c) this.onClose({ cat: c.cat, name: c.name, start: c.start, end: Math.max(c.start, end) });
  }
  /** opts: { idleSeconds, blocked } — blocked: locked screen, paused, or a timer you started yourself. */
  update(now, match, { idleSeconds = 0, blocked = false } = {}) {
    if (blocked) { if (this.cur) this.close(this.cur.lastSeen); return; }
    let m = match;
    if (m && (m.cat === "study" || m.cat === "focus") && idleSeconds >= AWAY_SECONDS) {
      // Away from the keyboard: end at the moment you stopped, not now.
      if (this.cur && this.cur.key === m.key) this.close(Math.min(this.cur.lastSeen, now - idleSeconds * 1000));
      m = null;
    }
    if (m && this.cur && this.cur.key === m.key) {
      if (now - this.cur.lastSeen <= GAP_MS) { this.cur.lastSeen = now; return; }
      // Seen again only after a long gap (the PC slept, or Hourmark was closed or crashed): the old
      // session ended when it was last seen, and a new one starts now. The gap is never counted.
      this.close(this.cur.lastSeen);
    }
    if (m) {
      if (this.cur) this.close(this.cur.lastSeen);
      this.cur = { key: m.key, cat: m.cat, name: m.name, start: now, lastSeen: now };
      return;
    }
    if (this.cur && now - this.cur.lastSeen > GRACE[this.cur.cat]) this.close(this.cur.lastSeen);
  }
  /** After a settings change: if what's open is no longer counted (category, site or app turned off), end it now. */
  revalidate(settings) {
    const c = this.cur;
    if (!c) return;
    const st = normalize(settings);
    const allowed = st.on[c.cat] && (c.key.startsWith("custom:") ? st.custom.some((x) => "custom:" + x.id === c.key) : !st.off.includes(c.key));
    if (!allowed) this.close(c.lastSeen);
  }
  /** On quit: end what's open at the last time it was seen. */
  flush() { if (this.cur) this.close(this.cur.lastSeen); }
  snapshot() { return this.cur ? { ...this.cur } : null; }
}

/** The built-in list, grouped for the settings screen. */
function catalog() {
  return CATS.map((cat) => ({ cat, rules: RULES.filter((r) => r.cat === cat).map((r) => ({ id: r.id, name: r.name, how: r.apps && r.site ? "app or website" : r.apps ? "app" : "website" })) }));
}

module.exports = { matchWindow, AutoTracker, catalog, normalize, CATS, GRACE, AWAY_SECONDS, BROWSERS, procOf };

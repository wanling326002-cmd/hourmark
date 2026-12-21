// Game pictures, like the ones Discord shows. Everything comes from this PC: Steam's own picture cache,
// or the icon inside the game's program file. Nothing is downloaded. Pictures are kept in the app's
// data folder, so a game keeps its picture after it's uninstalled.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const SIZE = 96;
const keyOf = (name) => String(name || "").trim().toLowerCase();

// Microsoft Store / Xbox apps (the Minecraft Launcher, Game Pass games) keep their icon as a PNG in the
// app's package, named in its AppxManifest.xml — not inside the .exe. Asking Windows for the .exe's icon
// then gives a blank "program" icon. These find the package's own logo instead.
const PACKAGED = /\\(windowsapps|xboxgames)\\/i;
function bestAsset(root, rel) {
  const full = path.join(root, rel.replace(/[\\/]/g, path.sep));
  const dir = path.dirname(full), base = path.basename(full).replace(/\.png$/i, "").toLowerCase();
  let files = [];
  try { files = fs.readdirSync(dir); } catch (e) { return fs.existsSync(full) ? full : null; }
  // The real files carry size tags: Name.targetsize-256_altform-unplated.png, Name.scale-200.png, …
  const score = (f) => {
    const n = f.toLowerCase(), t = n.match(/targetsize-(\d+)/), s = n.match(/scale-(\d+)/);
    let v = t ? +t[1] : s ? +s[1] : 1;
    if (n.includes("altform-unplated")) v += 1000; // transparent background, like a normal icon
    if (n.includes("contrast")) v -= 100000;        // high-contrast variants look wrong
    return v;
  };
  const picks = files.filter((f) => { const n = f.toLowerCase(); return n.endsWith(".png") && (n === base + ".png" || n.startsWith(base + ".")); })
    .sort((a, b) => score(b) - score(a));
  return picks.length ? path.join(dir, picks[0]) : null;
}
function packageLogo(exe) {
  let dir = path.dirname(exe || "");
  for (let i = 0; i < 6 && dir; i++) {
    const mf = path.join(dir, "AppxManifest.xml");
    if (fs.existsSync(mf)) {
      let xml = "";
      try { xml = fs.readFileSync(mf, "utf8"); } catch (e) { return null; }
      const refs = [/\bSquare44x44Logo="([^"]+)"/i, /\bSquare150x150Logo="([^"]+)"/i, /<Logo>([^<]+)<\/Logo>/i]
        .map((re) => (xml.match(re) || [])[1]).filter(Boolean);
      for (const r of refs) { const f = bestAsset(dir, r.trim()); if (f) return f; }
      return null;
    }
    const up = path.dirname(dir);
    if (up === dir) break;
    dir = up;
  }
  return null;
}

class Icons {
  /** electron: { app, nativeImage }; store: the app's Store; onChange: called when a picture is added. */
  constructor(electron, store, onChange) {
    this.app = electron.app;
    this.nativeImage = electron.nativeImage;
    this.store = store;
    this.onChange = onChange || (() => {});
    this.dir = path.join(this.app.getPath("userData"), "icons");
    this.index = { ...(store.get("icons") || {}) }; // game key -> file name
    this.urls = new Map(); // game key -> data URL (read once)
    this.tried = new Set();
    this.queue = Promise.resolve();
    this.version = Object.keys(this.index).length;
  }

  has(name) { return Object.prototype.hasOwnProperty.call(this.index, keyOf(name)); }

  /** Ask for a game's picture. game: { name, image?, exe? }. Quietly does nothing if there's none. */
  want(game) {
    if (!game || !game.name || this.has(game.name)) return;
    const k = keyOf(game.name), attempt = `${k}|${game.image || ""}|${game.exe || ""}`;
    if ((!game.image && !game.exe) || this.tried.has(attempt)) return;
    this.tried.add(attempt);
    this.queue = this.queue.then(() => this.load(k, game)).catch(() => {});
  }

  async load(k, game) {
    if (this.index[k]) return;
    let img = null;
    if (game.image) img = this.fromFile(game.image);
    if (!img && game.exe && fs.existsSync(game.exe)) {
      // Store/Xbox apps: use the package's own logo. Never ask Windows for their .exe icon — that is the
      // blank "program" icon, which is worse than the letter tile shown when there's no picture.
      const logo = packageLogo(game.exe);
      if (logo) img = this.fromFile(logo);
      // Only Windows programs carry an icon inside; elsewhere Windows-style lookups just return a generic one.
      else if (!PACKAGED.test(game.exe) && process.platform === "win32") {
        try { const i = await this.app.getFileIcon(game.exe, { size: "large" }); if (i && !i.isEmpty()) img = i; } catch (e) {}
      }
    }
    if (!img) return;
    img = this.square(img);
    const file = crypto.createHash("sha1").update(k).digest("hex").slice(0, 20) + ".png";
    try {
      fs.mkdirSync(this.dir, { recursive: true });
      fs.writeFileSync(path.join(this.dir, file), img.toPNG());
    } catch (e) { return; }
    this.index[k] = file;
    this.urls.delete(k);
    this.store.set("icons", this.index);
    this.version++;
    this.onChange();
  }

  fromFile(p) {
    try { const i = this.nativeImage.createFromPath(p); return i.isEmpty() ? null : i; } catch (e) { return null; }
  }

  // Cut the middle square out of a tall cover (icons are square already), then size it for the screen.
  square(img) {
    const { width: w, height: h } = img.getSize();
    if (w !== h) {
      const s = Math.min(w, h);
      img = img.crop({ x: Math.round((w - s) / 2), y: Math.round((h - s) / (h > w ? 3 : 2)), width: s, height: s });
    }
    const s = img.getSize().width;
    return s > SIZE ? img.resize({ width: SIZE, height: SIZE, quality: "best" }) : img;
  }

  /** Forget the pictures of these games (still installed, so they can be found again). */
  forget(names) {
    for (const name of names) {
      const k = keyOf(name), file = this.index[k];
      if (!file) continue;
      try { fs.unlinkSync(path.join(this.dir, file)); } catch (e) {}
      delete this.index[k];
      this.urls.delete(k);
    }
    this.tried.clear();
    this.store.set("icons", this.index);
    this.version++;
    this.onChange();
  }

  /** Every picture we have, as { gameKey: dataURL }, for the screens. */
  all() {
    const out = {};
    for (const [k, file] of Object.entries(this.index)) {
      if (!this.urls.has(k)) {
        try { this.urls.set(k, "data:image/png;base64," + fs.readFileSync(path.join(this.dir, file)).toString("base64")); }
        catch (e) { delete this.index[k]; continue; }
      }
      out[k] = this.urls.get(k);
    }
    return out;
  }
}

module.exports = { Icons, keyOf, packageLogo };

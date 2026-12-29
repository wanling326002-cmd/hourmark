// Keeps Hourmark up to date. Every few hours it reads a small file on the Hourmark website that names the
// newest version. When there's a newer one, the app asks the person; if they agree, it downloads the update,
// checks its fingerprint (SHA-256) so a damaged or swapped file is never used, installs it and opens Hourmark again.
//
// Two kinds of update, and the app always says which one and its exact size before anything downloads:
//  - Small: only Hourmark's own code (resources/app.asar, under 1 MB), packed in a tiny installer
//    (build/patch.nsi). Used when the update keeps the same app engine (Electron) as the installed app. It runs
//    the same way as the full installer: downloaded, its fingerprint checked, started with /S, and Hourmark closes.
//    It keeps the old file until the new version has started; if that doesn't happen, it puts the old one back
//    and the app offers the full update. (Until 0.2.69 a PowerShell script did the swap; on some PCs Windows
//    stopped it from running, so the small update never finished there.)
//  - Full: the whole installer (the engine plus Hourmark), as before. Used when the engine changes, when the small
//    update isn't possible on this PC, or when a small update didn't work.
const fs = require("fs");
const os = require("os");
const path = require("path");
const zlib = require("zlib");
const crypto = require("crypto");
const { execFile, spawn } = require("child_process");
// Inside Electron, "fs" treats app.asar as a folder; "original-fs" sees it as the plain file it is.
const ofs = (() => { try { return require("original-fs"); } catch (e) { return fs; } })();

/** 1 if a is newer than b, -1 if older, 0 if the same ("0.2.10" is newer than "0.2.9"). */
function compareVersions(a, b) {
  const pa = String(a).split(".").map((n) => parseInt(n, 10) || 0), pb = String(b).split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

/** Sizes as Windows shows them (1 KB = 1024 bytes): "631 KB", "80.4 MB". */
// The exact size of what will download: to a tenth of a KB under 1 MB (709.1 KB), to a hundredth of a MB above (80.40 MB).
function formatSize(bytes) {
  const b = Math.max(0, Math.round(Number(bytes) || 0));
  if (!b) return "0 KB";
  const kb = Math.max(0.1, Math.round(b / 102.4) / 10);
  if (kb < 1000) return kb.toFixed(1) + " KB"; // 1000 KB and up reads better as MB
  return (b / (1024 * 1024)).toFixed(2) + " MB";
}

// Downloads only come from Hourmark's own Wix file storage.
const TRUSTED = /(^|\.)(usrfiles\.com|wixstatic\.com|wix-site-host\.com)$/i;
const trustedUrl = (u) => { try { const x = new URL(String(u || "")); return x.protocol === "https:" && TRUSTED.test(x.hostname) ? x.href : null; } catch (e) { return null; } };
const isSha = (s) => /^[0-9a-f]{64}$/.test(s);
const isSize = (n) => Number.isSafeInteger(n) && n > 0;

/** The small update, if the website offers one and it's complete; otherwise null (the full update is used). */
function readSmall(p) {
  if (!p || typeof p !== "object") return null;
  // a zip (Wix's file storage takes no .exe) holding the little installer, with fingerprints for both
  const url = trustedUrl(p.url), sha256 = String(p.sha256 || "").toLowerCase(), exeSha256 = String(p.exeSha256 || "").toLowerCase();
  const size = Number(p.size), exeSize = Number(p.exeSize), electron = String(p.electron || "");
  if (!url || !isSha(sha256) || !isSha(exeSha256) || !isSize(size) || !isSize(exeSize) || !/^\d+\.\d+\.\d+$/.test(electron)) return null;
  if (!new URL(url).pathname.toLowerCase().endsWith(".zip")) return null;
  return { url, sha256, size, exeSha256, exeSize, electron };
}

/** Checks the website's answer and keeps only what the app needs. Returns null if anything looks wrong. */
function readManifest(j) {
  if (!j || typeof j !== "object") return null;
  const version = String(j.version || "");
  if (!/^\d+\.\d+\.\d+$/.test(version)) return null;
  const url = trustedUrl(j.url);
  if (!url) return null;
  const sha256 = String(j.sha256 || "").toLowerCase();
  if (!isSha(sha256)) return null;
  const notes = (Array.isArray(j.notes) ? j.notes : []).map((n) => String(n).slice(0, 200)).slice(0, 6);
  const page = typeof j.page === "string" && /^https:\/\//.test(j.page) ? j.page : null;
  return { version, url, sha256, notes, page, size: Number(j.size) || 0, patch: readSmall(j.small) };
}

/** Takes one file out of a zip held in memory. Returns null when it isn't there or the zip is damaged. */
function unzipOne(zip, name) {
  const min = Math.max(0, zip.length - 65557);
  let eocd = -1;
  for (let i = zip.length - 22; i >= min; i--) if (zip.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) return null;
  const count = zip.readUInt16LE(eocd + 10);
  let p = zip.readUInt32LE(eocd + 16);
  for (let n = 0; n < count; n++) {
    if (p + 46 > zip.length || zip.readUInt32LE(p) !== 0x02014b50) return null;
    const method = zip.readUInt16LE(p + 10), csize = zip.readUInt32LE(p + 20), usize = zip.readUInt32LE(p + 24);
    const nlen = zip.readUInt16LE(p + 28), xlen = zip.readUInt16LE(p + 30), clen = zip.readUInt16LE(p + 32), local = zip.readUInt32LE(p + 42);
    const fname = zip.toString("utf8", p + 46, p + 46 + nlen);
    p += 46 + nlen + xlen + clen;
    if (fname !== name) continue;
    if (local + 30 > zip.length || zip.readUInt32LE(local) !== 0x04034b50) return null;
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const data = zip.subarray(start, start + csize);
    if (data.length !== csize) return null;
    const out = method === 0 ? Buffer.from(data) : method === 8 ? zlib.inflateRawSync(data) : null;
    return out && out.length === usize ? out : null;
  }
  return null;
}

/** Reads package.json from inside an app.asar held in memory (to make sure it's the version we expect). */
function asarPackage(buf) {
  try {
    const headerSize = buf.readUInt32LE(4), strLen = buf.readInt32LE(12);
    const header = JSON.parse(buf.toString("utf8", 16, 16 + strLen));
    const f = header.files && header.files["package.json"];
    if (!f || f.unpacked) return null;
    const at = 8 + headerSize + Number(f.offset);
    return JSON.parse(buf.toString("utf8", at, at + f.size));
  } catch (e) { return null; }
}

const SMALL_FAILED = "The small update couldn't be finished. Try again to get the full update instead"; // the window adds "Nothing was changed…"

class Updater {
  /** opts: { current, manifestUrl, isWin, fetch, onChange, quit, openPage, now?, remindAfter?, onFail?(message),
   *          small?: { electron, resources, expectRes, userData, packaged, spawn? } }
   *  expectRes: where the small update writes (the installer's folder); anywhere else, the full update is used. */
  constructor(opts) {
    this.o = opts;
    this.fetch = opts.fetch || globalThis.fetch;
    this.now = opts.now || Date.now;
    this.remindAfter = opts.remindAfter || 12 * 3600e3; // after "Later", ask again this much later
    this.laterAt = 0;
    this.state = { status: "idle", version: "", notes: [], progress: 0, error: "", kind: "", size: 0, got: 0, sizeText: "", gotText: "" };
    this.info = null;
    this.busy = false;
    this.smallOff = new Set(); // versions whose small update failed this session
  }
  set(p) {
    Object.assign(this.state, p);
    this.state.sizeText = this.state.size ? formatSize(this.state.size) : "";
    this.state.gotText = formatSize(this.state.got || 0);
    this.o.onChange();
  }
  file(name) { return this.o.small ? path.join(this.o.small.userData, name) : null; }

  /** Whether the small update can be used here for this version. Every condition is checked again just before installing. */
  smallOk(info) {
    const s = this.o.small, p = info && info.patch;
    if (!s || !p || !this.o.isWin || !s.packaged) return false;
    if (p.electron !== s.electron || this.smallOff.has(info.version)) return false;
    try { if (String(fs.readFileSync(this.file("update-failed.txt"), "utf8")).trim() === info.version) return false; } catch (e) {}
    const res = s.resources;
    if (!s.expectRes || path.resolve(res).toLowerCase() !== path.resolve(s.expectRes).toLowerCase()) return false;
    try {
      if (!ofs.statSync(path.join(res, "app.asar")).isFile()) return false;
      if (fs.existsSync(path.join(res, "app.asar.unpacked"))) return false;
      // can we write next to it? (an install in Program Files usually can't, and then the full installer is used)
      const probe = path.join(res, ".hm-write-test");
      fs.writeFileSync(probe, "ok"); fs.unlinkSync(probe);
    } catch (e) { return false; }
    return true;
  }
  /** Picks the kind of update and its exact download size. */
  plan(info) {
    const small = this.smallOk(info);
    return { kind: small ? "small" : "full", size: small ? info.patch.size : info.size || 0 };
  }

  /** Looks for a newer version. Returns true when one is waiting. force: asked for by the person, so show it again even after "Later". */
  async check(force = false) {
    if (this.busy || ["downloading", "installing"].includes(this.state.status)) return this.state.status !== "idle";
    this.lastFailed = false;
    try {
      const res = await this.fetch(this.o.manifestUrl + "?t=" + Date.now(), { cache: "no-store" });
      if (!res.ok) { this.lastFailed = true; return false; }
      const info = readManifest(await res.json());
      if (!info) { this.lastFailed = true; return false; }
      if (compareVersions(info.version, this.o.current) <= 0) return false;
      const fresh = !this.info || this.info.version !== info.version;
      this.info = info;
      const remind = this.state.status === "later" && this.now() - this.laterAt >= this.remindAfter;
      if (fresh || force || remind || this.state.status === "idle") this.set({ status: "available", version: info.version, notes: info.notes, ...this.plan(info), progress: 0, got: 0, error: "" });
      return true;
    } catch (e) { this.lastFailed = true; return false; }
  }

  /** Download, check and install. Elsewhere than Windows, opens the download page instead. */
  async install() {
    const info = this.info;
    if (!info || this.busy) return { ok: false };
    if (!this.o.isWin) { this.o.openPage(info.page); return { ok: true, opened: true }; }
    const plan = this.plan(info);
    if (plan.kind === "small") return this.installSmall(info);
    this.busy = true;
    this.set({ status: "downloading", kind: "full", size: plan.size, progress: 0, got: 0, error: "" });
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hourmark-update-"));
    try {
      const isExe = new URL(info.url).pathname.toLowerCase().endsWith(".exe");
      const file = path.join(dir, isExe ? "Hourmark-Setup.exe" : "update.zip");
      await this.download({ url: info.url, sha256: info.sha256, size: info.size }, file);
      this.set({ status: "installing", progress: 1 });
      const exe = isExe ? file : await this.unzip(file, dir);
      // /S installs without any windows; the installer closes this app and opens the new one when done.
      spawn(exe, ["/S"], { detached: true, stdio: "ignore", windowsHide: true }).unref();
      setTimeout(() => this.o.quit(), 600);
      return { ok: true };
    } catch (e) {
      this.busy = false;
      this.set({ status: "error", error: e && e.userMessage ? e.userMessage : "The update couldn't be downloaded. Check your connection and try again." });
      return { ok: false };
    }
  }

  /** Notes why a small update didn't work, in update-log.txt and as an error report. */
  note(msg) {
    try { fs.appendFileSync(this.file("update-log.txt"), new Date().toISOString() + " " + msg + "\n"); } catch (e) {}
    try { if (this.o.onFail) this.o.onFail(msg); } catch (e) {}
  }
  /** The small update: download the little installer, check it, start it, and close. */
  async installSmall(info) {
    const s = this.o.small, p = info.patch;
    this.busy = true;
    this.set({ status: "downloading", kind: "small", size: p.size, progress: 0, got: 0, error: "" });
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hourmark-update-"));
    let stage = "download";
    try {
      const name = `Hourmark-Update-${info.version}.exe`, zipFile = path.join(dir, "update.zip"), exe = path.join(dir, name);
      await this.download({ url: p.url, sha256: p.sha256, size: p.size }, zipFile);
      stage = "check";
      this.set({ status: "installing", progress: 1 });
      const bin = unzipOne(fs.readFileSync(zipFile), name);
      if (!bin || bin.length !== p.exeSize || crypto.createHash("sha256").update(bin).digest("hex") !== p.exeSha256) throw new Error("the installer inside the update didn't match");
      fs.writeFileSync(exe, bin);
      stage = "start";
      fs.writeFileSync(this.file("update-pending.txt"), info.version);
      try { fs.unlinkSync(this.file("update-failed.txt")); } catch (e) {}
      const child = (s.spawn || spawn)(exe, ["/S"], { detached: true, stdio: "ignore", windowsHide: true });
      // only close once Windows has really started it; otherwise nothing would open Hourmark again
      await new Promise((resolve, reject) => {
        if (!child || !child.once) return resolve();
        const t = setTimeout(resolve, 3000);
        child.once("spawn", () => { clearTimeout(t); resolve(); });
        child.once("error", (e) => { clearTimeout(t); reject(e); });
      });
      if (child && child.unref) child.unref();
      setTimeout(() => this.o.quit(), 600);
      return { ok: true, kind: "small" };
    } catch (e) {
      this.busy = false;
      try { fs.unlinkSync(this.file("update-pending.txt")); } catch (x) {}
      this.note(`small update ${info.version} failed at ${stage}: ${(e && e.message) || e}`);
      if (stage === "download" && !(e && e.message === "checksum")) {
        // a connection problem: keep the small update and let the person try again
        this.set({ status: "error", error: e && e.userMessage ? e.userMessage : "The update couldn't be downloaded. Check your connection and try again." });
      } else {
        // anything else: don't try the small update for this version again; offer the full one, with its real size
        this.smallOff.add(info.version);
        this.set({ status: "error", kind: "full", size: info.size || 0, progress: 0, got: 0, error: `${SMALL_FAILED} (${formatSize(info.size)}).` });
      }
      return { ok: false };
    }
  }

  /** Call once the new window has loaded: confirms a small update worked and tidies up afterwards. */
  started(current) {
    const s = this.o.small; if (!s) return;
    const pending = this.file("update-pending.txt");
    let v = null; try { v = String(fs.readFileSync(pending, "utf8")).trim(); } catch (e) {}
    if (v && v === current) { try { fs.unlinkSync(pending); } catch (e) {} return; } // the small installer removes the old file
    if (v) return; // the small installer is still deciding; leave its files alone
    for (const f of ["app.asar.new", "app.asar.old", "app.asar.bad"]) { try { fs.unlinkSync(path.join(s.resources, f)); } catch (e) {} }
  }

  async download(info, file) {
    const res = await this.fetch(info.url);
    if (!res.ok || !res.body) throw new Error("download failed");
    const expect = Number(info.size) || 0, total = expect || Number(res.headers.get("content-length")) || 0;
    const hash = crypto.createHash("sha256"), out = fs.createWriteStream(file);
    let got = 0, last = 0;
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      hash.update(value);
      if (!out.write(Buffer.from(value))) await new Promise((r) => out.once("drain", r));
      got += value.length;
      if (total && Date.now() - last > 250) { last = Date.now(); this.set({ progress: Math.min(0.99, got / total), got, size: total }); }
    }
    await new Promise((r, j) => out.end((err) => (err ? j(err) : r())));
    if ((expect && got !== expect) || hash.digest("hex") !== info.sha256) {
      try { fs.unlinkSync(file); } catch (e) {}
      const err = new Error("checksum"); err.userMessage = "The downloaded update didn't match what we expected, so it wasn't installed. Please try again later."; throw err;
    }
    this.set({ got, progress: 0.99 });
  }

  unzip(zip, dir) {
    const dest = path.join(dir, "files");
    return new Promise((resolve, reject) => {
      execFile("powershell", ["-NoProfile", "-NonInteractive", "-Command", `Expand-Archive -LiteralPath '${zip.replace(/'/g, "''")}' -DestinationPath '${dest.replace(/'/g, "''")}' -Force`],
        { windowsHide: true, timeout: 120000 }, (err) => {
          if (err) return reject(err);
          const exe = (fs.readdirSync(dest).find((f) => /^hourmark-setup.*\.exe$/i.test(f)));
          exe ? resolve(path.join(dest, exe)) : reject(new Error("no installer in zip"));
        });
    });
  }

  later() { if (this.state.status !== "downloading" && this.state.status !== "installing") { this.laterAt = this.now(); this.set({ status: "later" }); } return { ok: true }; }
}

module.exports = { Updater, compareVersions, readManifest, formatSize, unzipOne, asarPackage, readSmall };

// Checks the updater: version order, which update files it accepts, that a wrong download is never used,
// and the small update: when it's chosen, that the size shown is exactly what downloads, and every way it can fail.
const assert = require("assert");
const crypto = require("crypto");
const os = require("os"), fs = require("fs"), path = require("path");
const { execFileSync } = require("child_process");
const { Updater, compareVersions, readManifest, formatSize, unzipOne, asarPackage } = require("../updater");

assert.strictEqual(compareVersions("0.2.4", "0.2.3"), 1);
assert.strictEqual(compareVersions("0.2.10", "0.2.9"), 1);
assert.strictEqual(compareVersions("0.2.3", "0.2.3"), 0);
assert.strictEqual(compareVersions("0.1.9", "0.2.0"), -1);

// sizes as Windows shows them
assert.strictEqual(formatSize(646457), "631.3 KB");
assert.strictEqual(formatSize(726158), "709.1 KB"); // the 0.2.73 small update
assert.strictEqual(formatSize(723267), "706.3 KB"); // the 0.2.72 small update
assert.strictEqual(formatSize(84300143), "80.39 MB");
assert.strictEqual(formatSize(84301490), "80.40 MB"); // the 0.2.73 full update
assert.strictEqual(formatSize(1048575), "1.00 MB");
assert.strictEqual(formatSize(1023948), "999.9 KB");
assert.strictEqual(formatSize(1023950), "0.98 MB"); // rounding at the edge never shows "1000.0 KB"
assert.strictEqual(formatSize(1000), "1.0 KB");
assert.strictEqual(formatSize(51), "0.1 KB");
assert.strictEqual(formatSize(0), "0 KB");

const sha = "a".repeat(64);
const good = { version: "0.2.4", url: "https://1ef96d3a.usrfiles.com/archives/x.zip?dn=Hourmark-Setup-0.2.4.zip", sha256: sha, notes: ["Game pictures"] };
assert.ok(readManifest(good));
assert.strictEqual(readManifest({ ...good, url: "https://evil.example.com/x.zip" }), null, "other websites are refused");
assert.strictEqual(readManifest({ ...good, url: "http://1ef96d3a.usrfiles.com/x.zip" }), null, "plain http is refused");
assert.strictEqual(readManifest({ ...good, sha256: "123" }), null, "a fingerprint is required");
assert.strictEqual(readManifest({ ...good, version: "latest" }), null);
const smallOk = { url: "https://1ef96d3a.usrfiles.com/archives/u.zip?dn=Hourmark-0.2.4-small-update.zip", sha256: sha, size: 1000, exeSha256: sha, exeSize: 2000, electron: "33.2.1" };
assert.ok(readManifest({ ...good, small: smallOk }).patch, "a complete small update is read");
for (const bad of [{ url: "https://evil.example.com/u.zip" }, { url: "https://1ef96d3a.usrfiles.com/archives/u.exe" }, { sha256: "x" }, { exeSha256: "" }, { size: 0 }, { exeSize: -1 }, { electron: "33" }])
  assert.strictEqual(readManifest({ ...good, small: { ...smallOk, ...bad } }).patch, null, "an incomplete small update is ignored: " + JSON.stringify(bad));
assert.strictEqual(readManifest({ ...good, patch: { url: "https://1ef96d3a.usrfiles.com/archives/p.zip", sha256: sha, size: 1, asarSha256: sha, asarSize: 1, electron: "33.2.1" } }).patch, null, "the old zip kind (PowerShell) is no longer used");
assert.ok(readManifest({ ...good, small: { url: "nope" } }), "a broken small update never blocks the full one");

(async () => {
  const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "hm-upd-"));
  // ---------- full update (as before) ----------
  const body = Buffer.from("installer bytes");
  const fp = crypto.createHash("sha256").update(body).digest("hex");
  const manifest = { ...good, sha256: fp, size: body.length };
  const fakeFetch = async (url) => {
    if (url.includes("app-version.json")) return { ok: true, json: async () => manifest };
    return { ok: true, headers: { get: () => String(body.length) }, body: new Blob([body]).stream() };
  };
  let changes = 0;
  let clock = 1e12;
  const mk = (current, isWin = false) => new Updater({ current, manifestUrl: "https://site/app-version.json", isWin, fetch: fakeFetch, onChange: () => changes++, quit: () => {}, openPage: () => {}, now: () => clock });

  // Same version: nothing to do. Older app: offer the update.
  assert.strictEqual(await mk("0.2.4").check(), false);
  const u = mk("0.2.3");
  assert.strictEqual(await u.check(), true);
  assert.strictEqual(u.state.status, "available");
  assert.strictEqual(u.state.version, "0.2.4");
  assert.strictEqual(u.state.kind, "full");
  assert.strictEqual(u.state.size, body.length, "the size shown is the file's exact size");
  u.later(); assert.strictEqual(u.state.status, "later");
  await u.check(); assert.strictEqual(u.state.status, "later", "'Later' holds for a while");
  clock += 11 * 3600e3; await u.check(); assert.strictEqual(u.state.status, "later", "still quiet after 11 hours");
  clock += 1 * 3600e3; await u.check(); assert.strictEqual(u.state.status, "available", "asks again 12 hours after 'Later'");
  u.later();
  await u.check(true); assert.strictEqual(u.state.status, "available", "Check for updates shows it again");

  // The download is checked against the fingerprint and the exact size.
  const f = path.join(tmp(), "u.zip");
  await u.download({ ...u.info }, f);
  assert.strictEqual(fs.readFileSync(f, "utf8"), "installer bytes");
  assert.strictEqual(u.state.got, u.state.size, "downloaded exactly the size that was shown");
  await assert.rejects(u.download({ ...u.info, sha256: "b".repeat(64) }, f + "2"), /checksum/);
  assert.ok(!fs.existsSync(f + "2"), "a file that doesn't match is deleted");
  await assert.rejects(u.download({ ...u.info, size: body.length + 1 }, f + "3"), /checksum/, "a different size is refused");

  // ---------- small update: a tiny installer (build/patch.nsi) ----------
  // app.asar reading and unzipping are still used by the release checks
  const src = tmp(); fs.writeFileSync(path.join(src, "package.json"), JSON.stringify({ name: "hourmark", version: "0.2.5" })); fs.writeFileSync(path.join(src, "main.js"), "console.log('new')\n".repeat(500));
  const work = tmp(), asarFile = path.join(work, "app.asar");
  await require("@electron/asar").createPackage(src, asarFile);
  const asar = fs.readFileSync(asarFile);
  assert.strictEqual(asarPackage(asar).version, "0.2.5", "reads the version inside app.asar");
  execFileSync("zip", ["-qjX", path.join(work, "p.zip"), asarFile]);
  const pzip = fs.readFileSync(path.join(work, "p.zip"));
  assert.ok(unzipOne(pzip, "app.asar").equals(asar), "unzips a compressed zip");
  assert.strictEqual(unzipOne(pzip.subarray(0, pzip.length - 30), "app.asar"), null, "a cut-off zip is refused");
  const hex = (b) => crypto.createHash("sha256").update(b).digest("hex");
  const full = Buffer.alloc(5000, 7), uexe = crypto.randomBytes(3000);
  fs.writeFileSync(path.join(work, "Hourmark-Update-0.2.5.exe"), uexe);
  execFileSync("zip", ["-qjX", path.join(work, "u.zip"), path.join(work, "Hourmark-Update-0.2.5.exe")]);
  const uzip = fs.readFileSync(path.join(work, "u.zip"));
  const small = { url: "https://1ef96d3a.usrfiles.com/archives/u.zip?dn=Hourmark-0.2.5-small-update.zip", sha256: hex(uzip), size: uzip.length, exeSha256: hex(uexe), exeSize: uexe.length, electron: "33.2.1" };
  const m2 = { version: "0.2.5", url: "https://1ef96d3a.usrfiles.com/archives/f.zip", sha256: hex(full), size: full.length, notes: [], small };
  const served = { "u.zip": uzip, "f.zip": full };
  let fail = null;
  const fetch2 = async (url) => {
    if (url.includes("app-version.json")) return { ok: true, json: async () => m2 };
    if (fail === "net") throw new Error("offline");
    const b = served[new URL(url).pathname.split("/").pop()];
    return { ok: true, headers: { get: () => String(b.length) }, body: new Blob([b]).stream() };
  };
  const { EventEmitter } = require("events");
  const install = () => { const res = tmp(), user = tmp(); fs.writeFileSync(path.join(res, "app.asar"), "old code"); return { res, user }; };
  const mkSmall = (where, extra = {}) => {
    let quits = 0; const fails = [];
    const up = new Updater({ current: "0.2.4", manifestUrl: "https://site/app-version.json", isWin: true, fetch: fetch2, onChange: () => {}, quit: () => quits++, openPage: () => {}, onFail: (m) => fails.push(m),
      small: { electron: "33.2.1", resources: where.res, expectRes: where.res, userData: where.user, packaged: true,
        spawn: (cmd, args, opts) => { up.spawned = { cmd, args, opts, bytes: fs.readFileSync(cmd) }; const c = new EventEmitter(); c.unref = () => {}; setTimeout(() => (extra.spawnError ? c.emit("error", new Error("blocked")) : c.emit("spawn")), 10); return c; }, ...extra.small } });
    up.quits = () => quits; up.fails = fails;
    return up;
  };

  // chosen when everything fits, with the small size shown
  let w = install(), up = mkSmall(w);
  await up.check();
  assert.strictEqual(up.state.kind, "small"); assert.strictEqual(up.state.size, uzip.length); assert.strictEqual(up.state.sizeText, formatSize(uzip.length));
  // full when anything doesn't fit
  const kindWith = async (extra, prep) => { const w2 = install(); if (prep) prep(w2); const x = mkSmall(w2, { small: extra }); await x.check(); return [x.state.kind, x.state.size]; };
  assert.deepStrictEqual(await kindWith({ electron: "34.0.0" }), ["full", full.length], "a different engine needs the full update");
  assert.deepStrictEqual(await kindWith({ packaged: false }), ["full", full.length]);
  assert.deepStrictEqual(await kindWith({ expectRes: "/somewhere/else" }), ["full", full.length], "installed somewhere other than the installer's folder: full");
  assert.deepStrictEqual(await kindWith({ expectRes: undefined }), ["full", full.length]);
  assert.deepStrictEqual(await kindWith({}, (x) => fs.mkdirSync(path.join(x.res, "app.asar.unpacked"))), ["full", full.length]);
  assert.deepStrictEqual(await kindWith({}, (x) => fs.unlinkSync(path.join(x.res, "app.asar"))), ["full", full.length]);
  assert.deepStrictEqual(await kindWith({}, (x) => fs.writeFileSync(path.join(x.user, "update-failed.txt"), "0.2.5")), ["full", full.length], "after a failed small update, the full one");
  if (process.getuid && process.getuid() !== 0) assert.deepStrictEqual(await kindWith({}, (x) => fs.chmodSync(x.res, 0o555)), ["full", full.length], "can't write next to the app: full");
  { const x = new Updater({ current: "0.2.4", manifestUrl: "https://site/app-version.json", isWin: false, fetch: fetch2, onChange() {}, quit() {}, openPage() {}, small: { electron: "33.2.1", resources: w.res, expectRes: w.res, userData: w.user, packaged: true } });
    await x.check(); assert.strictEqual(x.state.kind, "full", "Linux keeps the download page"); }

  // the happy path: the little installer is downloaded, checked, started with /S, then the app closes
  assert.deepStrictEqual(await up.install(), { ok: true, kind: "small" });
  assert.strictEqual(up.state.got, uzip.length, "downloaded exactly the size that was shown");
  assert.ok(up.spawned.bytes.equals(uexe), "the checked installer, taken out of the zip, is the one started");
  assert.match(up.spawned.cmd, /Hourmark-Update-0\.2\.5\.exe$/);
  assert.deepStrictEqual(up.spawned.args, ["/S"]);
  assert.strictEqual(up.spawned.opts.detached, true);
  assert.strictEqual(fs.readFileSync(path.join(w.user, "update-pending.txt"), "utf8"), "0.2.5");
  assert.strictEqual(fs.readFileSync(path.join(w.res, "app.asar"), "utf8"), "old code", "the app never touches its own files");
  await new Promise((r) => setTimeout(r, 700)); assert.strictEqual(up.quits(), 1, "closes so the installer can swap");
  // the new version confirms; the pending note goes
  up.started("0.2.5"); assert.ok(!fs.existsSync(path.join(w.user, "update-pending.txt")));
  fs.writeFileSync(path.join(w.res, "app.asar.old"), "x"); up.started("0.2.5"); assert.ok(!fs.existsSync(path.join(w.res, "app.asar.old")), "a normal start tidies leftovers");

  // failures: the old code stays, the app stays open, the reason is written down, and the full update is offered
  const failCase = async (label, setup, expectKind) => {
    const w3 = install(); const x = setup(w3); await x.check(); assert.strictEqual(x.state.kind, "small", label);
    const r = await x.install(); assert.deepStrictEqual(r, { ok: false }, label);
    assert.strictEqual(x.state.status, "error", label);
    assert.strictEqual(x.state.kind, expectKind, label);
    assert.strictEqual(x.state.size, expectKind === "full" ? full.length : uzip.length, label + ": size shown matches the kind");
    assert.ok(!fs.existsSync(path.join(w3.user, "update-pending.txt")), label + ": no pending note");
    assert.strictEqual(fs.readFileSync(path.join(w3.res, "app.asar"), "utf8"), "old code", label + ": old code kept");
    assert.strictEqual(x.quits(), 0, label + ": the app stays open");
    assert.strictEqual(x.fails.length, 1, label + ": reported once");
    assert.match(fs.readFileSync(path.join(w3.user, "update-log.txt"), "utf8"), /failed at/, label + ": written to the log");
    return x;
  };
  const withSmall = (p) => (w3) => { const y = mkSmall(w3); const orig = y.fetch; y.fetch = async (url) => url.includes("app-version.json") ? { ok: true, json: async () => ({ ...m2, small: { ...small, ...p } }) } : orig(url); return y; };
  let x = await failCase("download damaged", withSmall({ sha256: "d".repeat(64) }), "full");
  assert.match(x.state.error, /full update instead \(\d/, "says the full update is next, with its size");
  assert.strictEqual(x.plan(x.info).kind, "full", "won't try the small update again");
  await failCase("download a different size", withSmall({ size: uzip.length + 5 }), "full");
  await failCase("wrong installer inside", withSmall({ exeSha256: "e".repeat(64) }), "full");
  m2.version = "0.2.6"; await failCase("installer for another version", (w3) => mkSmall(w3), "full"); m2.version = "0.2.5";
  x = await failCase("Windows wouldn't start it", (w3) => mkSmall(w3, { spawnError: true }), "full");
  assert.match(x.fails[0], /failed at start: blocked/);
  fail = "net"; await failCase("connection lost", (w3) => mkSmall(w3), "small"); fail = null;
  console.log("updater tests passed");
})().catch((e) => { console.error(e); process.exit(1); });

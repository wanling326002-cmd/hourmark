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
assert.strictEqual(formatSize(646457), "631 KB");
assert.strictEqual(formatSize(84300143), "80.4 MB");
assert.strictEqual(formatSize(1048575), "1.0 MB");
assert.strictEqual(formatSize(1000), "1 KB");
assert.strictEqual(formatSize(1022975), "999 KB");

const sha = "a".repeat(64);
const good = { version: "0.2.4", url: "https://1ef96d3a.usrfiles.com/archives/x.zip?dn=Hourmark-Setup-0.2.4.zip", sha256: sha, notes: ["Game pictures"] };
assert.ok(readManifest(good));
assert.strictEqual(readManifest({ ...good, url: "https://evil.example.com/x.zip" }), null, "other websites are refused");
assert.strictEqual(readManifest({ ...good, url: "http://1ef96d3a.usrfiles.com/x.zip" }), null, "plain http is refused");
assert.strictEqual(readManifest({ ...good, sha256: "123" }), null, "a fingerprint is required");
assert.strictEqual(readManifest({ ...good, version: "latest" }), null);
const patchOk = { url: "https://1ef96d3a.usrfiles.com/archives/p.zip", sha256: sha, size: 1000, asarSha256: sha, asarSize: 2000, electron: "33.2.1" };
assert.ok(readManifest({ ...good, patch: patchOk }).patch, "a complete small update is read");
for (const bad of [{ url: "https://evil.example.com/p.zip" }, { sha256: "x" }, { size: 0 }, { asarSize: -1 }, { electron: "33" }, { asarSha256: "" }])
  assert.strictEqual(readManifest({ ...good, patch: { ...patchOk, ...bad } }).patch, null, "an incomplete small update is ignored: " + JSON.stringify(bad));
assert.ok(readManifest({ ...good, patch: { url: "nope" } }), "a broken small update never blocks the full one");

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

  // ---------- small update ----------
  // a real app.asar (with package.json at the new version) zipped the way the release zips it
  const src = tmp(); fs.writeFileSync(path.join(src, "package.json"), JSON.stringify({ name: "hourmark", version: "0.2.5" })); fs.writeFileSync(path.join(src, "main.js"), "console.log('new')\n".repeat(500));
  const work = tmp(), asarFile = path.join(work, "app.asar");
  await require("@electron/asar").createPackage(src, asarFile);
  const asar = fs.readFileSync(asarFile);
  assert.strictEqual(asarPackage(asar).version, "0.2.5", "reads the version inside app.asar");
  execFileSync("zip", ["-qjX", path.join(work, "p.zip"), asarFile]);
  execFileSync("zip", ["-qjX0", path.join(work, "p0.zip"), asarFile]);
  const pzip = fs.readFileSync(path.join(work, "p.zip"));
  assert.ok(unzipOne(pzip, "app.asar").equals(asar), "unzips a compressed zip");
  assert.ok(unzipOne(fs.readFileSync(path.join(work, "p0.zip")), "app.asar").equals(asar), "unzips a stored zip");
  assert.strictEqual(unzipOne(pzip, "other.txt"), null);
  assert.strictEqual(unzipOne(pzip.subarray(0, pzip.length - 30), "app.asar"), null, "a cut-off zip is refused");
  const hex = (b) => crypto.createHash("sha256").update(b).digest("hex");
  const full = Buffer.alloc(5000, 7);
  const small = { url: "https://1ef96d3a.usrfiles.com/archives/p.zip", sha256: hex(pzip), size: pzip.length, asarSha256: hex(asar), asarSize: asar.length, electron: "33.2.1" };
  const m2 = { version: "0.2.5", url: "https://1ef96d3a.usrfiles.com/archives/f.zip", sha256: hex(full), size: full.length, notes: [], patch: small };
  const served = { "p.zip": pzip, "f.zip": full };
  let fail = null;
  const fetch2 = async (url) => {
    if (url.includes("app-version.json")) return { ok: true, json: async () => m2 };
    if (fail === "net") throw new Error("offline");
    const b = served[url.split("/").pop()];
    return { ok: true, headers: { get: () => String(b.length) }, body: new Blob([b]).stream() };
  };
  const install = () => { const res = tmp(), user = tmp(); fs.writeFileSync(path.join(res, "app.asar"), "old code"); return { res, user }; };
  const mkSmall = (where, extra = {}) => {
    let quits = 0;
    const up = new Updater({ current: "0.2.4", manifestUrl: "https://site/app-version.json", isWin: true, fetch: fetch2, onChange: () => {}, quit: () => quits++, openPage: () => {},
      small: { electron: "33.2.1", resources: where.res, exe: "/x/Hourmark.exe", pid: 4242, userData: where.user, packaged: true, startedWait: 400,
        spawn: (cmd, args) => { up.spawned = { cmd, args }; const i = args.indexOf("-Started"); if (!extra.noHelper) fs.writeFileSync(args[i + 1], "1"); return { unref() {}, kill() {} }; }, ...extra.small } });
    up.quits = () => quits;
    return up;
  };

  // chosen when everything fits, with the small size shown
  let w = install(), up = mkSmall(w);
  await up.check();
  assert.strictEqual(up.state.kind, "small"); assert.strictEqual(up.state.size, pzip.length); assert.strictEqual(up.state.sizeText, formatSize(pzip.length));
  // full when anything doesn't fit
  const kindWith = async (extra, prep) => { const w2 = install(); if (prep) prep(w2); const x = mkSmall(w2, { small: extra }); await x.check(); return [x.state.kind, x.state.size]; };
  assert.deepStrictEqual(await kindWith({ electron: "34.0.0" }), ["full", full.length], "a different engine needs the full update");
  assert.deepStrictEqual(await kindWith({ packaged: false }), ["full", full.length]);
  assert.deepStrictEqual(await kindWith({}, (x) => fs.mkdirSync(path.join(x.res, "app.asar.unpacked"))), ["full", full.length]);
  assert.deepStrictEqual(await kindWith({}, (x) => fs.unlinkSync(path.join(x.res, "app.asar"))), ["full", full.length]);
  assert.deepStrictEqual(await kindWith({}, (x) => fs.writeFileSync(path.join(x.user, "update-failed.txt"), "0.2.5")), ["full", full.length], "after a failed small update, the full one");
  if (process.getuid && process.getuid() !== 0) assert.deepStrictEqual(await kindWith({}, (x) => fs.chmodSync(x.res, 0o555)), ["full", full.length], "can't write next to the app: full");
  { const x = new Updater({ current: "0.2.4", manifestUrl: "https://site/app-version.json", isWin: false, fetch: fetch2, onChange() {}, quit() {}, openPage() {}, small: { electron: "33.2.1", resources: w.res, exe: "x", pid: 1, userData: w.user, packaged: true } });
    await x.check(); assert.strictEqual(x.state.kind, "full", "Linux keeps the download page"); }

  // the happy path: the new code is placed next to the old, the helper is started, then the app closes
  assert.deepStrictEqual(await up.install(), { ok: true, kind: "small" });
  assert.strictEqual(up.state.got, pzip.length, "downloaded exactly the size that was shown");
  assert.ok(fs.readFileSync(path.join(w.res, "app.asar.new")).equals(asar), "new code placed");
  assert.strictEqual(fs.readFileSync(path.join(w.res, "app.asar"), "utf8"), "old code", "old code untouched until the helper swaps");
  assert.strictEqual(fs.readFileSync(path.join(w.user, "update-pending.txt"), "utf8"), "0.2.5");
  assert.strictEqual(up.spawned.cmd, "powershell.exe");
  for (const k of ["-AppPid", "-Res", "-Exe", "-Pending", "-Failed", "-Started", "-Version", "-Log"]) assert.ok(up.spawned.args.includes(k), "helper gets " + k);
  await new Promise((r) => setTimeout(r, 400)); assert.strictEqual(up.quits(), 1, "closes so the helper can swap");
  // after the swap the new version confirms; the pending note goes
  up.started("0.2.5"); assert.ok(!fs.existsSync(path.join(w.user, "update-pending.txt")));
  // a normal start tidies leftovers
  fs.writeFileSync(path.join(w.res, "app.asar.old"), "x"); up.started("0.2.5"); assert.ok(!fs.existsSync(path.join(w.res, "app.asar.old")));

  // failures: each leaves the old code alone, removes the half-done file, and offers the full update with its real size
  const failCase = async (label, setup, expectKind) => {
    const w3 = install(); const x = setup(w3); await x.check(); assert.strictEqual(x.state.kind, "small", label);
    const r = await x.install(); assert.deepStrictEqual(r, { ok: false }, label);
    assert.strictEqual(x.state.status, "error", label);
    assert.strictEqual(x.state.kind, expectKind, label);
    assert.strictEqual(x.state.size, expectKind === "full" ? full.length : pzip.length, label + ": size shown matches the kind");
    assert.ok(!fs.existsSync(path.join(w3.res, "app.asar.new")), label + ": no half-done file");
    assert.ok(!fs.existsSync(path.join(w3.user, "update-pending.txt")), label + ": no pending note");
    assert.strictEqual(fs.readFileSync(path.join(w3.res, "app.asar"), "utf8"), "old code", label + ": old code kept");
    assert.strictEqual(x.quits(), 0, label + ": the app stays open");
    return x;
  };
  let x;
  const withPatch = (p) => (w3) => { const y = mkSmall(w3); const orig = y.fetch; y.fetch = async (url) => url.includes("app-version.json") ? { ok: true, json: async () => ({ ...m2, patch: { ...small, ...p } }) } : orig(url); return y; };
  x = await failCase("wrong fingerprint inside", withPatch({ asarSha256: "c".repeat(64) }), "full");
  assert.match(x.state.error, /full update instead \(\d/, "says the full update is next, with its size");
  assert.strictEqual(x.state.sizeText, formatSize(full.length));
  assert.strictEqual(x.plan(x.info).kind, "full", "won't try the small update again");
  await failCase("download damaged", withPatch({ sha256: "d".repeat(64) }), "full");
  await failCase("download a different size", withPatch({ size: pzip.length + 5 }), "full");
  await failCase("helper didn't start", (w3) => mkSmall(w3, { noHelper: true }), "full");
  m2.version = "0.2.6"; await failCase("code for another version", (w3) => mkSmall(w3), "full"); m2.version = "0.2.5";
  fail = "net"; await failCase("connection lost", (w3) => mkSmall(w3), "small"); fail = null;
  console.log("updater tests passed");
})().catch((e) => { console.error(e); process.exit(1); });

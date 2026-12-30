// Small-update rehearsal: a real build of the PREVIOUS version is offered the new version from a local copy of
// the update files, downloads the real small-update zip, checks it, and starts the small installer. On Linux the
// installer start is recorded, not run (it's a Windows program), so this proves the app side of the update.
//
//   xvfb-run -a node tools/update-rehearsal.cjs <old app binary> <new version> <small-update zip> <Hourmark-Update-<v>.exe>
//   e.g. xvfb-run -a node tools/update-rehearsal.cjs /tmp/old/desktop/dist/linux-unpacked/hourmark 0.2.75 \
//          Hourmark-0.2.75-small-update.zip desktop/dist/Hourmark-Update-0.2.75.exe
//
// Build the old binary from the previous release's commit:
//   git worktree add /tmp/old <commit> && cd /tmp/old/desktop && npm ci &&
//   npx electron-builder --linux dir --x64 --publish never -c.electronDist=node_modules/electron/dist
//
// OFFER_ONLY=1 stops after the offer and prints the size text the update window shows (use it with the NEW build
// and a later version number, to see what people will see next time).
const { chromium } = require("playwright"); const { spawn, execFileSync } = require("child_process");
const fs = require("fs"), path = require("path"), os = require("os"), crypto = require("crypto");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");
const [OLD, VER, ZIP, EXE] = process.argv.slice(2);
if (!OLD || !VER || !ZIP || !EXE) { console.error("usage: update-rehearsal.cjs <old app binary> <new version> <small-update zip> <update exe>"); process.exit(2); }
const W = fs.mkdtempSync(path.join(os.tmpdir(), "hm-rehearsal-")), FILES = path.join(W, "files"), FP = 9433, PORT = 9434;
(async () => {
  fs.mkdirSync(path.join(FILES, "archives"), { recursive: true });
  const zip = fs.readFileSync(ZIP), exe = fs.readFileSync(EXE);
  fs.writeFileSync(path.join(FILES, "archives", "s.zip"), zip);
  // The manifest points at usrfiles.com like the real one; the app's test hook sends those requests to the local server.
  const H = "https://1ef96d3a-48ae-4849-80e4-7d00fb050141.usrfiles.com/archives/";
  const manifest = { version: VER, url: H + `full.zip?dn=Hourmark-Setup-${VER}.zip`, sha256: "a".repeat(64), size: 84000000, notes: ["test"],
    small: { url: H + `s.zip?dn=Hourmark-${VER}-small-update.zip`, sha256: sha(zip), size: zip.length, exeSha256: sha(exe), exeSize: exe.length, electron: "33.2.1" }, page: "https://example.wix-site-host.com/download.html" };
  fs.writeFileSync(path.join(FILES, "app-version.json"), JSON.stringify(manifest));
  const served = []; const srv = require("http").createServer((q, r) => { served.push(q.url); const f = path.join(FILES, decodeURIComponent(q.url.split("?")[0])); if (!f.startsWith(FILES) || !fs.existsSync(f)) { r.statusCode = 404; return r.end(); } r.setHeader("content-length", fs.statSync(f).size); fs.createReadStream(f).pipe(r); }).listen(FP);
  const home = path.join(W, "home"), log = path.join(W, "spawn.json"); fs.mkdirSync(home);
  const proc = spawn(OLD, ["--no-sandbox", `--remote-debugging-port=${PORT}`], { env: { ...process.env, HOME: home, XDG_CONFIG_HOME: home, HOURMARK_TEST_SMALL_UPDATE: "1", HOURMARK_UPDATE_URL: `http://127.0.0.1:${FP}/app-version.json`, HOURMARK_TEST_FILES: String(FP), HOURMARK_TEST_SPAWNLOG: log }, stdio: "ignore" });
  let exited = false; proc.on("exit", () => (exited = true));
  let b, m; for (let i = 0; i < 80 && !m; i++) { try { b = b || await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`); m = b.contexts().flatMap((c) => c.pages()).find((p) => p.url().endsWith("app.html")); } catch (e) {} await sleep(400); }
  const done = async (code) => {
    if (!exited) proc.kill(); await b.close().catch(() => {}); srv.close();
    for (let i = 0; i < 20 && !exited; i++) await sleep(150); // let the app finish closing before its folder goes
    for (let i = 0; i < 5; i++) { try { fs.rmSync(W, { recursive: true, force: true }); break; } catch (e) { await sleep(300); } }
    process.exit(code);
  };
  await sleep(2500);
  console.log("running:", await m.evaluate(async () => (await window.hm.get()).version));
  await m.evaluate(async () => window.hm.do("checkUpdate")); await sleep(1500);
  const u = await m.evaluate(async () => { const x = (await window.hm.get()).update; return { status: x.status, version: x.version, kind: x.kind, size: x.size, sizeText: x.sizeText }; });
  console.log("offered:", JSON.stringify(u), "| zip is", zip.length, "bytes");
  if (process.env.OFFER_ONLY) { console.log("RESULT", u.sizeText); return done(0); }
  m.evaluate(async () => window.hm.do("updateNow")).catch(() => {});
  for (let i = 0; i < 60 && !(exited && fs.existsSync(log)); i++) await sleep(250);
  const sp = fs.existsSync(log) ? JSON.parse(fs.readFileSync(log, "utf8")) : null;
  const started = sp && fs.existsSync(sp.cmd) ? fs.readFileSync(sp.cmd) : null;
  const pend = execFileSync("find", [home, "-name", "update-pending.txt"]).toString().trim();
  const pending = pend ? fs.readFileSync(pend.split("\n")[0], "utf8") : "";
  console.log("downloaded:", served.filter((x) => x.includes("archives")).join(", "), "| started:", sp && path.basename(sp.cmd), JSON.stringify(sp && sp.args), "| same bytes as the real small installer:", !!started && started.equals(exe), "| pending:", pending, "| app closed:", exited);
  const ok = u.kind === "small" && u.size === zip.length && u.version === VER && sp && JSON.stringify(sp.args) === '["/S"]' && started && started.equals(exe) && pending === VER && exited;
  console.log("RESULT", ok ? "PASS" : "FAIL");
  return done(ok ? 0 : 1);
})();

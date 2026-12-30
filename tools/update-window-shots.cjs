// Screenshots of the app's update window (demo data): small update ready, downloading, and full update ready.
//   xvfb-run -a node tools/update-window-shots.cjs [output folder]
const { chromium } = require("playwright"); const { spawn } = require("child_process"); const fs = require("fs");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const path = require("path"), os = require("os");
const DIR = path.resolve(__dirname, "..", "desktop"), EL = path.join(DIR, "node_modules", "electron", "dist", "electron"), OUT = path.resolve(process.argv[2] || ".");
(async () => {
  let port = 9900; const out = {};
  for (const [st, kind] of [["available", "small"], ["downloading", "small"], ["available", "full"]]) {
    const PORT = port++, home = fs.mkdtempSync(path.join(os.tmpdir(), "hm-shot-"));
    const proc = spawn(EL, [DIR, "--no-sandbox", `--remote-debugging-port=${PORT}`], { env: { ...process.env, HOME: home, XDG_CONFIG_HOME: home, HOURMARK_DEMO: "upd-" + PORT, HOURMARK_DEMO_SEASON: "none", HOURMARK_DEMO_OS: "win32", HOURMARK_DEMO_UPDATE: st, HOURMARK_DEMO_UPDATE_KIND: kind }, stdio: "ignore" });
    let b, m; for (let i = 0; i < 80 && !m; i++) { try { b = b || await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`); m = b.contexts().flatMap((c) => c.pages()).find((p) => p.url().endsWith("app.html")); } catch (e) {} await sleep(400); }
    await m.setViewportSize({ width: 1240, height: 860 }).catch(() => {}); await sleep(3500);
    out[st + "-" + kind] = await m.evaluate(() => { const d = [...document.querySelectorAll("dialog")].find((x) => x.open); return d ? d.innerText.replace(/\s+/g, " ").slice(0, 300) : "no dialog open"; });
    await m.screenshot({ path: path.join(OUT, `update-${st}-${kind}.png`) });
    proc.kill(); await b.close().catch(() => {}); fs.rmSync(home, { recursive: true, force: true });
  }
  for (const [k, v] of Object.entries(out)) console.log(k, "→", v);
  process.exit(0);
})();

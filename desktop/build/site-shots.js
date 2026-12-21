// Takes the website's preview pictures of the app (light and dark) from the app as it is right now, using the
// built-in sample account ("Alex", HOURMARK_DEMO=playing), and points the website at them.
// Run it as part of every app release, before releasing the website:  npm run site-shots
// Needs: Linux with Xvfb (run it as `xvfb-run -a npm run site-shots` when there's no screen), Playwright, Python 3 with Pillow.
const { chromium } = require("playwright");
const { spawn, execFileSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const SITE = path.join(ROOT, "..", "wix", "astro", "public");
const OUT = path.join(SITE, "app-shots");
const PAGES = ["index.html", "download.html"];
const VERSION = require(path.join(ROOT, "package.json")).version;
const W = 1180, H = 800, SCALE = 1.2; // saved at 1416 x 960, the size the website expects

const electron = require(path.join(ROOT, "node_modules", "electron"));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hourmark-shots-"));
  const port = 9300 + Math.floor(Math.random() * 400);
  const env = { ...process.env, HOURMARK_DEMO: "playing" };
  delete env.HOURMARK_DEMO_ICONS; // game pictures stay out of the website's pictures
  const proc = spawn(electron, [ROOT, "--no-sandbox", `--remote-debugging-port=${port}`, `--user-data-dir=${path.join(tmp, "ud")}`], { env, stdio: "ignore" });
  let browser;
  try {
    for (let i = 0; i < 60 && !browser; i++) { try { browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`); } catch (e) { await wait(500); } }
    if (!browser) throw new Error("The app didn't start.");
    let page;
    for (let i = 0; i < 60 && !page; i++) { page = browser.contexts().flatMap((c) => c.pages()).find((p) => p.url().endsWith("app.html")); if (!page) await wait(300); }
    if (!page) throw new Error("The app's window didn't open.");
    const errors = []; page.on("pageerror", (e) => errors.push(e.message));
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: SCALE, mobile: false });
    await page.waitForSelector("#t-now", { timeout: 20000 });
    await wait(4000); // let the sample data and the "playing now" card settle
    await page.mouse.move(W - 2, H - 2);
    await page.addStyleTag({ content: "::-webkit-scrollbar{display:none}" }); // the pictures don't need a scrollbar
    for (const scheme of ["light", "dark"]) {
      // Pick the theme the way the app's own stylesheet allows (light or dark), whatever this computer uses.
      await page.evaluate((t) => document.documentElement.setAttribute("data-theme", t), scheme);
      await wait(1500);
      await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect && a.effect.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {})))); // bars and rings finish growing
      await wait(400);
      const png = path.join(tmp, `today-${scheme}.png`);
      const shot = await cdp.send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false }); // keeps the sharper scale
      fs.writeFileSync(png, Buffer.from(shot.data, "base64"));
      const webp = path.join(OUT, `today-${scheme}.webp`);
      execFileSync("python3", ["-I", "-c", "import sys\nfrom PIL import Image\nImage.open(sys.argv[1]).convert('RGB').save(sys.argv[2], 'WEBP', quality=86, method=6)", png, webp]);
      console.log(`saved ${path.relative(ROOT, webp)} (${Math.round(fs.statSync(webp).size / 1024)} KB)`);
    }
    if (errors.length) throw new Error("The app showed errors while taking the pictures: " + errors.join(" | "));
  } finally {
    try { if (browser) await browser.close(); } catch (e) {}
    proc.kill();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  // Point the website at the new pictures; the version in the address makes browsers fetch the new ones.
  for (const name of PAGES) {
    const file = path.join(SITE, name);
    const before = fs.readFileSync(file, "utf8");
    const after = before.replace(/(<img class="shot-(light|dark)" src=")[^"]*(")/g, (m, a, scheme, z) => `${a}/app-shots/today-${scheme}.webp?v=${VERSION}${z}`);
    if (after !== before) fs.writeFileSync(file, after);
    console.log(`${name}: ${(after.match(/app-shots\/today-/g) || []).length} pictures point at version ${VERSION}`);
  }
})().catch((e) => { console.error(e.message); process.exit(1); });

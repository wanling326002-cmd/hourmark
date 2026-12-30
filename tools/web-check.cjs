// Live website scan: every page in light and dark, at desktop and phone width. Reports page errors, failed
// requests to the site and sideways overflow. One "429 /version.json" is Wix rate-limiting the rapid loads: harmless.
//   node tools/web-check.cjs [site URL]
const { chromium } = require("playwright");
const L = process.argv[2] || "https://headless-vkzwccudvyd-wanling326002-140d.wix-site-host.com";
const PAGES = ["/", "/download.html", "/login.html", "/account.html", "/tracker.html", "/admin.html", "/privacy.html", "/terms.html", "/404.html"];
(async () => {
  const b = await chromium.launch(); const out = [];
  for (const theme of ["light", "dark"]) for (const vp of [{ width: 1280, height: 860 }, { width: 390, height: 844 }]) {
    const ctx = await b.newContext({ viewport: vp, colorScheme: theme });
    for (const p of PAGES) {
      const page = await ctx.newPage(), errs = [], bad = [];
      page.on("pageerror", (e) => errs.push(e.message));
      page.on("response", (r) => { const u = new URL(r.url()); if (u.host === new URL(L).host && r.status() >= 400 && !(p === "/404.html" && u.pathname === "/404.html")) bad.push(r.status() + " " + u.pathname); });
      const t = Date.now(); const res = await page.goto(L + p + "?cu=" + Date.now(), { waitUntil: "load" }).catch((e) => null);
      await page.waitForTimeout(1200);
      const over = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
      out.push(`${theme.padEnd(5)} ${String(vp.width).padEnd(4)} ${p.padEnd(15)} ${res ? res.status() : "ERR"} ${Date.now() - t}ms errors ${errs.length}${errs.length ? " " + JSON.stringify(errs.slice(0, 2)) : ""}${over ? " OVERFLOW" : ""}${bad.length ? " bad " + JSON.stringify(bad) : ""}`);
      await page.close(); await new Promise((r) => setTimeout(r, 400));
    }
    await ctx.close();
  }
  console.log(out.join("\n")); await b.close();
})();

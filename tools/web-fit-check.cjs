const { chromium } = require("playwright");
// Homepage example tracker: checks it fits whole in the browser window below the menu bar on a 1920 x 1080 screen,
// at each common Windows scaling, with a busy day's log. Also saves screenshots at four sizes to the current folder.
//   node tools/web-fit-check.cjs [site URL]
const URL = process.argv[2] || "https://headless-vkzwccudvyd-wanling326002-140d.wix-site-host.com/";
// Browser window sizes on a 1920 x 1080 screen, after the Windows taskbar and the browser's tabs and address bar.
const SIZES = [["100% scaling", 1920, 945], ["100% + bookmarks bar", 1920, 915], ["110%", 1745, 855], ["112.5%", 1702, 850], ["125%", 1536, 755], ["125% + bookmarks bar", 1536, 730], ["150%", 1280, 630], ["150% + bookmarks bar", 1280, 605], ["full screen (F11)", 1920, 1080]];
(async () => {
  const b = await chromium.launch(); const out = [];
  for (const [name, w, h] of SIZES) {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    await p.goto(URL + "?f=" + Date.now()); await p.waitForTimeout(1200);
    // fill the log like a busy day: start a timer, add quick logs
    await p.evaluate(() => document.querySelector("#app").scrollIntoView({ block: "center" })); await p.waitForTimeout(300);
    await p.click("#start-btn"); await p.waitForTimeout(300);
    for (let i = 0; i < 4; i++) { await p.click('#quick button[data-min="15"]'); await p.waitForTimeout(120); }
    await p.evaluate(() => { const nav = document.querySelector(".nav").getBoundingClientRect().bottom; window.scrollBy(0, document.querySelector("#app").getBoundingClientRect().top - nav - 12); }); await p.waitForTimeout(500);
    const r = await p.evaluate(() => {
      const nav = document.querySelector(".nav").getBoundingClientRect().bottom, a = document.querySelector("#app").getBoundingClientRect();
      const clip = (s) => { const e = document.querySelector(s); return e.scrollHeight > e.clientHeight + 1; };
      const footTop = document.querySelector(".app-foot").getBoundingClientRect().top;
      const sideOverlap = [...document.querySelectorAll(".app-side *")].some((x) => x.getBoundingClientRect().bottom > footTop + 0.5);
      const mainOverlap = [...document.querySelectorAll(".stats, .chart, .days, .log h3")].some((x) => x.getBoundingClientRect().bottom > footTop + 0.5);
      const ul = document.querySelector("#log");
      const inside = (s) => { const e = document.querySelector(s).getBoundingClientRect(); return e.bottom <= a.bottom + 0.5 && e.top >= a.top - 0.5; };
      return { sideOverlap, mainOverlap, card: Math.round(a.height), top: Math.round(a.top - nav), bottomGap: Math.round(innerHeight - a.bottom), sideClipped: clip(".app-side"), timerVisible: inside("#timer"), quickVisible: inside("#quick"), footVisible: inside(".app-foot"), logItems: ul.children.length, logScrolls: ul.scrollHeight > ul.clientHeight + 1, logShown: Math.round(ul.clientHeight), overflowX: document.documentElement.scrollWidth > innerWidth + 1 };
    });
    const fits = r.bottomGap >= 0 && !r.sideOverlap && !r.mainOverlap && !r.sideClipped && r.timerVisible && r.quickVisible && r.footVisible;
    out.push(`${name.padEnd(26)} ${w}x${h}: ${fits ? "FITS" : "DOES NOT FIT"} card ${r.card}px, ${r.bottomGap}px spare below | overlaps footer: side ${r.sideOverlap} main ${r.mainOverlap} | side needs scroll ${r.sideClipped}, timer ${r.timerVisible}, +15m buttons ${r.quickVisible}, footer ${r.footVisible} | log ${r.logItems} entries${r.logScrolls ? ", scrolls inside" : ""} | sideways ${r.overflowX}`);
    const tag = { "112.5%": "1702", "125%": "1536", "100% scaling": "1920", "150%": "1280" }[name];
    if (tag) await p.screenshot({ path: `fit-${tag}.png` });
    await p.close();
  }
  console.log(out.join("\n")); await b.close();
})();

// Website Settings search, signed in as a simulated member and owner (the Wix sign-in modules and /api answers
// are replaced in the browser, so no real account is used and nothing is saved).
//   node tools/web-search-check.cjs [site URL]
const { chromium } = require("playwright");
const base = process.argv[2] || "https://headless-vkzwccudvyd-wanling326002-140d.wix-site-host.com";
const mods = {
  "member-store.js": `const S={loggedIn:true,loading:false,error:null,member:{id:"m1",nickname:"sam",loginEmail:"s@x",memberSince:"2026-01-01"}};export function subscribeMember(f){f(S);return()=>{}}export function getMemberState(){return S}export function logout(){}export function refreshMember(){}`,
  "auth.js": `export function loggedInHint(){return true}export function memberTokensForSession(){return null}`,
  "client.js": `export class WixApiError extends Error{}export function clearTokens(){}export function setTokens(){}export async function accessToken(){return "t"}export async function wixRequest(){return {}}export async function mintTokens(){return {}}`,
  "items.js": `export async function queryItems(c){return {items:c==="MemberProfiles"?[{_id:"p1",goal:120}]:[],hasNext:false}}export async function insertItem(c,d){return {_id:"x",...d}}export async function patchItemFields(){}export async function removeItem(){}`
};
(async () => {
  const b = await chromium.launch(); const errs = [];
  for (const role of ["member", "owner"]) {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
    await ctx.route("**/js/wix/*.js", (r) => r.fulfill({ contentType: "text/javascript", body: mods[new URL(r.request().url()).pathname.split("/").pop()] || "export {}" }));
    await ctx.route("**/api/**", (r) => { const u = r.request().url(); const body = u.includes("/api/me/ranks") ? { premium: true, choices: [], plate: { id: "none" } } : u.includes("/api/role") || u.includes("/api/me") ? { role, badge: role === "owner" ? "crown" : null, badges: role === "owner" ? ["crown"] : [], premium: true, plate: "none" } : {}; r.fulfill({ contentType: "application/json", body: JSON.stringify(body) }); });
    const p = await ctx.newPage(); p.on("pageerror", (e) => errs.push(role + ": " + e.message));
    await p.goto(base + "/account.html#appearance"); await p.waitForTimeout(2000);
    const list = () => p.$$eval(".sr-list strong", (l) => l.map((x) => x.textContent));
    await p.keyboard.press("/"); await p.waitForTimeout(100);
    const res = { slashFocuses: await p.evaluate(() => document.activeElement.id === "set-q") };
    for (const q of ["dark", "password", "export", "badge", "goal"]) { await p.fill("#set-q", q); await p.waitForTimeout(150); res[q] = (await list()).join(", ") || "—"; }
    await p.fill("#set-q", "password"); await p.waitForTimeout(150); await p.click("[data-hit]"); await p.waitForTimeout(900);
    res.openPassword = await p.evaluate(() => location.hash + " / " + (document.querySelector(".set-card.sr-flash h2") || {}).textContent + " / focus " + document.activeElement.id);
    await p.fill("#set-q", "theme"); await p.waitForTimeout(150); await p.keyboard.press("Escape"); await p.waitForTimeout(400); res.escBackTo = await p.$eval("#set-panel h1", (x) => x.textContent);
    await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(300); res.phoneOverflow = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    console.log(role, JSON.stringify(res));
    await ctx.close();
  }
  console.log("errors:", errs.length ? JSON.stringify(errs) : "none"); await b.close();
})();

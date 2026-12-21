// Tests the admin server logic against a small in-memory stand-in for Wix (members, data tables).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createAdmin, OWNER_ID, normalizeCode, newCode, badgeFor, badgesFor } from "../src/lib/admin-core.js";
import { fakeWix, NOW } from "./fake-wix.mjs";

const DAY = 86400000;

function setup() {
  const w = fakeWix();
  w.addMember(OWNER_ID, "hourmark.hq", "owner@example.com", 2);
  w.addMember("m-alex", "alex", "alex@example.com", 1);
  w.addMember("m-sam", "sam", "sam@example.com", 20);
  const admin = createAdmin({ wixFetch: w.wixFetch, userFetch: w.userFetch, now: () => NOW });
  const as = (id) => ({ authorization: id ? "tok-" + id : "" });
  const go = (method, path, who, body) => admin.handle(method, path, as(who), body);
  return { w, go };
}

test("roles: owner is fixed, members are members, visitors have none", async () => {
  const { go } = setup();
  assert.deepEqual((await go("GET", "/api/role", OWNER_ID)).body, { role: "owner", name: "hourmark.hq", badge: "crown", badges: ["crown"], premium: true, plate: "hq", plateText: { title: "HQ.", division: "No.1" } });
  assert.equal((await go("GET", "/api/role", "m-alex")).body.role, "member");
  assert.equal((await go("GET", "/api/role", null)).body.role, null);
  assert.equal((await go("GET", "/api/role", "bogus")).body.role, null);
});

test("non-admins and visitors are refused every admin door", async () => {
  const { go } = setup();
  for (const [m, p] of [["GET", "/api/admin/overview"], ["GET", "/api/admin/members"], ["GET", "/api/admin/members/m-sam"], ["POST", "/api/admin/members/m-sam/block"], ["POST", "/api/admin/announcement"], ["GET", "/api/admin/codes"], ["POST", "/api/admin/codes"], ["GET", "/api/admin/admins"]]) {
    assert.equal((await go(m, p, null)).status, 401, `${m} ${p} visitor`);
    assert.equal((await go(m, p, "m-alex")).status, 403, `${m} ${p} member`);
  }
});

test("admin codes: owner creates, member redeems once, codes can't be reused or guessed", async () => {
  const { go, w } = setup();
  const made = await go("POST", "/api/admin/codes", OWNER_ID, { label: "For Alex" });
  assert.equal(made.status, 200);
  assert.match(made.body.code, /^HM-[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  assert.ok(!JSON.stringify(w.tables.HourmarkAdminCodes).includes(made.body.code.slice(3)), "only a hash is stored");
  assert.equal((await go("POST", "/api/admin/redeem", "m-alex", { code: "HM-AAAA-BBBB-CCCC" })).status, 400);
  const typed = made.body.code.toLowerCase().replace(/-/g, " ");
  const ok = await go("POST", "/api/admin/redeem", "m-alex", { code: typed });
  assert.deepEqual(ok.body, { role: "admin" });
  assert.equal((await go("GET", "/api/role", "m-alex")).body.role, "admin");
  const again = await go("POST", "/api/admin/redeem", "m-sam", { code: made.body.code });
  assert.equal(again.status, 400, "a used code doesn't work twice");
  assert.equal((await go("GET", "/api/admin/codes", OWNER_ID)).body.codes[0].state, "used");
  // admins can't make codes or manage admins
  assert.equal((await go("POST", "/api/admin/codes", "m-alex", {})).status, 403);
  assert.equal((await go("DELETE", "/api/admin/admins/" + OWNER_ID, "m-alex")).status, 403);
});

test("expired and revoked codes don't work", async () => {
  const { go, w } = setup();
  const a = (await go("POST", "/api/admin/codes", OWNER_ID, {})).body;
  w.tables.HourmarkAdminCodes[0].expiresAt = { $date: new Date(NOW - 1000).toISOString() };
  assert.equal((await go("POST", "/api/admin/redeem", "m-alex", { code: a.code })).status, 400);
  const b = (await go("POST", "/api/admin/codes", OWNER_ID, {})).body;
  const id = b.codes.find((c) => c.state === "active").id;
  await go("DELETE", "/api/admin/codes/" + id, OWNER_ID);
  assert.equal((await go("POST", "/api/admin/redeem", "m-alex", { code: b.code })).status, 400);
});

test("owner can remove admins but never themselves", async () => {
  const { go } = setup();
  const code = (await go("POST", "/api/admin/codes", OWNER_ID, {})).body.code;
  await go("POST", "/api/admin/redeem", "m-alex", { code });
  assert.equal((await go("GET", "/api/admin/admins", OWNER_ID)).body.admins.length, 2);
  assert.equal((await go("DELETE", "/api/admin/admins/" + OWNER_ID, OWNER_ID)).status, 400);
  assert.equal((await go("DELETE", "/api/admin/admins/m-alex", OWNER_ID)).status, 200);
  assert.equal((await go("GET", "/api/role", "m-alex")).body.role, "member");
});

test("blocking: admins block members, never the owner, themselves or other admins", async () => {
  const { go, w } = setup();
  const code = (await go("POST", "/api/admin/codes", OWNER_ID, {})).body.code;
  await go("POST", "/api/admin/redeem", "m-alex", { code });
  assert.equal((await go("POST", "/api/admin/members/" + OWNER_ID + "/block", "m-alex")).status, 400);
  assert.equal((await go("POST", "/api/admin/members/m-alex/block", "m-alex")).status, 400);
  assert.equal((await go("POST", "/api/admin/members/m-alex/block", OWNER_ID)).status, 400, "admins must lose the role first");
  const b = await go("POST", "/api/admin/members/m-sam/block", "m-alex");
  assert.equal(b.status, 200);
  assert.equal(w.members.get("m-sam").status, "BLOCKED");
  await go("POST", "/api/admin/members/m-sam/unblock", OWNER_ID);
  assert.equal(w.members.get("m-sam").status, "APPROVED");
});

test("members list, member detail with tracked time, and overview", async () => {
  const { go, w } = setup();
  w.tables.TrackedSessions.push(
    { _id: "s1", _owner: "m-sam", category: "gaming", title: "Hades II", minutes: 90, source: "desktop", startedAt: { $date: new Date(NOW - 2 * DAY).toISOString() } },
    { _id: "s2", _owner: "m-sam", category: "study", title: "Chemistry", minutes: 45, source: "timer", startedAt: { $date: new Date(NOW - 10 * DAY).toISOString() } },
    { _id: "s3", _owner: "m-alex", category: "focus", title: "", minutes: 30, source: "timer", startedAt: { $date: new Date(NOW - 1 * DAY).toISOString() } },
    { _id: "s4", _owner: "m-sam", category: "series", title: "Old", minutes: 50, source: "timer", startedAt: { $date: new Date(NOW - 200 * DAY).toISOString() } }
  );
  const list = (await go("GET", "/api/admin/members", OWNER_ID, { q: "SAM" })).body.members;
  assert.equal(list.length, 1);
  assert.equal(list[0].email, "sam@example.com");
  const d = (await go("GET", "/api/admin/members/m-sam", OWNER_ID)).body;
  assert.equal(d.totals[7].gaming, 90);
  assert.equal(d.totals[30].study, 45);
  assert.equal(d.totals[90].series, 0, "older than 90 days isn't counted");
  assert.equal(d.recent.length, 2);
  assert.equal((await go("GET", "/api/admin/members/nobody", OWNER_ID)).status, 404);
  const o = (await go("GET", "/api/admin/overview", OWNER_ID)).body;
  assert.equal(o.members.total, 3);
  assert.equal(o.active.last7, 2);
  assert.equal(o.minutes.last7, 120);
  assert.equal(o.minutes.last30, 165);
  assert.equal(o.minutes.desktopShare30, 55);
  assert.equal(o.members.weeks.at(-1).signups, 2);
});

test("announcements: admins post one at a time, everyone can read it", async () => {
  const { go } = setup();
  assert.equal((await go("GET", "/api/announcement", null)).body.announcement, null);
  assert.equal((await go("POST", "/api/admin/announcement", OWNER_ID, { text: "x" })).status, 400);
  await go("POST", "/api/admin/announcement", OWNER_ID, { text: "Maintenance on Saturday", level: "warning" });
  await go("POST", "/api/admin/announcement", OWNER_ID, { text: "All done, thanks!", level: "nonsense" });
  const a = (await go("GET", "/api/announcement", null)).body.announcement;
  assert.equal(a.text, "All done, thanks!");
  assert.equal(a.level, "info");
  await go("DELETE", "/api/admin/announcement", OWNER_ID);
  assert.equal((await go("GET", "/api/announcement", null)).body.announcement, null);
});

test("previews: admins see admin previews, everyone sees public ones", async () => {
  const { go } = setup();
  assert.equal((await go("POST", "/api/admin/previews", OWNER_ID, { key: "Bad Key!" })).status, 400);
  await go("POST", "/api/admin/previews", OWNER_ID, { key: "premium", label: "Premium", audience: "admins" });
  await go("POST", "/api/admin/previews", OWNER_ID, { key: "month-goals", audience: "everyone" });
  assert.deepEqual((await go("GET", "/api/previews", "m-alex")).body.enabled, ["month-goals"]);
  assert.deepEqual((await go("GET", "/api/previews", OWNER_ID)).body.enabled.sort(), ["month-goals", "premium"]);
  await go("POST", "/api/admin/previews", OWNER_ID, { key: "premium", audience: "off" });
  assert.deepEqual((await go("GET", "/api/previews", OWNER_ID)).body.enabled, ["month-goals"]);
  await go("DELETE", "/api/admin/previews/month-goals", OWNER_ID);
  assert.deepEqual((await go("GET", "/api/previews", null)).body.enabled, []);
});

test("code helpers", () => {
  for (let i = 0; i < 200; i++) assert.ok(normalizeCode(newCode()));
  assert.equal(normalizeCode("hm 7k3q 9xwd m2tf"), "7K3Q9XWDM2TF");
  assert.equal(normalizeCode("HM-0000-1111-OOOO"), null, "0, 1 and O are never used");
  assert.equal(normalizeCode("short"), null);
});

test("unknown paths are 404, server errors don't leak details", async () => {
  const { go } = setup();
  assert.equal((await go("GET", "/api/nope", OWNER_ID)).status, 404);
  assert.equal((await go("GET", "/api/admin/nope", OWNER_ID)).status, 404);
  const broken = createAdmin({ wixFetch: async () => { throw new Error("secret internals"); }, userFetch: async () => ({ ok: false }), now: () => NOW });
  const r = await broken.handle("GET", "/api/announcement", {}, {});
  assert.equal(r.status, 500);
  assert.ok(!JSON.stringify(r.body).includes("secret"));
});

test("seasonal theme: everyone reads it, only the owner changes it", async () => {
  const { go } = setup();
  assert.deepEqual((await go("GET", "/api/site-theme", null)).body.theme, { mode: "auto", theme: null, until: null, hemisphere: "north" });
  const code = (await go("POST", "/api/admin/codes", OWNER_ID, {})).body.code;
  await go("POST", "/api/admin/redeem", "m-alex", { code });
  assert.equal((await go("POST", "/api/admin/site-theme", "m-alex", { mode: "off" })).status, 403, "admins can't change it");
  assert.equal((await go("POST", "/api/admin/site-theme", "m-sam", { mode: "off" })).status, 403);
  assert.equal((await go("POST", "/api/admin/site-theme", OWNER_ID, { mode: "fixed", theme: "disco" })).status, 400);
  assert.equal((await go("POST", "/api/admin/site-theme", OWNER_ID, { mode: "fixed", theme: "winter", until: "next week" })).status, 400);
  await go("POST", "/api/admin/site-theme", OWNER_ID, { mode: "fixed", theme: "christmas", until: "2026-12-27", hemisphere: "south" });
  assert.deepEqual((await go("GET", "/api/site-theme", null)).body.theme, { mode: "fixed", theme: "christmas", until: "2026-12-27", hemisphere: "south" });
  await go("POST", "/api/admin/site-theme", OWNER_ID, { mode: "off", theme: "winter" });
  assert.deepEqual((await go("GET", "/api/site-theme", null)).body.theme, { mode: "off", theme: null, until: null, hemisphere: "north" });
});

test("badges: defaults by role", () => {
  assert.equal(badgeFor("owner"), "crown");
  assert.deepEqual(badgesFor("owner", "red"), ["crown", "red"], "the owner keeps the crown and adds others");
  assert.deepEqual(badgesFor("owner", ["blue", "diamond", "crown"]), ["crown", "diamond", "blue"], "highest first, crown once");
  assert.equal(badgeFor("owner", "diamond"), "crown", "older saves (diamond) still show the crown first");
  assert.equal(badgeFor("admin"), "blue");
  assert.deepEqual(badgesFor("admin", ["gold", "diamond"]), ["diamond", "gold"], "admins can carry several, diamond included");
  assert.equal(badgeFor("admin", "crown"), "blue", "the crown is never shown for anyone but the owner");
  assert.equal(badgeFor("member"), null);
  assert.equal(badgeFor("member", "gold"), "gold");
  assert.deepEqual(badgesFor("member", ["gold", "red"]), ["red"], "members show one");
  assert.equal(badgeFor("member", "pink"), null);
});

test("badges: owner switches their own, nobody else can", async () => {
  const { go } = setup();
  assert.deepEqual((await go("POST", "/api/me/badge", OWNER_ID, { badge: "bronze" })).body, { badge: "bronze", badges: ["crown", "bronze"] }, "older apps send one badge and get it back, so they stop re-sending");
  assert.deepEqual((await go("POST", "/api/me/badge", OWNER_ID, { badges: ["diamond", "red"] })).body.badges, ["crown", "diamond", "red"]);
  assert.deepEqual((await go("GET", "/api/role", OWNER_ID)).body.badges, ["crown", "diamond", "red"]);
  assert.deepEqual((await go("POST", "/api/me/badge", OWNER_ID, { badges: [] })).body.badges, ["crown"], "the crown always stays");
  assert.equal((await go("GET", "/api/role", OWNER_ID)).body.badge, "crown");
  assert.equal((await go("POST", "/api/me/badge", OWNER_ID, { badge: "pink" })).status, 400);
  assert.equal((await go("POST", "/api/me/badge", "m-alex", { badge: "gold" })).status, 403);
  assert.equal((await go("POST", "/api/me/badge", null, { badge: "gold" })).status, 401);
  assert.equal((await go("GET", "/api/role", "m-alex")).body.badge, null);
});

test("badges: owner sets admins' and members' badges; diamond stays the owner's", async () => {
  const { go } = setup();
  const code = (await go("POST", "/api/admin/codes", OWNER_ID, {})).body.code;
  await go("POST", "/api/admin/redeem", "m-alex", { code });
  assert.equal((await go("GET", "/api/role", "m-alex")).body.badge, "blue", "new admins start on blue");
  assert.deepEqual((await go("POST", "/api/admin/badges/m-alex", OWNER_ID, { badge: "gold" })).body, { id: "m-alex", role: "admin", badge: "gold", badges: ["gold"] });
  assert.equal((await go("GET", "/api/role", "m-alex")).body.badge, "gold");
  assert.deepEqual((await go("POST", "/api/admin/badges/m-alex", OWNER_ID, { badges: ["gold", "diamond"] })).body.badges, ["diamond", "gold"], "admins can hold several, diamond included");
  assert.deepEqual((await go("GET", "/api/role", "m-alex")).body.badges, ["diamond", "gold"]);
  assert.equal((await go("POST", "/api/admin/badges/m-alex", OWNER_ID, { badge: "crown" })).status, 400, "the crown is the owner's alone");
  assert.equal((await go("POST", "/api/admin/badges/m-sam", OWNER_ID, { badges: ["red", "gold"] })).status, 400, "members show one badge");
  assert.equal((await go("POST", "/api/admin/badges/m-sam", "m-alex", { badge: "gold" })).status, 403, "admins can't hand out badges");
  assert.equal((await go("POST", "/api/admin/badges/m-sam", OWNER_ID, { badge: "red" })).body.badge, "red");
  assert.equal((await go("GET", "/api/role", "m-sam")).body.badge, "red");
  const list = (await go("GET", "/api/admin/members", OWNER_ID)).body.members;
  assert.deepEqual(Object.fromEntries(list.map((m) => [m.id, m.badge])), { [OWNER_ID]: "crown", "m-alex": "diamond", "m-sam": "red" });
  assert.deepEqual(list.find((m) => m.id === "m-alex").badges, ["diamond", "gold"]);
  assert.equal((await go("GET", "/api/admin/members/m-sam", OWNER_ID)).body.member.badge, "red");
  assert.equal((await go("POST", "/api/admin/badges/m-sam", OWNER_ID, { badge: "none" })).body.badge, null);
  assert.equal((await go("GET", "/api/role", "m-sam")).body.badge, null);
  assert.equal((await go("POST", "/api/admin/badges/nobody", OWNER_ID, { badge: "red" })).status, 404);
  // removing an admin takes their badge with the role
  await go("DELETE", "/api/admin/admins/m-alex", OWNER_ID);
  assert.equal((await go("GET", "/api/role", "m-alex")).body.badge, null);
});

test("traffic: bots and the app's sign-in window aren't counted; visitors come from the browser's own marks", async () => {
  const { go, w } = setup();
  const admin = createAdmin({ wixFetch: w.wixFetch, userFetch: w.userFetch, now: () => NOW });
  const view = (ua, body) => admin.handle("POST", "/api/pageview", { "user-agent": ua }, body);
  const chrome = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
  await view(chrome, { path: "/", ref: "", v: 1, m: 1 });            // a new visitor
  await view(chrome, { path: "/download.html", ref: "", v: 0, m: 0 }); // same visitor, second page
  await view(chrome, { path: "/index.html", ref: "t.co", v: 1, m: 0 }); // back another day this month
  await view("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 HeadlessChrome/131.0 Safari/537.36", { path: "/", v: 1, m: 1 });
  await view("Googlebot/2.1 (+http://www.google.com/bot.html)", { path: "/", v: 1, m: 1 });
  await view("Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/130 Electron/33.0 Safari/537.36 hourmark/0.2.41", { path: "/login.html", v: 1, m: 1 });
  await view("", { path: "/", v: 1, m: 1 });
  assert.equal(w.tables.HourmarkPageviews.length, 3, "only the real browser's three views are kept");
  assert.equal(w.tables.HourmarkPageviews[2].path, "/", "/index.html is counted as the home page");
  assert.ok(!JSON.stringify(w.tables.HourmarkPageviews).match(/Mozilla|Chrome/), "the browser's details aren't stored");
  const t = (await go("GET", "/api/admin/traffic", OWNER_ID)).body;
  assert.equal(t.today, 3); assert.equal(t.visitorsToday, 2); assert.equal(t.visitorsMonth, 1);
  assert.equal(t.days[13].visitors, 2); assert.equal(t.days[0].visitors, null, "days before visitors were counted show no visitor number");
  assert.equal((await go("GET", "/api/admin/traffic", "m-alex")).status, 403);
});

test("traffic: only the owner can start counting fresh", async () => {
  const { go, w } = setup();
  const admin = createAdmin({ wixFetch: w.wixFetch, userFetch: w.userFetch, now: () => NOW });
  for (let i = 0; i < 5; i++) await admin.handle("POST", "/api/pageview", { "user-agent": "Mozilla/5.0 Chrome/131" }, { path: "/", v: 1, m: 1 });
  const code = (await go("POST", "/api/admin/codes", OWNER_ID, {})).body.code;
  await go("POST", "/api/admin/redeem", "m-alex", { code });
  assert.equal((await go("POST", "/api/admin/traffic/reset", "m-alex", {})).status, 403, "admins can't");
  assert.equal((await go("POST", "/api/admin/traffic/reset", null, {})).status, 401);
  assert.equal(w.tables.HourmarkPageviews.length, 5);
  assert.deepEqual((await go("POST", "/api/admin/traffic/reset", OWNER_ID, {})).body, { removed: 5 });
  assert.equal(w.tables.HourmarkPageviews.length, 0);
});

test("admin data read early is never handed to someone who isn't allowed", async () => {
  const { go } = setup();
  for (const p of ["/api/admin/overview", "/api/admin/traffic", "/api/admin/members", "/api/admin/members/m-sam", "/api/admin/announcement", "/api/admin/previews"]) {
    const v = await go("GET", p, null), m = await go("GET", p, "m-sam");
    assert.equal(v.status, 401, p); assert.equal(m.status, 403, p);
    assert.deepEqual(Object.keys(v.body), ["error"]); assert.deepEqual(Object.keys(m.body), ["error"]);
  }
  const code = (await go("POST", "/api/admin/codes", OWNER_ID, {})).body.code;
  await go("POST", "/api/admin/redeem", "m-alex", { code });
  for (const p of ["/api/admin/admins", "/api/admin/codes", "/api/admin/site-theme", "/api/admin/health"]) {
    const r = await go("GET", p, "m-alex");
    assert.equal(r.status, 403, p + " is the owner's alone, even when read early"); assert.deepEqual(Object.keys(r.body), ["error"]);
  }
  assert.equal((await go("GET", "/api/admin/overview", "m-alex")).status, 200);
  assert.equal((await go("GET", "/api/admin/members/nobody", OWNER_ID)).status, 404);
});

test("the season look and the announcement are remembered briefly, and a change shows at once", async () => {
  const w = fakeWix();
  w.addMember(OWNER_ID, "hourmark.hq", "owner@example.com", 2);
  let t = NOW; const memo = new Map();
  const mk = () => createAdmin({ wixFetch: w.wixFetch, userFetch: w.userFetch, now: () => t, memo });
  const reads = () => w.calls.filter(([m, p]) => p === "/wix-data/v2/items/query").length;
  const a = mk();
  await a.handle("GET", "/api/site-theme", {}, {}); const r1 = reads();
  await mk().handle("GET", "/api/site-theme", {}, {}); await mk().handle("GET", "/api/announcement", {}, {});
  assert.equal(reads(), r1 + 1, "the second season request is answered from memory; the announcement is read once");
  const saved = await a.handle("POST", "/api/admin/site-theme", { authorization: "tok-" + OWNER_ID }, { mode: "fixed", theme: "newyear" });
  assert.equal(saved.status, 200);
  assert.equal((await mk().handle("GET", "/api/site-theme", {}, {})).body.theme.theme, "newyear", "a saved change is seen straight away");
  await a.handle("POST", "/api/admin/announcement", { authorization: "tok-" + OWNER_ID }, { text: "Back soon", level: "info" });
  assert.equal((await mk().handle("GET", "/api/announcement", {}, {})).body.announcement.text, "Back soon");
  w.tables.HourmarkSettings[0].value = JSON.stringify({ mode: "off" }); // changed elsewhere (another copy of the server)
  assert.equal((await mk().handle("GET", "/api/site-theme", {}, {})).body.theme.mode, "fixed", "within half a minute: still the remembered answer");
  t += 31000;
  assert.equal((await mk().handle("GET", "/api/site-theme", {}, {})).body.theme.mode, "off", "after half a minute: read again");
});

test("error reports: anonymous, scrubbed, grouped; only staff read them and only the owner clears them", async () => {
  const { go, w } = setup();
  const admin = createAdmin({ wixFetch: w.wixFetch, userFetch: w.userFetch, now: () => NOW });
  const chrome = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
  const report = (ua, body) => admin.handle("POST", "/api/error", { "user-agent": ua }, body);
  const e = { where: "site", page: "/tracker.html?token=abc#x", message: "TypeError: x is undefined for sam@example.com id 12345678", source: "https://site.example/tracker.js?v=3:12:40", version: "2026-12-13.8" };
  await report(chrome, e); await report(chrome, e); await report(chrome, e);
  await report("Mozilla/5.0 (X11; Linux x86_64) HeadlessChrome/131.0", e); // automated browsers aren't counted
  await report("Mozilla/5.0 (Windows NT 10.0) Chrome/130 Electron/33.0 hourmark/0.2.43", { where: "app", page: "today", message: "Cannot read properties of null (reading 'id')", source: "app.js:88:12", version: "0.2.43" });
  const rows = w.tables.HourmarkErrors;
  assert.equal(rows.length, 2, "the same error on the same day is one row");
  assert.equal(rows[0].count, 3);
  assert.equal(rows[0].message, "TypeError: x is undefined for [email] id [n]");
  assert.equal(rows[0].page, "/tracker.html"); assert.equal(rows[0].source, "/tracker.js:12:40");
  assert.equal(rows[0].browser, "Chrome · Windows"); assert.equal(rows[1].browser, "Hourmark app · Windows");
  assert.ok(!JSON.stringify(rows).match(/sam@|12345678|token=|Mozilla/), "nothing that identifies a person is kept");
  for (const who of [null, "m-sam"]) assert.notEqual((await go("GET", "/api/admin/errors", who)).status, 200);
  const list = (await go("GET", "/api/admin/errors", OWNER_ID)).body;
  assert.equal(list.week, 4); assert.equal(list.distinct, 2); assert.equal(list.site, 1); assert.equal(list.app, 1);
  const code = (await go("POST", "/api/admin/codes", OWNER_ID, {})).body.code;
  await go("POST", "/api/admin/redeem", "m-alex", { code });
  assert.equal((await go("GET", "/api/admin/errors", "m-alex")).status, 200, "admins can read them");
  assert.equal((await go("POST", "/api/admin/errors/clear", "m-alex", {})).status, 403, "only the owner clears them");
  assert.deepEqual((await go("POST", "/api/admin/errors/clear", OWNER_ID, {})).body, { removed: 2 });
});

test("error reports: a flood from one broken release is capped", async () => {
  const w = fakeWix(); const admin = createAdmin({ wixFetch: w.wixFetch, userFetch: w.userFetch, now: () => NOW });
  for (let i = 0; i < 80; i++) await admin.handle("POST", "/api/error", { "user-agent": "Mozilla/5.0 Chrome/131" }, { where: "site", page: "/", message: "Error number " + i, source: "/site.js:1:1", version: "x" });
  assert.equal(w.tables.HourmarkErrors.length, 60, "at most 60 a minute are kept");
});

test("error reports: the browser cancelling a page-change animation is not logged", async () => {
  const w = fakeWix(); const admin = createAdmin({ wixFetch: w.wixFetch, userFetch: w.userFetch, now: () => NOW });
  const ua = { "user-agent": "Mozilla/5.0 Chrome/131" };
  const r = await admin.handle("POST", "/api/error", ua, { where: "site", page: "/account.html", message: "InvalidStateError: Transition was aborted because of invalid state. ViewTransition opt-in disabled" });
  assert.equal(r.status, 200);
  assert.equal((w.tables.HourmarkErrors || []).length, 0);
  await admin.handle("POST", "/api/error", ua, { where: "site", page: "/account.html", message: "TypeError: x is undefined", source: "/account.js:1:1" });
  assert.equal(w.tables.HourmarkErrors.length, 1, "real errors are still logged");
});

test("error reports: folder paths (which can hold a user name) never reach the table", async () => {
  const w = fakeWix(); const admin = createAdmin({ wixFetch: w.wixFetch, userFetch: w.userFetch, now: () => NOW });
  await admin.handle("POST", "/api/error", { "user-agent": "Mozilla/5.0 Chrome/130 Electron/33.0" }, { where: "app", page: "background", message: "ENOENT: no such file or directory, open 'C:\\Users\\Bob Smith\\AppData\\Roaming\\Hourmark\\hourmark.json'", source: "main.js:9:1", version: "0.2.43" });
  await admin.handle("POST", "/api/error", { "user-agent": "Mozilla/5.0 Chrome/130 Electron/33.0" }, { where: "app", page: "background", message: "EACCES: open '/home/alice/.config/Hourmark/x.json'", source: "main.js:9:2", version: "0.2.43" });
  const text = JSON.stringify(w.tables.HourmarkErrors);
  assert.ok(!/Bob|Smith|alice|AppData/.test(text), text);
  assert.ok(/hourmark\.json/.test(text) && /x\.json/.test(text), "the file name itself is kept");
});

test("rank plates: ranks count measured hours only", async () => {
  const { go, w } = setup();
  const day = (n, h = 10) => { const d = new Date(Date.now() - n * DAY); d.setHours(h, 0, 0, 0); return { $date: d.toISOString() }; };
  w.tables.TrackedSessions.push(
    { _id: "r1", _owner: OWNER_ID, category: "gaming", minutes: 600, source: "desktop", startedAt: day(3) },
    { _id: "r2", _owner: OWNER_ID, category: "gaming", minutes: 300, source: "timer", startedAt: day(4) },
    { _id: "r3", _owner: OWNER_ID, category: "gaming", minutes: 6000, source: "manual", startedAt: day(5) },
    { _id: "r4", _owner: OWNER_ID, category: "study", minutes: 360, source: "timer", startedAt: day(6) },
    { _id: "r5", _owner: "m-sam", category: "gaming", minutes: 9000, source: "desktop", startedAt: day(2) });
  const r = (await go("GET", "/api/me/ranks", OWNER_ID)).body;
  assert.equal(r.games.hours, 15); assert.equal(r.games.name, "Verdant III"); assert.equal(r.games.plate, "bloom");
  assert.equal(r.study.name, "Apprentice III"); assert.equal(r.study.next.at, 15);
  assert.equal(r.ladders.study.tiers[4].plate, "laurel");
  assert.equal((await go("GET", "/api/me/ranks", "m-alex")).status, 200, "members have rank plates too");
  assert.equal((await go("GET", "/api/me/ranks", null)).status, 401);
});

test("rank plates: the owner picks which plate shows (their own, Diamond Nova or any rank plate); nobody else can", async () => {
  const { go, w } = setup();
  const day = (n, h = 10) => { const d = new Date(Date.now() - n * DAY); d.setHours(h, 0, 0, 0); return { $date: d.toISOString() }; };
  assert.equal((await go("GET", "/api/role", OWNER_ID)).body.plate, "hq", "the owner's own plate by default");
  assert.deepEqual((await go("POST", "/api/me/plate", OWNER_ID, { plate: "nova" })).body, { plate: "nova", title: "HQ.", division: "No.1" });
  assert.deepEqual((await go("GET", "/api/role", OWNER_ID)).body.plateText, { title: "HQ.", division: "No.1" });
  assert.deepEqual((await go("POST", "/api/me/plate", OWNER_ID, { plate: "ember" })).body, { plate: "ember", title: "Ember", division: "" }, "not earned yet: just the plate's title");
  // 15 measured hours of games: Verdant III is earned, and its words follow the rank
  w.tables.TrackedSessions.push({ _id: "g1", _owner: OWNER_ID, category: "gaming", minutes: 600, source: "desktop", startedAt: day(3) }, { _id: "g2", _owner: OWNER_ID, category: "gaming", minutes: 300, source: "timer", startedAt: day(4) });
  await go("POST", "/api/me/plate", OWNER_ID, { plate: "bloom" });
  assert.deepEqual((await go("GET", "/api/role", OWNER_ID)).body.plateText, { title: "Verdant", division: "III" });
  const r = (await go("GET", "/api/me/ranks", OWNER_ID)).body;
  assert.equal(r.plate.id, "bloom"); assert.equal(r.choices.length, 13, "the owner sees all ten, their own two, and no plate");
  assert.deepEqual(r.choices.find((c) => c.id === "bloom"), { id: "bloom", ladder: "games", title: "Verdant", division: "III", earned: true });
  assert.equal(r.choices.find((c) => c.id === "frost").earned, false);
  await go("POST", "/api/me/badge", OWNER_ID, { badges: ["diamond"] });
  assert.equal((await go("GET", "/api/role", OWNER_ID)).body.plate, "bloom", "saving badges keeps the plate");
  assert.deepEqual((await go("GET", "/api/role", OWNER_ID)).body.badges, ["crown", "diamond"], "and saving a plate keeps the badges");
  assert.equal((await go("POST", "/api/me/plate", OWNER_ID, { plate: "pink" })).status, 400);
  assert.equal((await go("POST", "/api/me/plate", "m-alex", { plate: "ember" })).status, 400, "members can't pick a plate they haven't earned");
  assert.equal((await go("POST", "/api/me/plate", null, { plate: "ember" })).status, 401);
  assert.deepEqual((await go("POST", "/api/me/plate", OWNER_ID, { plate: "hq" })).body, { plate: "hq", title: "HQ.", division: "No.1" });
  assert.equal((await go("GET", "/api/role", OWNER_ID)).body.plate, "hq");
});

test("rank plates for members: they start with none, pick only what they've earned, never the owner's own", async () => {
  const { go, w } = setup();
  const day = (n, h = 10) => { const d = new Date(Date.now() - n * DAY); d.setHours(h, 0, 0, 0); return { $date: d.toISOString() }; };
  const role = (await go("GET", "/api/role", "m-alex")).body;
  assert.equal(role.premium, true); assert.equal(role.plate, "none", "no plate until they pick one");
  let r = (await go("GET", "/api/me/ranks", "m-alex")).body;
  assert.deepEqual(r.choices.map((c) => c.id), ["none"], "nothing earned yet");
  for (const p of ["hq", "nova", "bloom"]) assert.equal((await go("POST", "/api/me/plate", "m-alex", { plate: p })).status, 400, p + " isn't theirs");
  // 30 measured hours of games (+ typed-in time, which doesn't count): Verdant I
  w.tables.TrackedSessions.push(
    { _id: "a1", _owner: "m-alex", category: "gaming", minutes: 600, source: "desktop", startedAt: day(2) },
    { _id: "a2", _owner: "m-alex", category: "gaming", minutes: 600, source: "desktop", startedAt: day(3) },
    { _id: "a3", _owner: "m-alex", category: "gaming", minutes: 600, source: "timer", startedAt: day(4) },
    { _id: "a4", _owner: "m-alex", category: "gaming", minutes: 6000, source: "manual", startedAt: day(5) });
  r = (await go("GET", "/api/me/ranks", "m-alex")).body;
  assert.deepEqual(r.choices.map((c) => c.id), ["none", "bloom"]);
  assert.deepEqual((await go("POST", "/api/me/plate", "m-alex", { plate: "bloom" })).body, { plate: "bloom", title: "Verdant", division: "II" });
  assert.deepEqual((await go("GET", "/api/role", "m-alex")).body.plateText, { title: "Verdant", division: "II" });
  assert.equal((await go("POST", "/api/me/plate", "m-alex", { plate: "frost" })).status, 400);
  assert.equal((await go("GET", "/api/role", OWNER_ID)).body.plate, "hq", "one member's pick doesn't touch anyone else's");
  assert.deepEqual((await go("POST", "/api/me/plate", "m-alex", { plate: "none" })).body.plate, "none");
  assert.equal((await go("GET", "/api/role", "m-alex")).body.plate, "none");
  assert.equal((await go("GET", "/api/role", null)).body.plate, undefined, "visitors get nothing");
});

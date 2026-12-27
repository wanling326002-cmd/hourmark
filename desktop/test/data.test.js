// Checks the offline-first session store against a fake account.
const assert = require("assert");
const { Data, dailyTotals, windowStart, yearStart, lastWeekSummary, weeklyDue } = require("../data");
const { Offline, ApiError } = require("../wix");

function memStore() { const d = {}; return { get: (k) => d[k], set: (k, v) => { d[k] = JSON.parse(JSON.stringify(v)); } }; }
function fakeApi() {
  const remote = new Map(); let n = 0;
  const api = {
    offline: false, signed: true, calls: [],
    signedIn: () => api.signed,
    guard() { if (api.offline) throw new Offline("no"); },
    async sessionsFor() { api.guard(); return [...remote.values()].map((r) => ({ ...r })); },
    async insert(r) { api.guard(); api.calls.push("insert"); const id = "r" + ++n; remote.set(id, { id, c: r.c, title: r.title, s: r.s, e: r.e, m: r.m, running: r.running, source: r.source, planned: r.planned || 0 }); return id; },
    async patch(id, r) { api.guard(); api.calls.push("patch"); if (!remote.has(id)) throw new ApiError("gone", 404); remote.set(id, { id, c: r.c, title: r.title, s: r.s, e: r.e, m: r.m, running: r.running, source: r.source }); },
    async remove(id) { api.guard(); api.calls.push("remove"); remote.delete(id); },
    remote
  };
  return api;
}
const settle = (d) => d.sync();

(async () => {
  // 1. Offline: a game session waits on this computer, then uploads once online.
  {
    const api = fakeApi(); api.offline = true;
    const d = new Data(memStore(), api);
    d.add({ c: "gaming", title: "Hades II", s: Date.now() - 3600e3, e: Date.now(), m: 60, source: "desktop" });
    await settle(d);
    assert.strictEqual(d.online, false);
    assert.strictEqual(d.outbox.length, 1);
    assert.strictEqual(api.remote.size, 0);
    api.offline = false;
    await settle(d);
    assert.strictEqual(d.online, true);
    assert.strictEqual(d.outbox.length, 0);
    assert.strictEqual(api.remote.size, 1);
    assert.ok(d.sessions[0].id, "local copy learns its account id");
  }
  // 2. Timer: start, stop, and starting another stops the first.
  {
    const api = fakeApi();
    const d = new Data(memStore(), api);
    const a = d.start("focus", "Thesis", 0);
    d.update(a.lid, { s: a.s - 30 * 60000 }); // pretend it began 30 minutes ago
    await settle(d);
    d.start("study", "Spanish", 25);
    await settle(d);
    const remote = [...api.remote.values()];
    assert.strictEqual(remote.filter((r) => r.running).length, 1);
    const f = remote.find((r) => r.c === "focus");
    assert.strictEqual(f.running, false);
    assert.strictEqual(f.m, 30);
    // A timer stopped within a minute is dropped, not saved.
    const s = d.running(); d.stop(s.lid);
    await settle(d);
    assert.strictEqual([...api.remote.values()].filter((r) => r.c === "study").length, 0);
  }
  // 3. Delete while the upload is still waiting: nothing is left in the account.
  {
    const api = fakeApi(); api.offline = true;
    const d = new Data(memStore(), api);
    const r = d.logTime("series", "Severance", 45, Date.now());
    d.remove(r.lid);
    await settle(d);
    api.offline = false;
    await settle(d);
    assert.strictEqual(api.remote.size, 0);
    assert.strictEqual(d.outbox.length, 0);
  }
  // 4. Pull: a session added on the website shows up; one deleted on the website disappears.
  {
    const api = fakeApi();
    const d = new Data(memStore(), api);
    d.logTime("youtube", "Veritasium", 20, Date.now());
    await settle(d);
    api.remote.set("web1", { id: "web1", c: "study", title: "From the website", s: Date.now() - 7200e3, e: Date.now() - 3600e3, m: 60, running: false, source: "timer" });
    const yt = [...api.remote.values()].find((x) => x.c === "youtube");
    api.remote.delete(yt.id);
    await settle(d);
    assert.deepStrictEqual(d.sessions.map((x) => x.title), ["From the website"]);
  }
  // 5. Local edits made offline win over the older copy in the account.
  {
    const api = fakeApi();
    const d = new Data(memStore(), api);
    const r = d.logTime("gaming", "Elden Ring", 90, Date.now());
    await settle(d);
    api.offline = true;
    d.update(r.lid, { title: "ELDEN RING" });
    await settle(d);
    api.offline = false;
    await settle(d);
    assert.strictEqual([...api.remote.values()][0].title, "ELDEN RING");
    assert.strictEqual(d.sessions[0].title, "ELDEN RING");
  }
  // 6. Sign out keeps only game sessions that never reached an account.
  {
    const api = fakeApi(); api.offline = true;
    const d = new Data(memStore(), api);
    d.logTime("focus", "x", 30, Date.now());
    d.add({ c: "gaming", title: "Stardew Valley", s: Date.now() - 3600e3, e: Date.now(), m: 60, source: "desktop" });
    await settle(d);
    d.signOut();
    assert.deepStrictEqual(d.sessions.map((x) => x.title), ["Stardew Valley"]);
    assert.strictEqual(d.outbox.length, 1);
  }
  // 7. The account refusing one item doesn't block the rest.
  {
    const api = fakeApi();
    const d = new Data(memStore(), api);
    const orig = api.insert; let first = true;
    api.insert = async (r) => { if (first) { first = false; throw new ApiError("bad", 400); } return orig(r); };
    d.logTime("focus", "a", 10, Date.now());
    d.logTime("focus", "b", 10, Date.now());
    await settle(d);
    assert.strictEqual(api.remote.size, 1);
    assert.strictEqual(d.outbox.length, 0);
  }
  // 8. A refused sign-in (403) keeps the change waiting instead of throwing it away.
  {
    const api = fakeApi();
    const d = new Data(memStore(), api);
    api.insert = async () => { throw new ApiError("forbidden", 403); };
    d.add({ c: "gaming", title: "Hades II", s: Date.now() - 3600e3, e: Date.now(), m: 60, source: "desktop" });
    await settle(d);
    assert.strictEqual(d.outbox.length, 1);
  }
  // 9. A timed block started on the website keeps its planned length here.
  {
    const api = fakeApi();
    const d = new Data(memStore(), api);
    api.remote.set("web", { id: "web", c: "focus", title: "Block", s: Date.now() - 600000, e: null, m: 0, running: true, source: "timer", planned: 25 });
    await settle(d);
    assert.strictEqual(d.running().planned, 25);
  }
  // 10. Daily totals for the year view: a session past midnight is split between the two days.
  {
    const d0 = new Date(2026, 2, 10, 23, 30).getTime();
    const t = dailyTotals([{ c: "study", s: d0, e: d0 + 90 * 60000, m: 90 }, { c: "focus", s: d0 - 3600e3, e: d0, m: 60 }]);
    assert.deepStrictEqual(t["2026-03-10"], { study: 30, focus: 60 });
    assert.deepStrictEqual(t["2026-03-11"], { study: 60 });
  }
  // 11. The older year is read once, kept, read again after a day, and cleared on sign-out.
  {
    const api = fakeApi(); let reads = 0;
    const now = Date.now(), old = windowStart(now) - 10 * 86400e3;
    api.sessionsBetween = async (from, to) => { reads++; if (reads === 1) assert.ok(from === yearStart(now) && to === windowStart(now)); return [{ c: "study", s: old, e: old + 45 * 60000, m: 45 }]; };
    const store = memStore(), d = new Data(store, api);
    await d.refreshArchive(now);
    await d.refreshArchive(now + 3600e3);
    assert.strictEqual(reads, 1, "not read again within a day");
    const k = Object.keys(d.olderDays())[0];
    assert.strictEqual(d.olderDays()[k].study, 45);
    assert.ok(new Data(store, api).olderDays()[k], "kept on this computer");
    await d.refreshArchive(now + 25 * 3600e3);
    assert.strictEqual(reads, 2, "read again after a day");
    api.offline = true; api.sessionsBetween = async () => { throw new Offline("no"); };
    await assert.rejects(d.refreshArchive(now + 50 * 3600e3));
    assert.ok(d.olderDays()[k], "a failed read keeps what was there");
    d.signOut();
    assert.deepStrictEqual(d.olderDays(), {});
  }
  // 12. The weekly summary: Monday from 9:00 to Wednesday, once a week, summing Monday to Sunday before.
  {
    const mon9 = new Date(2027, 0, 4, 9, 5).getTime(); // a Monday
    assert.strictEqual(weeklyDue(new Date(2027, 0, 4, 8, 0).getTime(), null), null, "not before 9 on Monday");
    const key = weeklyDue(mon9, null);
    assert.ok(key);
    assert.strictEqual(weeklyDue(mon9 + 3600e3, key), null, "once a week");
    assert.strictEqual(weeklyDue(new Date(2027, 0, 6, 20).getTime(), null), key, "still on Wednesday if Hourmark wasn't open");
    assert.strictEqual(weeklyDue(new Date(2027, 0, 7, 10).getTime(), null), null, "not from Thursday");
    const sun = new Date(2027, 0, 3, 23, 0).getTime(), lastMon = new Date(2026, 11, 28, 10).getTime();
    const w = lastWeekSummary([
      { c: "study", s: lastMon, e: lastMon + 3600e3, m: 60 },
      { c: "gaming", s: sun, e: sun + 2 * 3600e3, m: 120 }, // 1h on Sunday, 1h on this week's Monday
      { c: "focus", s: lastMon - 86400e3, e: lastMon - 86400e3 + 3600e3, m: 60 }, // the week before: left out
      { c: "focus", s: mon9 - 600000, running: true }
    ], mon9);
    assert.deepStrictEqual(w.per, { study: 60, gaming: 60 });
    assert.strictEqual(w.total, 120);
  }
  console.log("data tests passed");
})().catch((e) => { console.error(e); process.exit(1); });

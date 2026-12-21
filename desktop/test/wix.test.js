// Checks how sessions are written to and read from the account.
const assert = require("assert");
const { fromRemote, toRemote } = require("../wix");
const r = { c: "focus", title: "Thesis", s: Date.UTC(2026, 10, 28, 9), e: null, m: 0, running: true, source: "timer", planned: 50 };
const out = toRemote(r);
assert.strictEqual(out.planned, 50);
assert.ok(!("endedAt" in out));
assert.ok(!("planned" in toRemote({ ...r, planned: 0 })));
const back = fromRemote({ _id: "x", category: "focus", title: "Thesis", startedAt: { $date: "2026-11-28T09:00:00Z" }, running: true, planned: 25 });
assert.strictEqual(back.planned, 25);
assert.strictEqual(back.s, Date.UTC(2026, 10, 28, 9));
assert.strictEqual(fromRemote({ _id: "y", category: "study", startedAt: "2026-11-28T09:00:00Z" }).planned, 0);

// Role and verified badge come from Hourmark's own server, with the member's own token.
(async () => {
  const { Wix } = require("../wix");
  const seen = [];
  const tok = { load: () => ({ accessToken: "tok-1", refreshToken: "r", expiresAt: Date.now() + 3600e3 }), save() {} };
  const fake = async (url, init) => {
    seen.push({ url: String(url), method: init.method, auth: init.headers.Authorization, body: init.body });
    if (String(url).endsWith("/api/role")) return { ok: true, status: 200, json: async () => ({ role: "owner", name: "hourmark.hq", badge: "crown", badges: ["crown", "diamond"] }) };
    const asked = JSON.parse(init.body).badges;
    if (asked.includes("pink")) return { ok: false, status: 400, json: async () => ({ error: "Pick one of the badges." }) };
    return { ok: true, status: 200, json: async () => ({ badge: "crown", badges: ["crown", ...asked] }) };
  };
  const w = new Wix(tok, fake);
  const site = "https://example.test";
  assert.deepStrictEqual(await w.role(site), { role: "owner", name: "hourmark.hq", badge: "crown", badges: ["crown", "diamond"] });
  assert.strictEqual(seen[0].url, site + "/api/role");
  assert.strictEqual(seen[0].method, "GET");
  assert.strictEqual(seen[0].auth, "tok-1");
  assert.deepStrictEqual(await w.setMyBadge(site, ["diamond", "gold"]), { badge: "crown", badges: ["crown", "diamond", "gold"] });
  assert.strictEqual(seen[1].method, "POST");
  assert.deepStrictEqual(JSON.parse(seen[1].body), { badges: ["diamond", "gold"] }, "the app sends the list it wants (the crown is implied)");
  await assert.rejects(w.setMyBadge(site, ["pink"]), /Pick one of the badges/);
  console.log("wix tests passed");
})().catch((e) => { console.error(e); process.exit(1); });

// node --test design/rank-plates/ranks.test.cjs
const test = require("node:test"), assert = require("node:assert");
require("./ranks.js"); const R = globalThis.HMRanks;
const H = 3600000, NOW = new Date(2026, 11, 20, 12).getTime();
const at = (daysAgo, hour = 10) => new Date(NOW - daysAgo * 24 * H).setHours(hour, 0, 0, 0);
const game = (daysAgo, hours, source = "desktop") => ({ category: "gaming", startedAt: new Date(at(daysAgo)).toISOString(), minutes: hours * 60, source });

test("only measured time counts: detected games and timers, not typed-in or quick logs", () => {
  const s = [game(1, 2), game(2, 3, "timer"), game(3, 5, "manual"), game(4, 4, "quick"), game(5, 1, "")];
  assert.equal(R.hoursFrom(s, "games", NOW), 5);
});

test("a session counts for at most 12 hours and a day for at most 16", () => {
  assert.equal(R.hoursFrom([game(1, 30)], "games", NOW), 12);
  assert.equal(R.hoursFrom([game(1, 10), { ...game(1, 10), startedAt: new Date(at(1, 20)).toISOString() }], "games", NOW), 16);
});

test("ladders keep to their own categories, and app-shaped sessions work too", () => {
  const s = [game(1, 2), { c: "study", m: 90, s: at(1), source: "timer" }, { c: "youtube", m: 600, s: at(2), source: "desktop" }];
  assert.equal(R.hoursFrom(s, "games", NOW), 2);
  assert.equal(R.hoursFrom(s, "study", NOW), 1.5);
});

test("a running timer counts up to now; future sessions don't count", () => {
  const s = [{ category: "study", startedAt: new Date(NOW - 2 * H).toISOString(), running: true, source: "timer" }, { category: "study", startedAt: new Date(NOW + H).toISOString(), minutes: 60, source: "timer" }];
  assert.equal(R.hoursFrom(s, "study", NOW), 2);
});

test("rank steps: unranked, divisions, tiers and the top", () => {
  assert.deepEqual([R.rankFor(4, "games").ranked, R.rankFor(4, "games").next.at], [false, 10]);
  assert.equal(R.rankFor(10, "games").name, "Verdant III");
  assert.equal(R.rankFor(49.9, "games").name, "Verdant II");
  assert.equal(R.rankFor(100, "games").name, "Frostbound III");
  assert.equal(R.rankFor(100, "games").plate, "frost");
  assert.equal(R.rankFor(5000, "games").name, "Abyssal I");
  assert.equal(R.rankFor(9999, "games").top, true);
  assert.equal(R.rankFor(30, "study").name, "Apprentice I");
  assert.equal(R.rankFor(1000, "study").plate, "astrolabe");
  const r = R.rankFor(137.5, "games"); // Frostbound II (175)? no: 100 III -> 175 II
  assert.equal(r.name, "Frostbound III"); assert.equal(r.progress, .5);
});

test("every tier has a plate and the steps always rise", () => {
  for (const L of Object.values(R.LADDERS)) {
    let last = 0;
    for (const [, plate, ...at] of L.tiers) { assert.ok(plate); for (const h of at) { assert.ok(h > last); last = h; } }
  }
});

test("overlapping sessions count once", () => {
  const a = game(1, 3), b = { ...game(1, 2), startedAt: new Date(at(1, 11)).toISOString() }, c = { ...game(1, 3) };
  assert.equal(R.hoursFrom([a, b, c], "games", NOW), 3);
});

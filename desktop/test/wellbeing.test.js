// Break reminders and the late-night note: when they're due, and that each is said once.
const assert = require("assert");
const w = require("../wellbeing");
const MIN = 60000;

// Break reminders: one at 2h, another at 4h; time away (a new stretch) starts again; away games are skipped.
{
  const t0 = new Date(2027, 0, 9, 18, 0).getTime();
  const g = { name: "Hades II", startedAt: t0 };
  assert.strictEqual(w.breakDue([g], t0 + 119 * MIN, 120), null);
  const d = w.breakDue([g], t0 + 121 * MIN, 120);
  assert.ok(d && d.game === g && d.count === 1);
  g.breaksShown = 1;
  assert.strictEqual(w.breakDue([g], t0 + 200 * MIN, 120), null, "said once");
  assert.strictEqual(w.breakDue([g], t0 + 241 * MIN, 120).count, 2, "again after the next stretch");
  assert.strictEqual(w.breakDue([{ ...g, away: t0, breaksShown: 0 }], t0 + 300 * MIN, 120), null, "not while away");
  assert.strictEqual(w.breaksEarned(t0, t0 + 95 * MIN, 90), 1);
  assert.strictEqual(w.breaksEarned(t0, t0 + 95 * MIN, 7), 0, "unknown choice falls back to 2 hours");
}
// Late-night note: after the chosen hour until 05:00, once per night, and 01:00 belongs to the evening before.
{
  const at = (d, h, m = 0) => new Date(2027, 0, d, h, m).getTime();
  assert.strictEqual(w.isLate(at(9, 22, 59), 23), false);
  assert.strictEqual(w.isLate(at(9, 23, 1), 23), true);
  assert.strictEqual(w.isLate(at(10, 4, 59), 23), true);
  assert.strictEqual(w.isLate(at(10, 5, 0), 23), false);
  assert.strictEqual(w.isLate(at(9, 23, 30), 0), false, "a midnight choice isn't late at 23:30");
  assert.strictEqual(w.isLate(at(10, 0, 30), 0), true);
  assert.strictEqual(w.isLate(at(10, 0, 30), 1), false);
  const k = w.nightDue(at(9, 23, 10), 23, null);
  assert.ok(k);
  assert.strictEqual(w.nightDue(at(10, 1, 30), 23, k), null, "once a night");
  assert.ok(w.nightDue(at(10, 23, 5), 23, k), "the next night again");
  assert.strictEqual(w.hourText(0), "00:00");
}
console.log("wellbeing tests passed");

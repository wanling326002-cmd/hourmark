// Checks how the running-programs helper's reports are read (runs on any OS).
const assert = require("assert");
const { parseLine } = require("../procwatch");
assert.strictEqual(parseLine(""), null);
assert.strictEqual(parseLine("same\r"), "same");
assert.strictEqual(parseLine("{not json"), null);
assert.deepStrictEqual(parseLine('[{"p":4,"n":"System","e":null},{"p":900,"n":"eldenring.exe","e":"D:\\\\Steam\\\\steamapps\\\\common\\\\ELDEN RING\\\\Game\\\\eldenring.exe"}]'),
  [{ pid: 4, name: "System", exe: "", cmd: "" }, { pid: 900, name: "eldenring.exe", exe: "D:\\Steam\\steamapps\\common\\ELDEN RING\\Game\\eldenring.exe", cmd: "" }]);
assert.deepStrictEqual(parseLine('{"p":1,"n":"one.exe","e":"C:\\\\one.exe"}'), [{ pid: 1, name: "one.exe", exe: "C:\\one.exe", cmd: "" }], "a single program still makes a list");
assert.deepStrictEqual(parseLine('[{"p":2}]'), [], "entries without a name are skipped");
// The command line rides along (used to spot Minecraft Java, which runs as a generic javaw.exe).
assert.deepStrictEqual(parseLine('[{"p":7,"n":"javaw.exe","e":"C:\\\\j\\\\javaw.exe","c":"javaw net.minecraft.client.main.Main"}]'),
  [{ pid: 7, name: "javaw.exe", exe: "C:\\j\\javaw.exe", cmd: "javaw net.minecraft.client.main.Main" }]);
// What-changed reports: the first one has everything, later ones only new and closed programs.
const { ProcessWatch } = require("../procwatch");
assert.deepStrictEqual(parseLine('{"full":true,"add":[{"p":1,"n":"a.exe","e":"C:\\\\a.exe"}],"del":[]}'), { full: true, add: [{ pid: 1, name: "a.exe", exe: "C:\\a.exe", cmd: "" }], del: [] });
assert.deepStrictEqual(parseLine('{"full":false,"add":{"p":2,"n":"b.exe"},"del":5}'), { full: false, add: [{ pid: 2, name: "b.exe", exe: "", cmd: "" }], del: [5] }, "single items still make lists");
{
  let changes = 0;
  const w = new ProcessWatch({ onChange: () => changes++ });
  assert.strictEqual(w.ingest('{"full":true,"add":[{"p":1,"n":"a.exe"},{"p":2,"n":"b.exe"}],"del":[]}'), true);
  assert.deepStrictEqual(w.list.map((p) => p.pid).sort(), [1, 2]);
  assert.strictEqual(w.ingest("same"), false, "nothing changed");
  w.ingest('{"full":false,"add":[{"p":3,"n":"game.exe"}],"del":[1]}');
  assert.deepStrictEqual(w.list.map((p) => p.pid).sort(), [2, 3], "a new program is added, a closed one dropped");
  w.ingest('{"full":true,"add":[{"p":9,"n":"x.exe"}],"del":[]}');
  assert.deepStrictEqual(w.list.map((p) => p.pid), [9], "a fresh full report starts over (after a helper restart)");
  assert.strictEqual(changes, 3);
  assert.ok(w.latest(), "a list that was just reported counts as current");
}
// Controller helper: reports are turned into "last used", nothing else is kept.
{
  const { PadWatch, SCRIPT } = require("../padwatch");
  const w = new PadWatch({ isWin: false });
  assert.strictEqual(w.idleSeconds(1000), Infinity);
  w.ingest("ready", 0); assert.strictEqual(w.ok, true);
  w.ingest("pad", 10000); assert.strictEqual(w.idleSeconds(70000), 60);
  w.ingest("garbage", 80000); assert.strictEqual(w.idleSeconds(80000), 70);
  w.start(); assert.strictEqual(w.child, null, "nothing starts off Windows");
  const ps = new PadWatch({ isWin: true, spawn: () => { throw new Error("no powershell"); } });
  ps.start(); assert.strictEqual(ps.ok, false, "a helper that can't start is given up on quietly");
  assert.ok(/xinput1_4\.dll/.test(SCRIPT) && /\$parent = \d+/.test(SCRIPT));
}
console.log("procwatch tests passed");

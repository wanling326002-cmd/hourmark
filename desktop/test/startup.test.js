// Start with Windows / Start when I sign in.
// The Windows side runs against a stand-in for Electron's login item calls that follows Electron's rules:
// entries live in HKCU\...\Run by name; `openAtLogin` is true only when the entry named `name` (default: the app id)
// holds exactly the asked program + arguments; `launchItems` lists every entry that starts this program, and
// `executableWillLaunchAtLogin` is true when one of them is switched on in Windows' Start-up apps list.
const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { createStartup, NAME } = require("../startup");

const EXE = "C:\\Users\\sam\\AppData\\Local\\Programs\\Hourmark\\Hourmark.exe";
const cmd = (p, args) => [`"${p}"`, ...(args || [])].join(" ");
function fakeWindows(aumid = NAME) {
  const run = new Map(), approved = new Map(), calls = [];
  const app = {
    run, approved, calls,
    getLoginItemSettings(o = {}) {
      const name = o.name || aumid, p = o.path || EXE, args = o.args || [];
      const launchItems = [...run.entries()].filter(([, v]) => v.startsWith(`"${p}"`)).map(([n, v]) => ({
        name: n, path: p, args: v.slice(p.length + 3).split(" ").filter(Boolean), scope: "user", enabled: approved.get(n) !== false
      }));
      return { openAtLogin: run.get(name) === cmd(p, args), launchItems, executableWillLaunchAtLogin: launchItems.some((i) => i.enabled) };
    },
    setLoginItemSettings(o) {
      calls.push(o);
      const name = o.name || aumid;
      if (o.openAtLogin) { run.set(name, cmd(o.path || EXE, o.args || [])); approved.set(name, o.enabled !== false); }
      else { run.delete(name); approved.delete(name); }
    }
  };
  return app;
}

// 1. The bug: an entry saved with --hidden read back as "off" when asked without the arguments.
{
  const app = fakeWindows();
  app.setLoginItemSettings({ openAtLogin: true, path: EXE, args: ["--hidden"] }); // what 0.2.44 and earlier saved
  assert.strictEqual(app.getLoginItemSettings().openAtLogin, false, "old question reads off (the bug)");
  const st = createStartup({ app, isLinux: false, execPath: EXE });
  assert.strictEqual(st.isOn(), true, "now reads on");
  assert.strictEqual(st.repair(), false, "nothing to repair: it is already the current entry");
}

// 2. Switching on and off, and the switch stays where it was put.
{
  const app = fakeWindows(), st = createStartup({ app, isLinux: false, execPath: EXE });
  assert.strictEqual(st.isOn(), false);
  assert.strictEqual(st.set(true), true);
  assert.strictEqual(app.run.get(NAME), cmd(EXE, ["--hidden"]), "starts quietly");
  assert.strictEqual(st.isOn(), true);
  assert.strictEqual(st.set(false), false);
  assert.strictEqual(app.run.size, 0, "entry removed");
}

// 3. Switched off in Windows' Start-up apps: shows off, isn't switched back on by itself, and the switch turns it back on.
{
  const app = fakeWindows(), st = createStartup({ app, isLinux: false, execPath: EXE });
  st.set(true); app.approved.set(NAME, false);
  assert.strictEqual(st.isOn(), false, "off in Windows means off here");
  assert.strictEqual(st.repair(), false, "repair leaves it off");
  assert.strictEqual(app.approved.get(NAME), false);
  assert.strictEqual(st.set(true), true, "switching on enables it again");
  assert.strictEqual(app.approved.get(NAME), true);
}

// 4. An older entry under another name (and without --hidden): counts as on, is moved to the current one, and switching off removes all.
{
  const app = fakeWindows(), st = createStartup({ app, isLinux: false, execPath: EXE });
  app.setLoginItemSettings({ openAtLogin: true, name: "electron.app.Hourmark", path: EXE, args: [] });
  assert.strictEqual(st.isOn(), true);
  assert.strictEqual(st.repair(), true, "moved");
  assert.deepStrictEqual([...app.run.keys()], [NAME]);
  assert.strictEqual(app.run.get(NAME), cmd(EXE, ["--hidden"]));
  app.setLoginItemSettings({ openAtLogin: true, name: "Hourmark", path: EXE, args: [] });
  assert.strictEqual(st.set(false), false, "off really is off");
  assert.strictEqual(app.run.size, 0);
}

// 5. Other programs' entries are never touched; a version of Electron without launchItems still works.
{
  const app = fakeWindows(), st = createStartup({ app, isLinux: false, execPath: EXE });
  app.run.set("OneDrive", '"C:\\OneDrive\\OneDrive.exe" /background');
  st.set(true); st.set(false); st.repair();
  assert.ok(app.run.has("OneDrive"));
  const plain = fakeWindows(), get = plain.getLoginItemSettings;
  plain.getLoginItemSettings = (o) => { const r = get(o); delete r.launchItems; delete r.executableWillLaunchAtLogin; return r; };
  const st2 = createStartup({ app: plain, isLinux: false, execPath: EXE });
  assert.strictEqual(st2.set(true), true); assert.strictEqual(st2.isOn(), true); assert.strictEqual(st2.repair(), false);
  assert.strictEqual(st2.set(false), false);
  const broken = { getLoginItemSettings() { throw new Error("x"); }, setLoginItemSettings() { throw new Error("x"); } };
  const st3 = createStartup({ app: broken, isLinux: false, execPath: EXE });
  assert.strictEqual(st3.isOn(), false); assert.strictEqual(st3.set(true), false, "a refusal reads back as off"); assert.strictEqual(st3.repair(), false);
}

// 6. Linux: the autostart file.
{
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "hm-start-"));
  const st = createStartup({ app: {}, isLinux: true, execPath: "/opt/Hourmark/hourmark-bin", home, env: { APPIMAGE: "/home/sam/Apps/Hour mark.AppImage" } });
  assert.strictEqual(st.isOn(), false);
  assert.strictEqual(st.set(true), true);
  const f = fs.readFileSync(st.AUTOSTART, "utf8");
  assert.ok(f.includes('Exec="/home/sam/Apps/Hour mark.AppImage" --hidden'));
  assert.strictEqual(st.repair(), false);
  assert.strictEqual(st.set(false), false);
  assert.ok(!fs.existsSync(st.AUTOSTART));
  fs.rmSync(home, { recursive: true, force: true });
}
console.log("startup tests passed");

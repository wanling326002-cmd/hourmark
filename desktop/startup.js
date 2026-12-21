// "Start with Windows" / "Start when I sign in".
// Windows keeps a list of programs to start in the registry (HKCU\...\CurrentVersion\Run); the Start-up apps page in
// Settings and Task Manager can switch an entry off without removing it. On Linux it's a small file in ~/.config/autostart.
//
// Windows note: Hourmark starts with "--hidden" so it opens quietly next to the clock. Electron only reports
// `openAtLogin` as true when it is asked with the same program AND the same arguments that were saved, so every
// question and every change here goes through one LOGIN description. Asking without "--hidden" (as before 0.2.45)
// made the switch read "off" while Windows was in fact starting Hourmark.
const path = require("path");
const fs = require("fs");
const os = require("os");

const ARGS = ["--hidden"];
// The name of Hourmark's own entry. It's the app's id, which is also what Electron uses when no name is given,
// so entries saved by earlier versions keep the same name.
const NAME = "dev.hourmark.desktop";

function createStartup({ app, isLinux, execPath = process.execPath, home = os.homedir(), env = process.env }) {
  const LOGIN = { name: NAME, path: execPath, args: ARGS };
  const AUTOSTART = path.join(home, ".config", "autostart", "hourmark.desktop");
  const samePath = (a, b) => String(a || "").replace(/\//g, "\\").toLowerCase() === String(b || "").replace(/\//g, "\\").toLowerCase();

  function winSettings() {
    try { return app.getLoginItemSettings(LOGIN) || {}; } catch (e) { return {}; }
  }
  // Other entries in the current user's list that start this program (an older name, or added by hand).
  function otherItems(s) {
    return (Array.isArray(s.launchItems) ? s.launchItems : []).filter((it) => samePath(it.path, execPath) && it.scope !== "machine" && it.name !== NAME);
  }
  function removeOthers() {
    for (const it of otherItems(winSettings())) {
      try { app.setLoginItemSettings({ openAtLogin: false, name: it.name, path: execPath, args: Array.isArray(it.args) ? it.args : [] }); } catch (e) {}
    }
  }

  // What to start on Linux: the AppImage file itself, or the launcher next to the installed program (the .deb).
  function linuxLaunchPath() {
    if (env.APPIMAGE) return env.APPIMAGE;
    const wrapper = path.join(path.dirname(execPath), "hourmark");
    return fs.existsSync(wrapper) && wrapper !== execPath ? wrapper : execPath;
  }

  function isOn() {
    if (isLinux) {
      try { return fs.readFileSync(AUTOSTART, "utf8").includes("X-Hourmark=1"); } catch (e) { return false; }
    }
    const s = winSettings();
    // Newer Windows builds of Electron list every start-up entry for this program and whether Windows will really
    // run it (an entry switched off in Settings or Task Manager doesn't count).
    if (Array.isArray(s.launchItems)) return !!s.executableWillLaunchAtLogin;
    return !!s.openAtLogin;
  }

  function set(on) {
    if (isLinux) {
      if (on) {
        const exec = `"${linuxLaunchPath().replace(/(["`$\\])/g, "\\$1")}" --hidden`;
        try {
          fs.mkdirSync(path.dirname(AUTOSTART), { recursive: true });
          fs.writeFileSync(AUTOSTART, `[Desktop Entry]\nType=Application\nName=Hourmark\nComment=Keeps a quiet count of your hours\nExec=${exec}\nIcon=hourmark\nTerminal=false\nX-GNOME-Autostart-enabled=true\nX-Hourmark=1\n`);
        } catch (e) {}
      } else { try { fs.rmSync(AUTOSTART, { force: true }); } catch (e) {} }
      return isOn();
    }
    try {
      if (on) {
        // enabled: true also switches it back on in Windows' Start-up apps list if it was switched off there.
        app.setLoginItemSettings({ openAtLogin: true, enabled: true, ...LOGIN });
      } else {
        app.setLoginItemSettings({ openAtLogin: false, ...LOGIN });
        // Entries saved under another name start Hourmark too: remove those as well, or the switch would turn itself back on.
        removeOthers();
      }
    } catch (e) {}
    return isOn();
  }

  // Once at start: when Windows starts Hourmark through an older entry (another name, or without "--hidden"),
  // replace it with the current one so it keeps opening quietly. Only while it's on: an entry switched off
  // in Windows' Start-up apps stays off.
  function repair() {
    if (isLinux) return false;
    const s = winSettings();
    if (!Array.isArray(s.launchItems) || !s.executableWillLaunchAtLogin) return false;
    if (s.openAtLogin && !otherItems(s).length) return false; // already the current entry, and only that one
    try {
      app.setLoginItemSettings({ openAtLogin: true, enabled: true, ...LOGIN });
      if (!winSettings().openAtLogin) return false;
      removeOthers();
      return true;
    } catch (e) { return false; }
  }

  return { isOn, set, repair, AUTOSTART, ARGS, NAME };
}

module.exports = { createStartup, ARGS, NAME };

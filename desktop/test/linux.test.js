// Checks the Linux side of detection with made-up data (runs on any OS).
const assert = require("assert");
const fs = require("fs"), os = require("os"), path = require("path");
const d = require("../detector");
const w = require("../procwatch");
const f = require("../foreground");
const a = require("../activity");

// /proc entries → programs. Proton/Wine games are found by the Windows path in their command line.
assert.deepStrictEqual(w.linuxProc(5, "/home/u/.steam/steam/steamapps/common/Proton 9.0/files/bin/wine64-preloader",
  ["Z:\\home\\u\\.steam\\steam\\steamapps\\common\\Hollow Knight\\hollow_knight.exe"]),
  { pid: 5, name: "hollow_knight.exe", exe: "/home/u/.steam/steam/steamapps/common/Hollow Knight/hollow_knight.exe", cmd: "Z:\\home\\u\\.steam\\steam\\steamapps\\common\\Hollow Knight\\hollow_knight.exe" });
assert.strictEqual(w.linuxProc(6, "/usr/bin/wine64", ["C:\\windows\\system32\\services.exe"]).exe, "C:\\windows\\system32\\services.exe", "drive C stays a Windows path");
assert.strictEqual(w.linuxProc(7, "/opt/game/bin/game (deleted)", ["/opt/game/bin/game"]).exe, "/opt/game/bin/game");
assert.strictEqual(w.linuxProc(8, "", []), null, "kernel threads are skipped");
assert.strictEqual(w.fromWinePath("Z:\\opt\\x\\y.exe"), "/opt/x/y.exe");

// Matching Linux paths against the library: native Steam game, Proton game, Heroic (Epic) game, Minecraft Java.
const lib = [
  { name: "Celeste", dir: "/home/u/.local/share/Steam/steamapps/common/Celeste", source: "Steam" },
  { name: "Hollow Knight", dir: "/home/u/.steam/steam/steamapps/common/Hollow Knight", source: "Steam" },
  { name: "Rocket League", dir: "/home/u/Games/Heroic/rocketleague", source: "Epic" }
];
const procs = [
  { name: "Celeste", exe: "/home/u/.local/share/Steam/steamapps/common/Celeste/Celeste", cmd: "" },
  w.linuxProc(9, "/x/wine64-preloader", ["Z:\\home\\u\\.steam\\steam\\steamapps\\common\\Hollow Knight\\hollow_knight.exe"]),
  w.linuxProc(10, "/x/wine64-preloader", ["Z:\\home\\u\\Games\\Heroic\\rocketleague\\Binaries\\Win64\\RocketLeague.exe"]),
  { name: "java", exe: "/usr/lib/jvm/java-21-openjdk/bin/java", cmd: "java -cp … net.minecraft.client.main.Main --gameDir /home/u/.minecraft" },
  { name: "java", exe: "/usr/lib/jvm/java-21-openjdk/bin/java", cmd: "java -jar some-other-tool.jar" },
  { name: "steamwebhelper", exe: "/home/u/.local/share/Steam/ubuntu12_64/steamwebhelper", cmd: "" },
  { name: "minecraft-launcher", exe: "/opt/minecraft-launcher/minecraft-launcher", cmd: "" }
];
const found = d.identify(procs, lib, [{ name: "My Itch Game", exe: "/home/u/itch/game.x86_64" }], []);
assert.deepStrictEqual([...found.keys()].sort(), ["Celeste", "Hollow Knight", "Minecraft", "Rocket League"]);
assert.strictEqual(found.get("Minecraft").iconExe, "", "never a Java icon on Linux either");
// A game the user added by hand, with a Linux path.
assert.deepStrictEqual([...d.identify([{ name: "game.x86_64", exe: "/home/u/itch/game.x86_64" }], [], [{ name: "My Itch Game", exe: "/home/u/itch/game.x86_64" }], []).keys()], ["My Itch Game"]);

// Steam's records in a Linux Steam folder, including an extra library on another drive.
{
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "hm-steam-")), extra = fs.mkdtempSync(path.join(os.tmpdir(), "hm-lib-"));
  fs.mkdirSync(path.join(root, "steamapps"), { recursive: true }); fs.mkdirSync(path.join(extra, "steamapps"), { recursive: true });
  fs.writeFileSync(path.join(root, "steamapps", "libraryfolders.vdf"), `"libraryfolders"{"0"{"path"\t"${root}"}"1"{"path"\t"${extra}"}}`);
  fs.writeFileSync(path.join(root, "steamapps", "appmanifest_504230.acf"), '"appid"\t"504230"\n"name"\t"Celeste"\n"installdir"\t"Celeste"');
  fs.writeFileSync(path.join(extra, "steamapps", "appmanifest_1493710.acf"), '"appid"\t"1493710"\n"name"\t"Proton Experimental"\n"installdir"\t"Proton - Experimental"');
  fs.writeFileSync(path.join(extra, "steamapps", "appmanifest_367520.acf"), '"appid"\t"367520"\n"name"\t"Hollow Knight"\n"installdir"\t"Hollow Knight"');
  const g = d.steamGamesAt(root).map((x) => x.name).sort();
  assert.deepStrictEqual(g, ["Celeste", "Hollow Knight"], "games from both libraries; Proton itself is not a game");
  fs.rmSync(root, { recursive: true, force: true }); fs.rmSync(extra, { recursive: true, force: true });
}

// Heroic / Legendary records (Epic and GOG on Linux).
assert.deepStrictEqual(d.parseLegendaryInstalled({ Sugar: { title: "Rocket League", install_path: "/g/rl", executable: "Binaries/RL.exe", is_dlc: false }, Dlc: { title: "Pack", install_path: "/g/p", is_dlc: true } }).map((x) => x.name), ["Rocket League"]);
assert.deepStrictEqual(d.parseHeroicGog({ installed: [{ appName: "1207658924", install_path: "/g/Witcher 3" }, { appName: "999", install_path: "/g/Mystery" }] },
  { games: [{ app_name: "1207658924", title: "The Witcher 3" }] }).map((x) => x.name), ["The Witcher 3", "Mystery"]);

// The window in front on X11 (xprop's report), and why it can't work on Wayland.
assert.deepStrictEqual(f.parseXprop('_NET_WM_PID(CARDINAL) = 4242\n_NET_WM_NAME(UTF8_STRING) = "Lofi \\"beats\\" \\342\\200\\224 YouTube - Google Chrome"\nWM_CLASS(STRING) = "google-chrome", "Google-chrome"\n'),
  { pid: 4242, title: 'Lofi "beats" — YouTube - Google Chrome', cls: "google-chrome" });
assert.strictEqual(f.parseXprop("WM_NAME(STRING) = \"Plain\"\n").title, "Plain", "falls back to WM_NAME");
assert.strictEqual(f.activeId("_NET_ACTIVE_WINDOW(WINDOW): window id # 0x3a00007\n"), "0x3a00007");
assert.strictEqual(f.activeId("_NET_ACTIVE_WINDOW(CARDINAL) = 2097155\n"), "2097155", "plain-number form");
assert.strictEqual(f.activeId("_NET_ACTIVE_WINDOW(WINDOW): window id # 0x0\n"), "", "no window in front");
assert.strictEqual(f.linuxReason({ XDG_SESSION_TYPE: "wayland", DISPLAY: ":0" }, () => true), "wayland");
assert.strictEqual(f.linuxReason({ WAYLAND_DISPLAY: "wayland-0" }, () => true), "wayland");
assert.strictEqual(f.linuxReason({ XDG_SESSION_TYPE: "x11", DISPLAY: ":0" }, () => true), "");
assert.strictEqual(f.linuxReason({ XDG_SESSION_TYPE: "x11", DISPLAY: ":0" }, () => false), "noxprop");

// Linux program names resolve to the names the activity rules know.
const st = { on: { youtube: true, series: true, study: true, focus: true }, off: [], custom: [] };
assert.strictEqual(a.matchWindow({ proc: "firefox-bin", title: "Lofi - YouTube — Mozilla Firefox" }, st).key, "youtube");
assert.strictEqual(a.matchWindow({ proc: "code-oss", title: "main.js - tally - Code - OSS" }, st).key, "vscode");
assert.strictEqual(a.procOf("Firefox.exe"), "firefox", "Windows names unchanged");
console.log("linux tests passed");

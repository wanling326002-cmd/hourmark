// Finds installed games and tells which of them are running. Windows and Linux; elsewhere it reports nothing.
const { execFile } = require("child_process");
const fs = require("fs");
const path = require("path");

const os = require("os");
const IS_WIN = process.platform === "win32";
const IS_LINUX = process.platform === "linux";
const run = (cmd, args, timeout = 15000) => new Promise((resolve) => {
  execFile(cmd, args, { windowsHide: true, timeout, maxBuffer: 32 * 1024 * 1024 }, (err, out) => resolve(err ? "" : String(out)));
});
const dirKey = (p) => (p ? path.win32.normalize(p).toLowerCase().replace(/[\\/]+$/, "") + "\\" : "");

// Programs that live next to games but are not the game itself.
const HELPERS = /(launcher|helper|crash|report|anticheat|easyanticheat|eac_|beservice|battleye|vgc|vgtray|unins|uninstall|redist|setup|installer|update|patcher|vc_redist|dxsetup|cefsharp|qtwebengine|steamwebhelper|epicwebhelper|overlay|ubisoftconnect|upc\.exe|eadesktop|origin\.exe|riotclient|socialclub|prerequisite)/i;

// Games that do not sit in a launcher library folder we can read.
const KNOWN_EXES = {
  "overwatch.exe": "Overwatch 2",
  "diablo iv.exe": "Diablo IV",
  "wow.exe": "World of Warcraft",
  "hearthstone.exe": "Hearthstone",
  "league of legends.exe": "League of Legends",
  "valorant-win64-shipping.exe": "VALORANT",
  "robloxplayerbeta.exe": "Roblox",
  "fortniteclient-win64-shipping.exe": "Fortnite",
  "minecraft.windows.exe": "Minecraft",
  "minecraftlauncher.exe": null
};

// Minecraft (Java Edition) runs as javaw.exe/java.exe, which we can't match by name alone. The word
// "minecraft" in the program's path or command line (its game folder, launcher or main class) is a
// reliable tell — the official launcher, the Microsoft Store launcher and third-party launchers all show it.
const JAVA_EXE = /^javaw?(\.exe)?$/i; // java/javaw on Linux
function isMinecraftJava(p) {
  return JAVA_EXE.test(p.name || "") && /minecraft/i.test(`${p.exe || ""} ${p.cmd || ""}`);
}
// javaw.exe's own icon is the generic Java cup, not Minecraft. Take the icon from the Minecraft Launcher
// instead: for the official launcher it sits next to the bundled Java runtime; otherwise borrow it from the
// launcher process if that's open. Returns "" when none is found (then a letter tile is shown, not a wrong icon).
// On Linux there's no icon inside programs; Minecraft's launcher installs a picture we can use instead.
const LINUX_MC_ICONS = ["/usr/share/icons/hicolor/256x256/apps/minecraft-launcher.png", "/usr/share/icons/hicolor/128x128/apps/minecraft-launcher.png",
  "/usr/share/pixmaps/minecraft-launcher.png", "/var/lib/flatpak/exports/share/icons/hicolor/256x256/apps/com.mojang.Minecraft.png",
  path.join(os.homedir(), ".local/share/flatpak/exports/share/icons/hicolor/256x256/apps/com.mojang.Minecraft.png")];
function minecraftLinuxImage() { return LINUX_MC_ICONS.find((f) => { try { return fs.existsSync(f); } catch (e) { return false; } }) || null; }
function minecraftIconExe(javawExe, procs) {
  const m = /^(.*\\minecraft launcher)\\/i.exec(javawExe || "");
  if (m) return path.win32.join(m[1], "MinecraftLauncher.exe");
  const launcher = (procs || []).find((p) => /^minecraft(launcher)?\.exe$/i.test(p.name || "") && p.exe);
  return launcher ? launcher.exe : "";
}

// Library folders where the folder name is the game name. The negative look-aheads skip each launcher's
// own support folder so it isn't mistaken for a game.
const FOLDER_RULES = [
  { re: /\\xboxgames\\([^\\]+)\\/i, source: "Xbox" },
  { re: /\\riot games\\(?!riot client)([^\\]+)\\/i, source: "Riot" },
  { re: /\\ea games\\([^\\]+)\\/i, source: "EA" },
  { re: /\\ubisoft game launcher\\games\\([^\\]+)\\/i, source: "Ubisoft" },
  { re: /\\epic games\\(?!launcher\\)([^\\]+)\\/i, source: "Epic" }
];

async function regValue(key, name) {
  const out = await run("reg", ["query", key, "/v", name]);
  const m = out.match(new RegExp(`${name}\\s+REG_\\w+\\s+(.+)`, "i"));
  return m ? m[1].trim() : null;
}

function parseLibraryFolders(text) {
  return [...text.matchAll(/"path"\s+"([^"]+)"/g)].map((m) => m[1].replace(/\\\\/g, "\\"));
}
function parseAppManifest(text) {
  const name = (text.match(/"name"\s+"([^"]+)"/) || [])[1];
  const dir = (text.match(/"installdir"\s+"([^"]+)"/) || [])[1];
  const appid = (text.match(/"appid"\s+"(\d+)"/) || [])[1];
  if (!name || !dir) return null;
  return appid ? { name, dir, appid } : { name, dir };
}
// The game's picture from Steam's own cache on this PC (no download). Newer Steam keeps one folder per game;
// its square icon is the file named by a 40-character hash. Older Steam used <appid>_icon.jpg.
function steamImage(root, appid) {
  if (!root || !appid) return null;
  const cache = path.join(root, "appcache", "librarycache");
  const old = path.join(cache, `${appid}_icon.jpg`);
  if (fs.existsSync(old)) return old;
  try {
    const dir = path.join(cache, String(appid));
    const files = fs.readdirSync(dir);
    const icon = files.find((f) => /^[0-9a-f]{40}\.(jpg|png)$/i.test(f));
    if (icon) return path.join(dir, icon);
    if (files.includes("library_600x900.jpg")) return path.join(dir, "library_600x900.jpg");
  } catch (e) {}
  const cover = path.join(cache, `${appid}_library_600x900.jpg`);
  return fs.existsSync(cover) ? cover : null;
}

// Steam's own records in one Steam folder (and every extra library folder it lists).
function steamGamesAt(root) {
  let libs = [root];
  for (const f of [path.join(root, "steamapps", "libraryfolders.vdf"), path.join(root, "config", "libraryfolders.vdf")]) {
    try { libs = libs.concat(parseLibraryFolders(fs.readFileSync(f, "utf8"))); } catch (e) {}
  }
  // Windows paths aren't case-sensitive; Linux paths are, so there we only drop exact duplicates.
  const seen = new Map();
  for (const l of libs) { let k = IS_WIN ? l.toLowerCase() : l; try { if (!IS_WIN) k = fs.realpathSync(l); } catch (e) {} if (!seen.has(k)) seen.set(k, IS_WIN ? l : k); }
  const games = [];
  for (const lib of seen.values()) {
    const apps = path.join(lib, "steamapps");
    let files = [];
    try { files = fs.readdirSync(apps).filter((f) => /^appmanifest_\d+\.acf$/i.test(f)); } catch (e) {}
    for (const f of files) {
      try {
        const a = parseAppManifest(fs.readFileSync(path.join(apps, f), "utf8"));
        if (a && !/redistributable|steamworks|proton|runtime|soundtrack|dedicated server|sdk/i.test(a.name)) {
          games.push({ name: a.name, dir: path.join(apps, "common", a.dir), source: "Steam", image: steamImage(root, a.appid) });
        }
      } catch (e) {}
    }
  }
  return games;
}
async function steamLibrary() {
  if (IS_WIN) {
    const sp = await regValue("HKCU\\Software\\Valve\\Steam", "SteamPath");
    return sp ? steamGamesAt(sp.replace(/\//g, "\\")) : [];
  }
  // Linux: the usual install, the Flatpak and the Snap. Several of these are links to the same folder.
  const h = os.homedir(), roots = new Set();
  for (const r of [".steam/steam", ".steam/root", ".local/share/Steam", ".var/app/com.valvesoftware.Steam/.local/share/Steam",
    ".var/app/com.valvesoftware.Steam/data/Steam", "snap/steam/common/.local/share/Steam"]) {
    try { roots.add(fs.realpathSync(path.join(h, r))); } catch (e) {}
  }
  return [...roots].flatMap(steamGamesAt);
}

// One Epic manifest (.item JSON) → a game, or null. Keep anything with a launch program that isn't the
// Unreal Engine or a plugin/tool. (The old rule required a "games" category, which some real games —
// Fortnite among them — don't always carry, so nothing Epic showed up at all.)
function epicItem(j) {
  if (!j || !j.DisplayName || !j.InstallLocation || !j.LaunchExecutable) return null;
  const cats = (j.AppCategories || []).map((c) => String(c).toLowerCase());
  if (/unreal engine/i.test(j.DisplayName) || cats.some((c) => /engine|plugin|^tools?$/.test(c))) return null;
  return { name: j.DisplayName, dir: j.InstallLocation, source: "Epic", exe: path.join(j.InstallLocation, j.LaunchExecutable) };
}
function epicLibrary() {
  const dir = "C:\\ProgramData\\Epic\\EpicGamesLauncher\\Data\\Manifests";
  const games = [];
  let files = [];
  try { files = fs.readdirSync(dir).filter((f) => f.toLowerCase().endsWith(".item")); } catch (e) { return games; }
  for (const f of files) {
    try { const g = epicItem(JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"))); if (g) games.push(g); } catch (e) {}
  }
  return games;
}

function parseGogRegistry(out) {
  const games = [];
  for (const block of out.split(/\r?\n\r?\n/)) {
    const name = (block.match(/gameName\s+REG_SZ\s+(.+)/i) || [])[1];
    const dir = (block.match(/\bpath\s+REG_SZ\s+(.+)/i) || [])[1];
    const exe = (block.match(/\bexe\s+REG_SZ\s+(.+)/i) || [])[1];
    if (name && dir) games.push({ name: name.trim(), dir: dir.trim(), source: "GOG", exe: exe ? exe.trim() : null });
  }
  return games;
}
async function gogLibrary() {
  return parseGogRegistry(await run("reg", ["query", "HKLM\\SOFTWARE\\WOW6432Node\\GOG.com\\Games", "/s"]));
}

// ---------- Linux launchers for Epic and GOG: Heroic (and Legendary, which Heroic uses for Epic) ----------
function readJson(f) { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { return null; } }
/** Legendary/Heroic "installed.json" (Epic): { appName: { title, install_path, executable, is_dlc } } → games. */
function parseLegendaryInstalled(j) {
  if (!j || typeof j !== "object") return [];
  return Object.values(j).filter((g) => g && g.title && g.install_path && !g.is_dlc)
    .map((g) => ({ name: String(g.title), dir: String(g.install_path), source: "Epic", exe: g.executable ? path.join(String(g.install_path), String(g.executable)) : null }));
}
/** Heroic's GOG records: installed.json { installed: [{ appName, install_path }] } with titles from library.json. */
function parseHeroicGog(installed, library) {
  const titles = new Map();
  for (const g of (library && (library.games || library.library)) || []) if (g && g.app_name && g.title) titles.set(String(g.app_name), String(g.title));
  return ((installed && installed.installed) || []).filter((g) => g && g.install_path && !g.is_dlc)
    .map((g) => ({ name: titles.get(String(g.appName)) || path.basename(String(g.install_path)), dir: String(g.install_path), source: "GOG" }));
}
function linuxLauncherLibrary() {
  const h = os.homedir(), games = [];
  const configs = [path.join(h, ".config"), path.join(h, ".var/app/com.heroicgameslauncher.hgl/config")];
  for (const c of configs) {
    games.push(...parseLegendaryInstalled(readJson(path.join(c, "heroic/legendaryConfig/legendary/installed.json"))));
    games.push(...parseHeroicGog(readJson(path.join(c, "heroic/gog_store/installed.json")), readJson(path.join(c, "heroic/gog_store/library.json"))));
  }
  games.push(...parseLegendaryInstalled(readJson(path.join(h, ".config/legendary/installed.json"))));
  return games;
}

/** Every game we can find on disk, from the launchers' own records. */
async function scanLibrary() {
  if (!IS_WIN && !IS_LINUX) return [];
  const all = IS_WIN ? [].concat(await steamLibrary(), epicLibrary(), await gogLibrary())
    : [].concat(await steamLibrary(), linuxLauncherLibrary());
  const seen = new Set();
  return all.filter((g) => { const k = dirKey(g.dir); if (!k || seen.has(k)) return false; seen.add(k); return true; })
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Running programs with their full path. */
async function runningProcesses() {
  if (IS_LINUX) return require("./procwatch").linuxProcesses();
  if (!IS_WIN) return [];
  // CommandLine lets us spot Minecraft Java (it runs as a generic javaw.exe).
  const out = await run("powershell", ["-NoProfile", "-NonInteractive", "-Command",
    "Get-CimInstance Win32_Process | Select-Object ProcessId,Name,ExecutablePath,CommandLine | ConvertTo-Json -Compress"]);
  if (!out.trim()) return [];
  try {
    const list = JSON.parse(out);
    return (Array.isArray(list) ? list : [list]).filter((p) => p && p.Name).map((p) => ({ pid: p.ProcessId, name: p.Name, exe: p.ExecutablePath || "", cmd: p.CommandLine || "" }));
  } catch (e) { return []; }
}

/**
 * Which games are running. library: from scanLibrary(); custom: [{ name, exe }] the user added;
 * ignored: names the user does not want tracked. Returns a Map of game name -> { name, source, exe }.
 */
function identify(procs, library, custom, ignored) {
  const found = new Map();
  const ignore = new Set((ignored || []).map((n) => n.toLowerCase()));
  // Paths are compared in one form (backslashes, lower case) so Linux paths match the same way Windows ones do.
  const norm = (p) => (p ? path.win32.normalize(String(p)) : "");
  const customByExe = new Map((custom || []).map((c) => [norm(c.exe).toLowerCase(), c]));
  const libs = (library || []).map((g) => ({ ...g, key: dirKey(g.dir) }));
  for (const p of procs) {
    const nexe = norm(p.exe), exe = nexe.toLowerCase();
    const base = (p.name || "").toLowerCase();
    let hit = null;
    if (exe && customByExe.has(exe)) hit = { name: customByExe.get(exe).name, source: "Added by you" };
    else if (HELPERS.test(base)) continue;
    // Windows-style path (C:\…): take the icon from the Minecraft Launcher; Linux path: from the launcher's installed picture.
    else if (isMinecraftJava(p)) hit = /\\/.test(p.exe || "") ? { name: "Minecraft", source: "Minecraft", iconExe: minecraftIconExe(p.exe, procs) }
      : { name: "Minecraft", source: "Minecraft", image: minecraftLinuxImage(), iconExe: "" };
    else if (exe) {
      const lib = libs.find((g) => exe.startsWith(g.key));
      if (lib) hit = { name: lib.name, source: lib.source, image: lib.image || null };
      else {
        for (const r of FOLDER_RULES) { const m = nexe.match(r.re); if (m) { hit = { name: m[1], source: r.source }; break; } }
      }
    }
    if (!hit && Object.prototype.hasOwnProperty.call(KNOWN_EXES, base) && KNOWN_EXES[base]) hit = { name: KNOWN_EXES[base], source: "Known game" };
    if (hit && !ignore.has(hit.name.toLowerCase())) {
      // Every process of the game is remembered (pids), so the app can tell the moment they have all closed.
      const had = found.get(hit.name);
      if (had) { if (p.pid != null) had.pids.push(p.pid); }
      else found.set(hit.name, { ...hit, exe: p.exe, pids: p.pid != null ? [p.pid] : [] });
    }
  }
  return found;
}

module.exports = { scanLibrary, runningProcesses, identify, parseLibraryFolders, parseAppManifest, parseGogRegistry, epicItem, steamImage,
  steamGamesAt, parseLegendaryInstalled, parseHeroicGog, IS_WIN, IS_LINUX };

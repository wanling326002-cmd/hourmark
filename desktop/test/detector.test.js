// Checks the game detector's rules with made-up process lists (runs on any OS).
const assert = require("assert");
const d = require("../detector");
const lib = [{ name: "Hollow Knight", dir: "D:\\SteamLibrary\\steamapps\\common\\Hollow Knight", source: "Steam" }];
const procs = [
  { name: "hollow_knight.exe", exe: "D:\\SteamLibrary\\steamapps\\common\\Hollow Knight\\hollow_knight.exe" },
  { name: "UnityCrashHandler64.exe", exe: "D:\\SteamLibrary\\steamapps\\common\\Hollow Knight\\UnityCrashHandler64.exe" },
  { name: "steam.exe", exe: "C:\\Program Files (x86)\\Steam\\steam.exe" },
  { name: "VALORANT-Win64-Shipping.exe", exe: "C:\\Riot Games\\VALORANT\\live\\ShooterGame\\Binaries\\Win64\\VALORANT-Win64-Shipping.exe" },
  { name: "RiotClientServices.exe", exe: "C:\\Riot Games\\Riot Client\\RiotClientServices.exe" },
  { name: "Halo.exe", exe: "C:\\XboxGames\\Halo Infinite\\Content\\Halo.exe" },
  { name: "mygame.exe", exe: "E:\\Indie\\mygame.exe" },
  { name: "Code.exe", exe: "C:\\Users\\a\\AppData\\Local\\Programs\\Microsoft VS Code\\Code.exe" },
  { name: "Overwatch.exe", exe: "C:\\Program Files (x86)\\Overwatch\\_retail_\\Overwatch.exe" }
];
const found = d.identify(procs, lib, [{ name: "My Indie Game", exe: "E:\\Indie\\mygame.exe" }], ["Halo Infinite"]);
assert.deepStrictEqual([...found.keys()].sort(), ["Hollow Knight", "My Indie Game", "Overwatch 2", "VALORANT"]);
assert.deepStrictEqual(d.parseLibraryFolders('"0"{"path"\t\t"D:\\\\SteamLibrary"}'), ["D:\\SteamLibrary"]);
assert.deepStrictEqual(d.parseAppManifest('"name"\t\t"Celeste"\n"installdir"\t\t"Celeste"'), { name: "Celeste", dir: "Celeste" });
assert.deepStrictEqual(d.parseAppManifest('"appid"\t\t"504230"\n"name"\t\t"Celeste"\n"installdir"\t\t"Celeste"'), { name: "Celeste", dir: "Celeste", appid: "504230" });
assert.strictEqual(d.parseGogRegistry("gameName    REG_SZ    Witcher 3\npath    REG_SZ    C:\\GOG\\W3\nexe    REG_SZ    C:\\GOG\\W3\\w3.exe")[0].exe, "C:\\GOG\\W3\\w3.exe");
// Steam's picture cache: the new per-game folder (hash-named icon) and the older <appid>_icon.jpg.
{
  const os = require("os"), fs = require("fs"), path = require("path");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "hm-steam-")), cache = path.join(root, "appcache", "librarycache");
  fs.mkdirSync(path.join(cache, "730"), { recursive: true });
  fs.writeFileSync(path.join(cache, "730", "header.jpg"), "x");
  fs.writeFileSync(path.join(cache, "730", "8dbc71957312bbd3baea65848b545be9eae2a355.jpg"), "x");
  fs.writeFileSync(path.join(cache, "570_icon.jpg"), "x");
  assert.ok(d.steamImage(root, "730").endsWith("8dbc71957312bbd3baea65848b545be9eae2a355.jpg"));
  assert.ok(d.steamImage(root, "570").endsWith("570_icon.jpg"));
  assert.strictEqual(d.steamImage(root, "999"), null);
  fs.rmSync(root, { recursive: true, force: true });
}
// Minecraft (Java) via javaw + "minecraft" in path/command line; Fortnite via the Epic folder rule and
// its known exe; a non-Minecraft javaw and the Epic launcher must NOT be counted as games.
const procs2 = [
  { name: "javaw.exe", exe: "C:\\Program Files (x86)\\Minecraft Launcher\\runtime\\java-runtime-gamma\\windows-x64\\java-runtime-gamma\\bin\\javaw.exe", cmd: "javaw -cp ... net.minecraft.client.main.Main --username x" },
  { name: "javaw.exe", exe: "C:\\Users\\a\\AppData\\Local\\Packages\\Microsoft.4297127D64EC6\\LocalCache\\runtime\\bin\\javaw.exe", cmd: "javaw --gameDir C:\\Users\\a\\AppData\\Roaming\\.minecraft net.minecraft.client.main.Main" },
  { name: "javaw.exe", exe: "C:\\Program Files\\Eclipse\\javaw.exe", cmd: "javaw -jar eclipse.jar" },
  { name: "FortniteClient-Win64-Shipping.exe", exe: "D:\\Epic Games\\Fortnite\\FortniteGame\\Binaries\\Win64\\FortniteClient-Win64-Shipping.exe" },
  { name: "EpicGamesLauncher.exe", exe: "C:\\Program Files (x86)\\Epic Games\\Launcher\\Portal\\Binaries\\Win32\\EpicGamesLauncher.exe" },
  { name: "RocketLeague.exe", exe: "C:\\Program Files\\Epic Games\\rocketleague\\Binaries\\Win64\\RocketLeague.exe" }
];
const found2 = d.identify(procs2, [], [], []);
assert.deepStrictEqual([...found2.keys()].sort(), ["Fortnite", "Minecraft", "rocketleague"]);
assert.strictEqual(found2.get("Fortnite").source, "Epic");
assert.strictEqual(found2.get("Minecraft").source, "Minecraft");
// Minecraft's icon must come from the launcher (official launcher: derived from the javaw path), not javaw.
assert.ok(/\\Minecraft Launcher\\MinecraftLauncher\.exe$/i.test(found2.get("Minecraft").iconExe), "Minecraft icon from the launcher");
// When the javaw path doesn't reveal the launcher, borrow the icon from a running launcher process.
const mc = d.identify([
  { name: "javaw.exe", exe: "C:\\Prism\\jre\\bin\\javaw.exe", cmd: "-Dsomething net.minecraft.client.main.Main" },
  { name: "MinecraftLauncher.exe", exe: "C:\\Program Files (x86)\\Minecraft Launcher\\MinecraftLauncher.exe" }
], [], [], []);
assert.strictEqual(mc.get("Minecraft").iconExe, "C:\\Program Files (x86)\\Minecraft Launcher\\MinecraftLauncher.exe");
// No launcher found → empty icon source (a letter tile, never the Java cup).
assert.strictEqual(d.identify([{ name: "javaw.exe", exe: "C:\\j\\javaw.exe", cmd: "net.minecraft.client.main.Main" }], [], [], []).get("Minecraft").iconExe, "");

// Fortnite via its executable name when there's no library entry and no path folder rule.
const f2 = d.identify([{ name: "FortniteClient-Win64-Shipping.exe", exe: "" }], [], [], []);
assert.deepStrictEqual([...f2.keys()], ["Fortnite"]);

// Epic manifest filter: Fortnite (no "games" category) is kept; the Unreal Engine and a plugin are dropped.
assert.strictEqual(d.epicItem({ DisplayName: "Fortnite", InstallLocation: "D:\\Epic Games\\Fortnite", LaunchExecutable: "FortniteGame/Binaries/Win64/FortniteClient-Win64-Shipping.exe", AppCategories: ["public", "applications"] }).name, "Fortnite");
assert.strictEqual(d.epicItem({ DisplayName: "Unreal Engine", InstallLocation: "D:\\UE", LaunchExecutable: "Engine/Binaries/Win64/UnrealEditor.exe", AppCategories: ["engines"] }), null);
assert.strictEqual(d.epicItem({ DisplayName: "Some Plugin", InstallLocation: "D:\\P", LaunchExecutable: "p.exe", AppCategories: ["plugins"] }), null);
assert.strictEqual(d.epicItem({ DisplayName: "No Exe", InstallLocation: "D:\\X" }), null);

// Every process of a game is remembered, so the app can tell the moment they have all closed.
{
  const lib = [{ name: "Sleepy Quest", source: "Steam", dir: "C:\\Games\\Sleepy Quest" }];
  const procs = [
    { pid: 11, name: "sleepy-dx12.exe", exe: "C:\\Games\\Sleepy Quest\\sleepy-dx12.exe" },
    { pid: 12, name: "sleepy.exe", exe: "C:\\Games\\Sleepy Quest\\bin\\sleepy.exe" },
    { pid: 13, name: "notepad.exe", exe: "C:\\Windows\\notepad.exe" }
  ];
  const hit = d.identify(procs, lib, [], []).get("Sleepy Quest");
  assert.deepStrictEqual(hit && hit.pids, [11, 12]);
}
console.log("detector tests passed");

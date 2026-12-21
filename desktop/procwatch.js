// Which programs are running, for game detection.
// On Windows one small PowerShell helper stays open in the background. Every 1.5 seconds it compares the
// running process ids with the ones it already reported (cheap), and looks up details (name, path, command
// line) only for programs that are new; it reports just what changed. On Linux /proc is read every 2 seconds
// and only new processes are inspected. Either way a game shows up within about 2 seconds of starting.
const { spawn } = require("child_process");

const IS_WIN = process.platform === "win32";
const IS_LINUX = process.platform === "linux";
const EVERY_MS = IS_WIN ? 1500 : 2000;
const STALE_MS = 30000; // a list older than this means the helper has stopped reporting
const SCRIPT = `
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$parent = ${process.pid}
$known = @{}
$tries = @{}
$first = $true
while ($true) {
  $now = @{}
  foreach ($pr in [System.Diagnostics.Process]::GetProcesses()) { $now[[int]$pr.Id] = $true }
  if (-not $now.ContainsKey([int]$parent)) { exit } # Hourmark closed: stop too
  $added = New-Object System.Collections.ArrayList
  foreach ($id in $now.Keys) { if (-not $known.ContainsKey($id)) { [void]$added.Add($id) } }
  $gone = New-Object System.Collections.ArrayList
  foreach ($id in @($known.Keys)) { if (-not $now.ContainsKey($id)) { [void]$gone.Add($id); $known.Remove($id) } }
  $info = New-Object System.Collections.ArrayList
  if ($added.Count -gt 0) {
    if ($first -or $added.Count -gt 150) { $rows = Get-CimInstance Win32_Process -Property ProcessId,Name,ExecutablePath,CommandLine }
    else { $rows = Get-CimInstance Win32_Process -Filter ((@($added) | ForEach-Object { "ProcessId=$_" }) -join ' OR ') -Property ProcessId,Name,ExecutablePath,CommandLine }
    $want = @{}
    foreach ($id in $added) { $want[[int]$id] = $true }
    foreach ($r in @($rows)) {
      if ($r -and $want.ContainsKey([int]$r.ProcessId) -and -not $known.ContainsKey([int]$r.ProcessId)) {
        [void]$info.Add(@{ p = [int]$r.ProcessId; n = $r.Name; e = $r.ExecutablePath; c = $r.CommandLine })
        $known[[int]$r.ProcessId] = $true
        $tries.Remove([int]$r.ProcessId)
      }
    }
    # A brand-new program can be missing from the details for a moment: it is asked about again next time,
    # up to three times, then left out.
    foreach ($id in $added) {
      if (-not $known.ContainsKey($id)) { $tries[$id] = 1 + [int]$tries[$id]; if ($tries[$id] -ge 3) { $known[$id] = $true; $tries.Remove($id) } }
    }
  }
  if ($info.Count -eq 0 -and $gone.Count -eq 0 -and -not $first) {
    [Console]::Out.WriteLine('same')
  } else {
    $msg = @{ full = $first; add = $info.ToArray(); del = $gone.ToArray() }
    [Console]::Out.WriteLine((ConvertTo-Json -InputObject $msg -Compress -Depth 4))
    $first = $false
  }
  [Console]::Out.Flush()
  Start-Sleep -Milliseconds ${EVERY_MS}
}
`;

/** One line from the helper: a JSON list of programs, or "same" (nothing changed). Returns a list, "same" or null. */
function parseLine(line) {
  const t = String(line || "").trim();
  if (!t) return null;
  if (t === "same") return "same";
  const one = (p) => ({ pid: p.p, name: String(p.n), exe: p.e ? String(p.e) : "", cmd: p.c ? String(p.c) : "" });
  const many = (x) => (x == null ? [] : Array.isArray(x) ? x : [x]);
  try {
    const j = JSON.parse(t);
    // What changed since the last report: { full, add: [...], del: [ids] } (full: start from scratch).
    if (j && !Array.isArray(j) && ("add" in j || "del" in j)) {
      return { full: !!j.full, add: many(j.add).filter((p) => p && p.n).map(one), del: many(j.del).map(Number).filter((n) => !isNaN(n)) };
    }
    return many(j).filter((p) => p && p.n).map(one);
  } catch (e) { return null; }
}

// ---------- Linux: read /proc directly (no helper program needed) ----------
const WINE = /^(wine(64)?(-preloader)?|wine64-preloader|wine-preloader)$/i;
const baseOf = (p) => String(p || "").split(/[\\/]/).pop();
// A Windows path as Wine/Proton reports it → a Linux path where possible ("Z:\home\…" is the Linux root).
function fromWinePath(p) {
  const m = /^([a-z]):[\\/](.*)$/i.exec(p || "");
  if (!m) return p;
  return m[1].toLowerCase() === "z" ? "/" + m[2].replace(/\\/g, "/") : p;
}
/** One process from /proc: its link to the program and its command line → { pid, name, exe, cmd }. */
function linuxProc(pid, exe, args) {
  exe = String(exe || "").replace(/ \(deleted\)$/, "");
  args = (args || []).filter(Boolean);
  const cmd = args.join(" ");
  // Windows games under Wine/Proton run inside a "wine" program; the game is the .exe in the command line.
  if (WINE.test(baseOf(exe)) || /\.exe$/i.test(args[0] || "")) {
    const winExe = args.find((a) => /\.exe$/i.test(a));
    if (winExe) { const real = fromWinePath(winExe); return { pid, name: baseOf(real), exe: real, cmd }; }
  }
  const prog = exe || args[0] || "";
  if (!prog) return null; // a kernel thread
  return { pid, name: baseOf(prog), exe: exe || (prog.startsWith("/") ? prog : ""), cmd };
}
/**
 * Every running program on Linux. Programs of other users can't be inspected and are skipped quietly.
 * With a cache (a Map), processes already seen are reused and only new ones are read.
 */
async function linuxProcesses(cache) {
  if (!IS_LINUX) return [];
  const fsp = require("fs").promises;
  let pids = [];
  try { pids = (await fsp.readdir("/proc")).filter((d) => /^\d+$/.test(d)); } catch (e) { return []; }
  const out = [];
  if (cache) { const live = new Set(pids); for (const k of cache.keys()) if (!live.has(k)) cache.delete(k); }
  await Promise.all(pids.map(async (pid) => {
    if (cache && cache.has(pid)) { const c = cache.get(pid); if (c) out.push(c); return; }
    try {
      let exe = "";
      try { exe = await fsp.readlink(`/proc/${pid}/exe`); } catch (e) {}
      const args = (await fsp.readFile(`/proc/${pid}/cmdline`, "utf8")).split("\0");
      const p = linuxProc(Number(pid), exe, args);
      if (cache) cache.set(pid, p);
      if (p) out.push(p);
    } catch (e) {}
  }));
  return out;
}

class ProcessWatch {
  /** opts.onChange: called whenever the list of running programs changes (a program started or closed). */
  constructor(opts = {}) {
    this.child = null; this.list = null; this.at = 0; this.buf = ""; this.wanted = false; this.restarts = 0; this.restartWindow = 0;
    this.onChange = opts.onChange || null; this.map = new Map(); this.cache = new Map(); this.sig = "";
  }
  /** One line from the helper: updates the list and says whether anything changed. */
  ingest(line) {
    const r = parseLine(line);
    if (r === "same") { if (this.list) this.at = Date.now(); return false; }
    if (!r) return false;
    if (Array.isArray(r)) { this.map = new Map(r.map((p) => [p.pid, p])); }
    else {
      if (r.full) this.map = new Map();
      for (const id of r.del) this.map.delete(id);
      for (const p of r.add) this.map.set(p.pid, p);
    }
    this.list = [...this.map.values()]; this.at = Date.now();
    if (this.onChange) { try { this.onChange(); } catch (e) {} }
    return true;
  }
  start() {
    this.wanted = true;
    if (IS_LINUX) { // reading /proc is cheap, and only new processes are read: look every 2 seconds
      if (this.timer) return;
      const look = async () => {
        if (this.looking) return;
        this.looking = true;
        try {
          const l = await linuxProcesses(this.cache);
          if (!this.wanted) return;
          const sig = l.map((p) => p.pid).sort((a, b) => a - b).join(",");
          const changed = sig !== this.sig; this.sig = sig;
          this.list = l; this.at = Date.now();
          if (changed && this.onChange) { try { this.onChange(); } catch (e) {} }
        } finally { this.looking = false; }
      };
      look();
      this.timer = setInterval(look, EVERY_MS);
      return;
    }
    if (!IS_WIN || this.child) return;
    const encoded = Buffer.from(SCRIPT, "utf16le").toString("base64");
    const child = spawn("powershell", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", encoded], { windowsHide: true, stdio: ["ignore", "pipe", "ignore"] });
    this.child = child;
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (d) => {
      this.buf += d;
      let i;
      while ((i = this.buf.indexOf("\n")) >= 0) {
        const line = this.buf.slice(0, i);
        this.buf = this.buf.slice(i + 1);
        this.ingest(line);
      }
      if (this.buf.length > 8 * 1024 * 1024) this.buf = "";
    });
    child.on("exit", () => {
      this.child = null; this.map = new Map(); this.buf = ""; // a restarted helper reports everything afresh
      if (Date.now() - this.restartWindow > 3600e3) { this.restartWindow = Date.now(); this.restarts = 0; }
      if (this.wanted && this.restarts < 5) { this.restarts++; setTimeout(() => { if (this.wanted) this.start(); }, 5000); }
    });
    child.on("error", () => {});
  }
  stop() {
    this.wanted = false;
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    if (this.child) { try { this.child.kill(); } catch (e) {} this.child = null; }
  }
  /** The latest list, or null if the helper isn't reporting (then the caller can ask the slow way). */
  latest() { return this.list && Date.now() - this.at < STALE_MS ? this.list : null; }
}

module.exports = { ProcessWatch, parseLine, linuxProcesses, linuxProc, fromWinePath, IS_WIN, IS_LINUX, SCRIPT, EVERY_MS };

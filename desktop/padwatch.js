// Controller input on Windows, so a game played with a controller isn't taken for time away. Windows' own
// "last input" time only covers the keyboard and mouse. While a game is open (and "Don't count time away" is
// on), one small PowerShell helper reads the state of Xbox-style controllers (XInput, which Steam also uses
// for most other controllers) once a second and reports a line when one is being used. Nothing about what
// is pressed is kept: only when a controller was last used. If XInput can't be read, nothing is reported,
// and only the keyboard and mouse count.
const { spawn } = require("child_process");

const IS_WIN = process.platform === "win32";
const SCRIPT = `
$ErrorActionPreference = 'SilentlyContinue'
$parent = ${process.pid}
Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class HmPad {
  [StructLayout(LayoutKind.Sequential)] public struct GP { public ushort b; public byte lt; public byte rt; public short lx; public short ly; public short rx; public short ry; }
  [StructLayout(LayoutKind.Sequential)] public struct ST { public uint pkt; public GP gp; }
  [DllImport("xinput1_4.dll")] public static extern uint XInputGetState(uint i, out ST s);
}
"@
if (-not ('HmPad' -as [type])) { [Console]::Out.WriteLine('none'); [Console]::Out.Flush(); exit }
[Console]::Out.WriteLine('ready'); [Console]::Out.Flush()
$last = @{}
$n = 0
while ($true) {
  if (($n % 10) -eq 0) { if (-not (Get-Process -Id $parent)) { exit } } # Hourmark closed: stop too
  $n++
  $used = $false
  for ($i = 0; $i -lt 4; $i++) {
    $s = New-Object HmPad+ST
    if ([HmPad]::XInputGetState([uint32]$i, [ref]$s) -ne 0) { $last.Remove($i); continue }
    $g = $s.gp
    # Held now: a button, a trigger, or a stick pushed past the usual dead zone.
    $held = ($g.b -ne 0) -or ($g.lt -gt 30) -or ($g.rt -gt 30) -or ([Math]::Abs([int]$g.lx) -gt 8000) -or ([Math]::Abs([int]$g.ly) -gt 8000) -or ([Math]::Abs([int]$g.rx) -gt 8000) -or ([Math]::Abs([int]$g.ry) -gt 8000)
    # Or changed since last time beyond stick drift (a quick tap between two looks).
    $p = $last[$i]
    $moved = $p -and (($p.b -ne $g.b) -or ([Math]::Abs([int]$p.lt - [int]$g.lt) -gt 30) -or ([Math]::Abs([int]$p.rt - [int]$g.rt) -gt 30) -or ([Math]::Abs([int]$p.lx - [int]$g.lx) -gt 4000) -or ([Math]::Abs([int]$p.ly - [int]$g.ly) -gt 4000) -or ([Math]::Abs([int]$p.rx - [int]$g.rx) -gt 4000) -or ([Math]::Abs([int]$p.ry - [int]$g.ry) -gt 4000))
    $last[$i] = $g
    if ($held -or $moved) { $used = $true }
  }
  if ($used) { [Console]::Out.WriteLine('pad'); [Console]::Out.Flush() }
  Start-Sleep -Milliseconds 1000
}
`;

class PadWatch {
  constructor(opts = {}) {
    this.child = null; this.buf = ""; this.lastUsed = 0; this.ok = null; this.wanted = false; this.restarts = 0;
    this.spawn = opts.spawn || spawn; this.isWin = opts.isWin === undefined ? IS_WIN : opts.isWin;
  }
  /** One line from the helper. */
  ingest(line, now = Date.now()) {
    const t = String(line || "").trim();
    if (t === "pad") this.lastUsed = now;
    else if (t === "ready") this.ok = true;
    else if (t === "none") this.ok = false;
  }
  start() {
    this.wanted = true;
    if (!this.isWin || this.child || this.ok === false) return;
    const encoded = Buffer.from(SCRIPT, "utf16le").toString("base64");
    let child;
    try { child = this.spawn("powershell", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", encoded], { windowsHide: true, stdio: ["ignore", "pipe", "ignore"] }); }
    catch (e) { this.ok = false; return; }
    this.child = child;
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (d) => {
      this.buf += d;
      let i;
      while ((i = this.buf.indexOf("\n")) >= 0) { const line = this.buf.slice(0, i); this.buf = this.buf.slice(i + 1); this.ingest(line); }
      if (this.buf.length > 65536) this.buf = "";
    });
    child.on("exit", () => {
      this.child = null; this.buf = "";
      if (this.wanted && this.ok !== false && this.restarts < 3) { this.restarts++; setTimeout(() => { if (this.wanted) this.start(); }, 10000); }
    });
    child.on("error", () => { this.ok = false; });
  }
  stop() {
    this.wanted = false;
    if (this.child) { try { this.child.kill(); } catch (e) {} this.child = null; }
  }
  /** Seconds since a controller was last used (Infinity if never, or if controllers can't be read here). */
  idleSeconds(now = Date.now()) { return this.lastUsed ? Math.max(0, (now - this.lastUsed) / 1000) : Infinity; }
}

module.exports = { PadWatch, SCRIPT };

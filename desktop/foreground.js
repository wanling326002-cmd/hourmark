// Which window is in front: its program name and title, every few seconds. Windows, and Linux on X11.
// One small PowerShell helper runs in the background while automatic tracking is on, and stops when
// it's turned off. Titles stay in memory only, to recognise the activity; they're never saved or sent.
const { spawn, execFile } = require("child_process");
const fs = require("fs");
const path = require("path");

const IS_WIN = process.platform === "win32";
const IS_LINUX = process.platform === "linux";

// ---------- Linux (X11): ask the desktop which window is active, with the standard xprop tool ----------
let xpropFound = null;
function hasXprop(env = process.env) {
  if (xpropFound !== null) return xpropFound;
  xpropFound = String(env.PATH || "/usr/bin:/bin").split(":").some((d) => { try { fs.accessSync(path.join(d, "xprop"), fs.constants.X_OK); return true; } catch (e) { return false; } });
  return xpropFound;
}
/** Why the front window can't be read on this Linux desktop ("" = it can). Wayland hides other apps' windows. */
function linuxReason(env = process.env, xprop = hasXprop) {
  const t = String(env.XDG_SESSION_TYPE || "").toLowerCase();
  if (t === "wayland" || (!t && env.WAYLAND_DISPLAY)) return "wayland";
  if (!env.DISPLAY) return "nodisplay";
  return xprop(env) ? "" : "noxprop";
}
/** { ok, reason }: whether automatic tracking of the window in front works on this computer. */
function support(env = process.env) {
  if (IS_WIN) return { ok: true, reason: "" };
  if (IS_LINUX) { const r = linuxReason(env); return { ok: !r, reason: r }; }
  return { ok: false, reason: "os" };
}
// xprop prints strings in C style: \" \\ and \ooo octal bytes. Turn that back into text.
function unescapeX(s) {
  const bytes = [];
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "\\" && i + 1 < s.length) {
      const o = /^[0-7]{3}/.exec(s.slice(i + 1));
      if (o) { bytes.push(parseInt(o[0], 8)); i += 3; continue; }
      const n = s[++i]; bytes.push(...Buffer.from(n === "n" ? "\n" : n === "t" ? "\t" : n));
      continue;
    }
    bytes.push(...Buffer.from(c));
  }
  return Buffer.from(bytes).toString("utf8");
}
/** xprop's report on one window → { pid, title, cls }. */
function parseXprop(out) {
  const t = String(out || "");
  const str = (name) => { const m = new RegExp("^" + name + "(?:\\([^)]*\\))?\\s*=\\s*\"((?:[^\"\\\\]|\\\\.)*)\"", "m").exec(t); return m ? unescapeX(m[1]) : ""; };
  const pid = (/^_NET_WM_PID(?:\([^)]*\))?\s*=\s*(\d+)/m.exec(t) || [])[1];
  return { pid: pid ? Number(pid) : 0, title: str("_NET_WM_NAME") || str("WM_NAME"), cls: str("WM_CLASS") };
}
/** The active window's id from xprop's root report ("window id # 0x…", or a plain number on some window managers). */
function activeId(out) {
  const m = /window id # (0x[0-9a-f]+)/i.exec(out || "") || /^_NET_ACTIVE_WINDOW(?:\([^)]*\))?\s*=\s*(0x[0-9a-f]+|\d+)/im.exec(out || "");
  return m && Number(m[1]) ? m[1] : "";
}
const xprop = (args) => new Promise((resolve) => execFile("xprop", args, { timeout: 4000, env: { ...process.env, LC_ALL: "C.UTF-8" } }, (e, out) => resolve(e ? "" : String(out))));
/** The window in front on X11, or null. */
async function linuxFront() {
  const id = activeId(await xprop(["-root", "_NET_ACTIVE_WINDOW"]));
  if (!id) return null;
  const w = parseXprop(await xprop(["-id", id, "_NET_WM_PID", "_NET_WM_NAME", "WM_NAME", "WM_CLASS"]));
  let proc = "";
  if (w.pid) { try { proc = path.basename(fs.readlinkSync(`/proc/${w.pid}/exe`).replace(/ \(deleted\)$/, "")); } catch (e) {} }
  if (!proc) proc = (w.cls || "").toLowerCase(); // sandboxed apps (Flatpak) hide their process; their window class names them
  return { proc, title: w.title };
}
const SCRIPT = `
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type @"
using System; using System.Runtime.InteropServices; using System.Text;
public static class HourmarkFront {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
}
"@
$parent = ${process.pid}
while ($true) {
  if (-not (Get-Process -Id $parent -ErrorAction SilentlyContinue)) { exit } # Hourmark closed: stop too
  $h = [HourmarkFront]::GetForegroundWindow()
  $sb = New-Object System.Text.StringBuilder 512
  [void][HourmarkFront]::GetWindowText($h, $sb, 512)
  [uint32]$fp = 0
  [void][HourmarkFront]::GetWindowThreadProcessId($h, [ref]$fp)
  $name = ''
  if ($fp) { $p = Get-Process -Id $fp; if ($p) { $name = $p.ProcessName } }
  [Console]::Out.WriteLine((@{ proc = $name; title = $sb.ToString() } | ConvertTo-Json -Compress))
  [Console]::Out.Flush()
  Start-Sleep -Seconds 5
}
`;

class Foreground {
  constructor() { this.child = null; this.last = null; this.lastAt = 0; this.buf = ""; this.wanted = false; this.restarts = 0; }
  start() {
    this.wanted = true;
    if (IS_LINUX) {
      if (this.timer || !support().ok) return;
      const look = async () => { const f = await linuxFront(); if (this.wanted && f) { this.last = f; this.lastAt = Date.now(); } };
      look();
      this.timer = setInterval(look, 5000);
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
        const line = this.buf.slice(0, i).trim();
        this.buf = this.buf.slice(i + 1);
        if (!line) continue;
        try { const j = JSON.parse(line); this.last = { proc: String(j.proc || ""), title: String(j.title || "") }; this.lastAt = Date.now(); } catch (e) {}
      }
      if (this.buf.length > 10000) this.buf = "";
    });
    child.on("exit", () => {
      this.child = null;
      // Restart if it stopped on its own while still wanted (at most a few times an hour).
      if (Date.now() - (this.restartWindow || 0) > 3600e3) { this.restartWindow = Date.now(); this.restarts = 0; }
      if (this.wanted && this.restarts < 5) { this.restarts++; setTimeout(() => { if (this.wanted) this.start(); }, 15000); }
    });
    child.on("error", () => {});
  }
  stop() {
    this.wanted = false;
    this.last = null;
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    if (this.child) { try { this.child.kill(); } catch (e) {} this.child = null; }
  }
  /** The window in front, or null if unknown or the last report is stale. */
  latest() { return this.last && Date.now() - this.lastAt < 20000 ? this.last : null; }
}

module.exports = { Foreground, support, linuxReason, parseXprop, unescapeX, activeId, IS_WIN, IS_LINUX };

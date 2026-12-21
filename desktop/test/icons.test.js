// Checks how a Microsoft Store / Xbox app's own logo is found (their .exe has no icon inside). Any OS.
const assert = require("assert");
const fs = require("fs"), os = require("os"), path = require("path");
const { packageLogo } = require("../icons");

const root = fs.mkdtempSync(path.join(os.tmpdir(), "hm-pkg-"));
const assets = path.join(root, "Assets");
fs.mkdirSync(assets);
fs.writeFileSync(path.join(root, "AppxManifest.xml"),
  '<Package><Properties><Logo>Assets\\StoreLogo.png</Logo></Properties><Applications><Application Executable="Minecraft.exe">' +
  '<uap:VisualElements Square150x150Logo="Assets\\Square150x150Logo.png" Square44x44Logo="Assets\\Square44x44Logo.png" /></Application></Applications></Package>');
for (const f of ["Square44x44Logo.scale-100.png", "Square44x44Logo.targetsize-48.png", "Square44x44Logo.targetsize-256.png",
  "Square44x44Logo.targetsize-256_altform-unplated.png", "Square44x44Logo.targetsize-256_contrast-black.png",
  "Square150x150Logo.scale-200.png", "StoreLogo.png"]) fs.writeFileSync(path.join(assets, f), "x");
const exeDir = path.join(root, "Bin");
fs.mkdirSync(exeDir);
const exe = path.join(exeDir, "Minecraft.exe");
fs.writeFileSync(exe, "x");

// The exe sits a folder below the manifest: we walk up to it, and pick the big, transparent, normal-contrast icon.
assert.strictEqual(path.basename(packageLogo(exe)), "Square44x44Logo.targetsize-256_altform-unplated.png");

// With only the tile logo present, that's used instead.
for (const f of fs.readdirSync(assets)) if (f.startsWith("Square44")) fs.unlinkSync(path.join(assets, f));
assert.strictEqual(path.basename(packageLogo(exe)), "Square150x150Logo.scale-200.png");

// A normal program (no manifest anywhere above it) has no package logo.
const plain = fs.mkdtempSync(path.join(os.tmpdir(), "hm-plain-"));
fs.writeFileSync(path.join(plain, "game.exe"), "x");
assert.strictEqual(packageLogo(path.join(plain, "game.exe")), null);

fs.rmSync(root, { recursive: true, force: true });
fs.rmSync(plain, { recursive: true, force: true });
console.log("icons tests passed");

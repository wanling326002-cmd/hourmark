// Stamps the Hourmark icon and version details onto Hourmark.exe without Wine.
import * as ResEdit from "resedit";
import fs from "fs";
const exe = process.argv[2] || "dist/win-unpacked/Hourmark.exe";
const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
const data = fs.readFileSync(exe);
const file = ResEdit.NtExecutable.from(data, { ignoreCert: true });
const res = ResEdit.NtExecutableResource.from(file);
const icon = ResEdit.Data.IconFile.from(fs.readFileSync("assets/icon.ico"));
const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
const groupId = groups.length ? groups[0].id : 1;
const lang = groups.length ? groups[0].lang : 1033;
ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, groupId, lang, icon.icons.map((i) => i.data));
const versions = ResEdit.Resource.VersionInfo.fromEntries(res.entries);
const vi = versions[0] || ResEdit.Resource.VersionInfo.createEmpty();
const [a, b, c] = pkg.version.split(".").map(Number);
vi.setFileVersion(a, b, c, 0, 1033);
vi.setProductVersion(a, b, c, 0, 1033);
vi.setStringValues({ lang: 1033, codepage: 1200 }, {
  FileDescription: "Hourmark", ProductName: "Hourmark", CompanyName: "Hourmark",
  LegalCopyright: "© 2026 Hourmark", OriginalFilename: "Hourmark.exe", InternalName: "Hourmark",
  FileVersion: pkg.version, ProductVersion: pkg.version
});
vi.outputToResourceEntries(res.entries);

// Declare Per-Monitor V2 DPI awareness in the app manifest. The prebuilt binary ships only the
// legacy `<dpiAware>true/pm</dpiAware>` (Per-Monitor V1); without V2, Windows bitmap-stretches the
// whole window at fractional display scales (e.g. 125%), making the entire app blurry. V2 lets the
// app render at the real scale. We inject it here because the Linux build skips electron-builder's
// own exe edit (signAndEditExecutable=false).
let dpiPatched = false;
for (const entry of res.entries) {
  if (entry.type !== 24) continue; // RT_MANIFEST
  let xml = Buffer.from(entry.bin).toString("utf8");
  if (/dpiAwareness/i.test(xml)) { dpiPatched = true; break; }
  const v2 = '<dpiAwareness xmlns="http://schemas.microsoft.com/SMI/2016/WindowsSettings">PerMonitorV2, PerMonitor</dpiAwareness>';
  if (/<dpiAware>[^<]*<\/dpiAware>/i.test(xml)) {
    xml = xml.replace(/(<dpiAware>[^<]*<\/dpiAware>)/i, `$1${v2}`);
  } else {
    // No windowsSettings present: add a full application block before </assembly>.
    const block = `<asmv3:application xmlns:asmv3="urn:schemas-microsoft-com:asm.v3"><asmv3:windowsSettings><dpiAware xmlns="http://schemas.microsoft.com/SMI/2005/WindowsSettings">true/pm</dpiAware>${v2}</asmv3:windowsSettings></asmv3:application>`;
    xml = xml.replace(/<\/assembly>\s*$/i, `${block}</assembly>`);
  }
  const buf = Buffer.from(xml, "utf8");
  entry.bin = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  dpiPatched = true;
}

res.outputResource(file);
fs.writeFileSync(exe, Buffer.from(file.generate()));
console.log("stamped", exe, "icon group", groupId, "| PerMonitorV2:", dpiPatched);

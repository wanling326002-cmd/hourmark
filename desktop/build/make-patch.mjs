// Builds the small update (dist/Hourmark-Update-<version>.exe) from the Windows build in dist/win-unpacked.
import { statSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
const here = dirname(fileURLToPath(import.meta.url));
const version = JSON.parse(readFileSync(join(here, "..", "package.json"), "utf8")).version;
const size = statSync(join(here, "..", "dist", "win-unpacked", "resources", "app.asar")).size;
execFileSync("makensis", ["-V2", `-DVERSION=${version}`, `-DASARSIZE=${size}`, "patch.nsi"], { cwd: here, stdio: "inherit" });
console.log(`small update built: Hourmark-Update-${version}.exe (app.asar ${size} bytes)`);

// Puts Hourmark's Linux launcher in front of the real program in dist/linux-unpacked:
// hourmark (the program) becomes hourmark-bin, and build/linux/hourmark (a small shell script) takes its place.
import fs from "fs";
import path from "path";
const dir = path.join("dist", "linux-unpacked");
const bin = path.join(dir, "hourmark"), real = path.join(dir, "hourmark-bin");
if (!fs.existsSync(real)) fs.renameSync(bin, real);
fs.copyFileSync(path.join("build", "linux", "hourmark"), bin);
fs.chmodSync(bin, 0o755);
fs.chmodSync(real, 0o755);
console.log("linux launcher in place:", bin, "->", real);

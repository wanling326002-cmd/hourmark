// Two-stage hardening that can't break ES modules:
//  1. esbuild minify every file (keeps import/export and exported names, mangles locals, strips comments)
//  2. files with no import/export (classic scripts) also get full javascript-obfuscator scrambling
const esbuild = require("esbuild");
const O = require("javascript-obfuscator");
const fs = require("fs");
const isModule = (s) => /(^|\n)\s*import[\s{*'"(]/.test(s) || /(^|\n)\s*export[\s{*]/.test(s) || /\bimport\s*\(/.test(s);
const obf = {
  compact: true, controlFlowFlattening: false, deadCodeInjection: false, selfDefending: false,
  debugProtection: false, identifierNamesGenerator: "mangled", renameGlobals: false,
  stringArray: true, stringArrayThreshold: 0.8, stringArrayEncoding: ["base64"], stringArrayRotate: true,
  stringArrayShuffle: true, splitStrings: false, numbersToExpressions: false, transformObjectKeys: false,
  simplify: true, unicodeEscapeSequence: false, target: process.env.OBF_TARGET || "browser"
};
const crypto = require("crypto");
for (const f of process.argv.slice(2)) {
  const src = fs.readFileSync(f, "utf8");
  const mod = isModule(src);
  let out = esbuild.transformSync(src, { minify: true, legalComments: "none", target: "es2020" }).code;
  let how = "minified (module)";
  if (!mod) { const pre = "_h" + crypto.createHash("md5").update(f).digest("hex").slice(0, 5) + "_";
    out = O.obfuscate(out, { ...obf, identifiersPrefix: pre }).getObfuscatedCode(); how = "obfuscated (classic)"; }
  fs.writeFileSync(f, out);
  const impOk = mod ? (src.match(/\bimport\b/g) || []).length === (out.match(/\bimport\b/g) || []).length : true;
  console.log(`  ${f.split("/").slice(-1)[0].padEnd(18)} ${Math.round(src.length/1024)}KB -> ${Math.round(out.length/1024)}KB  ${how}${impOk ? "" : "  !! IMPORTS CHANGED"}`);
}

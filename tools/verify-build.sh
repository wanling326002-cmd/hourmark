#!/usr/bin/env bash
# Checks a finished app build before upload: the Windows installer and the small update both carry exactly the
# built app, Windows and Linux carry the same app, the version is right, and the shipped (hardened) code parses.
#   tools/verify-build.sh 0.2.75
# Needs 7z (p7zip-full). Run after `npm run dist:from-linux` and `npm run dist:linux` in desktop/.
set -euo pipefail
V="${1:?usage: verify-build.sh <version>}"
H="$(cd "$(dirname "$0")" && pwd)"
D="$(cd "$H/../desktop/dist" && pwd)"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
ok=1; pass() { echo "  ok    $1"; }; fail() { echo "  FAIL  $1"; ok=0; }
ASAR="$D/win-unpacked/resources/app.asar"
for f in "Hourmark-Setup-$V.exe" "Hourmark-Update-$V.exe" "Hourmark-$V.AppImage" "Hourmark-$V-amd64.deb"; do [ -f "$D/$f" ] && pass "$f ($(stat -c%s "$D/$f") bytes)" || fail "missing $f"; done
(cd "$T" && mkdir i u && cd i && 7z x -y "$D/Hourmark-Setup-$V.exe" >/dev/null && cd ../u && 7z x -y "$D/Hourmark-Update-$V.exe" >/dev/null)
cmp -s "$(find "$T/i" -name app.asar -path '*resources*' | head -1)" "$ASAR" && pass "installer holds the built app" || fail "installer app.asar differs"
cmp -s "$(find "$T/u" -name app.asar | head -1)" "$ASAR" && pass "small update holds the built app" || fail "small update app.asar differs"
cmp -s "$D/linux-unpacked/resources/app.asar" "$ASAR" && pass "Windows and Linux carry the same app" || fail "Windows and Linux app.asar differ"
grep -aq "\"version\": \"$V\"" "$ASAR" && pass "version $V inside the app" || fail "version $V not found in app.asar"
node -e "require('$H/../desktop/node_modules/@electron/asar').extractAll('$ASAR','$T/x')"
n=0; for f in "$T"/x/*.js; do node --check "$f" 2>/dev/null || { fail "does not parse: $(basename "$f")"; n=1; }; done; [ $n = 0 ] && pass "main-process code parses"
for f in "$T"/x/ui/*.js; do node -e "new Function(require('fs').readFileSync('$f','utf8'))" 2>/dev/null || { fail "does not parse: ui/$(basename "$f")"; n=1; }; done; [ $n = 0 ] && pass "window code parses"
head -c 20 "$T/x/updater.js" | grep -q '^function _h' && pass "shipped code is hardened" || fail "updater.js looks readable: was the code hardened before building?"
echo "  sizes: $(node -e "const f=require('$T/x/updater.js').formatSize; console.log(['$D/Hourmark-Update-$V.exe','$D/Hourmark-Setup-$V.exe'].map(p=>require('path').basename(p)+' '+f(require('fs').statSync(p).size)).join(', '))")"
[ $ok = 1 ] && echo "RESULT PASS" || { echo "RESULT FAIL"; exit 1; }

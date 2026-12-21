// Checks which seasonal look each date gets.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
// seasons.js is a plain browser script; load it the way a CommonJS file would be.
const mod = { exports: {} };
new Function("module", readFileSync(new URL("../public/seasons.js", import.meta.url), "utf8"))(mod);
const S = mod.exports;
const d = (s) => new Date(s + "T12:00:00");

test("Easter and Thanksgiving dates", () => {
  const iso = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
  assert.equal(iso(S.easterSunday(2026)), "2026-04-05");
  assert.equal(iso(S.easterSunday(2027)), "2027-03-28");
  assert.equal(iso(S.easterSunday(2024)), "2024-03-31");
  assert.equal(iso(S.thanksgiving(2026)), "2026-11-26");
  assert.equal(iso(S.thanksgiving(2027)), "2027-11-25");
});

test("holidays on their dates, seasons in between (northern)", () => {
  const cases = {
    "2026-01-01": "newyear", "2026-01-02": "winter", "2026-02-14": "valentines", "2026-02-15": "winter", "2026-03-17": "stpatricks",
    "2026-03-19": "winter", "2026-03-20": "spring", "2026-04-03": "easter", "2026-04-06": "easter", "2026-04-07": "spring",
    "2026-06-21": "summer", "2026-07-04": "july4", "2026-07-05": "summer", "2026-09-22": "autumn", "2026-10-24": "autumn",
    "2026-10-25": "halloween", "2026-10-31": "halloween", "2026-11-01": "autumn", "2026-11-26": "thanksgiving", "2026-11-29": "thanksgiving",
    "2026-11-30": "autumn", "2026-12-01": "christmas", "2026-12-19": "christmas", "2026-12-20": "christmas", "2026-12-26": "christmas", "2026-12-27": "winter", "2026-12-31": "newyear"
  };
  for (const [date, want] of Object.entries(cases)) assert.equal(S.forDate(d(date), "north"), want, date);
});

test("southern hemisphere flips the seasons, not the holidays", () => {
  assert.equal(S.forDate(d("2026-07-15"), "south"), "winter");
  assert.equal(S.forDate(d("2027-01-15"), "south"), "summer");
  assert.equal(S.forDate(d("2026-12-25"), "south"), "christmas");
});

test("owner settings: automatic, one theme (until a date), off", () => {
  assert.equal(S.resolve({ mode: "auto" }, d("2026-12-25")), "christmas");
  assert.equal(S.resolve({ mode: "off" }, d("2026-12-25")), null);
  assert.equal(S.resolve({ mode: "fixed", theme: "summer" }, d("2026-12-25")), "summer");
  assert.equal(S.resolve({ mode: "fixed", theme: "summer", until: "2026-12-25" }, d("2026-12-25")), "summer", "the end date itself still counts");
  assert.equal(S.resolve({ mode: "fixed", theme: "summer", until: "2026-12-24" }, d("2026-12-25")), "christmas", "after the end date, back to automatic");
  assert.equal(S.resolve({ mode: "fixed", theme: "nonsense" }, d("2026-08-01")), "summer");
  assert.equal(S.resolve(null, d("2026-08-01")), "summer");
});

test("every day of the year gets a known look", () => {
  for (let t = new Date(2026, 0, 1); t.getFullYear() === 2026; t = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1)) assert.ok(S.THEMES[S.forDate(t, "north")]);
});

// Sample account for previews and screenshots (only used when HOURMARK_DEMO is set). Nothing leaves the computer.
const crypto = require("crypto");
const MIN = 60000, DAY = 86400000;

// sample plate choices for the demo owner: their own two, then the ten (Verdant earned at I, Frostbound III in progress)
function demoChoices() {
  const owner = (process.env.HOURMARK_DEMO_ROLE || "member") === "owner";
  const out = [{ id: "none", title: "", division: "", none: true }, ...(owner ? [{ id: "hq", title: "HQ.", division: "No.1", owner: true }, { id: "nova", title: "HQ.", division: "No.1", owner: true }] : [])];
  [["games", [["Verdant", "bloom"], ["Frostbound", "frost"], ["Ember", "ember"], ["Starfall", "crescent"], ["Abyssal", "sigil"]], 2, "III"], ["study", [["Apprentice", "lantern"], ["Scholar", "tome"], ["Adept", "hourglass"], ["Sage", "astrolabe"], ["Luminary", "laurel"]], 0, ""]]
    .forEach(([ladder, tiers, at, div]) => tiers.forEach(([title, id], i) => { if (owner || i + 1 <= at) out.push({ id, ladder, title, division: i + 1 < at ? "I" : i + 1 === at ? div : "", earned: i + 1 <= at }); }));
  return out;
}
function api(tokens) {
  const remote = new Map();
  const mode = process.env.HOURMARK_DEMO;
  if (mode !== "signedout" && !tokens.load()) tokens.save({ accessToken: "demo", refreshToken: "demo", expiresAt: Date.now() + 3600e3 });
  // A seeded random so every preview looks the same.
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const add = (c, title, s, m, source = "timer") => { const id = crypto.randomUUID(); remote.set(id, { id, c, title, s, e: s + m * MIN, m, running: false, source }); };
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const games = ["Elden Ring", "Hades II", "Forza Horizon 5", "Stardew Valley", "Counter-Strike 2"];
  for (let d = 364; d >= 0; d--) {
    const day = today.getTime() - d * DAY;
    if (d === 0) {
      add("study", "Organic chemistry", day + 9 * 3600e3 + 10 * MIN, 52);
      add("focus", "Portfolio site", day + 10 * 3600e3 + 30 * MIN, 85);
      add("youtube", "Veritasium", day + 13 * 3600e3, 18, "quick");
      add("study", "Spanish", day + 15 * 3600e3 + 15 * MIN, 30, "quick");
      add("series", "Severance", day + 17 * 3600e3 + 40 * MIN, 47);
      continue;
    }
    // a quieter stretch in the summer, so the year view has some shape
    const quiet = d > 150 && d < 200 ? 0.35 : 1;
    if (rnd() < 0.85 * quiet) add("study", ["Organic chemistry", "Spanish", "Statistics"][Math.floor(rnd() * 3)], day + (8 + rnd() * 3) * 3600e3, Math.round(30 + rnd() * 90));
    if (rnd() < 0.7) add("focus", ["Portfolio site", "Thesis draft", "Reading"][Math.floor(rnd() * 3)], day + (11 + rnd() * 3) * 3600e3, Math.round(40 + rnd() * 110));
    if (rnd() < 0.6) add("gaming", games[Math.floor(rnd() * rnd() * games.length)], day + (19 + rnd() * 2) * 3600e3, Math.round(35 + rnd() * 140), rnd() < 0.8 ? "desktop" : "manual");
    if (rnd() < 0.5) add("series", ["Severance", "The Bear", "Shogun"][Math.floor(rnd() * 3)], day + (21 + rnd()) * 3600e3, Math.round(25 + rnd() * 60));
    if (rnd() < 0.55) add("youtube", ["Veritasium", "Kurzgesagt", "Linus Tech Tips"][Math.floor(rnd() * 3)], day + (13 + rnd() * 4) * 3600e3, Math.round(8 + rnd() * 35), "quick");
  }
  for (let y = 0; y < 30; y++) add("gaming", games[y % games.length], today.getTime() - (90 + y * 6) * DAY + 20 * 3600e3, Math.round(40 + rnd() * 100), "desktop");
  // A 25-minute block started on the website half an hour ago: the app should end it at 25 minutes.
  if (mode === "block") remote.set("blk", { id: "blk", c: "focus", title: "Website block", s: Date.now() - 30 * MIN, e: null, m: 0, running: true, source: "timer", planned: 25 });
  if (mode === "timer") remote.set("run", { id: "run", c: "focus", title: "Thesis draft", s: Date.now() - 23 * MIN - 14000, e: null, m: 0, running: true, source: "timer" });

  const later = () => new Promise((r) => setTimeout(r, 40));
  const profile = { goal: 90 };
  let failedOnce = false;
  return {
    signedIn: () => { const t = tokens.load(); return !!(t && t.refreshToken); },
    async me() { await later(); return { name: "Alex", email: "alex@example.com" }; },
    async sessionsFor(since) { await later(); return [...remote.values()].filter((r) => r.s >= since || r.c === "gaming" || r.running).map((r) => ({ ...r })); },
    async sessionsBetween(from, to) { await later(); return [...remote.values()].filter((r) => r.s >= from && r.s < to && r.c !== "gaming" && !r.running).map((r) => ({ ...r })); },
    async insert(r) { await later(); const id = crypto.randomUUID(); remote.set(id, { ...r, id }); return id; },
    async patch(id, r) { await later(); remote.set(id, { ...r, id }); },
    async remove(id) { await later(); remote.delete(id); },
    async profile() { await later(); return { id: "p", goal: profile.goal, goals: profile.goals || "", library: profile.library || JSON.stringify({ "elden ring": { s: "playing", h: 60 }, "hades ii": { s: "finished", h: 25 }, "counter-strike 2": { s: "dropped" } }), photo: "", theme: "" }; },
    // HOURMARK_DEMO_SAVEFAIL=1: the first save of weekly goals fails, as if offline (for checking they aren't lost).
    async saveProfile(f) { await later(); if (f.goals && process.env.HOURMARK_DEMO_SAVEFAIL && !failedOnce) { failedOnce = true; throw new Error("offline"); } Object.assign(profile, f); },
    // HOURMARK_DEMO_ROLE=owner|admin shows a verified badge in previews; the default is a plain member.
    async role() { await later(); const role = process.env.HOURMARK_DEMO_ROLE || "member"; const badges = role === "owner" ? ["crown", ...(profile.badges || [])] : role === "admin" ? ["blue"] : []; return { role, name: "Alex", badge: badges[0] || null, badges, premium: true, ...(true ? { plate: profile.plate || process.env.HOURMARK_DEMO_PLATE || (role === "owner" ? "hq" : "none"), plateText: profile.plateText || (({ title, division }) => ({ title, division }))(demoChoices().find((x) => x.id === (profile.plate || process.env.HOURMARK_DEMO_PLATE || "hq")) || { title: "HQ.", division: "No.1" }) } : {}) }; },
    async setMyPlate(site, plate) { await later(); const c = demoChoices().find((x) => x.id === plate) || { title: "HQ.", division: "No.1" }; profile.plate = plate; profile.plateText = { title: c.title, division: c.division }; return { plate, title: c.title, division: c.division }; },
    async setMyBadge(site, badges) { await later(); profile.badges = badges; return { badge: "crown", badges: ["crown", ...badges] }; },
    // premium rank plates (owner only), with sample hours
    async ranks() {
      await later();
      const T = (l) => l.map(([title, plate, ...at]) => ({ title, plate, at }));
      return { premium: true, choices: demoChoices(), plate: (() => { const id = profile.plate || process.env.HOURMARK_DEMO_PLATE || ((process.env.HOURMARK_DEMO_ROLE || "member") === "owner" ? "hq" : "none"), c = demoChoices().find((x) => x.id === id) || {}; return { id, title: c.title || "", division: c.division || "" }; })(),
        games: { ladder: "games", label: "Game rank", ranked: true, hours: 137.5, tier: 2, title: "Frostbound", division: "III", plate: "frost", name: "Frostbound III", top: false, next: { title: "Frostbound", division: "II", at: 175 }, progress: .5 },
        study: { ladder: "study", label: "Study rank", ranked: false, hours: 3.2, next: { title: "Apprentice", division: "III", at: 5 }, progress: .64 },
        ladders: { games: { label: "Game rank", tiers: T([["Verdant", "bloom", 10, 25, 50], ["Frostbound", "frost", 100, 175, 250], ["Ember", "ember", 400, 600, 800], ["Starfall", "crescent", 1100, 1500, 2000], ["Abyssal", "sigil", 2750, 3750, 5000]]) },
          study: { label: "Study rank", tiers: T([["Apprentice", "lantern", 5, 15, 30], ["Scholar", "tome", 60, 100, 150], ["Adept", "hourglass", 225, 325, 450], ["Sage", "astrolabe", 600, 800, 1000], ["Luminary", "laurel", 1300, 1650, 2000]]) } } };
    }
  };
}

function seed(data, playing) {
  if (process.env.HOURMARK_DEMO === "playing") playing.set("Elden Ring", { name: "Elden Ring", source: "Steam", startedAt: Date.now() - (Number(process.env.HOURMARK_DEMO_PLAYED) || 47) * MIN - 9000, lastSeen: Date.now() });
  data.sessions = []; data.outbox = [];
}

// HOURMARK_DEMO_ICONS: a folder of sample pictures named after the games, for previews of game pictures.
const pics = process.env.HOURMARK_DEMO_ICONS;
const library = ["Counter-Strike 2", "Elden Ring", "Forza Horizon 5", "Hades II", "Stardew Valley"].map((name, i) => ({ name, source: i === 2 ? "Xbox" : i === 3 ? "Epic" : "Steam", image: pics ? require("path").join(pics, name + ".png") : null }));

module.exports = { api, seed, library };

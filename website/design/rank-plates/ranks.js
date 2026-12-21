/* Hourmark plate ranks: PREVIEW ONLY, not served, not released.
   Two ladders, one for games and one for study, each of five tiers with three divisions (III, II, I).
   A member's rank comes from their lifetime hours in that ladder; each tier has its own plate.
   These ranks are for the premium plates only. The owner's own plate ("HQ. No.1") is separate and never ranked.

   What counts, so ranks stay honest:
   - Only time Hourmark measured itself: games it detected ("desktop") and timers ("timer").
     Time typed in by hand ("manual") or quick-logged ("quick") does not count, because it can't be checked.
   - One session counts for at most 12 hours (a timer left running overnight).
   - One day counts for at most 16 hours per ladder.
   - Sessions that overlap count once.
   Approved by the owner on 20 December 2026.
   Works with both session shapes: the account's ({ category, minutes, startedAt, running, source })
   and the app's ({ c, m, s, running, source }). */
(function (root) {
  "use strict";
  const MIN = 60000, HOUR = 3600000;
  const SESSION_CAP_H = 12, DAY_CAP_H = 16;
  const COUNTED = new Set(["desktop", "timer"]);

  // [title, plate style, hours for III, II, I]
  const LADDERS = {
    games: { label: "Game rank", categories: ["gaming"], tiers: [
      ["Verdant", "bloom", 10, 25, 50],
      ["Frostbound", "frost", 100, 175, 250],
      ["Ember", "ember", 400, 600, 800],
      ["Starfall", "crescent", 1100, 1500, 2000],
      ["Abyssal", "sigil", 2750, 3750, 5000]] },
    study: { label: "Study rank", categories: ["study"], tiers: [
      ["Apprentice", "lantern", 5, 15, 30],
      ["Scholar", "tome", 60, 100, 150],
      ["Adept", "hourglass", 225, 325, 450],
      ["Sage", "astrolabe", 600, 800, 1000],
      ["Luminary", "laurel", 1300, 1650, 2000]] },
  };
  const DIV = ["III", "II", "I"];

  const toMs = (v) => { if (v == null) return null; if (typeof v === "number") return v; const x = typeof v === "string" ? v : (v.$date || v); const t = new Date(x).getTime(); return isNaN(t) ? null : t; };
  const dayKey = (t) => { const d = new Date(t); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); };

  /** Counted hours for one ladder. */
  function hoursFrom(sessions, ladder, now) {
    const L = LADDERS[ladder]; if (!L) throw new Error("unknown ladder: " + ladder);
    now = now == null ? Date.now() : now;
    // overlapping sessions count once (nobody plays two hours in one hour), then each day is capped
    const spans = [];
    for (const s of sessions || []) {
      if (!s) continue;
      const cat = s.category != null ? s.category : s.c;
      if (!L.categories.includes(cat) || !COUNTED.has(s.source)) continue;
      const start = toMs(s.startedAt != null ? s.startedAt : s.s);
      let m = Number(s.minutes != null ? s.minutes : s.m) || 0;
      if (!m && s.running && start) m = Math.max(0, (now - start) / MIN);
      if (!(m > 0) || !start || start > now) continue;
      spans.push([start, Math.min(start + Math.min(m / 60, SESSION_CAP_H) * HOUR, now)]);
    }
    spans.sort((a, b) => a[0] - b[0]);
    const merged = [];
    for (const sp of spans) { const last = merged[merged.length - 1]; if (last && sp[0] <= last[1]) last[1] = Math.max(last[1], sp[1]); else merged.push(sp.slice()); }
    const perDay = new Map();
    for (const [a, b] of merged) perDay.set(dayKey(a), (perDay.get(dayKey(a)) || 0) + (b - a) / HOUR);
    let total = 0;
    for (const h of perDay.values()) total += Math.min(h, DAY_CAP_H);
    return Math.round(total * 100) / 100;
  }

  /** The rank for a number of hours: null below the first step. */
  function rankFor(hours, ladder) {
    const L = LADDERS[ladder]; if (!L) throw new Error("unknown ladder: " + ladder);
    const steps = [];
    L.tiers.forEach(([title, plate, ...at], t) => at.forEach((h, d) => steps.push({ tier: t + 1, title, plate, division: DIV[d], at: h })));
    let i = -1; while (i + 1 < steps.length && hours >= steps[i + 1].at) i++;
    const next = steps[i + 1] || null;
    if (i < 0) return { ladder, label: L.label, ranked: false, hours, next: { title: next.title, division: next.division, at: next.at }, progress: Math.min(1, hours / next.at) };
    const cur = steps[i];
    return {
      ladder, label: L.label, ranked: true, hours,
      tier: cur.tier, title: cur.title, division: cur.division, plate: cur.plate, name: `${cur.title} ${cur.division}`,
      top: !next,
      next: next ? { title: next.title, division: next.division, at: next.at } : null,
      progress: next ? Math.max(0, Math.min(1, (hours - cur.at) / (next.at - cur.at))) : 1,
    };
  }

  const rankOf = (sessions, ladder, now) => rankFor(hoursFrom(sessions, ladder, now), ladder);

  root.HMRanks = { LADDERS, hoursFrom, rankFor, rankOf, rules: { counted: [...COUNTED], sessionCapHours: SESSION_CAP_H, dayCapHours: DAY_CAP_H } };
  if (typeof module !== "undefined" && module.exports) module.exports = root.HMRanks;
})(typeof window !== "undefined" ? window : globalThis);

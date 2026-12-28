// Gentle reminders while playing. Nothing is ever blocked or closed: Hourmark only says something, once.
//  - Break reminder: after a long stretch of one game (2 hours by default), and again after each further
//    stretch. Time away from the game (see "Don't count time away") starts a fresh stretch.
//  - Late-night note: one note a night if a game is still open after a chosen hour. Off until turned on.
const MIN = 60000;
const BREAK_CHOICES = [60, 90, 120, 180];
const NIGHT_CHOICES = [22, 23, 0, 1];
const MORNING = 5; // the night ends at 05:00

/** How many break reminders this stretch has earned so far (0 before the first). */
function breaksEarned(startedAt, now, every) {
  const m = BREAK_CHOICES.includes(every) ? every : 120;
  return Math.max(0, Math.floor((now - startedAt) / (m * MIN)));
}
/** The game to remind about now, or null: the one with a reminder earned and not yet shown. */
function breakDue(games, now, every) {
  for (const g of games) {
    if (g.away) continue;
    const n = breaksEarned(g.startedAt, now, every);
    if (n >= 1 && (g.breaksShown || 0) < n) return { game: g, count: n };
  }
  return null;
}
/** Is it "late" at this moment, for a chosen hour (22, 23, 0 or 1)? Late lasts until 05:00. */
function isLate(now, hour) {
  const h = new Date(now).getHours(), at = NIGHT_CHOICES.includes(hour) ? hour : 23;
  return at >= 12 ? h >= at || h < MORNING : h >= at && h < MORNING;
}
/** Which night this is (the date it started, so 01:00 still belongs to the evening before). */
function nightKey(now) { return new Date(now - MORNING * 3600e3).toDateString(); }
/** The night to send a note for now, or null if it isn't late or the note was already sent. */
function nightDue(now, hour, lastKey) {
  if (!isLate(now, hour)) return null;
  const k = nightKey(now);
  return k === lastKey ? null : k;
}
const hourText = (h) => String(h).padStart(2, "0") + ":00";

module.exports = { breaksEarned, breakDue, isLate, nightKey, nightDue, hourText, BREAK_CHOICES, NIGHT_CHOICES };

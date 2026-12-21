// Checks automatic tracking: what's recognised, and how sessions start and end (runs on any OS).
const assert = require("assert");
const { matchWindow, AutoTracker, catalog } = require("../activity");

const ALL_ON = { on: { youtube: true, series: true, study: true, focus: true } };
const m = (proc, title, s = ALL_ON) => { const r = matchWindow({ proc, title }, s); return r && `${r.cat}:${r.name}`; };

// Browsers: the site name is its own part of the tab title.
assert.strictEqual(m("chrome", "How rockets work - YouTube - Google Chrome"), "youtube:YouTube");
assert.strictEqual(m("msedge", "YouTube - Profile 1 - Microsoft Edge"), "youtube:YouTube");
assert.strictEqual(m("firefox", "Stranger Things | Netflix — Mozilla Firefox"), "series:Netflix");
assert.strictEqual(m("chrome", "Watch Bluey | Disney+ - Google Chrome"), "series:Disney+");
assert.strictEqual(m("brave", "Biology flashcards | Quizlet - Brave"), "study:Quizlet");
assert.strictEqual(m("chrome", "Essay draft - Google Docs - Google Chrome"), "focus:Google Docs");
// Words inside a title don't count: only the site's own part does.
assert.strictEqual(m("chrome", "Why I stopped watching YouTube videos - Medium - Google Chrome"), null);
assert.strictEqual(m("chrome", "Mad Max: Fury Road - IMDb - Google Chrome"), null);
assert.strictEqual(m("chrome", "Max - Google Chrome"), "series:Max");
// Apps, by program name.
assert.strictEqual(m("Code.exe", "main.js - hourmark - Visual Studio Code"), "focus:VS Code");
assert.strictEqual(m("WINWORD", "Essay.docx - Word"), "focus:Word");
assert.strictEqual(m("anki", "User 1 - Anki"), "study:Anki");
// Store apps show their name as the window title.
assert.strictEqual(m("ApplicationFrameHost", "Netflix"), "series:Netflix");
assert.strictEqual(m("ApplicationFrameHost", "Some other app"), null);
// A site name in a non-browser program's title isn't a website.
assert.strictEqual(m("notepad", "notes about YouTube - Notepad"), null);
assert.strictEqual(m("explorer", ""), null);
assert.strictEqual(matchWindow(null, ALL_ON), null);

// Off unless turned on, per category; single sites can be turned off; your own additions work.
assert.strictEqual(m("chrome", "Cats - YouTube - Google Chrome", {}), null);
assert.strictEqual(m("chrome", "Cats - YouTube - Google Chrome", { on: { series: true } }), null);
assert.strictEqual(m("Code", "x - Visual Studio Code", { on: { focus: true }, off: ["vscode"] }), null);
const mine = { on: { study: true, focus: true }, custom: [{ id: "c1", cat: "study", kind: "site", value: "Moodle", name: "Moodle" }, { id: "c2", cat: "focus", kind: "app", value: "Scrivener.exe", name: "Scrivener" }] };
assert.strictEqual(m("chrome", "Week 4 quiz - Moodle - Google Chrome", mine), "study:Moodle");
assert.strictEqual(m("scrivener", "Novel - Scrivener", mine), "focus:Scrivener");
assert.strictEqual(m("chrome", "Week 4 quiz - Moodle - Google Chrome", { on: { focus: true }, custom: mine.custom }), null, "custom entries follow their category's switch");

// Sessions.
const MIN = 60000;
const closed = [];
const t = new AutoTracker({ onClose: (s) => closed.push(s) });
const yt = { key: "youtube", cat: "youtube", name: "YouTube" }, code = { key: "vscode", cat: "focus", name: "VS Code" };
t.update(0, code);
t.update(10 * MIN, code);
t.update(11 * MIN, null);                   // a quick look elsewhere
t.update(12 * MIN, code);                   // back: same session
assert.strictEqual(closed.length, 0);
t.update(13 * MIN, yt);                     // switching activities ends the previous one at its last sighting
assert.deepStrictEqual(closed.pop(), { cat: "focus", name: "VS Code", start: 0, end: 12 * MIN });
t.update(20 * MIN, yt, { idleSeconds: 900 }); // watching a video without touching anything still counts
assert.strictEqual(t.snapshot().lastSeen, 20 * MIN);
t.update(22 * MIN, null);                   // not seen for 2 minutes > 90 s grace for YouTube
assert.deepStrictEqual(closed.pop(), { cat: "youtube", name: "YouTube", start: 13 * MIN, end: 20 * MIN });
// Away from the keyboard during focus: ends at the moment you stopped.
t.update(30 * MIN, code);
t.update(40 * MIN, code, { idleSeconds: 60 });
t.update(45 * MIN, code, { idleSeconds: 360 });
assert.deepStrictEqual(closed.pop(), { cat: "focus", name: "VS Code", start: 30 * MIN, end: 39 * MIN });
assert.strictEqual(t.snapshot(), null);
// A timer you started yourself, a locked screen or pausing: stops right away, no double counting.
t.update(50 * MIN, code);
t.update(55 * MIN, code);
t.update(56 * MIN, code, { blocked: true });
assert.deepStrictEqual(closed.pop(), { cat: "focus", name: "VS Code", start: 50 * MIN, end: 55 * MIN });
// Restoring after a restart, then quitting.
const t2 = new AutoTracker({ onClose: (s) => closed.push(s), restore: { key: "netflix", cat: "series", name: "Netflix", start: 100, lastSeen: 5000 } });
t2.flush();
assert.deepStrictEqual(closed.pop(), { cat: "series", name: "Netflix", start: 100, end: 5000 });

// Turning off what's being counted ends it right away (no grace period).
const t3 = new AutoTracker({ onClose: (s) => closed.push(s) });
t3.update(0, code); t3.update(5 * MIN, code);
t3.revalidate({ on: { focus: true }, off: [] });
assert.strictEqual(closed.length, 0, "still allowed: keeps going");
t3.revalidate({ on: { focus: true }, off: ["vscode"] });
assert.deepStrictEqual(closed.pop(), { cat: "focus", name: "VS Code", start: 0, end: 5 * MIN });
t3.update(6 * MIN, yt); t3.revalidate({ on: { focus: true } });
assert.strictEqual(closed.pop().name, "YouTube", "category turned off");

// Seen again only after a long gap (sleep, a crash, Hourmark closed): the gap is never counted.
const t4 = new AutoTracker({ onClose: (s) => closed.push(s), restore: { key: "vscode", cat: "focus", name: "VS Code", start: 0, lastSeen: 10 * MIN } });
t4.update(5 * 24 * 60 * MIN, code); // five days later, VS Code is in front again
assert.deepStrictEqual(closed.pop(), { cat: "focus", name: "VS Code", start: 0, end: 10 * MIN }, "the old session ends when it was last seen");
assert.strictEqual(t4.snapshot().start, 5 * 24 * 60 * MIN, "a fresh session starts now");
t4.update(5 * 24 * 60 * MIN + 2 * MIN, code);
assert.strictEqual(t4.snapshot().start, 5 * 24 * 60 * MIN, "short gaps still continue the same session");

// The list shown in settings covers all four categories.
assert.deepStrictEqual(catalog().map((c) => c.cat), ["youtube", "series", "study", "focus"]);
console.log("activity tests passed");

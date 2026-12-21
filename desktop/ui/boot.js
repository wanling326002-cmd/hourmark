// The start-up screen: the logo draws itself, a slim bar glides along, then the screen fades away and
// Today eases in. Only transform and opacity move, and the bar runs as a Web Animation, so the graphics
// chip keeps it smooth even while the app is busy getting ready.
//
// The bar style was picked by recording the screen frame by frame during start-up (normal speed, and
// with the processor slowed 4x and 20x) and comparing five styles. This one ("glide") never stopped for
// more than about 3 frames, never went backwards and never jumped: it follows one smooth curve
// p(t) = 0.97 x (1 - e^(-t / 0.52 s)), so it is well along by the time the logo has drawn and
// still visibly easing forward if start-up takes longer; when ready it finishes from exactly where it is.
(function () {
  const boot = document.getElementById("boot");
  if (!boot) return;
  const fill = boot.querySelector(".boot-bar i"), cap = boot.querySelector(".boot-bar .cap");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const t0 = performance.now();
  const MIN_SHOW = reduce ? 0 : 560; // long enough for the logo to finish drawing (about 0.56 s), never a flash
  const marks = {};                  // when each start-up step happened (for checks)
  let doneAt = 0;

  const curve = (t) => 0.97 * (1 - Math.exp(-Math.max(0, t) / 520));
  const DUR = 6000, DELAY = 120;
  let glide = null;
  if (fill.animate && !reduce) {
    const frames = [];
    for (let i = 0; i <= 60; i++) frames.push({ offset: i / 60, transform: `scaleX(${curve((i / 60) * DUR).toFixed(4)})` });
    glide = fill.animate(frames, { duration: DUR, delay: DELAY, easing: "linear", fill: "both" }); // starts as the bar fades in
  }
  // Where the bar is, from its own clock.
  const barNow = () => (glide && glide.currentTime != null ? curve(Math.min(DUR, glide.currentTime - DELAY)) : 0);

  function step(name) { if (!marks[name]) marks[name] = Math.round(performance.now() - t0); }
  function done() {
    if (doneAt) return;
    doneAt = performance.now();
    marks.ready = Math.round(doneAt - t0);
    setTimeout(() => {
      boot.classList.add("complete");
      // The finish is a second layer that starts a little behind the bar and overtakes it. What you see is
      // whichever is further along, so the bar can only ever move forward, even when the app is very busy.
      if (reduce || !cap.animate) fill.style.transform = "scaleX(1)";
      else cap.animate([{ transform: `scaleX(${Math.max(0, barNow() - 0.04)})` }, { transform: "scaleX(1)" }], { duration: 380, easing: "cubic-bezier(.3,.5,.3,1)", fill: "forwards" });
      // The full bar rests for a moment, then the screen fades and Today eases in underneath.
      setTimeout(() => {
        boot.classList.add("gone");
        document.body.classList.remove("booting");
        marks.hidden = Math.round(performance.now() - t0);
        // Stop every animation the screen started before removing it, so nothing keeps ticking afterwards.
        setTimeout(() => { boot.getAnimations({ subtree: true }).forEach((a) => a.cancel()); if (glide) glide.cancel(); boot.remove(); }, 450);
      }, reduce ? 0 : 160);
    }, Math.max(0, MIN_SHOW - (doneAt - t0)));
  }
  window.HMBoot = { step, done, marks };
  step("html");
})();

// Small motion helpers that keep the app calm and smooth:
//  - morph(): updates a part of the screen by changing only what's different, so things that stay on
//    screen keep their place (no re-played entrances, bars glide to new lengths, focus and typing are kept)
//  - glide(): a highlight that slides to the chosen item (sidebar, choice buttons)
//  - closeDialog(): dialogs leave as softly as they arrive
// Only transform and opacity animate where possible, so the graphics chip does the work.
(function () {
  const reduce = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const KEEP = "data-motion"; // elements added by these helpers; morph() leaves them alone

  // A number that changed gets a tiny lift so the eye notices without anything flashing.
  const NUMBERY = /\d/;
  function bump(el) {
    if (!el || reduce() || el.closest("[data-clock],[data-clockplain]")) return;
    el.classList.remove("hm-bump"); void el.offsetWidth; el.classList.add("hm-bump");
  }

  function patch(a, b) {
    if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName) { a.replaceWith(b); return; }
    if (a.nodeType === 3 || a.nodeType === 8) {
      if (a.nodeValue !== b.nodeValue) {
        const wasNum = NUMBERY.test(a.nodeValue) && a.nodeValue.trim().length <= 14;
        a.nodeValue = b.nodeValue;
        if (wasNum && a.parentElement && a.parentElement.matches("strong,b,.t,[data-total],.num")) bump(a.parentElement);
      }
      return;
    }
    if (a.nodeType !== 1) return;
    // Something genuinely new (a different card, a different row) is swapped in, so it gets its entrance.
    const ka = a.getAttribute("data-key"), kb = b.getAttribute("data-key");
    if (ka !== kb) { a.replaceWith(b); return; }
    for (const { name } of [...a.attributes]) if (!b.hasAttribute(name) && name !== KEEP && name !== "class") a.removeAttribute(name);
    for (const { name, value } of [...b.attributes]) {
      if (name === "class") continue;
      if (a.getAttribute(name) !== value) a.setAttribute(name, value);
    }
    // classes: keep the ones these helpers added (hm-*), take the rest from the new markup
    const want = (b.getAttribute("class") || "").split(/\s+/).filter(Boolean);
    const mine = [...a.classList].filter((c) => c.startsWith("hm-"));
    const next = [...new Set([...want, ...mine])].join(" ");
    if ((a.getAttribute("class") || "") !== next) { if (next) a.setAttribute("class", next); else a.removeAttribute("class"); }
    // a field the person is typing in keeps what they typed
    if (a.tagName === "INPUT" || a.tagName === "TEXTAREA" || a.tagName === "SELECT") return;
    patchChildren(a, b);
  }
  function patchChildren(a, b) {
    const ac = [...a.childNodes].filter((n) => !(n.nodeType === 1 && n.hasAttribute(KEEP)));
    const bc = [...b.childNodes];
    for (let i = 0; i < bc.length; i++) { if (i < ac.length) patch(ac[i], bc[i]); else a.appendChild(bc[i]); }
    for (let i = bc.length; i < ac.length; i++) ac[i].remove();
  }
  const tpl = document.createElement("template");
  function morph(el, html) {
    if (!el) return;
    if (!el.firstChild || el._fresh) { el.innerHTML = html; el._fresh = false; return; }
    tpl.innerHTML = html;
    patchChildren(el, tpl.content);
  }

  // A highlight that slides between items. container: the row/column; selector: the chosen item.
  function glide(container, selector, cls) {
    if (!container) return;
    let pill = container.querySelector(`:scope > .${cls}`);
    const target = container.querySelector(selector);
    if (!target || !target.offsetParent) { if (pill) pill.style.opacity = "0"; return; }
    if (!pill) {
      pill = document.createElement("span"); pill.className = cls; pill.setAttribute(KEEP, ""); pill.setAttribute("aria-hidden", "true");
      container.prepend(pill); container.classList.add("hm-has-pill");
      pill._placed = false;
    }
    const x = target.offsetLeft, y = target.offsetTop, w = target.offsetWidth, h = target.offsetHeight;
    const style = target.getAttribute("style") || "";
    const nc = /--nc:([^;]+)/.exec(style);
    if (nc) pill.style.setProperty("--nc", nc[1]);
    const same = pill._x === x && pill._y === y && pill._w === w && pill._h === h;
    if (same) return;
    if (!pill._placed || reduce()) pill.style.transition = "none";
    pill.style.width = w + "px"; pill.style.height = h + "px";
    pill.style.transform = `translate(${x}px, ${y}px)`;
    pill.style.opacity = "1";
    pill._x = x; pill._y = y; pill._w = w; pill._h = h;
    if (!pill._placed || reduce()) { void pill.offsetWidth; pill.style.transition = ""; pill._placed = true; }
  }
  // every set of choice buttons inside root gets a sliding highlight
  function segs(root) { (root || document).querySelectorAll(".seg").forEach((s) => glide(s, '[aria-checked="true"]', "seg-pill")); }

  function closeDialog(d, after) {
    if (!d || !d.open) return;
    if (reduce()) { d.close(); if (after) after(); return; }
    d.classList.add("hm-closing");
    let done = false;
    const end = () => { if (done) return; done = true; d.classList.remove("hm-closing"); d.close(); if (after) after(); };
    d.addEventListener("animationend", end, { once: true });
    setTimeout(end, 220);
  }

  window.HMMotion = { morph, glide, segs, closeDialog, bump };
})();

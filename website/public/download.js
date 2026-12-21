// Download page: shows the visitor's system first (Windows or Linux), lets them switch, and after a download
// starts points them to the install steps.
(function () {
  var main = document.querySelector(".dl-main"), toast = document.getElementById("dl-toast"), steps = document.getElementById("install");
  if (!main) return;
  var ua = navigator.userAgent || "";
  var detected = /Linux|X11/.test(ua) && !/Android|CrOS/.test(ua) ? "linux" : "win";
  var setOs = function (os) { main.setAttribute("data-os", os === "linux" ? "linux" : "win"); };
  setOs(location.hash === "#linux" ? "linux" : location.hash === "#windows" ? "win" : detected);
  document.addEventListener("click", function (e) {
    var sw = e.target.closest("[data-os-switch]");
    if (!sw) return;
    e.preventDefault();
    var os = sw.getAttribute("data-os-switch");
    setOs(os);
    if (history.replaceState) history.replaceState(null, "", os === "linux" ? "#linux" : "#windows");
  });
  if (!toast || !steps) return;
  var timer;
  document.querySelectorAll("[data-dl]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      toast.innerHTML = main.getAttribute("data-os") === "linux"
        ? 'Your download is starting. Next: extract the zip and double-click <strong>Hourmark</strong>. <a href="#install">See the steps</a>'
        : 'Your download is starting. Next: open the zip and run <strong>Hourmark-Setup</strong>. <a href="#install">See the steps</a>';
      toast.classList.add("on");
      clearTimeout(timer);
      timer = setTimeout(function () { toast.classList.remove("on"); }, 9000);
      setTimeout(function () {
        var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
        steps.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
        steps.classList.remove("flash"); void steps.offsetWidth; steps.classList.add("flash");
      }, 700);
    });
  });
  toast.addEventListener("click", function (e) {
    if (e.target.closest("a")) { toast.classList.remove("on"); steps.focus({ preventScroll: true }); }
  });
})();

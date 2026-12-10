// Astrid-Core design kit: optional script for the CRT power-on (.ac-power, effects.css).
// Include once: <script src="/materials/design-kit/astrid-core.js" defer></script>
// Each .ac-power element gets "is-on" the first time it scrolls into view;
// panels appearing together switch on top-to-bottom, 60ms apart.
// Blazor: call window.acPowerOn() again after a page/component renders new panels.
(function () {
  var STAGGER = 60;
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function powerOn(root) {
    var panels = (root || document).querySelectorAll(".ac-power:not(.is-on):not([data-ac-watched])");
    if (reduce || !("IntersectionObserver" in window)) {
      panels.forEach(function (el) { el.classList.add("is-on"); });
      return;
    }
    var observer = new IntersectionObserver(function (entries) {
      entries
        .filter(function (e) { return e.isIntersecting; })
        .map(function (e) { return e.target; })
        .sort(function (a, b) {
          var ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
          return ra.top - rb.top || ra.left - rb.left;
        })
        .forEach(function (el, i) {
          observer.unobserve(el);
          el.style.setProperty("--ac-power-delay", i * STAGGER + "ms");
          el.classList.add("is-on");
        });
    }, { rootMargin: "0px 0px -8% 0px" });
    panels.forEach(function (el) { el.setAttribute("data-ac-watched", ""); observer.observe(el); });
  }

  window.acPowerOn = powerOn;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { powerOn(); });
  else powerOn();
})();

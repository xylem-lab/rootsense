/* Eased scroll, the same Lenis setup as the EO sector mapping site:
   it animates the window's own scroll position, so sticky sections and every
   scroll listener keep working. Touch stays native. A reader who asked for no
   motion gets the browser's own scroll. */
(function () {
  'use strict';
  var STILL = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (STILL || typeof window.Lenis !== 'function') return;

  var lenis = new window.Lenis({
    duration: 1.05,
    easing: function (t) { return Math.min(1, 1.001 - Math.pow(2, -10 * t)); },
    smoothWheel: true,
    syncTouch: false,
    touchMultiplier: 1.6
  });
  function frame(time) { lenis.raf(time); requestAnimationFrame(frame); }
  requestAnimationFrame(frame);
  window.LENIS = lenis;

  /* a plain #hash jump would fight Lenis mid-animation */
  Array.prototype.forEach.call(document.querySelectorAll('a[href^="#"]'), function (a) {
    a.addEventListener('click', function (e) {
      var id = a.getAttribute('href').slice(1);
      var t = id ? document.getElementById(id) : null;
      if (!t) return;
      e.preventDefault();
      lenis.scrollTo(t, { offset: id === 'top' ? 0 : -8, duration: 1.4 });
    });
  });
})();

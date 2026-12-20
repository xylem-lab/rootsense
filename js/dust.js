/* Atmosphere for the descent: motes of light in the sky that turn into
   grains of soil as you go down. They drift slowly and shift with scroll.
   Off for readers who asked for no motion. */
(function () {
  'use strict';
  var cv = document.getElementById('dust');
  var section = document.getElementById('descent');
  if (!cv || !section) return;
  var STILL = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var ctx = cv.getContext('2d');
  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  var W = 0, H = 0, motes = [];
  var seed = 3;
  function rand() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
  for (var i = 0; i < 90; i++) {
    motes.push({ x: rand(), y: rand(), z: 0.3 + rand() * 0.7, r: 0.4 + rand() * 1.4, s: rand() * 6.28, v: 0.2 + rand() * 0.8 });
  }
  function size() {
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  var visible = false;
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (e) { visible = e[0].isIntersecting; }).observe(section);
  } else visible = true;

  var odd = false;
  function frame(t) {
    requestAnimationFrame(frame);
    if (!visible || !W || (odd = !odd)) return;
    var d = window.RS_DEPTH || 0;             /* 0 in the sky, 1 at the probe */
    var scroll = window.scrollY;
    ctx.clearRect(0, 0, W, H);
    /* sky: cool and twinkling; soil: warm and coarse */
    var r = Math.round(200 + 30 * d), g = Math.round(225 - 70 * d), b = Math.round(240 - 150 * d);
    for (var i = 0; i < motes.length; i++) {
      var m = motes[i];
      var drift = STILL ? 0 : t * 0.000012 * m.v;
      var x = ((m.x + Math.sin(m.s + t * 0.0002 * m.v) * 0.01) % 1) * W;
      var y = (((m.y - drift - scroll * 0.00012 * m.z) % 1) + 1) % 1 * H;
      var tw = STILL ? 0.6 : 0.45 + 0.55 * Math.sin(m.s + t * 0.0015 * m.v) * (1 - d) + 0.3 * d;
      var a = Math.max(0, tw) * (0.18 + 0.5 * m.z) * (0.55 + 0.45 * d);
      ctx.beginPath();
      ctx.arc(x, y, m.r * (1 + d * 0.8) * m.z, 0, 6.283);
      ctx.fillStyle = 'rgba(' + r + ',' + g + ',' + b + ',' + a.toFixed(3) + ')';
      ctx.fill();
    }
  }
  window.addEventListener('resize', size);
  size();
  requestAnimationFrame(frame);
})();

/* How the page moves. Same idea as the EO site: nothing plays, everything is
   a function of scroll position, so scrolling back runs it backwards.

   Each [data-m] element gets --k: 0 while its top is low in the window,
   1 once it reaches a little above the middle. CSS spends it:
     rise   fades, lifts and pulls into focus
     words  a heading reads in word by word
   and the charts and the roadmap line draw with it. */
(function () {
  'use strict';
  var STILL = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var doc = document.documentElement;
  var bar = document.querySelector('.bar');
  var prog = document.querySelector('.progress span');
  var hero = document.querySelector('.hero-inner');
  var descent = document.getElementById('descent');
  var statement = document.querySelector('.statement');

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function smooth(v) { return v * v * (3 - 2 * v); }

  /* split headings into words once */
  Array.prototype.forEach.call(document.querySelectorAll('[data-m="words"]'), function (el) {
    var words = el.textContent.trim().split(/\s+/);
    el.textContent = '';
    el.style.setProperty('--n', words.length);
    words.forEach(function (w, i) {
      var s = document.createElement('span');
      s.className = 'w';
      s.style.setProperty('--i', i);
      s.textContent = w;
      el.appendChild(s);
      if (i < words.length - 1) el.appendChild(document.createTextNode(' '));
    });
    el.setAttribute('aria-label', words.join(' '));
  });

  var items = Array.prototype.slice.call(document.querySelectorAll('[data-m], .c-wrap, .road, .photo'));
  var last = {};

  function update() {
    var vh = window.innerHeight;
    var y = window.scrollY;

    var max = doc.scrollHeight - vh;
    prog.style.setProperty('--p', max > 0 ? (y / max).toFixed(4) : 0);
    bar.classList.toggle('is-scrolled', y > 8);

    /* the bar goes dark over the night sections */
    var night = false;
    [descent, statement].forEach(function (s) {
      var r = s.getBoundingClientRect();
      if (r.top <= 28 && r.bottom > 28) night = true;
    });
    bar.classList.toggle('is-night', night);

    /* hero leaves upward as the descent begins */
    hero.style.setProperty('--h', clamp(y / vh, 0, 1).toFixed(3));

    if (STILL) return;
    for (var i = 0; i < items.length; i++) {
      var el = items[i];
      var r = el.getBoundingClientRect();
      if (r.bottom < -vh || r.top > vh * 2) continue;
      var d = parseFloat(el.style.getPropertyValue('--d')) || 0;
      var k = clamp((vh * 0.94 - r.top - d * vh * 0.04) / (vh * 0.4), 0, 1);
      k = smooth(k);
      var key = k.toFixed(3);
      if (last[i] !== key) { el.style.setProperty('--k', key); last[i] = key; }
    }
  }

  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () { ticking = false; update(); });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  window.RS_MOTION = { refresh: function () { items = Array.prototype.slice.call(document.querySelectorAll('[data-m], .c-wrap, .road, .photo')); last = {}; update(); } };
  update();

  /* active section in the nav */
  var links = {};
  Array.prototype.forEach.call(document.querySelectorAll('.nav a'), function (a) { links[a.getAttribute('href').slice(1)] = a; });
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        var a = links[e.target.id];
        if (a) a.classList.toggle('is-on', e.isIntersecting);
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    Object.keys(links).forEach(function (id) { var s = document.getElementById(id); if (s) io.observe(s); });
  }

  /* hero counter: the one count that runs on load, because the hero is
     already in view when the page opens */
  var rd = document.querySelector('[data-count-key="readings"]');
  if (rd && window.RS) {
    var target = window.RS.readings;
    if (STILL) { rd.textContent = target.toLocaleString('en-US'); return; }
    var t0 = null;
    rd.textContent = '0';
    var step = function (t) {
      if (t0 === null) t0 = t;
      var p = clamp((t - t0 - 500) / 1600, 0, 1);
      var e = 1 - Math.pow(2, -10 * p);
      rd.textContent = Math.round(target * (p >= 1 ? 1 : e)).toLocaleString('en-US');
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
})();

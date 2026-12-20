/* How the page moves. Same idea as the EO site: nothing plays, everything is
   a function of scroll position, so scrolling back runs it backwards.

   Each [data-m] element gets --k: 0 while its top is low in the window,
   1 once it reaches a little above the middle. CSS spends it:
     rise   fades, lifts and pulls into focus
     words  a heading reads in word by word
   and the charts and the roadmap line draw with it. */
(function () {
  'use strict';

  // phone menu: the button opens the section list; a pick, Escape or a tap
  // outside closes it
  var bar = document.querySelector('.bar'), toggle = document.querySelector('.nav-toggle');
  if (bar && toggle) {
    var setOpen = function (open) {
      bar.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.setAttribute('aria-label', open ? 'Close the section menu' : 'Open the section menu');
    };
    toggle.addEventListener('click', function () { setOpen(!bar.classList.contains('is-open')); });
    document.querySelectorAll('.nav a').forEach(function (a) { a.addEventListener('click', function () { setOpen(false); }); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setOpen(false); });
    document.addEventListener('click', function (e) { if (!bar.contains(e.target)) setOpen(false); });
  }
  var STILL = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var doc = document.documentElement;
  var bar = document.querySelector('.bar');
  var prog = document.querySelector('.progress span');
  var hero = document.querySelector('.hero-inner');
  var descent = document.getElementById('descent');
  var statement = document.querySelector('.statement');
  var heroSec = document.querySelector('.hero');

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
    /* data-hl="5 cm": put a highlighter stroke under those words */
    var hl = el.getAttribute('data-hl');
    if (hl) {
      var want = hl.split(/\s+/), spans = el.querySelectorAll('.w');
      for (var j = 0; j + want.length <= spans.length; j++) {
        var hit = want.every(function (t, x) { return spans[j + x].textContent === t; });
        if (!hit) continue;
        var mark = document.createElement('mark');
        mark.className = 'hl';
        mark.style.setProperty('--i', j);
        spans[j].parentNode.insertBefore(mark, spans[j]);
        for (var x = 0; x < want.length; x++) {
          mark.appendChild(spans[j + x]);
          if (x < want.length - 1) mark.appendChild(document.createTextNode(' '));
        }
        var gap = mark.nextSibling;   /* drop the space the moved words left behind */
        while (gap && gap.nodeType === 3 && gap.textContent === ' ' && gap.nextSibling && gap.nextSibling.nodeType === 3) { var n = gap.nextSibling; gap.remove(); gap = n; }
        break;
      }
    }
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
    [heroSec, descent, statement].forEach(function (s) {
      if (!s) return;
      var r = s.getBoundingClientRect();
      /* the hero's opening is a plain light page until the land opens */
      if (s === heroSec && parseFloat(s.style.getPropertyValue('--o') || '0') < 0.5) return;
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
      var k = clamp((vh * 0.96 - r.top - d * vh * 0.03) / (vh * 0.26), 0, 1);
      if (y >= max - 4) k = 1;   /* at the very bottom nothing is left half shown */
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

/* The descent. Four plates, one per scale, in a CSS 3D stack:
     3 km   the satellite cell and its neighbours
     1 km   the centre cell split into nine
     200 m  one 1 km cell split into twenty-five
     5 cm   the 200 m field, with the three stations and the probe
   Every plate is a real satellite image of the same ground, around the
   Kenya stations, so each block really is the middle of the one above.

   Scroll drives a single number, p, from 0 to 3. Each plate unfolds out of
   the highlighted cell of the plate above it: it starts at that cell's size
   and place, twists a third of a turn as it grows, and settles one level
   down. Nothing is timed, so scrolling back folds it all up again. */
(function () {
  'use strict';
  var section = document.getElementById('descent');
  var stack = document.getElementById('stack');
  if (!section || !stack) return;

  var steps = Array.prototype.slice.call(section.querySelectorAll('.step'));
  var probeCard = document.getElementById('probe-card');
  var rulerDot = document.getElementById('ruler-dot');
  var rulerLabels = section.querySelectorAll('.ruler span');
  var copy = section.querySelector('.descent-copy');
  var words = Array.prototype.slice.call(section.querySelectorAll('.scale-word span'));
  var scene = section.querySelector('.scene');
  var NS = 'http://www.w3.org/2000/svg';

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function smooth(v) { return v * v * (3 - 2 * v); }

  function svg(tag, attrs, parent) {
    var el = document.createElementNS(NS, tag);
    for (var k in attrs) el.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(el);
    return el;
  }

  /* ---- a station, modelled in CSS 3D -----------------------------------
     A HOBOnet-style field node: a steel mast, a white sensor housing, a
     small solar panel tilted to the sky and a whip antenna. Not to scale:
     a 2 m mast on a 200 m plate would be a speck. Units are --u, 1/400 of
     the plate. "Up" is +z, out of the field. */
  function boxFace(cls, w, h, t) {
    var f = document.createElement('i');
    f.className = 'f ' + cls;
    f.style.width = 'calc(var(--u) * ' + w + ')';
    f.style.height = 'calc(var(--u) * ' + h + ')';
    f.style.marginLeft = 'calc(var(--u) * ' + (-w / 2) + ')';
    f.style.marginTop = 'calc(var(--u) * ' + (-h / 2) + ')';
    f.style.transform = t;
    return f;
  }
  function U(n) { return 'calc(var(--u) * ' + n + ')'; }
  /* a box sx by sy by sz, centred at (x, y, zc) */
  function box(kind, sx, sy, sz, x, y, zc) {
    var g = document.createElement('div');
    g.className = 'box ' + kind;
    g.style.transform = 'translate3d(' + U(x) + ',' + U(y) + ',' + U(zc) + ')';
    g.appendChild(boxFace('top', sx, sy, 'translateZ(' + U(sz / 2) + ')'));
    g.appendChild(boxFace('s', sx, sz, 'translateY(' + U(sy / 2) + ') rotateX(-90deg)'));
    g.appendChild(boxFace('n', sx, sz, 'translateY(' + U(-sy / 2) + ') rotateX(90deg)'));
    g.appendChild(boxFace('e', sz, sy, 'translateX(' + U(sx / 2) + ') rotateY(90deg)'));
    g.appendChild(boxFace('w', sz, sy, 'translateX(' + U(-sx / 2) + ') rotateY(-90deg)'));
    return g;
  }
  function station(id) {
    var d = document.createElement('div');
    d.className = 'device';
    d.appendChild(box('steel', 3, 3, 84, 0, 0, 42));                 /* mast */
    d.appendChild(box('steel', 22, 2, 2, 0, 0, 80));                  /* cross arm */
    d.appendChild(box('shell', 14, 9, 20, 0, 4, 58));                 /* sensor housing */
    d.appendChild(box('cap', 15, 10, 2, 0, 4, 69));                   /* housing lid */
    d.appendChild(box('cable', 1.4, 1.4, 48, 3, 8, 24));              /* cable to the probe */
    d.appendChild(box('steel', 1.2, 1.2, 30, -10, 0, 96));            /* antenna */
    var tilt = document.createElement('div');                         /* panel, tilted to the sun */
    tilt.className = 'box';
    tilt.style.transform = 'translate3d(' + U(7) + ',0,' + U(86) + ') rotateX(-28deg)';
    tilt.appendChild(box('panel', 22, 16, 1.6, 0, 0, 0));
    d.appendChild(tilt);
    var tag = document.createElement('span');
    tag.className = 'device-tag';
    tag.textContent = id;
    tag.style.transform = 'translate3d(-50%, 0, ' + U(124) + ') rotateX(-90deg)';
    d.appendChild(tag);
    return d;
  }

  /* Each plate is a real satellite image (tools/bake_imagery.py), centred
     on the Kenya stations: 9 km, 3 km, 1 km and 200 m across. Grid lines
     mark the cells of the scale below, drawn centred on the site. */
  var PLATES = [
    { img: 'img/plate-0.jpg', cells: 3, extent: 9000 },
    { img: 'img/plate-1.jpg', cells: 3, extent: 3000 },
    { img: 'img/plate-2.jpg', cells: 5, extent: 1000 },
    { img: 'img/plate-3.jpg', cells: 0, extent: 200 }
  ];
  /* where each plate's NEXT plate comes from: centre x, centre y, width, as
     fractions of this plate */
  var NEXT = [[0.5, 0.5, 1 / 3], [0.5, 0.5, 1 / 3], [0.5, 0.5, 0.2]];

  var site = (window.RS && window.RS.sites.filter(function (s) { return s.id === 'ken-mky'; })[0]) || null;
  var pins = [];
  if (site) {
    var k = 111320;
    pins = site.stations.map(function (st) {
      return { id: st.id, x: (st.lon - site.lon) * k * Math.cos(site.lat * Math.PI / 180), y: -(st.lat - site.lat) * k };
    });
  }

  window.RS_PINS = pins;

  var LABELS = [
    ['3 km', 'SMAP and Sentinel-1 cells, one value each'],
    ['1 km', 'nine nested cells'],
    ['200 m', 'twenty-five cells, NISAR’s grid'],
    ['5 cm', 'three stations, one probe each']
  ];
  var SIDES = ['n', 'e', 's', 'w'];
  var DEPTH = [0.05, 0.1, 0.17, 0.27];
  var GAP = [0.4, 0.46, 0.7];
  var atmo = section.querySelector('.descent-stage');
  /* the light changes on the way down: night sky, then dusk, then soil */
  var SKY = [[27, 21, 18], [30, 23, 19], [34, 24, 18], [40, 26, 17]];

  var plates = [];
  for (var p = 0; p < 4; p++) {
    var conf = PLATES[p];
    var el = document.createElement('div');
    el.className = 'plate';

    var shadow = document.createElement('div');
    shadow.className = 'plate-shadow';
    el.appendChild(shadow);

    /* the block: an image on top, soil on four sides */
    SIDES.forEach(function (sd) {
      var side = document.createElement('div');
      side.className = 'plate-side side-' + sd;
      el.appendChild(side);
    });
    var face = document.createElement('div');
    face.className = 'plate-face';
    face.style.backgroundImage = 'url(' + conf.img + ')';
    var root = svg('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none' });
    for (var g = 1; g < conf.cells; g++) {
      var at = (100 / conf.cells) * g;
      svg('path', { d: 'M' + at + ' 0V100M0 ' + at + 'H100', class: 'plate-grid' }, root);
    }
    if (p === 3) {
      pins.forEach(function (pin) {
        var cx = 50 + pin.x / conf.extent * 100, cy = 50 + pin.y / conf.extent * 100;
        svg('ellipse', { cx: cx + 1.2, cy: cy + 0.8, rx: 3.6, ry: 2.6, fill: 'rgba(15,10,8,.55)' }, root);
        svg('circle', { cx: cx, cy: cy, r: 4.2, fill: 'none', stroke: 'rgba(239,87,102,.9)', 'stroke-width': 0.6 }, root);
      });
    }
    face.appendChild(root);
    el.appendChild(face);

    if (p < 3) {
      var nx = NEXT[p];
      var foot = document.createElement('div');
      foot.className = 'plate-foot';
      foot.style.left = ((nx[0] - nx[2] / 2) * 100) + '%';
      foot.style.top = ((nx[1] - nx[2] / 2) * 100) + '%';
      foot.style.width = (nx[2] * 100) + '%';
      foot.style.height = (nx[2] * 100) + '%';
      el.appendChild(foot);
    }
    if (p === 3) {
      pins.forEach(function (pin) {
        var dev = station(pin.id);
        dev.style.left = (50 + pin.x / conf.extent * 100) + '%';
        dev.style.top = (50 + pin.y / conf.extent * 100) + '%';
        el.appendChild(dev);
      });
    }

    var label = document.createElement('div');
    label.className = 'plate-label';
    label.innerHTML = '<b>' + LABELS[p][0] + '</b><span>' + LABELS[p][1] + '</span>';
    el.appendChild(label);

    stack.appendChild(el);
    plates.push(el);
  }

  /* ---- the scroll ------------------------------------------------------- */
  var size = 400;
  function measure() { size = plates[0].getBoundingClientRect().width || plates[0].offsetWidth || 400; }

  function render() {
    var vh = window.innerHeight;
    var r = section.getBoundingClientRect();
    if (r.bottom < 0 || r.top > vh) return;
    var q = clamp(-r.top / (r.height - vh), 0, 1);
    /* 0 to 3: the four plates. 3 to 4: the field grows into the 3D view
       (field3d.js). A short hold at the end, under half a screen, then the
       page moves on; a long hold reads as the page being stuck. */
    var P4 = clamp((q - 0.02) / 0.92, 0, 1) * 4;
    var P = Math.min(P4, 3), F = P4 - 3;
    var fa = smooth(clamp(F / 0.35, 0, 1));

    var w = plates[0].offsetWidth || size;
    /* each level down is a thicker block: more ground under a smaller patch */
    for (var d = 0; d < 4; d++) plates[d].style.setProperty('--depth', (w * DEPTH[d]).toFixed(1) + 'px');
    /* each plate sits below the bottom of the block above, with a gap that
       grows too, so the field level has room for the stations */
    var Z = [0];
    for (var z0 = 1; z0 < 4; z0++) Z.push(Z[z0 - 1] - w * DEPTH[z0 - 1] - w * GAP[z0 - 1]);
    var pi = Math.min(2, Math.floor(P)), pf = P - pi;
    var cam = Z[pi] + (Z[pi + 1] - Z[pi]) * pf;
    stack.style.transform =
      'rotateX(60deg) rotateZ(' + (-38 + P * 16).toFixed(2) + 'deg) translateZ(' + (-cam).toFixed(1) + 'px)';

    for (var i = 0; i < 4; i++) {
      var u = P - i;
      var el = plates[i];
      if (u < -1.02) { el.style.visibility = 'hidden'; continue; }
      el.style.visibility = 'visible';

      var e = i === 0 ? 1 : smooth(clamp(u + 1, 0, 1));
      var fx = 0, fy = 0, frac = 1;
      if (i > 0) {
        var nx = NEXT[i - 1];
        frac = nx[2];
        fx = (nx[0] - 0.5) * w;
        fy = (nx[1] - 0.5) * w;
      }
      var zFrom = i === 0 ? 0 : Z[i - 1], zTo = Z[i];
      var z = i === 0 ? 0 : zFrom * (1 - e) + zTo * e;
      var sc = frac + (1 - frac) * e;
      var twist = (1 - e) * -120;
      el.style.transform =
        'translate3d(' + (fx * (1 - e)).toFixed(1) + 'px,' + (fy * (1 - e)).toFixed(1) + 'px,' + z.toFixed(1) + 'px) ' +
        'rotateZ(' + twist.toFixed(2) + 'deg) scale3d(' + sc.toFixed(4) + ',' + sc.toFixed(4) + ',' + sc.toFixed(4) + ')';

      var arrive = clamp(e * 2.2, 0, 1);
      var past = smooth(clamp(u - 0.35, 0, 1));
      /* step five: the blocks above fade, and the field block hands over to
         the WebGL one (field3d.js) on the frame it appears */
      var gone = i < 3 ? smooth(clamp(F / 0.25, 0, 1)) : 0;
      el.style.setProperty('--o', (arrive * (1 - past * 0.62) * (1 - gone)).toFixed(3));
      if (i === 3) el.style.visibility = (F > 0.002 && window.RS_3D_READY) ? 'hidden' : 'visible';

      var foot = smooth(clamp((u - 0.12) / 0.45, 0, 1)) * (1 - 0.7 * smooth(clamp(u - 1, 0, 1)));
      el.style.setProperty('--foot', foot.toFixed(3));
      el.style.setProperty('--act', (1 - smooth(clamp(Math.abs(u) * 1.6, 0, 1))).toFixed(3));
    }

    for (var s = 0; s < steps.length; s++) {
      var fs = 1 - smooth(clamp(Math.abs(P - s) * 1.7, 0, 1));
      steps[s].style.setProperty('--f', fs.toFixed(3));
    }
    var si = Math.min(2, Math.floor(P)), st = smooth(P - si);
    var col = [0, 1, 2].map(function (c) { return Math.round(SKY[si][c] + (SKY[si + 1][c] - SKY[si][c]) * st); });
    section.style.backgroundColor = 'rgb(' + col.join(',') + ')';
    if (atmo) atmo.style.setProperty('--P', (P / 3).toFixed(3));
    window.RS_DEPTH = P / 3;
    if (probeCard) probeCard.style.setProperty('--pc', smooth(clamp((P - 2.55) / 0.4, 0, 1)).toFixed(3));
    if (copy) copy.style.opacity = (1 - fa).toFixed(3);
    /* the scale written large behind the block: one word at a time, each
       bigger and heavier than the last, gone when the field opens up */
    for (var wi = 0; wi < words.length; wi++) {
      var near = clamp(1 - Math.abs(P - wi) * 1.6, 0, 1);
      words[wi].style.setProperty('--on', (smooth(near) * (1 - fa)).toFixed(3));
    }
    if (scene) {
      var so = 1 - smooth(clamp((F - 0.12) / 0.25, 0, 1));
      scene.style.opacity = so.toFixed(3);
      scene.style.visibility = so < 0.01 ? 'hidden' : 'visible';   /* stop compositing the CSS blocks */
    }
    if (P4 > 1.8) load3d();
    window.RS_F = F;
    if (window.RS_onField) window.RS_onField(F);
    if (rulerDot && rulerLabels.length === 4) {
      /* the dot runs between the centres of the labels, which are not evenly
         spaced now that each one is bigger than the last */
      var rl = rulerLabels, ri = Math.min(2, Math.floor(P)), rf = P - ri;
      var c0 = rl[ri].offsetTop + rl[ri].offsetHeight / 2, c1 = rl[ri + 1].offsetTop + rl[ri + 1].offsetHeight / 2;
      rulerDot.style.transform = 'translateY(' + (c0 + (c1 - c0) * rf - 3.5).toFixed(1) + 'px)';
      for (var ru = 0; ru < 4; ru++) rl[ru].style.setProperty('--on', smooth(clamp(1 - Math.abs(P - ru) * 1.6, 0, 1)).toFixed(3));
    }
  }

  /* the 3D field (three.js, ~750 KB) loads only once you are two plates
     down, so a visitor who never gets there never downloads it */
  var loaded3d = false;
  function load3d() {
    if (loaded3d) return;
    loaded3d = true;
    if (window.RS_FIELD) {   /* the hero already loaded the field data */
      var m0 = document.createElement('script');
      m0.type = 'module';
      m0.src = 'js/field3d.js?v=8';
      document.body.appendChild(m0);
      return;
    }
    var d = document.createElement('script');
    d.src = 'js/field-data.js';
    d.onload = function () {
      var m = document.createElement('script');
      m.type = 'module';
      m.src = 'js/field3d.js?v=8';
      document.body.appendChild(m);
    };
    document.body.appendChild(d);
  }

  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () { ticking = false; render(); });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', function () { measure(); onScroll(); });
  measure();
  render();
})();

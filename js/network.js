/* The data on the page: the hero trace, the map, the time slider and the
   three site charts. Everything reads window.RS (daily means, built by
   tools/build_data.py). Nothing here offers a download. */
(function () {
  'use strict';
  var RS = window.RS;
  if (!RS) return;
  var NS = 'http://www.w3.org/2000/svg';
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var NAMES = { 'ken-mky': 'Kenya', 'tzn-sugeco': 'Tanzania', 'uga-kmj': 'Uganda' };
  var ORDER = ['uga-kmj', 'ken-mky', 'tzn-sugeco'];   /* north to south */
  var START = new Date(RS.start + 'T00:00:00Z');
  var DAYS = RS.days;
  var Y0 = 0.05, Y1 = 0.42;

  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function el(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function dateOf(i) { return new Date(START.getTime() + i * 86400000); }
  function fmtDate(i) { var d = dateOf(i); return d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); }
  function fmtShort(i) { var d = dateOf(i); return d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); }
  function series(site, st) { return RS.series[site + '|' + st]; }
  function siteMean(site, i) {
    var s = 0, n = 0;
    ['A', 'B', 'C'].forEach(function (st) { var v = series(site, st).vwc[i]; if (v !== null) { s += v; n++; } });
    return n ? s / n : null;
  }
  function siteTemp(site, i) {
    var s = 0, n = 0;
    ['A', 'B', 'C'].forEach(function (st) { var v = series(site, st).temp[i]; if (v !== null) { s += v; n++; } });
    return n ? s / n : null;
  }

  /* dry sand to deep water, the light-page ramp */
  var STOPS = [[0.07, [239, 227, 200]], [0.12, [215, 232, 237]], [0.18, [147, 195, 208]], [0.25, [78, 146, 166]], [0.32, [14, 111, 134]], [0.40, [10, 77, 94]]];
  function colour(v) {
    if (v === null) return 'var(--canvas)';
    for (var i = 1; i < STOPS.length; i++) {
      if (v <= STOPS[i][0] || i === STOPS.length - 1) {
        var a = STOPS[i - 1], b = STOPS[i];
        var t = clamp((v - a[0]) / (b[0] - a[0]), 0, 1);
        return 'rgb(' + [0, 1, 2].map(function (k) { return Math.round(a[1][k] + (b[1][k] - a[1][k]) * t); }).join(',') + ')';
      }
    }
  }

  /* a line through a daily series, broken at gaps */
  function linePath(vals, x, y) {
    var d = '', pen = false;
    for (var i = 0; i < vals.length; i++) {
      var v = vals[i];
      if (v === null) { pen = false; continue; }
      d += (pen ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1);
      pen = true;
    }
    return d;
  }

  /* ---- hero trace -------------------------------------------------------- */
  (function hero() {
    var svg = document.getElementById('hero-trace');
    if (!svg) return;
    var W = 1000, H = 160;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    var vals = [];
    for (var i = 0; i < DAYS; i++) vals.push(siteMean('ken-mky', i));
    var x = function (i) { return i / (DAYS - 1) * W; };
    var y = function (v) { return H - 8 - (v - Y0) / (Y1 - Y0) * (H - 24); };
    var defs = el('defs', {}, svg);
    var g = el('linearGradient', { id: 'trace-fill', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    el('stop', { offset: '0', 'stop-color': '#B3122A', 'stop-opacity': '.12' }, g);
    el('stop', { offset: '1', 'stop-color': '#B3122A', 'stop-opacity': '0' }, g);
    /* area under each continuous run */
    var area = '', run = [];
    function flush() {
      if (run.length > 1) {
        area += 'M' + x(run[0]).toFixed(1) + ' ' + H;
        run.forEach(function (i) { area += 'L' + x(i).toFixed(1) + ' ' + y(vals[i]).toFixed(1); });
        area += 'L' + x(run[run.length - 1]).toFixed(1) + ' ' + H + 'Z';
      }
      run = [];
    }
    for (var j = 0; j < DAYS; j++) { if (vals[j] === null) flush(); else run.push(j); }
    flush();
    el('path', { d: area, class: 't-area' }, svg);
    el('path', { d: 'M0 ' + H + 'H' + W, class: 't-base' }, svg);
    el('path', { d: linePath(vals, x, y), class: 't-line', pathLength: 1 }, svg);
  })();

  /* ---- map ---------------------------------------------------------------- */
  var M = RS.map;
  var lonX = function (lon) { return (lon - M.bbox[0]) / (M.bbox[2] - M.bbox[0]) * M.w; };
  var latY = function (lat) { return (M.bbox[3] - lat) / (M.bbox[3] - M.bbox[1]) * M.h; };
  var mapDots = {};
  (function map() {
    var svg = document.getElementById('map');
    if (!svg) return;
    var x0 = lonX(-19), x1 = lonX(56), y0 = latY(39), y1 = latY(-36);
    svg.setAttribute('viewBox', [x0, y0, x1 - x0, y1 - y0].map(function (v) { return v.toFixed(1); }).join(' '));
    var grat = el('g', {}, svg);
    for (var lon = -10; lon <= 50; lon += 10) el('path', { d: 'M' + lonX(lon) + ' ' + y0 + 'V' + y1, class: 'm-grat' }, grat);
    for (var lat = -30; lat <= 30; lat += 10) el('path', { d: 'M' + x0 + ' ' + latY(lat) + 'H' + x1, class: 'm-grat' }, grat);
    el('path', { d: M.africa, class: 'm-land' }, svg);

    /* planned sites sit at the country, not at a farm: no farm is chosen yet */
    [['Nigeria', 8.7, 9.6, 'sensors shipping', -1], ['Zambia', 27.8, -13.5, 'from 2027', -1]].forEach(function (p) {
      var cx = lonX(p[1]), cy = latY(p[2]);
      el('circle', { cx: cx, cy: cy, r: 1.8, class: 'm-plan' }, svg);
      var tx = cx - 4;
      var t = el('text', { x: tx, y: cy - 0.6, class: 'm-text', 'text-anchor': 'end' }, svg); t.textContent = p[0];
      var s = el('text', { x: tx, y: cy + 3.6, class: 'm-sub', 'text-anchor': 'end' }, svg); s.textContent = p[3];
    });

    var labelLat = { 'uga-kmj': 6, 'ken-mky': -0.5, 'tzn-sugeco': -7 };
    ORDER.forEach(function (id) {
      var site = RS.sites.filter(function (s) { return s.id === id; })[0];
      var cx = lonX(site.lon), cy = latY(site.lat);
      var lx = lonX(46), ly = latY(labelLat[id]);
      el('path', { d: 'M' + (cx + 2) + ' ' + cy + 'L' + (lx - 9) + ' ' + ly + 'H' + (lx - 1.5), class: 'm-lead' }, svg);
      el('circle', { cx: cx, cy: cy, r: 2, class: 'm-halo' }, svg);
      var dot = el('circle', { cx: cx, cy: cy, r: 2.2, class: 'm-dot' }, svg);
      var t = el('text', { x: lx, y: ly - 0.4, class: 'm-text' }, svg); t.textContent = NAMES[id];
      var s = el('text', { x: lx, y: ly + 3.9, class: 'm-sub' }, svg);
      mapDots[id] = { dot: dot, sub: s };
    });
  })();

  /* ---- site cards --------------------------------------------------------- */
  var wrap = document.getElementById('sites');
  var cards = {};
  ORDER.forEach(function (id, n) {
    var site = RS.sites.filter(function (s) { return s.id === id; })[0];
    var start = site.stations.map(function (s) { return s.start; }).sort()[0];
    var sd = new Date(start + 'T00:00:00Z');
    var card = document.createElement('article');
    card.className = 'site';
    card.setAttribute('data-m', 'rise');
    card.style.setProperty('--d', n);
    card.innerHTML =
      '<div class="site-head">' +
        '<div class="site-name"><h3>' + NAMES[id] + '</h3>' +
        '<span>' + id + ', ' + Math.abs(site.lat).toFixed(3) + '° ' + (site.lat < 0 ? 'S' : 'N') + ', ' + site.lon.toFixed(3) + '° E</span></div>' +
        '<div class="site-read"><b><span class="v">-</span><small>m³/m³</small></b><span class="sub">-</span></div>' +
      '</div>' +
      '<div class="site-chart c-wrap"><svg></svg></div>' +
      '<div class="site-foot">' +
        '<span><i style="background:var(--st-a)"></i>A</span>' +
        '<span><i style="background:var(--st-b)"></i>B</span>' +
        '<span><i style="background:var(--st-c)"></i>C</span>' +
        '<span class="more">' + site.spread_m + ' m apart, since ' + sd.getUTCDate() + ' ' + MONTHS[sd.getUTCMonth()] + ' ' + sd.getUTCFullYear() + '</span>' +
      '</div>';
    wrap.appendChild(card);
    cards[id] = { card: card, svg: card.querySelector('svg'), v: card.querySelector('.v'), sub: card.querySelector('.sub') };
  });

  var H = 140, PADL = 28, PADB = 20;
  function drawChart(id) {
    var c = cards[id];
    var svg = c.svg;
    var W = Math.max(280, Math.round(svg.getBoundingClientRect().width || 600));
    svg.innerHTML = '';
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    var x = function (i) { return PADL + i / (DAYS - 1) * (W - PADL); };
    var y = function (v) { return (H - PADB) - (v - Y0) / (Y1 - Y0) * (H - PADB - 6); };
    [0.1, 0.2, 0.3, 0.4].forEach(function (g) {
      el('path', { d: 'M' + PADL + ' ' + y(g) + 'H' + W, class: 'c-grid' }, svg);
      var t = el('text', { x: 0, y: y(g) + 4, class: 'c-axis' }, svg); t.textContent = g.toFixed(1);
    });
    for (var i = 0; i < DAYS; i++) {
      var d = dateOf(i);
      if (d.getUTCDate() === 1 && d.getUTCMonth() % 2 === 0) {
        var t2 = el('text', { x: x(i), y: H - 4, class: 'c-axis', 'text-anchor': 'middle' }, svg);
        t2.textContent = MONTHS[d.getUTCMonth()] + (d.getUTCMonth() === 0 ? ' ' + String(d.getUTCFullYear()).slice(2) : '');
      }
    }
    ['A', 'B', 'C'].forEach(function (st) {
      el('path', { d: linePath(series(id, st).vwc, x, y), class: 'c-line c-' + st.toLowerCase(), pathLength: 1 }, svg);
    });
    c.cursor = el('path', { class: 'c-cursor' }, svg);
    c.dots = ['A', 'B', 'C'].map(function (st) {
      return el('circle', { r: 3.5, class: 'c-dot', fill: 'var(--st-' + st.toLowerCase() + ')' }, svg);
    });
    c.x = x; c.y = y; c.W = W;

    /* drag on a chart to move the date */
    svg.onpointerdown = function (e) { svg.setPointerCapture(e.pointerId); scrub(e); };
    svg.onpointermove = function (e) { if (e.buttons) scrub(e); };
    function scrub(e) {
      var r = svg.getBoundingClientRect();
      var px = (e.clientX - r.left) / r.width * W;
      setDay(Math.round(clamp((px - PADL) / (W - PADL), 0, 1) * (DAYS - 1)), true);
    }
  }

  /* ---- the date ----------------------------------------------------------- */
  var range = document.getElementById('day');
  var out = document.getElementById('date-out');
  var play = document.getElementById('play');
  var ticks = document.getElementById('ticks');
  range.max = DAYS - 1;
  for (var i = 0; i < DAYS; i++) {
    var d = dateOf(i);
    if (d.getUTCDate() === 1 && d.getUTCMonth() % 3 === 0) {
      var s = document.createElement('span');
      s.style.left = (i / (DAYS - 1) * 100) + '%';
      s.textContent = MONTHS[d.getUTCMonth()] + ' ' + String(d.getUTCFullYear()).slice(2);
      ticks.appendChild(s);
    }
  }

  var day = +range.value;
  function fmt(v) { return v === null ? '-' : v.toFixed(3); }
  function setDay(i, user) {
    day = clamp(i, 0, DAYS - 1);
    range.value = day;
    range.style.setProperty('--fill-to', (day / (DAYS - 1) * 100).toFixed(2) + '%');
    out.textContent = fmtDate(day);
    ORDER.forEach(function (id) {
      var m = siteMean(id, day), t = siteTemp(id, day);
      var md = mapDots[id];
      if (md) {
        md.dot.setAttribute('fill', colour(m));
        md.sub.textContent = m === null ? 'no data' : m.toFixed(3) + ' m³/m³';
      }
      var c = cards[id];
      c.v.textContent = fmt(m);
      c.sub.textContent = ['A', 'B', 'C'].map(function (st) { return st + ' ' + fmt(series(id, st).vwc[day]); }).join('  ') +
        (t === null ? '' : '   ' + t.toFixed(1) + ' °C');
      if (c.cursor) {
        var cx = c.x(day);
        c.cursor.setAttribute('d', 'M' + cx.toFixed(1) + ' 4V' + (H - PADB));
        ['A', 'B', 'C'].forEach(function (st, k) {
          var v = series(id, st).vwc[day];
          var dot = c.dots[k];
          if (v === null) { dot.setAttribute('visibility', 'hidden'); return; }
          dot.setAttribute('visibility', 'visible');
          dot.setAttribute('cx', cx.toFixed(1));
          dot.setAttribute('cy', c.y(v).toFixed(1));
        });
      }
    });
    if (user && timer) stop();
  }

  var timer = null;
  function stop() { clearInterval(timer); timer = null; play.setAttribute('aria-pressed', 'false'); play.querySelector('span').textContent = 'Play the year'; }
  play.addEventListener('click', function () {
    if (timer) { stop(); return; }
    if (day >= DAYS - 1) day = 0;
    play.setAttribute('aria-pressed', 'true');
    play.querySelector('span').textContent = 'Pause';
    timer = setInterval(function () {
      if (day >= DAYS - 1) { stop(); return; }
      setDay(day + 1, false);
    }, 45);
  });
  range.addEventListener('input', function () { setDay(+range.value, true); });

  function drawAll() { ORDER.forEach(drawChart); setDay(day, false); }
  drawAll();
  var rt;
  window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(drawAll, 150); });
  if (window.RS_MOTION) window.RS_MOTION.refresh();
})();

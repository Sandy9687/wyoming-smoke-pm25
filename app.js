(function () {
  'use strict';
  var D = window.SMOKE;
  var YEARS = D.years, USG = D.usg, UNH = D.unh;
  D.sites.forEach(function (s) { if (s.city === 'Not in a city') s.city = 'Rural'; });
  var $ = function (id) { return document.getElementById(id); };
  var NS = 'http://www.w3.org/2000/svg';
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var SEQ = ['#d6e6f9', '#9cc3f0', '#5b9be6', '#257de0', '#164f91'];
  var AQI = [[0, '#b7e4b0', 'Good (0 to 9)'], [9.1, '#f5e07a', 'Moderate (9.1 to 35.4)'], [35.5, '#f6a04d', 'Unhealthy for sensitive groups (35.5 to 55.4)'],
             [55.5, '#e5483b', 'Unhealthy (55.5 to 125.4)'], [125.5, '#8f3f97', 'Very unhealthy (125.5 to 225.4)'], [225.5, '#7e0023', 'Hazardous (225.5 or more)']];
  var SMK = { '0': ['#eef0f2', 'No smoke'], '1': ['#fdd9bf', 'Light'], '2': ['#f6a04d', 'Medium'], '3': ['#c2410c', 'Heavy'], '-': ['#ffffff', 'No smoke map'] };
  var MEAS = {
    bad: { label: 'Days at or above 35.5 µg/m³', short: 'Bad air days', unit: 'days', get: function (r) { return r ? r[2] : null; }, cls: [[0, '0'], [1, '1'], [3, '2 to 3'], [6, '4 to 6'], [1e9, '7 or more']] },
    mean: { label: 'Yearly average PM2.5', short: 'Yearly average PM2.5', unit: 'µg/m³', get: function (r) { return r ? r[0] : null; }, cls: [[4, 'up to 4'], [6, 'up to 6'], [8, 'up to 8'], [10, 'up to 10'], [1e9, 'over 10']] },
    smoke: { label: 'Smoke part of yearly average (estimate)', short: 'Smoke part of yearly average', unit: 'µg/m³', get: function (r) { return r ? r[1] : null; }, cls: [[0.5, 'up to 0.5'], [1, 'up to 1'], [2, 'up to 2'], [3, 'up to 3'], [1e9, 'over 3']] }
  };
  var state = { year: YEARS[YEARS.length - 1], meas: 'bad', site: null, mode: 'pm' };

  // ---- helpers
  function el(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function fmt(v, d) { return v == null ? 'no data' : (+v).toFixed(d == null ? 1 : d); }
  function aqiColor(v) { var c = AQI[0][1]; for (var i = 0; i < AQI.length; i++) if (v >= AQI[i][0]) c = AQI[i][1]; return c; }
  function seqColor(m, v) { var c = MEAS[m].cls; for (var i = 0; i < c.length; i++) if (v <= c[i][0]) return SEQ[i]; return SEQ[SEQ.length - 1]; }
  function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }
  function dateOf(y, i) { var d = new Date(Date.UTC(y, 0, 1 + i)); return d.toISOString().slice(0, 10); }
  var cache = {};
  function series(s, y) {
    var k = s.id + y;
    if (!cache[k]) {
      var p = s.pm[y] ? s.pm[y].split(',').map(function (x) { return x === '' ? null : +x; }) : null;
      cache[k] = { pm: p, sm: s.sm[y] || '' };
    }
    return cache[k];
  }
  function totals(s) {
    var bad = 0, badSmoky = 0, badClear = 0, days = 0;
    YEARS.forEach(function (y) {
      var t = series(s, y); if (!t.pm) return;
      t.pm.forEach(function (v, i) {
        if (v == null) return; days++;
        if (v >= USG) { bad++; var c = t.sm[i]; if (c === '2' || c === '3') badSmoky++; else if (c === '0') badClear++; }
      });
    });
    return { bad: bad, badSmoky: badSmoky, badClear: badClear, days: days };
  }

  // ---- controls
  YEARS.slice().reverse().forEach(function (y) { var o = document.createElement('option'); o.value = y; o.textContent = y; $('year').appendChild(o); });
  Object.keys(MEAS).forEach(function (k) { var o = document.createElement('option'); o.value = k; o.textContent = MEAS[k].label; $('meas').appendChild(o); });
  D.sites.forEach(function (s) { var o = document.createElement('option'); o.value = s.id; o.textContent = s.name + ', ' + s.county + ' County'; $('site').appendChild(o); });
  $('year').onchange = function () { state.year = +this.value; drawAll(); };
  $('meas').onchange = function () { state.meas = this.value; drawAll(); };
  $('site').onchange = function () { select(this.value || null); };
  Array.prototype.forEach.call(document.querySelectorAll('[data-mode]'), function (b) {
    b.onclick = function () { state.mode = b.getAttribute('data-mode'); drawCalendar(); };
  });

  // ---- map
  var map = L.map('map', { zoomSnap: 0.25, scrollWheelZoom: false });
  L.tileLayer('https://basemap.nationalmap.gov/arcgis/rest/services/USGSShadedReliefOnly/MapServer/tile/{z}/{y}/{x}', {
    maxZoom: 13, attribution: 'USGS The National Map'
  }).addTo(map);
  map.fitBounds([[40.99, -111.06], [45.01, -104.05]], { padding: [10, 10] });
  var marks = {};
  D.sites.forEach(function (s) {
    var m = L.circleMarker([s.lat, s.lon], { radius: 8, weight: 2, color: '#fff', fillOpacity: 0.95 }).addTo(map);
    m.on('click', function () { select(s.id); });
    m.bindTooltip('', { direction: 'top', offset: [0, -6] });
    marks[s.id] = m;
  });

  function drawMap() {
    var M = MEAS[state.meas];
    D.sites.forEach(function (s) {
      var r = s.yr[state.year], v = M.get(r), m = marks[s.id];
      var active = v != null;
      m.setStyle({ fillColor: active ? seqColor(state.meas, v) : '#ffffff', color: s.id === state.site ? '#1f2328' : (active ? '#ffffff' : '#9aa1a9'),
                   weight: s.id === state.site ? 3 : 2, radius: s.id === state.site ? 10 : 8 });
      m.setTooltipContent('<b>' + s.name + '</b><br>' + s.city + ', ' + s.county + ' County<br>' + state.year + ': ' +
        (active ? fmt(v, state.meas === 'bad' ? 0 : 1) + ' ' + M.unit : (r ? 'too few days measured' : 'not measured')));
      if (s.id === state.site) m.bringToFront();
    });
    var lg = '';
    M.cls.forEach(function (c, i) { lg += '<span><i style="background:' + SEQ[i] + '"></i>' + c[1] + '</span>'; });
    lg += '<span><i style="background:#fff;border-color:#9aa1a9"></i>not measured</span>';
    $('lg').innerHTML = lg;
    $('l-map').textContent = M.short + ', ' + state.year;
  }
  // ---- monitor table
  function drawTable() {
    var M = MEAS[state.meas];
    var rows = D.sites.map(function (s) { return { s: s, v: M.get(s.yr[state.year]), r: s.yr[state.year] }; });
    rows.sort(function (a, b) { return (b.v == null ? -1 : b.v) - (a.v == null ? -1 : a.v); });
    var h = '<thead><tr><th>Monitor</th><th style="text-align:right">' + (state.meas === 'bad' ? 'Bad days' : 'µg/m³') + '</th><th style="text-align:right">Days measured</th></tr></thead><tbody>';
    rows.forEach(function (x) {
      h += '<tr data-id="' + x.s.id + '"' + (x.s.id === state.site ? ' class="sel"' : '') + '><td>' + x.s.name + '<br><span style="color:var(--text-faint);font-size:12.5px">' + x.s.city + ', ' + x.s.county + '</span></td><td style="text-align:right">' +
        (x.v == null ? '–' : fmt(x.v, state.meas === 'bad' ? 0 : 1)) + '</td><td style="text-align:right">' + (x.r ? x.r[3] : '–') + '</td></tr>';
    });
    $('tbl').innerHTML = h + '</tbody>';
    Array.prototype.forEach.call($('tbl').querySelectorAll('tbody tr'), function (tr) { tr.onclick = function () { select(tr.getAttribute('data-id')); }; });
    $('t-label').innerHTML = 'Monitors, ' + state.year + ' <span class="count">' + rows.filter(function (x) { return x.r; }).length + ' measuring</span>';
  }

  // ---- statewide bar charts
  function bars(box, vals, opts) {
    box.innerHTML = '';
    var W = 520, H = 200, pd = { l: 34, r: 8, t: 10, b: 24 }, n = YEARS.length;
    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': opts.aria }, box);
    var max = Math.max.apply(null, vals.map(function (v) { return v[0] + v[1]; })) || 1;
    var step = max > 60 ? 20 : max > 30 ? 10 : 5, top = Math.ceil(max / step) * step;
    var y = function (v) { return H - pd.b - v / top * (H - pd.t - pd.b); };
    var bw = (W - pd.l - pd.r) / n;
    for (var g = 0; g <= top; g += step) {
      el('line', { x1: pd.l, x2: W - pd.r, y1: y(g), y2: y(g), stroke: '#e6e8eb' }, svg);
      var t = el('text', { x: pd.l - 6, y: y(g) + 4, 'text-anchor': 'end', 'font-size': 10.5, fill: '#5b6470' }, svg); t.textContent = g;
    }
    var read = box.parentNode.querySelector('.readout');
    YEARS.forEach(function (yr, i) {
      var x = pd.l + i * bw + 2, w = bw - 4, a = vals[i][0], b = vals[i][1];
      var sel = yr === state.year;
      if (a) el('rect', { x: x, width: w, y: y(a), height: y(0) - y(a), fill: '#f47230', rx: 2 }, svg);
      if (b) el('rect', { x: x, width: w, y: y(a + b) , height: y(a) - y(a + b) - (a ? 2 : 0), fill: '#257de0', rx: 2 }, svg);
      if (sel) el('rect', { x: x - 1.5, width: w + 3, y: pd.t - 4, height: H - pd.b - pd.t + 4, fill: 'none', stroke: '#1f2328', 'stroke-width': 1.2, rx: 3 }, svg);
      if (i % 2 === 0 || sel) { var tx = el('text', { x: x + w / 2, y: H - 8, 'text-anchor': 'middle', 'font-size': 10.5, fill: sel ? '#1f2328' : '#5b6470', 'font-weight': sel ? 700 : 400 }, svg); tx.textContent = "'" + String(yr).slice(2); }
      var hit = el('rect', { x: pd.l + i * bw, width: bw, y: pd.t, height: H - pd.t - pd.b, fill: 'transparent', style: 'cursor:pointer' }, svg);
      hit.addEventListener('mouseenter', function () { read.textContent = opts.read(yr, a, b); });
      hit.addEventListener('mouseleave', function () { read.textContent = ''; });
      hit.addEventListener('click', function () { state.year = yr; $('year').value = yr; drawAll(); });
    });
  }
  function drawState() {
    var v1 = YEARS.map(function (y) { var s = D.stats[y] || {}; var a = s.bad_days_smoky_state || 0; return [a, (s.bad_days_state || 0) - a]; });
    bars($('c-bad'), v1, { aria: 'Days per year with at least one Wyoming monitor at or above 35.5', read: function (y, a, b) { return y + ': ' + (a + b) + ' days, ' + a + ' with medium or heavy smoke over the monitor'; } });
    var v2 = YEARS.map(function (y) { var s = D.state[y] || ''; var n = 0; for (var i = 0; i < s.length; i++) if (s[i] !== '-' && +s[i] >= 1) n++; return [n, 0]; });
    bars($('c-smoke'), v2, { aria: 'Days per year with medium or heavy smoke over at least 10 percent of Wyoming', read: function (y, a) { return y + ': ' + a + ' days with medium or heavy smoke over 10% or more of the state'; } });
  }

  // ---- calendar
  function drawCalendar() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-mode]'), function (b) { b.classList.toggle('on', b.getAttribute('data-mode') === state.mode); });
    var box = $('cal'); box.innerHTML = '';
    var s = D.sites.filter(function (x) { return x.id === state.site; })[0];
    var lg = '';
    if (state.mode === 'pm') AQI.forEach(function (a) { lg += '<span><i style="background:' + a[1] + '"></i>' + a[2] + '</span>'; });
    else ['0', '1', '2', '3', '-'].forEach(function (k) { lg += '<span><i style="background:' + SMK[k][0] + '"></i>' + SMK[k][1] + '</span>'; });
    lg += state.mode === 'pm' ? '<span><i style="background:#f0f1f3"></i>Not measured</span>' : '';
    $('cal-lg').innerHTML = lg;
    if (!s) { box.innerHTML = '<p class="note">Pick a monitor on the map, in the table or in the list above.</p>'; $('cal-label').textContent = 'Every day at one monitor'; return; }
    $('cal-label').textContent = 'Every day at ' + s.name + ' (' + s.city + '), ' + s.first + ' to ' + s.last;
    var CW = 2.5, RH = 11, L0 = 40, T0 = 18, W = L0 + 366 * CW + 4, rows = YEARS.filter(function (y) { return s.pm[y]; });
    var H = T0 + rows.length * RH + 4;
    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'Daily PM2.5 calendar for ' + s.name }, box);
    var cum = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
    cum.forEach(function (c, i) { var t = el('text', { x: L0 + c * CW + 1, y: 11, 'font-size': 9.5, fill: '#5b6470' }, svg); t.textContent = MON[i]; });
    rows.forEach(function (y, r) {
      var t = series(s, y), yy = T0 + r * RH;
      var lab = el('text', { x: L0 - 6, y: yy + 8.5, 'text-anchor': 'end', 'font-size': 9.5, fill: y === state.year ? '#1f2328' : '#5b6470', 'font-weight': y === state.year ? 700 : 400 }, svg); lab.textContent = y;
      var n = isLeap(y) ? 366 : 365;
      for (var i = 0; i < n; i++) {
        var v = t.pm[i], c = t.sm[i] || '-', col;
        if (state.mode === 'pm') col = v == null ? '#f0f1f3' : aqiColor(v);
        else col = SMK[c][0];
        var off = (!isLeap(y) && i >= 59) ? 1 : 0;   // keep months aligned across years
        el('rect', { x: L0 + (i + off) * CW, y: yy, width: CW, height: RH - 2, fill: col }, svg);
      }
      if (y === state.year) el('rect', { x: L0 - 1, y: yy - 1, width: 366 * CW + 2, height: RH, fill: 'none', stroke: '#1f2328', 'stroke-width': 0.8 }, svg);
    });
    var hit = el('rect', { x: L0, y: T0, width: 366 * CW, height: rows.length * RH, fill: 'transparent' }, svg);
    hit.addEventListener('mousemove', function (e) {
      var p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
      var q = p.matrixTransform(svg.getScreenCTM().inverse());
      var r = Math.floor((q.y - T0) / RH), col = Math.floor((q.x - L0) / CW);
      var y = rows[r]; if (y == null) return;
      var i = col; if (!isLeap(y)) { if (col === 59) { $('cal-read').textContent = ''; return; } if (col > 59) i = col - 1; }
      var t = series(s, y), v = t.pm[i], c = t.sm[i] || '-';
      $('cal-read').textContent = dateOf(y, i) + ': PM2.5 ' + (v == null ? 'not measured' : v.toFixed(1) + ' µg/m³') + '; smoke overhead: ' + SMK[c][1].toLowerCase();
    });
    hit.addEventListener('mouseleave', function () { $('cal-read').textContent = ''; });
  }

  // ---- detail
  function drawDetail() {
    var s = D.sites.filter(function (x) { return x.id === state.site; })[0];
    if (!s) { $('detail').innerHTML = ''; return; }
    var r = s.yr[state.year], T = totals(s);
    var h = '<p style="margin:0 0 8px;color:var(--text-dim)">' + s.city + ', ' + s.county + ' County · measured ' + s.first + ' to ' + s.last + ' · AQS site 56-' + s.id + '</p>';
    if (r) {
      h += '<p style="margin:0 0 8px"><b>' + state.year + ':</b> yearly average ' + fmt(r[0]) + ' µg/m³' + (r[1] != null ? ', of which about ' + fmt(r[1]) + ' came from smoke days' : '') +
        '; ' + r[2] + ' day' + (r[2] === 1 ? '' : 's') + ' at or above 35.5; ' + r[3] + ' days measured' + (r[1] == null ? ' (too few for a smoke estimate)' : '') + '.</p>';
    } else h += '<p style="margin:0 0 8px">Not measured in ' + state.year + '.</p>';
    h += '<p style="margin:0"><b>Whole record:</b> ' + T.bad + ' day' + (T.bad === 1 ? '' : 's') + ' at or above 35.5 in ' + T.days.toLocaleString() + ' days measured' +
      (T.bad ? '; ' + T.badSmoky + ' had medium or heavy smoke overhead and ' + T.badClear + ' had no smoke at all on the satellite map.' : '.') + '</p>';
    $('detail').innerHTML = h;
  }

  // ---- latest hour from the AirNow snapshot (written hourly by a GitHub Action; no key in the browser)
  (function liveNow() {
    var CAT = { 1: [AQI[0][1], 'Good'], 2: [AQI[1][1], 'Moderate'], 3: [AQI[2][1], 'Unhealthy for sensitive groups'], 4: [AQI[3][1], 'Unhealthy'], 5: [AQI[4][1], 'Very unhealthy'], 6: [AQI[5][1], 'Hazardous'] };
    fetch('https://raw.githubusercontent.com/Sandy9687/wyoming-smoke-pm25/main/live/latest.json', { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (j) {
        var s = j.sites.slice().sort(function (a, b) { return b.pm25 - a.pm25; });
        var h = '<p style="margin:0 0 10px">' + s.length + ' monitors reporting · snapshot ' + j.fetched_utc.replace('T', ' ') + ' (UTC)</p><div class="live-grid">';
        s.forEach(function (x) {
          var c = CAT[x.category] || ['#f0f1f3', 'Unknown'];
          h += '<div class="live-item"><i style="background:' + c[0] + '"></i><b>' + x.pm25.toFixed(1) + '</b> µg/m³ <span>' + x.site + ' · ' + c[1] + ' · ' + x.utc.slice(11) + ' UTC</span></div>';
        });
        $('live-body').innerHTML = h + '</div>';
      })
      .catch(function () { $('live-body').textContent = 'The latest snapshot could not be loaded right now.'; });
  })();

  function select(id) { state.site = id; $('site').value = id || ''; drawAll(); }
  function drawAll() { drawMap(); drawTable(); drawState(); drawDetail(); drawCalendar(); }

  // demo: the monitor with the most bad days, in the year with the most statewide bad days
  if (location.hash === '#demo') {
    var best = D.sites.map(function (s) { return [totals(s).bad, s.id]; }).sort(function (a, b) { return b[0] - a[0]; })[0];
    var by = YEARS.slice().sort(function (a, b) { return ((D.stats[b] || {}).bad_days_state || 0) - ((D.stats[a] || {}).bad_days_state || 0); })[0];
    state.year = by; state.site = best[1];
    $('site').value = best[1];
  }
  $('year').value = state.year;
  drawAll();
})();

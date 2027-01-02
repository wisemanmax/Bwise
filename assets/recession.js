/* ============================================================================
   Draw a recession: the page. The loans themselves are in recession-model.js.

   The model runs in background workers, a band of the grid each. While the line
   is being dragged only the newest shape matters, so a run that is overtaken is
   finished and shown, and the next one starts from the latest position.
   ============================================================================ */

(function () {
  'use strict';

  var root = document.querySelector('[data-sim]');
  if (!root || !window.recessionModel) return;
  var model = window.recessionModel();
  var MONTHS = model.MONTHS, TOP_U = 16;
  function $(s) { return document.querySelector(s); }
  function el(name, attrs, parent) {
    var e = document.createElementNS('http://www.w3.org/2000/svg', name);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  // --------------------------------------------------------------------------
  // Settings
  // --------------------------------------------------------------------------
  var PRESETS = [
    ['Calm', [4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4], ''],
    ['Mild', [4, 4.4, 5.2, 6, 6.2, 5.8, 5.3, 4.9, 4.6, 4.4, 4.2], ''],
    ['Slow and deep', [5, 5.6, 7.4, 9.4, 10, 9.6, 9.3, 9, 8.5, 8.2, 7.9], 'Roughly the shape of the years after 2007. Drawn by hand, not official figures.'],
    ['Sudden spike', [4, 14, 8, 6, 5, 4.5, 4, 4, 4, 4, 4], 'Roughly the shape of 2020. In real life stimulus money and paused payments softened that one, and this model knows nothing about either.'],
    ['Worst case', [4, 7, 11, 14, 15, 15, 14, 13, 12, 11, 10], 'Worse than anything since the 1930s. Can you find settings that survive it?']
  ];
  var state = { points: PRESETS[2][1].slice(), cutoff: 600, cushion: 5, plans: false };

  // A shared link carries the whole set-up. Anything odd in it is ignored.
  (function () {
    var q = new URLSearchParams(location.hash.slice(1));
    var u = (q.get('u') || '').split('-').map(Number);
    if (u.length === 11 && u.every(function (n) { return n >= 0 && n <= TOP_U * 10; })) state.points = u.map(function (n) { return n / 10; });
    var c = Number(q.get('min')), k = Number(q.get('cushion'));
    if (c >= 560 && c <= 760) state.cutoff = Math.round(c / 10) * 10;
    if (k >= 2 && k <= 15) state.cushion = Math.round(k);
    state.plans = q.get('plans') === '1';
  })();

  // Small screens and small machines get a quarter of the loans, and are told so
  var roomy = window.innerWidth >= 760 && !(navigator.deviceMemory < 4);
  var side = roomy ? 1000 : 500;
  var loans = side * side;
  $('[data-loans]').textContent = roomy ? 'A million' : 'A quarter of a million';

  // --------------------------------------------------------------------------
  // Workers
  // --------------------------------------------------------------------------
  function workerBody() {
    var band;
    self.onmessage = function (e) {
      var d = e.data;
      if (d.side) { band = model.Band(d.side, d.from, d.to); return; }
      var out = d.buffer && d.buffer.byteLength === band.size ? new Uint8Array(d.buffer) : new Uint8Array(band.size);
      var part = band.run(d.options, out);
      self.postMessage({ part: part, buffer: out.buffer, shade: band.shade }, [out.buffer]);
      band.shade = null; // only needed once
    };
  }

  var bands = []; // { from, to, rows, worker, out, spare }
  var count = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 1));
  for (var b = 0; b < count; b++) bands.push({ from: Math.round(b * side / count), to: Math.round((b + 1) * side / count) });
  try {
    var url = URL.createObjectURL(new Blob(['var model=(' + window.recessionModel + ')();(' + workerBody + ')()'], { type: 'text/javascript' }));
    bands.forEach(function (band) { band.worker = new Worker(url); });
  } catch (e) {
    bands.forEach(function (band) { band.worker = null; });
  }
  bands.forEach(function (band) {
    if (band.worker) band.worker.postMessage({ side: side, from: band.from, to: band.to });
    else { band.local = model.Band(side, band.from, band.to); band.shade = band.local.shade; }
  });

  var busy = false, again = false, after = [], result = null, speeds = [];

  function options() { return { unemployment: model.curve(state.points), cutoff: state.cutoff, plans: state.plans }; }

  function run(then) {
    if (then) after.push(then);
    if (busy) { again = true; return; }
    busy = true; again = false;
    var calls = after; after = [];
    var began = performance.now(), o = options();
    Promise.all(bands.map(function (band) {
      return new Promise(function (done, fail) {
        if (band.local) {
          var out = band.spare || new Uint8Array(band.local.size);
          return done({ part: band.local.run(o, out), out: out });
        }
        band.worker.onmessage = function (e) { if (e.data.shade) band.shade = e.data.shade; done({ part: e.data.part, out: new Uint8Array(e.data.buffer) }); };
        band.worker.onerror = fail;
        var spare = band.spare && band.spare.buffer;
        band.spare = null;
        band.worker.postMessage({ options: o, buffer: spare }, spare ? [spare] : []);
      });
    })).then(function (done) {
      done.forEach(function (d, i) { bands[i].spare = bands[i].out || null; bands[i].out = d.out; bands[i].part = d.part; });
      speeds.push(performance.now() - began);
      tally();
      busy = false;
      calls.forEach(function (f) { f(); });
      if (again) run();
    }).catch(function () {
      busy = false;
      $('[data-verdict]').textContent = 'This browser couldn’t run the loans.';
      $('[data-verdict-sub]').textContent = 'Reloading the page may help.';
    });
  }

  // --------------------------------------------------------------------------
  // The grid
  // --------------------------------------------------------------------------
  var canvas = $('[data-grid]');
  canvas.width = canvas.height = side;
  var ctx = canvas.getContext('2d', { alpha: false });
  var image = ctx.createImageData(side, side);
  var pixels = new Uint32Array(image.data.buffer);
  var style = getComputedStyle(root);
  function colour(name) {
    var h = style.getPropertyValue(name).trim();
    return (255 << 24 | parseInt(h.slice(5, 7), 16) << 16 | parseInt(h.slice(3, 5), 16) << 8 | parseInt(h.slice(1, 3), 16)) >>> 0;
  }
  var C = { behind: colour('--behind'), lost: colour('--lost'), paid: colour('--paid') };
  var ON_TIME = new Uint32Array([colour('--on-time'), colour('--on-time-2'), colour('--on-time-3')]);
  var NOT_LENT = 0xff0b0908, FRESH = 0xffd8e8ff; // a loan flashes pale in the month it is written off
  var look = new Uint32Array([0, C.behind, C.behind, C.behind, C.lost, C.paid, NOT_LENT, 0]);

  var month = MONTHS;
  function paint() {
    var p = 0;
    bands.forEach(function (band) {
      var n = (band.to - band.from) * side, now = month * n, was = Math.max(0, month - 1) * n, out = band.out, shade = band.shade;
      for (var i = 0; i < n; i++, p++) {
        var s = out[now + i];
        pixels[p] = s === 0 ? ON_TIME[shade[i]] : s === 4 && out[was + i] !== 4 ? FRESH : look[s];
      }
    });
    ctx.putImageData(image, 0, 0);
  }

  // --------------------------------------------------------------------------
  // Words and numbers
  // --------------------------------------------------------------------------
  var whole = new Intl.NumberFormat('en-US');
  function pct(n, d) { return (n * 100).toFixed(d === undefined ? 1 : d) + '%'; }
  function money(n) {
    var a = Math.abs(n), s = a >= 1e9 ? (a / 1e9).toFixed(1) + ' billion' : Math.round(a / 1e6) + ' million';
    return (n < 0 ? '-' : '') + '$' + s;
  }

  var key = [['On time', '--on-time'], ['Behind', '--behind'], ['Written off', '--lost'], ['Paid off', '--paid']].map(function (k) {
    var box = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
    dt.textContent = k[0]; dt.style.setProperty('--c', 'var(' + k[1] + ')');
    box.appendChild(dt); box.appendChild(dd);
    $('[data-key]').appendChild(box);
    return dd;
  });

  function verdict(t) {
    var low = Math.min.apply(null, t.capital), end = t.capital[MONTHS], start = state.cushion / 100;
    if (t.fails !== null) return 'The lender runs out of money in month ' + t.fails + '.';
    if (low < 0.01) return 'The lender survives, barely.';
    if (end < start) return 'The lender survives, but weaker.';
    return 'The lender comes through fine.';
  }

  function tally() {
    result = model.total(bands.map(function (b) { return b.part; }), state.cushion / 100);
    var line = verdict(result);
    if ($('[data-verdict]').textContent !== line) $('[data-verdict]').textContent = line;
    var lost = result.counts[MONTHS][4], made = loans - result.counts[MONTHS][6];
    var at = result.fails;
    $('[data-verdict-sub]').textContent = at !== null
      ? 'By then ' + pct(result.counts[at][4] / made) + ' of its loans had been written off, and the ' + money(result.lent * state.cushion / 100) + ' of its own money it started with was gone.'
      : 'Over five years ' + pct(lost / made) + ' of its loans are written off and it ' +
      (result.profit < 0 ? 'loses ' + money(-result.profit) : 'makes ' + money(result.profit)) + ' on ' + money(result.lent) + ' lent.';
    drawCushion();
    years();
    show();
    var best = Math.min.apply(null, speeds.slice(-5));
    $('[data-speed]').textContent = 'Here that is ' + whole.format(loans) + ' loans over five years in about ' + (best < 950 ? Math.max(10, Math.round(best / 10) * 10) + ' milliseconds.' : (best / 1000).toFixed(1) + ' seconds.');
  }

  // Everything that depends on which month is showing
  function show() {
    if (!result) return;
    paint();
    var c = result.counts[month], u = model.curve(state.points)[month];
    [c[0], c[1] + c[2] + c[3], c[4], c[5]].forEach(function (n, i) { key[i].textContent = whole.format(n); });
    slider.value = month;
    slider.setAttribute('aria-valuetext', 'Month ' + month);
    $('[data-month-label]').textContent = 'Month ' + month;
    $('[data-u-now]').textContent = u.toFixed(1) + '%';
    $('[data-c-now]').textContent = result.capital[month] < 0 ? 'Out of money' : pct(result.capital[month]) + ' of what it lent';
    [uNow, cNow].forEach(function (l, i) { var x = X(month, i ? cBox : uBox); l.setAttribute('x1', x); l.setAttribute('x2', x); });
    cDot.setAttribute('cx', X(month, cBox));
    cDot.setAttribute('cy', cY(result.capital[month]));
    if (tipAt) tip();
  }

  function years() {
    var body = $('[data-years-body]'), u = model.curve(state.points);
    body.textContent = '';
    [0, 12, 24, 36, 48, 60].forEach(function (m) {
      var tr = document.createElement('tr');
      [m ? 'End of year ' + m / 12 : 'Start', u[m].toFixed(1) + '%', pct(result.behind[m]), whole.format(result.counts[m][4]), money(result.lost[m]), result.capital[m] < 0 ? 'Out of money' : pct(result.capital[m])].forEach(function (v, i) {
        var cell = document.createElement(i ? 'td' : 'th');
        if (!i) cell.scope = 'row';
        cell.textContent = v;
        tr.appendChild(cell);
      });
      body.appendChild(tr);
    });
  }

  // --------------------------------------------------------------------------
  // Charts. Both share the same time axis.
  // --------------------------------------------------------------------------
  var LEFT = 34, RIGHT = 10, TOP = 10, FOOT = 20;
  function X(m, box) { return LEFT + m / MONTHS * (box.w - LEFT - RIGHT); }
  function path(values, x, y) { return values.map(function (v, m) { return (m ? 'L' : 'M') + x(m).toFixed(1) + ' ' + y(v).toFixed(1); }).join(''); }
  function axis(svg, box, ticks, y, unit) {
    ticks.forEach(function (t) {
      el('line', { class: 'rule', x1: LEFT, x2: box.w - RIGHT, y1: y(t), y2: y(t) }, svg);
      el('text', { x: LEFT - 7, y: y(t) + 4, 'text-anchor': 'end' }, svg).textContent = t + unit;
    });
    [0, 12, 24, 36, 48, 60].forEach(function (m) {
      el('text', { x: X(m, box), y: box.h - 3, 'text-anchor': m === 0 ? 'start' : m === 60 ? 'end' : 'middle' }, svg).textContent = m === 60 ? '5 years' : m ? m / 12 : 'Start';
    });
  }

  // Unemployment: the one you draw
  var draw = $('[data-draw]'), uBox = {}, uSvg, uLine, uWash, uNow, handles = [], current = 4, hint, touched = false;
  function uY(v) { return TOP + (1 - v / TOP_U) * (uBox.h - TOP - FOOT); }
  function buildDraw() {
    draw.textContent = ''; handles = [];
    uBox = { w: draw.clientWidth, h: draw.clientHeight };
    uSvg = el('svg', { viewBox: '0 0 ' + uBox.w + ' ' + uBox.h }, draw);
    axis(uSvg, uBox, [0, 4, 8, 12, 16], uY, '%');
    uNow = el('line', { class: 'now', y1: TOP, y2: uBox.h - FOOT }, uSvg);
    uWash = el('path', { class: 'wash' }, uSvg);
    uLine = el('path', { class: 'line' }, uSvg);
    hint = el('text', { class: 'hint', 'text-anchor': 'middle' }, uSvg);
    if (!touched) hint.textContent = 'Drag anywhere to redraw it';
    state.points.forEach(function (v, i) {
      var g = el('g', { role: 'slider', tabindex: i === current ? 0 : -1, 'aria-valuemin': 0, 'aria-valuemax': TOP_U, 'aria-label': i ? 'Unemployment after ' + i * 6 + ' months' : 'Unemployment at the start', 'aria-orientation': 'vertical' }, uSvg);
      el('circle', { class: 'ring', r: 10 }, g);
      el('circle', { class: 'dot', r: 5 }, g);
      g.addEventListener('keydown', function (e) { keys(e, i); });
      g.addEventListener('focus', function () { current = i; handles.forEach(function (h, j) { h.setAttribute('tabindex', j === i ? 0 : -1); }); });
      handles.push(g);
    });
    drawLine();
  }
  function drawLine() {
    var c = model.curve(state.points), x = function (m) { return X(m, uBox); };
    var d = path(c, x, uY);
    uLine.setAttribute('d', d);
    uWash.setAttribute('d', d + 'L' + x(MONTHS) + ' ' + uY(0) + 'L' + x(0) + ' ' + uY(0) + 'Z');
    handles.forEach(function (g, i) {
      g.setAttribute('transform', 'translate(' + X(i * 6, uBox) + ' ' + uY(state.points[i]) + ')');
      g.setAttribute('aria-valuenow', state.points[i]);
      g.setAttribute('aria-valuetext', state.points[i].toFixed(1) + '%');
    });
    hint.setAttribute('x', X(36, uBox));
    hint.setAttribute('y', c[36] > 8 ? uY(2.6) : uY(13.4));
    var match = '';
    chips.forEach(function (chip, i) {
      var on = PRESETS[i][1].every(function (v, j) { return Math.abs(v - state.points[j]) < 0.05; });
      chip.setAttribute('aria-pressed', on);
      if (on) match = PRESETS[i][2];
    });
    $('[data-note]').textContent = match;
  }
  function set(i, v) { state.points[i] = Math.round(Math.max(0, Math.min(TOP_U, v)) * 10) / 10; }
  function keys(e, i) {
    var step = { ArrowUp: 0.5, ArrowDown: -0.5, PageUp: 2, PageDown: -2 }[e.key];
    if (step) { set(i, state.points[i] + step); changed(); }
    else if (e.key === 'ArrowRight' && i < 10) handles[i + 1].focus();
    else if (e.key === 'ArrowLeft' && i > 0) handles[i - 1].focus();
    else if (e.key === 'Home') { set(i, 0); changed(); }
    else if (e.key === 'End') { set(i, TOP_U); changed(); }
    else return;
    e.preventDefault();
  }

  var held = null;
  function at(e) {
    var r = draw.getBoundingClientRect();
    return { i: (e.clientX - r.left - LEFT) / (uBox.w - LEFT - RIGHT) * 10, v: (1 - (e.clientY - r.top - TOP) / (uBox.h - TOP - FOOT)) * TOP_U };
  }
  function pull(e) {
    var p = at(e), from = held || p, a = Math.round(from.i), b = Math.round(p.i), way = b < a ? -1 : 1;
    // A quick drag can jump over points, so fill in the ones it passed
    for (var i = a; ; i += way) {
      if (i >= 0 && i <= 10) set(i, b === a ? p.v : from.v + (p.v - from.v) * (i - a) / (b - a));
      if (i === b) break;
    }
    held = p;
    changed(true);
  }
  draw.addEventListener('pointerdown', function (e) {
    if (e.button) return;
    e.preventDefault();
    draw.setPointerCapture(e.pointerId);
    draw.classList.add('is-held');
    if (!touched) { touched = true; hint.textContent = ''; }
    held = null;
    stop(); month = MONTHS;
    pull(e);
  });
  draw.addEventListener('pointermove', function (e) { if (held) pull(e); });
  ['pointerup', 'pointercancel'].forEach(function (type) {
    draw.addEventListener(type, function () {
      if (!held) return;
      held = null;
      draw.classList.remove('is-held');
      run(replay);
    });
  });

  var chips = PRESETS.map(function (p) {
    var chip = document.createElement('button');
    chip.type = 'button'; chip.className = 'chip'; chip.textContent = p[0];
    chip.addEventListener('click', function () { state.points = p[1].slice(); drawLine(); run(replay); });
    $('[data-presets]').appendChild(chip);
    return chip;
  });

  // The lender's cushion: what the drawing did to it
  var cushionBox = $('[data-cushion]'), cBox = {}, cNow, cDot, cTop = 0.1, cLow = -0.02;
  function cY(v) { return TOP + (cTop - Math.max(cLow, v)) / (cTop - cLow) * (cBox.h - TOP - FOOT); }
  function drawCushion() {
    if (!result) return;
    var cap = result.capital;
    cBox = { w: cushionBox.clientWidth, h: cushionBox.clientHeight };
    cTop = Math.max(0.1, Math.ceil(Math.max.apply(null, cap) * 20) / 20);
    cLow = -cTop * 0.18;
    cushionBox.textContent = '';
    var svg = el('svg', { viewBox: '0 0 ' + cBox.w + ' ' + cBox.h, role: 'img', 'aria-label': 'The lender’s cushion over five years. ' + verdict(result) }, cushionBox);
    var x = function (m) { return X(m, cBox); };
    axis(svg, cBox, cTop > 0.15 ? [0, 10, 20] : [0, 5, 10].concat(cTop > 0.1 ? [15] : []), function (t) { return cY(t / 100); }, '%');
    el('line', { class: 'zero', x1: LEFT, x2: cBox.w - RIGHT, y1: cY(0), y2: cY(0) }, svg);
    var stop = result.fails === null ? MONTHS : result.fails, upTo = cap.slice(0, stop + 1).map(function (v) { return Math.max(0, v); });
    var d = path(upTo, x, cY);
    el('path', { class: 'wash', d: d + 'L' + x(stop) + ' ' + cY(0) + 'L' + x(0) + ' ' + cY(0) + 'Z' }, svg);
    cNow = el('line', { class: 'now', y1: TOP, y2: cBox.h - FOOT }, svg);
    el('path', { class: 'line', d: d }, svg);
    if (result.fails !== null) {
      el('circle', { class: 'fail', cx: x(stop), cy: cY(0), r: 6 }, svg);
      var right = stop > 36;
      el('text', { class: 'hint', x: x(stop) + (right ? -12 : 12), y: cY(0) - 9, 'text-anchor': right ? 'end' : 'start' }, svg).textContent = 'Out of money, month ' + stop;
    }
    cDot = el('circle', { class: 'dot', r: 4.5 }, svg);
    if (result.fails !== null) cDot.setAttribute('visibility', 'hidden');
  }
  function scrub(e) {
    var r = cushionBox.getBoundingClientRect();
    stop();
    month = Math.max(0, Math.min(MONTHS, Math.round((e.clientX - r.left - LEFT) / (cBox.w - LEFT - RIGHT) * MONTHS)));
    show();
  }
  cushionBox.addEventListener('pointermove', function (e) { if (e.pointerType === 'mouse' && result) scrub(e); });
  cushionBox.addEventListener('pointerdown', function (e) { if (result) scrub(e); });

  // --------------------------------------------------------------------------
  // Playing it back
  // --------------------------------------------------------------------------
  var slider = $('[data-month]'), play = $('[data-play]'), timer = null, startedAt = 0, startedFrom = 0;
  function icon(on) {
    $('[data-play-icon]').setAttribute('d', on ? 'M7 5h3.6v14H7zM13.4 5H17v14h-3.6z' : 'M7 4.5v15l12.5-7.5z');
    play.setAttribute('aria-label', on ? 'Pause' : 'Play');
  }
  function stop() { if (timer) cancelAnimationFrame(timer); timer = null; icon(false); }
  function start(from) {
    stop();
    startedFrom = from; startedAt = 0; icon(true);
    timer = requestAnimationFrame(function tick(t) {
      if (!startedAt) startedAt = t;
      var m = Math.min(MONTHS, Math.round(startedFrom + (t - startedAt) / 1000 * 11));
      if (m !== month) { month = m; show(); }
      if (m >= MONTHS) return stop();
      timer = requestAnimationFrame(tick);
    });
  }
  // After a change, watch it happen from the beginning, unless motion is unwelcome
  function replay() {
    if (held) return;
    if (calm.matches) { stop(); month = MONTHS; show(); } else start(0);
  }
  play.addEventListener('click', function () { if (timer) stop(); else start(month >= MONTHS ? 0 : month); });
  slider.addEventListener('input', function () { stop(); month = +slider.value; show(); });

  function changed() { touched = true; drawLine(); run(); }

  // --------------------------------------------------------------------------
  // The lender's decisions
  // --------------------------------------------------------------------------
  var cutoff = $('[data-cutoff]'), cushion = $('[data-start]'), plans = $('[data-plans]');
  function levers() {
    cutoff.value = state.cutoff; cushion.value = state.cushion; plans.checked = state.plans;
    $('[data-cutoff-label]').textContent = state.cutoff;
    $('[data-start-label]').textContent = state.cushion + '%';
    $('[data-cut]').style.width = (state.cutoff - model.SCORE[0]) / (model.SCORE[1] - model.SCORE[0]) * 100 + '%';
  }
  cutoff.addEventListener('input', function () { state.cutoff = +cutoff.value; levers(); stop(); month = MONTHS; run(); });
  cushion.addEventListener('input', function () { state.cushion = +cushion.value; levers(); if (result) tally(); });
  plans.addEventListener('change', function () { state.plans = plans.checked; run(replay); });
  cutoff.addEventListener('change', function () { run(replay); });

  // --------------------------------------------------------------------------
  // One loan, up close
  // --------------------------------------------------------------------------
  var tipBox = $('[data-tip]'), tipAt = null;
  var WORDS = ['On time', 'One month behind', 'Two months behind', 'Three months behind', 'Written off', 'Paid off', 'Turned down'];
  function tip() {
    var x = tipAt.x, y = tipAt.y, l = model.loan(x, y, side);
    var band = bands.filter(function (b) { return y >= b.from && y < b.to; })[0];
    var n = (band.to - band.from) * side, i = (y - band.from) * side + x;
    var s = band.out[month * n + i], since = month;
    while (since > 0 && band.out[(since - 1) * n + i] === s) since--;
    tipBox.textContent = '';
    var head = document.createElement('strong');
    head.textContent = WORDS[s] + (s >= 4 && s < 6 ? ' in month ' + since : '');
    tipBox.appendChild(head);
    var boss = model.employer(x, y, side), trade = model.WORK[model.work(boss)][0], closed = model.closures(model.curve(state.points))[boss];
    ['Loan ' + whole.format(y * side + x + 1), '$' + whole.format(l.amount) + ' over ' + l.term / 12 + ' years', 'Score ' + l.score + ', ' + Math.round(l.dti * 100) + '% of income to debt', 'Works in ' + trade + (closed && closed <= month ? '. Employer closed in month ' + closed : '')].forEach(function (t) {
      var row = document.createElement('span'); row.textContent = t; tipBox.appendChild(row);
    });
    if (s !== 6) {
      var bar = document.createElement('i');
      for (var m = 0; m <= month; m++) {
        var step = document.createElement('b'), v = band.out[m * n + i];
        step.style.background = 'var(' + (v === 0 ? '--on-time' : v < 4 ? '--behind' : v === 4 ? '--lost' : '--paid') + ')';
        bar.appendChild(step);
      }
      tipBox.appendChild(bar);
    }
    tipBox.hidden = false;
    var w = canvas.clientWidth, px = (x + 0.5) / side * w, py = (y + 0.5) / side * w;
    tipBox.style.left = Math.max(6, Math.min(w - tipBox.offsetWidth - 6, px + 14)) + 'px';
    tipBox.style.top = Math.max(6, py + 16 + tipBox.offsetHeight > w ? py - tipBox.offsetHeight - 14 : py + 16) + 'px';
  }
  function point(e) {
    if (!result) return;
    var r = canvas.getBoundingClientRect();
    tipAt = { x: Math.max(0, Math.min(side - 1, Math.floor((e.clientX - r.left) / r.width * side))), y: Math.max(0, Math.min(side - 1, Math.floor((e.clientY - r.top) / r.height * side))) };
    tip();
  }
  function unpoint() { tipAt = null; tipBox.hidden = true; }
  canvas.addEventListener('pointermove', function (e) { if (e.pointerType === 'mouse') point(e); });
  canvas.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') unpoint(); });
  canvas.addEventListener('click', point);
  document.addEventListener('pointerdown', function (e) { if (tipAt && e.target !== canvas) unpoint(); });

  // --------------------------------------------------------------------------
  // Share
  // --------------------------------------------------------------------------
  $('[data-share]').addEventListener('click', function () {
    var hash = '#u=' + state.points.map(function (p) { return Math.round(p * 10); }).join('-') + '&min=' + state.cutoff + '&cushion=' + state.cushion + (state.plans ? '&plans=1' : '');
    try { history.replaceState(null, '', hash); } catch (e) { /* not allowed on file:// in some browsers */ }
    var link = location.href.split('#')[0] + hash, note = $('[data-share-note]');
    (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(function () { note.textContent = 'Copied.'; }, function () { note.textContent = 'It’s in the address bar now. Copy it from there.'; });
  });

  // --------------------------------------------------------------------------
  root.hidden = false;
  $('[data-years]').hidden = false;
  levers();
  buildDraw();
  var width = draw.clientWidth;
  window.addEventListener('resize', function () {
    if (draw.clientWidth === width) return;
    width = draw.clientWidth;
    buildDraw(); drawCushion(); show();
  });
  run(replay);
})();

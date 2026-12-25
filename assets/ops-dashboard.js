/* ============================================================================
   Operations Dashboard — figures and charts.

   Everything with a number that depends on the filters is worked out here from
   assets/data/dashboard-data.json, so the headline, the charts, the brief and
   the squad cards cannot disagree. The page script owns the filters
   (filterState, hasMatch) and fires "dash:filter" after each change.

   The HTML already holds today's figures, so the page still reads correctly
   if this file or the data does not load.
   ============================================================================ */

(function () {
  'use strict';

  var flowEl = document.getElementById('flow-chart');
  if (!flowEl || typeof filterState !== 'object') return;

  var RANGES = {
    today: { days: 1, words: 'today', since: 'since yesterday', versus: 'vs yesterday', title: 'today' },
    week: { days: 7, words: 'in the last 7 days', since: 'in 7 days', versus: 'vs prior 7 days', title: 'last 7 days' },
    month: { days: 30, words: 'in the last 30 days', since: 'in 30 days', versus: 'vs prior 30 days', title: 'last 30 days' }
  };
  var SVG = 'http://www.w3.org/2000/svg';
  var data = null;
  var flow = null; // what the flow chart last drew: { points, summary }

  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }
  function num(n) { return Math.round(n).toLocaleString('en-US'); }
  function signed(n, text) { return (n > 0 ? '+' : n < 0 ? '-' : '') + (text || num(Math.abs(n))); }
  function put(sel, text) { $$(sel).forEach(function (el) { el.textContent = text; }); }
  function add(a, b) { return a + b; }
  function total(list, days, skip) {
    var end = list.length - (skip || 0);
    return list.slice(end - days, end).reduce(add, 0);
  }
  function make(tag, className, text) {
    var el = document.createElement(tag);
    if (className) el.className = className;
    if (text != null) el.textContent = text;
    return el;
  }
  function draw(tag, attrs, parent) {
    var el = document.createElementNS(SVG, tag);
    Object.keys(attrs).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(el);
    return el;
  }

  // --------------------------------------------------------------------------
  // Figures
  // --------------------------------------------------------------------------
  function queuesInView() {
    var words = filterState.search.trim().toLowerCase();
    return data.queues.filter(function (q) {
      return hasMatch(q.domain, filterState.view) && hasMatch(q.team, filterState.team) &&
        hasMatch(q.priority, filterState.priority) && hasMatch(q.status, filterState.status) &&
        (!words || (q.name + ' ' + q.unit + ' ' + q.team + ' squad').toLowerCase().indexOf(words) !== -1);
    });
  }

  function measure(queues, days, skip) {
    var out = { open: 0, opened: 0, closed: 0, inSla: 0 };
    queues.forEach(function (q) {
      out.open += q.open;
      out.opened += total(q.opened, days, skip);
      out.closed += total(q.closed, days, skip);
      out.inSla += total(q.inSla, days, skip);
    });
    out.sla = out.closed ? 100 * out.inSla / out.closed : null;
    return out;
  }

  // "+12% vs yesterday" with an arrow; better: 'up', 'down' or null for neither
  function showDelta(el, change, text, better, small) {
    el.textContent = '';
    var flat = Math.abs(change) < 0.05;
    if (Math.abs(change) < (small || 0)) better = null; // real, but not worth a red or green
    var good = !flat && better && (change > 0) === (better === 'up');
    el.className = 'figure-delta' + (good ? ' is-good' : !flat && better ? ' is-bad' : '');
    if (!flat) {
      var arrow = make('i', 'fas ' + (change > 0 ? 'fa-arrow-up' : 'fa-arrow-down'));
      arrow.setAttribute('aria-hidden', 'true');
      el.appendChild(arrow);
    }
    el.appendChild(make('span', '', text));
  }

  function percentChange(now, before) { return before ? 100 * (now - before) / before : 0; }

  function renderHeadline(queues, range) {
    var now = measure(queues, range.days);
    var before = measure(queues, range.days, range.days);
    var net = now.opened - now.closed;
    var tiles = {
      open: [num(now.open), net, signed(net) + ' ' + range.since, 'down'],
      opened: [num(now.opened), percentChange(now.opened, before.opened), null, null],
      closed: [num(now.closed), percentChange(now.closed, before.closed), null, 'up'],
      sla: [now.sla == null ? '–' : Math.round(now.sla) + '%', now.sla - before.sla, signed(now.sla - before.sla, Math.abs(now.sla - before.sla).toFixed(1)) + ' pts ' + range.versus, 'up']
    };
    Object.keys(tiles).forEach(function (key) {
      var tile = document.querySelector('[data-headline="' + key + '"]');
      var t = tiles[key];
      tile.querySelector('.quickview__item-total').textContent = queues.length ? t[0] : '–';
      var delta = tile.querySelector('.figure-delta');
      if (!queues.length) return showDelta(delta, 0, 'Nothing in this view', null);
      showDelta(delta, t[1], t[2] || signed(t[1], Math.abs(t[1]).toFixed(0) + '%') + ' ' + range.versus, t[3], key === 'open' ? 0 : 1);
    });
  }

  // --------------------------------------------------------------------------
  // Points for the flow chart: hours for today, days for the longer ranges
  // --------------------------------------------------------------------------
  // Shares a day's count over the working hours without losing any to rounding
  function byHour(count, weights) {
    var sum = weights.reduce(add, 0);
    var done = 0;
    var before = 0;
    return weights.map(function (w) {
      done += w;
      var upTo = Math.round(count * done / sum);
      var here = upTo - before;
      before = upTo;
      return here;
    });
  }

  function hourName(h) { return (h % 12 || 12) + (h < 12 ? ' AM' : ' PM'); }

  function flowPoints(queues, rangeKey) {
    var days = RANGES[rangeKey].days;
    var points = [];
    var last = data.queues[0].opened.length - 1;
    var i;
    if (rangeKey === 'today') {
      for (i = 0; i < data.hours.opened.length; i++) {
        points.push({ short: hourName(data.hours.first + i), long: hourName(data.hours.first + i) + ' to ' + hourName(data.hours.first + i + 1), opened: 0, closed: 0 });
      }
      queues.forEach(function (q) {
        byHour(q.opened[last], data.hours.opened).forEach(function (n, h) { points[h].opened += n; });
        byHour(q.closed[last], data.hours.closed).forEach(function (n, h) { points[h].closed += n; });
      });
    } else {
      for (i = days - 1; i >= 0; i--) {
        var date = new Date();
        date.setDate(date.getDate() - i);
        points.push({
          short: days === 7 ? date.toLocaleDateString('en-US', { weekday: 'short' }) + ' ' + date.getDate() : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
          long: date.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' }),
          opened: queues.map(function (q) { return q.opened[last - i]; }).reduce(add, 0),
          closed: queues.map(function (q) { return q.closed[last - i]; }).reduce(add, 0)
        });
      }
    }
    // Walk back from what is open now, so the last point is the headline figure
    var open = queues.map(function (q) { return q.open; }).reduce(add, 0);
    for (i = points.length - 1; i >= 0; i--) {
      points[i].open = open;
      open -= points[i].opened - points[i].closed;
    }
    return points;
  }

  // --------------------------------------------------------------------------
  // Flow chart
  // --------------------------------------------------------------------------
  function niceScale(lo, hi) {
    // Two lines that sit close together far from zero are unreadable on a zero axis
    if (lo < hi * 0.5) lo = 0;
    var rough = Math.max(hi - lo, 1) / 4;
    var power = Math.pow(10, Math.floor(Math.log(rough) / Math.LN10));
    var step = Math.max(1, [1, 2, 5, 10].map(function (m) { return m * power; }).filter(function (s) { return s >= rough; })[0]);
    var ticks = [];
    for (var t = Math.floor(lo / step) * step; t < hi + step; t += step) ticks.push(t);
    return ticks;
  }

  var tip = make('div', 'chart-tip');
  tip.setAttribute('aria-hidden', 'true');
  var spoken = make('div', 'sr-only');
  spoken.setAttribute('aria-live', 'polite');
  flowEl.parentNode.insertBefore(spoken, flowEl.nextSibling);

  function renderFlow() {
    var points = flow.points;
    flowEl.textContent = '';
    flow.move = null;
    if (!points) {
      flowEl.appendChild(make('p', 'chart-empty', 'No work queue matches these filters.'));
      return;
    }

    var W = flowEl.clientWidth;
    var H = flowEl.clientHeight;
    var box = { left: 40, right: W - 62, top: 12, bottom: H - 28 };
    var all = points.map(function (p) { return p.opened; }).concat(points.map(function (p) { return p.closed; }));
    var ticks = niceScale(Math.min.apply(null, all), Math.max.apply(null, all));
    var lo = ticks[0];
    var hi = ticks[ticks.length - 1];
    flow.from = lo;
    var x = function (i) { return box.left + (box.right - box.left) * (points.length > 1 ? i / (points.length - 1) : 0.5); };
    var y = function (v) { return box.bottom - (box.bottom - box.top) * (v - lo) / (hi - lo); };

    var svg = draw('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, 'aria-hidden': 'true', focusable: 'false' }, flowEl);
    ticks.forEach(function (t) {
      draw('line', { x1: box.left, x2: box.right, y1: y(t), y2: y(t), 'class': 'chart-grid' }, svg);
      draw('text', { x: box.left - 8, y: y(t) + 4, 'text-anchor': 'end', 'class': 'chart-tick' }, svg).textContent = num(t);
    });
    var room = Math.max(1, Math.ceil(points.length / Math.max(2, Math.floor((box.right - box.left) / 52))));
    points.forEach(function (p, i) {
      // Counted from the right, so the newest point always has its label
      if ((points.length - 1 - i) % room) return;
      draw('text', { x: x(i), y: H - 8, 'text-anchor': 'middle', 'class': 'chart-tick' }, svg).textContent = p.short;
    });

    var guide = draw('line', { y1: box.top, y2: box.bottom, 'class': 'chart-guide', visibility: 'hidden' }, svg);
    var series = ['opened', 'closed'].map(function (key) {
      draw('path', {
        d: points.map(function (p, i) { return (i ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(p[key]).toFixed(1); }).join(''),
        'class': 'chart-line chart-line--' + key
      }, svg);
      var end = points[points.length - 1];
      return { key: key, dot: draw('circle', { r: 4.5, cx: x(points.length - 1), cy: y(end[key]), 'class': 'chart-dot chart-dot--' + key }, svg), endY: y(end[key]) };
    });
    // Names at the line ends, nudged apart only when they would touch
    var gap = 15 - Math.abs(series[0].endY - series[1].endY);
    var shift = gap > 0 ? gap / 2 : 0;
    series.forEach(function (s, i) {
      var above = s.endY < series[1 - i].endY || (s.endY === series[1 - i].endY && i === 0);
      draw('text', { x: box.right + 10, y: s.endY + 4 + (above ? -shift : shift), 'class': 'chart-name' }, svg).textContent = s.key === 'opened' ? 'Opened' : 'Closed';
    });

    flowEl.appendChild(tip);
    tip.classList.remove('is-on');
    flow.at = null;
    flow.move = function (i) {
      flow.at = i;
      var shown = i == null ? points.length - 1 : i;
      series.forEach(function (s) {
        s.dot.setAttribute('cx', x(shown));
        s.dot.setAttribute('cy', y(points[shown][s.key]));
      });
      guide.setAttribute('visibility', i == null ? 'hidden' : 'visible');
      tip.classList.toggle('is-on', i != null);
      if (i == null) return;
      guide.setAttribute('x1', x(i));
      guide.setAttribute('x2', x(i));
      var p = points[i];
      tip.textContent = '';
      tip.appendChild(make('div', 'chart-tip__when', p.long));
      [['opened', 'opened'], ['closed', 'closed'], ['open', 'open after']].forEach(function (r) {
        var line = make('div', 'chart-tip__row');
        line.appendChild(make('span', 'chart-key chart-key--' + r[0]));
        line.appendChild(make('strong', '', num(p[r[0]])));
        line.appendChild(make('span', '', r[1]));
        tip.appendChild(line);
      });
      var w = tip.offsetWidth;
      tip.style.left = Math.max(0, x(i) + 14 + w > W ? x(i) - 14 - w : x(i) + 14) + 'px';
    };
    flow.nearest = function (clientX) {
      var at = (clientX - flowEl.getBoundingClientRect().left - box.left) / (box.right - box.left);
      return Math.max(0, Math.min(points.length - 1, Math.round(at * (points.length - 1))));
    };
  }

  function follow(e) { if (flow && flow.move) flow.move(flow.nearest(e.clientX)); }
  function leave() { if (flow && flow.move) flow.move(null); }
  flowEl.addEventListener('pointermove', follow);
  flowEl.addEventListener('pointerdown', follow);
  flowEl.addEventListener('pointerleave', leave);
  flowEl.addEventListener('blur', leave);
  flowEl.addEventListener('keydown', function (e) {
    if (!flow || !flow.move) return;
    var last = flow.points.length - 1;
    var at = flow.at == null ? last + (e.key === 'ArrowLeft' ? 1 : 0) : flow.at;
    var to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: last }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    to = Math.max(0, Math.min(last, to));
    flow.move(to);
    var p = flow.points[to];
    spoken.textContent = p.long + ': ' + num(p.opened) + ' opened, ' + num(p.closed) + ' closed, ' + num(p.open) + ' open after.';
  });

  function renderFlowTable(points, rangeKey) {
    var body = document.querySelector('#flow-table tbody');
    body.textContent = '';
    put('#flow-table [data-when]', rangeKey === 'today' ? 'Hour' : 'Day');
    (points || []).forEach(function (p) {
      var row = make('tr');
      var head = make('th', '', p.long);
      head.scope = 'row';
      row.appendChild(head);
      ['opened', 'closed', 'open'].forEach(function (k) { row.appendChild(make('td', '', num(p[k]))); });
      body.appendChild(row);
    });
  }

  // --------------------------------------------------------------------------
  // Closed inside SLA, one bar per queue
  // --------------------------------------------------------------------------
  function renderSla(queues, range) {
    var list = document.getElementById('sla-bars');
    list.textContent = '';
    if (!queues.length) list.appendChild(make('li', 'chart-empty', 'No work queue matches these filters.'));
    queues.forEach(function (q) {
      var m = measure([q], range.days);
      var rate = m.sla == null ? null : Math.round(m.sla);
      var item = make('li', 'sla-row');
      item.appendChild(make('span', 'sla-row__name', q.name));
      item.appendChild(make('strong', 'sla-row__value', rate == null ? '–' : rate + '%'));
      var track = make('span', 'sla-row__track');
      var bar = make('span', 'sla-row__bar');
      bar.style.width = (rate || 0) + '%';
      track.appendChild(bar);
      var target = make('span', 'sla-row__target');
      target.style.left = data.slaTarget + '%';
      track.appendChild(target);
      item.appendChild(track);
      var under = rate != null && data.slaTarget - rate;
      var note = make('span', 'sla-row__note' + (under > 0 ? ' is-under' : ''));
      if (under > 0) {
        var icon = make('i', 'fas fa-exclamation-circle');
        icon.setAttribute('aria-hidden', 'true');
        note.appendChild(icon);
      }
      note.appendChild(document.createTextNode(num(m.inSla) + ' of ' + num(m.closed) + ' closed' + (under > 0 ? ' · ' + under + (under === 1 ? ' pt' : ' pts') + ' under target' : '')));
      item.appendChild(note);
      list.appendChild(item);
    });
  }

  // --------------------------------------------------------------------------
  // Executive brief, written from the same figures
  // --------------------------------------------------------------------------
  function renderBrief(queues, range) {
    var lead = document.getElementById('brief-lead');
    var list = document.getElementById('brief-list');
    if (!queues.length) return;
    var rows = queues.map(function (q) {
      var m = measure([q], range.days);
      return { q: q, net: m.opened - m.closed, sla: m.sla };
    });
    var all = measure(queues, range.days);
    var net = all.opened - all.closed;
    lead.textContent = num(all.open) + ' items are open' + (queues.length > 1 ? ' across ' + queues.length + ' queues' : ' in ' + queues[0].name.toLowerCase()) + ', ' +
      (net ? (net > 0 ? 'up ' : 'down ') + num(Math.abs(net)) : 'no change') + ' ' + range.since + '. ' +
      'The team closed ' + num(all.closed) + (all.sla == null ? '.' : ', ' + Math.round(all.sla) + '% of them inside SLA.');

    var growth = rows.slice().sort(function (a, b) { return b.net - a.net; })[0];
    var shrink = rows.slice().sort(function (a, b) { return a.net - b.net; })[0];
    var slow = rows.filter(function (r) { return r.sla != null; }).sort(function (a, b) { return a.sla - b.sla; })[0];
    var lines = [];
    if (growth.net > 0) lines.push(['fa-arrow-up', '--cinnabar', growth.q.name + ' grew by ' + num(growth.net) + ' ' + growth.q.unit + ' to ' + num(growth.q.open)]);
    else lines.push(['fa-check-circle', '--jungle-green', 'No queue grew ' + range.words]);
    if (slow) {
      var under = data.slaTarget - Math.round(slow.sla);
      lines.push(under > 0
        ? ['fa-exclamation-circle', '--zest', slow.q.name + ' closed ' + Math.round(slow.sla) + '% inside SLA, ' + under + ' points under target']
        : ['fa-check-circle', '--jungle-green', 'Every queue met the ' + data.slaTarget + '% SLA target']);
    }
    if (shrink.net < 0) lines.push(['fa-arrow-down', '--jungle-green', shrink.q.name + ' fell by ' + num(-shrink.net) + ' to ' + num(shrink.q.open)]);

    list.textContent = '';
    lines.forEach(function (l) {
      var item = make('li');
      var icon = make('i', 'fas ' + l[0]);
      icon.style.color = 'var(' + l[1] + ')';
      icon.setAttribute('aria-hidden', 'true');
      item.appendChild(icon);
      item.appendChild(document.createTextNode(l[2]));
      list.appendChild(item);
    });
  }

  // --------------------------------------------------------------------------
  // Outcome cards: value, change and a small trend for each metric
  // --------------------------------------------------------------------------
  var FORMATS = {
    dollarsK: function (n) { return n >= 1000 ? '$' + (n / 1000).toFixed(2) + 'M' : '$' + n.toFixed(1) + 'K'; },
    count: num,
    percent: function (n) { return n.toFixed(1) + '%'; },
    minutes: function (n) { return Math.round(n) + ' min'; }
  };

  function renderMetrics(rangeKey) {
    var range = RANGES[rangeKey];
    data.metrics.forEach(function (m) {
      var card = document.querySelector('[data-metric="' + m.id + '"]');
      if (!card) return;
      var per = m.combine === 'average' ? range.days : 1;
      var now = total(m.days, range.days) / per;
      var before = total(m.days, range.days, range.days) / per;
      var format = FORMATS[m.format];
      card.querySelector('.insight-value').textContent = format(now);
      var change = m.format === 'percent' ? now - before : m.format === 'minutes' ? Math.round(now) - Math.round(before) : percentChange(now, before);
      var text = m.format === 'percent' ? Math.abs(change).toFixed(1) + ' pts' : m.format === 'minutes' ? Math.abs(change) + ' min' : Math.abs(change).toFixed(0) + '%';
      showDelta(card.querySelector('.figure-delta'), change, signed(change, text) + ' ' + range.versus, m.better, m.format === 'percent' ? 0.5 : 1);

      // Today is a single point, so its trend shows the week that led to it
      var shown = m.days.slice(-Math.max(7, range.days));
      var lo = Math.min.apply(null, shown);
      var hi = Math.max.apply(null, shown);
      var holder = card.querySelector('.trend');
      holder.textContent = '';
      var svg = draw('svg', { viewBox: '0 0 200 44', preserveAspectRatio: 'none', 'aria-hidden': 'true', focusable: 'false' }, holder);
      var at = function (v, i) { return [i * 200 / (shown.length - 1), 40 - 36 * (v - lo) / (hi - lo || 1)]; };
      var line = shown.map(function (v, i) { return (i ? 'L' : 'M') + at(v, i).map(function (c) { return c.toFixed(1); }).join(' '); }).join('');
      draw('path', { d: line + 'L200 44L0 44Z', 'class': 'trend__fill' }, svg);
      draw('path', { d: line, 'class': 'trend__line' }, svg);
      card.querySelector('.trend-note').textContent = 'Last ' + shown.length + ' days: ' + format(lo) + ' to ' + format(hi) + ' a day';
    });
  }

  // --------------------------------------------------------------------------
  // Squads and any [data-open="queue-id"] elsewhere on the page
  // --------------------------------------------------------------------------
  function renderFixed() {
    data.queues.forEach(function (q) { put('[data-open="' + q.id + '"]', num(q.open)); });
    $$('[data-squad]').forEach(function (card) {
      var mine = data.queues.filter(function (q) { return q.team === card.getAttribute('data-squad'); });
      card.querySelector('[data-squad-open]').textContent = num(mine.map(function (q) { return q.open; }).reduce(add, 0));
    });
  }

  var squadButtons = $$('[data-only-team]');
  squadButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var select = document.getElementById('filter-team');
      var team = btn.getAttribute('data-only-team');
      select.value = select.value === team ? 'all' : team;
      select.dispatchEvent(new Event('change', { bubbles: true }));
      // The page gets shorter or longer above this card; keep it under the pointer
      btn.scrollIntoView({ block: 'center' });
    });
  });

  // --------------------------------------------------------------------------
  // Everything, for the current filters
  // --------------------------------------------------------------------------
  function render() {
    var rangeKey = RANGES[filterState.range] ? filterState.range : 'today';
    var range = RANGES[rangeKey];
    put('[data-range-title]', range.title);
    squadButtons.forEach(function (btn) {
      var on = btn.getAttribute('data-only-team') === filterState.team;
      btn.setAttribute('aria-pressed', String(on));
      btn.textContent = on ? 'Show all squads' : 'Show only this squad';
    });
    if (!data) return;

    var queues = queuesInView();
    var points = queues.length ? flowPoints(queues, rangeKey) : null;
    renderHeadline(queues, range);
    renderSla(queues, range);
    renderBrief(queues, range);
    renderMetrics(rangeKey);
    renderFlowTable(points, rangeKey);
    flow = { points: points };
    renderFlow();
    var scope = !queues.length ? 'No queue in this view' : queues.length === data.queues.length ? 'All six queues' : queues.map(function (q) { return q.name; }).join(', ');
    put('[data-flow-scope]', scope + (rangeKey === 'today' ? ', by hour' : ', by day') + (flow.from ? '. The scale starts at ' + num(flow.from) + '.' : ''));
    var sums = measure(queues, range.days);
    flowEl.setAttribute('aria-label', 'Line chart of work opened and closed ' + range.words + '. ' + (points
      ? num(sums.opened) + ' opened and ' + num(sums.closed) + ' closed. Use the left and right arrow keys to read each point.'
      : 'No work queue matches these filters.'));
  }

  // --------------------------------------------------------------------------
  // Download the figures on screen
  // --------------------------------------------------------------------------
  $$('[data-export]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      if (!data) return window.dash.toast('The figures did not load, so there is nothing to download.');
      var only = btn.getAttribute('data-export');
      var queues = only ? data.queues.filter(function (q) { return q.id === only; }) : queuesInView();
      if (!queues.length) return window.dash.toast('No work queue matches these filters, so there is nothing to download.');
      var days = RANGES[filterState.range].days;
      var rows = [['Date', 'Queue', 'Squad', 'Opened', 'Closed', 'Closed inside SLA']];
      queues.forEach(function (q) {
        for (var i = days - 1; i >= 0; i--) {
          var date = new Date();
          date.setDate(date.getDate() - i);
          var at = q.opened.length - 1 - i;
          rows.push([[date.getFullYear(), ('0' + (date.getMonth() + 1)).slice(-2), ('0' + date.getDate()).slice(-2)].join('-'), q.name, q.team, q.opened[at], q.closed[at], q.inSla[at]]);
        }
      });
      var link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([rows.map(function (r) { return r.join(','); }).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
      link.download = 'operations-' + (only || filterState.view) + '-' + filterState.range + '.csv';
      link.click();
      setTimeout(function () { URL.revokeObjectURL(link.href); }, 1000);
      window.dash.toast('Downloaded ' + (rows.length - 1) + (rows.length === 2 ? ' row' : ' rows') + ' of sample data as CSV.');
    });
  });

  document.addEventListener('dash:filter', render);
  render();

  fetch('../assets/data/dashboard-data.json')
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (json) {
      data = json;
      renderFixed();
      render();
      if (window.ResizeObserver) {
        var size = '';
        new ResizeObserver(function () {
          var next = flowEl.clientWidth + 'x' + flowEl.clientHeight;
          if (next === size || !flow) return;
          size = next;
          renderFlow();
        }).observe(flowEl);
      }
    })
    .catch(function () {
      flowEl.textContent = '';
      flowEl.appendChild(make('p', 'chart-empty', 'The chart data did not load. Reload the page to try again.'));
    });
})();

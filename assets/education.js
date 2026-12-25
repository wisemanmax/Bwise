/* ============================================================================
   Education suite — shared page behaviour.
   Each Education page names its area with data-edu-area on <main>. This file
   builds that area's sample records, then renders the summary strip, a
   breakdown, three side lists and a ledger that can be searched, sorted,
   filtered and paged. One copy for all nine pages; what makes a page its own
   (measures, columns, breakdown, third list) is in AREAS.
   ============================================================================ */

(function () {
  'use strict';

  // --------------------------------------------------------------------------
  // Seeded sample data. Every Education page shows records for its own area,
  // generated here from one vocabulary so the nine pages stay consistent with
  // each other. The generator is deterministic: the same page always shows
  // the same records.
  // --------------------------------------------------------------------------
  var TOPICS = [
    'FDCPA Foundations', 'Mini-Miranda & Call Openings', 'Reg Z Disclosures', 'SCRA Protections',
    'UDAAP Awareness', 'GLBA & Customer Privacy', 'FCRA Disputes', 'TCPA Contact Rules',
    'Hardship & Forbearance Options', 'Payment Plan Setup', 'Loss Mitigation Waterfall', 'Skip-Trace Standards',
    'Bankruptcy Handling', 'Deceased Account Handling', 'Complaint Escalation', 'Fraud Red Flags',
    'Identity Verification', 'Call Quality Standards', 'De-escalation Skills', 'Promise-to-Pay Coaching',
    'Cosigner Release', 'Autopay & ACH Rules', 'Credit Reporting Basics', 'Reg E Error Resolution',
    'Fair Lending Overview', 'Third-Party Authorization', 'Military Borrower Benefits', 'Dialer Compliance',
    'Email & SMS Consent', 'Account Notes Standards'
  ];
  var PROGRAMS = ['Collections New Hire', 'Servicing New Hire', 'Fraud Academy', 'Team Lead Development', 'Annual Compliance', 'Quality Coaching'];
  var SITES = ['Wilmington', 'Newark', 'Indianapolis', 'Salt Lake City', 'Remote'];
  var TEAMS = ['L&D Operations', 'Compliance Training', 'Collections Enablement', 'Servicing Enablement', 'Quality & Coaching', 'Fraud Academy'];

  var YEAR = new Date().getFullYear();

  function percent(v) { return v + '%'; }
  function plain(v) { return v.toLocaleString('en-US'); }
  function minutes(v) { return v + ' min'; }
  function daysAgo(v) { return v === 1 ? 'yesterday' : v + ' days ago'; }

  // What each area measures
  //   name(i, pick)   one record name; {q} becomes the quarter it is due in
  //   a, b            the two columns of its own: make(status, between, record)
  //                   returns a number, or null when there is nothing to show yet
  //   group           what the breakdown counts, read from the record
  //   third           the third side list: which records, by which column
  //   tiles(data)     two summary tiles beside the counts
  var AREAS = {
    overview: { seed: 11, count: 1248, label: 'Assignment', many: 'Assignments', due: 'Due', weights: [58, 27, 15],
      name: function (i, pick) {
        return pick(PROGRAMS) + ' · ' + pick(TOPICS) + ' · ' + pick(['Module', 'Quiz', 'Certification test', 'Coaching session', 'Job aid review']) + ' · {q}';
      },
      a: { label: 'Learners', show: plain, make: function (s, between) { return between(8, 140); } },
      b: { label: 'Finished', show: percent, bar: true, make: function (s, between) { return s === 'draft' ? null : s === 'review' ? between(5, 40) : between(35, 98); } },
      group: { title: 'By program', of: function (d) { return d.name.split(' · ')[0]; } },
      third: { title: 'Furthest behind', key: 'b' },
      tiles: function (data) { return [['Learners assigned', plain(sum(data, 'a'))], ['Average finished', average(data, 'b') + '%']]; } },

    'content-studio': { seed: 23, count: 386, label: 'Content item', many: 'Items', due: 'Publish by', weights: [44, 31, 25],
      name: function (i, pick) {
        return pick(TOPICS) + ': ' + pick(['Video lesson', 'Interactive scenario', 'Job aid', 'Facilitator guide', 'Slide deck', 'Call recording review']) + ' v' + (1 + i % 4);
      },
      a: { label: 'Days in stage', show: plain, make: function (s, between) { return s === 'live' ? null : s === 'review' ? between(1, 18) : between(2, 34); } },
      b: { label: 'Built', show: percent, bar: true, make: function (s, between) { return s === 'live' ? 100 : s === 'review' ? between(70, 95) : between(10, 65); } },
      group: { title: 'By format', of: function (d) { return d.name.split(': ')[1].replace(/ v\d$/, ''); } },
      third: { title: 'Stuck the longest', key: 'a', high: true, show: function (v) { return v + ' days'; } },
      tiles: function (data) {
        var open = data.filter(function (d) { return d.status !== 'live'; });
        return [['Being built', plain(open.length)], ['Average days in stage', average(open, 'a')]];
      } },

    library: { seed: 37, count: 540, label: 'Resource', many: 'Resources', due: 'Review by', weights: [72, 18, 10],
      name: function (i, pick) {
        return pick(TOPICS) + ' — ' + pick(['Quick reference', 'Policy summary', 'Procedure', 'Call script', 'FAQ', 'Checklist']) + ' for ' + pick(['agents', 'team leads', 'QA reviewers', 'new hires', 'compliance']);
      },
      a: { label: 'Opens, 30 days', show: plain, make: function (s, between) { return s === 'draft' ? null : between(3, 60) * between(1, 14); } },
      b: { label: 'Last reviewed', show: function (v) { return v + ' mo ago'; }, make: function (s, between) { return s === 'draft' ? null : between(1, 16); } },
      group: { title: 'By audience', of: function (d) { var who = d.name.split(' for ')[1]; return who.charAt(0).toUpperCase() + who.slice(1); } },
      third: { title: 'Least opened', key: 'a', show: function (v) { return v + ' opens'; } },
      tiles: function (data) {
        return [['Opens, 30 days', plain(sum(data, 'a'))], ['Not reviewed in a year', plain(data.filter(function (d) { return d.b > 12; }).length)]];
      } },

    modules: { seed: 41, count: 164, label: 'Module', many: 'Modules', due: 'Next update', weights: [61, 24, 15],
      name: function (i, pick) { return 'Module ' + String(100 + i) + ' · ' + pick(TOPICS); },
      a: { label: 'Length', show: minutes, make: function (s, between) { return between(2, 12) * 5; } },
      b: { label: 'Completion', show: percent, bar: true, make: function (s, between) { return s === 'live' ? between(54, 98) : null; } },
      group: { title: 'By length', order: ['Up to 15 min', '20 to 30 min', '35 to 45 min', '50 to 60 min'], of: function (d) {
        return d.a <= 15 ? 'Up to 15 min' : d.a <= 30 ? '20 to 30 min' : d.a <= 45 ? '35 to 45 min' : '50 to 60 min';
      } },
      third: { title: 'Lowest completion', key: 'b' },
      tiles: function (data) { return [['Average length', average(data, 'a') + ' min'], ['Average completion', average(data, 'b') + '%']]; } },

    quizzes: { seed: 53, count: 428, label: 'Quiz', many: 'Quizzes', due: 'Refresh by', weights: [55, 28, 17],
      name: function (i, pick) {
        return pick(TOPICS) + ' — ' + pick(['Knowledge check', 'Scenario quiz', 'Call-listening quiz', 'Refresher quiz']) + ' ' + (1 + i % 6);
      },
      a: { label: 'Questions', show: plain, make: function (s, between) { return between(5, 20); } },
      b: { label: 'Pass rate', show: percent, bar: true, make: function (s, between) { return s === 'live' ? between(58, 98) : null; } },
      group: { title: 'By type', of: function (d) { return d.name.split(' — ')[1].replace(/ \d$/, ''); } },
      third: { title: 'Lowest pass rate', key: 'b' },
      tiles: function (data) { return [['Questions in use', plain(sum(data, 'a'))], ['Average pass rate', average(data, 'b') + '%']]; } },

    tests: { seed: 67, count: 96, label: 'Test', many: 'Tests', due: 'Next sitting', weights: [50, 30, 20],
      name: function (i, pick) {
        return pick(PROGRAMS) + ' Certification — ' + pick(['Final exam', 'Mid-program exam', 'Recertification exam', 'Practical assessment', 'Skills validation', 'Compliance attestation']) + ', Form ' + 'ABCD'.charAt(i % 4);
      },
      a: { label: 'Time allowed', show: minutes, make: function (s, between) { return between(2, 8) * 15; } },
      b: { label: 'Pass rate', show: percent, bar: true, make: function (s, between) { return s === 'live' ? between(61, 97) : null; } },
      group: { title: 'By program', of: function (d) { return d.name.split(' Certification')[0]; } },
      third: { title: 'Lowest pass rate', key: 'b' },
      tiles: function (data) {
        var limit = new Date(TODAY + 14 * DAY).toISOString().slice(0, 10);
        return [['Sittings in 14 days', plain(data.filter(function (d) { return d.due <= limit; }).length)], ['Average pass rate', average(data, 'b') + '%']];
      } },

    cohorts: { seed: 71, count: 72, label: 'Cohort', many: 'Cohorts', due: 'Ends', weights: [46, 34, 20],
      name: function (i, pick) { return pick(PROGRAMS) + ' · {q} · ' + pick(SITES) + ' ' + 'ABC'.charAt(i % 3); },
      a: { label: 'Learners', show: plain, make: function (s, between) { return between(8, 28); } },
      b: { label: 'Finished', show: percent, bar: true, make: function (s, between) { return s === 'draft' ? null : s === 'review' ? between(8, 45) : between(38, 96); } },
      group: { title: 'By site', of: function (d) { return d.name.split(' · ')[2].replace(/ [ABC]$/, ''); } },
      third: { title: 'Furthest behind', key: 'b' },
      tiles: function (data) { return [['Learners', plain(sum(data, 'a'))], ['Average finished', average(data, 'b') + '%']]; } },

    analytics: { seed: 83, count: 240, label: 'Report', many: 'Reports', due: 'Next run', weights: [66, 22, 12],
      name: function (i, pick) {
        return pick(['Completion rate', 'Assessment pass rate', 'Time to proficiency', 'Quiz item analysis', 'Engagement minutes', 'Certification status']) + ' — ' + pick(PROGRAMS) + ', week ' + (1 + i % 52);
      },
      a: { label: 'Result', show: function (v, d) {
          return /^Time/.test(d.name) ? v + ' days' : /^Quiz/.test(d.name) ? v + (v === 1 ? ' weak item' : ' weak items') : /^Engagement/.test(d.name) ? v + ' min' : v + '%';
        }, make: function (s, between, d) {
          if (s === 'draft') return null;
          return /^Time/.test(d.name) ? between(21, 58) : /^Quiz/.test(d.name) ? between(1, 14) : /^Engagement/.test(d.name) ? between(40, 210) : between(58, 97);
        } },
      b: { label: 'Change', show: function (v) { return (v > 0 ? '+' : '') + v + '%'; }, make: function (s, between) { return s === 'draft' ? null : between(-12, 15); } },
      group: { title: 'By measure', of: function (d) { return d.name.split(' — ')[0]; } },
      third: { title: 'Biggest drops', key: 'b' },
      tiles: function (data) {
        return [['Going up', plain(data.filter(function (d) { return d.b > 0; }).length)], ['Going down', plain(data.filter(function (d) { return d.b !== null && d.b < 0; }).length)]];
      } },

    settings: { seed: 97, count: 36, label: 'Setting', many: 'Settings', due: 'Review by', weights: [70, 18, 12],
      name: function (i, pick) {
        return pick(['Passing score', 'Retake limit', 'Due-date reminder', 'Enrollment rule', 'SSO group mapping', 'Completion certificate', 'Content review cycle', 'Manager notification', 'Attempt time limit', 'Archive policy']) + ' — ' + pick(PROGRAMS);
      },
      a: { label: 'Value', show: function (v, d) {
          return { Passing: v * 5 + 65 + '%', Retake: v + ' tries', 'Due-date': v * 2 + ' days before', Enrollment: v > 2 ? 'Automatic' : 'By manager', SSO: v > 1 ? 'On' : 'Off', Completion: v > 1 ? 'On' : 'Off',
            Content: 'Every ' + v * 6 + ' months', Manager: v > 2 ? 'Weekly' : 'Daily', Attempt: v * 15 + 15 + ' min', Archive: 'After ' + v * 12 + ' months' }[d.name.split(' ')[0]];
        }, make: function (s, between) { return between(1, 4); } },
      b: { label: 'Last changed', show: daysAgo, make: function (s, between) { return s === 'live' ? between(20, 240) : between(1, 19); } },
      group: { title: 'By program', of: function (d) { return d.name.split(' — ')[1]; } },
      third: { title: 'Changed most recently', key: 'b' },
      tiles: function (data) {
        return [['Changed in 30 days', plain(data.filter(function (d) { return d.b <= 30; }).length)], ['Waiting for approval', plain(count(data, 'review'))]];
      } }
  };

  var DAY = 86400000;
  var now = new Date();
  var TODAY = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());

  function sum(data, key) { return data.reduce(function (n, d) { return n + (d[key] || 0); }, 0); }
  function average(data, key) {
    var known = data.filter(function (d) { return d[key] !== null; });
    return known.length ? Math.round(sum(known, key) / known.length) : 0;
  }
  function count(data, status) { return data.filter(function (d) { return d.status === status; }).length; }

  // Small seeded generator (mulberry32) so the sample is stable between visits
  function prng(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function buildData(area) {
    var rand = prng(area.seed);
    var pick = function (list) { return list[Math.floor(rand() * list.length)]; };
    var between = function (lo, hi) { return lo + Math.floor(rand() * (hi - lo + 1)); };
    var seen = {};
    var out = [];
    for (var i = 1; i <= area.count; i++) {
      // Re-roll a few times so two records rarely share a name
      var name = area.name(i, pick);
      for (var tries = 1; seen[name] && tries < 16; tries++) name = area.name(i + tries * 7, pick);
      seen[name] = true;
      var roll = rand() * 100;
      var status = roll < area.weights[0] ? 'live' : roll < area.weights[0] + area.weights[1] ? 'review' : 'draft';
      // Counted from today, so "due next" is never in the past
      var due = new Date(TODAY + between(status === 'live' ? 20 : 2, status === 'draft' ? 75 : 150) * DAY);
      var record = {
        id: i,
        name: name.replace('{q}', due.getUTCFullYear() + '-Q' + (1 + Math.floor(due.getUTCMonth() / 3))),
        owner: pick(TEAMS),
        status: status,
        due: due.toISOString().slice(0, 10)
      };
      record.a = area.a.make(status, between, record);
      record.b = area.b.make(status, between, record);
      record.group = area.group.of(record);
      out.push(record);
    }
    return out.sort(function (a, b) { return a.due < b.due ? -1 : a.due > b.due ? 1 : a.id - b.id; });
  }

  var main = document.querySelector('[data-edu-area]');
  var area = main && AREAS[main.getAttribute('data-edu-area')];
  if (!area) return;
  var data = buildData(area);

  var PAGE_SIZE = 25;
  var STATUSES = [
    { key: 'all', label: 'All' },
    { key: 'live', label: 'Live' },
    { key: 'review', label: 'In review' },
    { key: 'draft', label: 'Draft' }
  ];
  var BADGE = { live: 'success', review: 'warning', draft: 'info' };

  function el(id) { return document.getElementById(id); }
  function esc(value) {
    return String(value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function badge(status) {
    var label = status === 'review' ? 'In review' : status.charAt(0).toUpperCase() + status.slice(1);
    return '<span class="badge ' + (BADGE[status] || 'info') + '">' + esc(label) + '</span>';
  }
  function dueDate(iso) {
    return new Date(iso + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: iso.slice(0, 4) === String(YEAR) ? undefined : 'numeric', timeZone: 'UTC' });
  }
  function cell(column, d) {
    var value = d[column === area.a ? 'a' : 'b'];
    if (value === null) return '<span class="edu-none" title="Nothing to show until it is live">–</span>';
    var text = esc(column.show(value, d));
    if (!column.bar) return text;
    return '<span class="edu-bar"><span class="progress" aria-hidden="true"><span style="width: ' + Number(value) + '%"></span></span>' + text + '</span>';
  }

  // --- Summary strip: computed from the records, never hard-coded -----------
  var kpis = el('edu-kpis');
  if (kpis) {
    var tiles = [[area.many, plain(data.length)], ['Live', plain(count(data, 'live'))], ['In review', plain(count(data, 'review'))], ['Draft', plain(count(data, 'draft'))]].concat(area.tiles(data));
    kpis.innerHTML = tiles.map(function (t) {
      return '<div class="edu-kpi"><dt>' + esc(t[0]) + '</dt><dd>' + esc(t[1]) + '</dd></div>';
    }).join('');
  }

  // --- Side lists -------------------------------------------------------------
  function renderList(target, items, note) {
    if (!target) return;
    target.innerHTML = items.map(function (item) {
      return '<li class="data-row"><span>' + esc(item.name) + '</span>' + note(item) + '</li>';
    }).join('');
  }
  var third = area.third;
  renderList(el('snapshot-list'), data.slice(0, 8), function (d) { return '<span class="edu-note">' + dueDate(d.due) + '</span>'; });
  renderList(el('queue-list'), data.filter(function (d) { return d.status === 'review'; }).slice(0, 8), function (d) { return '<span class="edu-note">' + esc(d.owner) + '</span>'; });
  renderList(el('risk-list'), data.filter(function (d) { return d[third.key] !== null; }).sort(function (x, y) {
    return (x[third.key] - y[third.key]) * (third.high ? -1 : 1);
  }).slice(0, 8), function (d) { return '<strong class="edu-note">' + esc((third.show || area[third.key].show)(d[third.key], d)) + '</strong>'; });

  // --- Ledger: search, breakdown, status, sorting and pages ---------------------
  var table = el('ledger-table');
  var filters = el('edu-filters');
  var pager = el('table-pager');
  var counter = el('table-count');
  var groupList = el('edu-groups');
  var search = el('edu-search');
  if (!table) return;

  var state = { status: 'all', group: null, words: '', sort: 'due', down: false, page: 0 };
  var COLUMNS = [['name', area.label], ['owner', 'Owner'], ['status', 'Status'], ['a', area.a.label], ['b', area.b.label], ['due', area.due]];

  // Everything but the status chips, whose own counts must survive a click on one
  function matching() {
    return data.filter(function (d) {
      return (!state.group || d.group === state.group) &&
        (!state.words || (d.name + ' ' + d.owner).toLowerCase().indexOf(state.words) !== -1);
    });
  }

  function sorted(list) {
    var key = state.sort;
    var way = state.down ? -1 : 1;
    return list.slice().sort(function (x, y) {
      if (x[key] === null || y[key] === null) return (x[key] === null) - (y[key] === null); // blanks last, both ways
      return (x[key] < y[key] ? -1 : x[key] > y[key] ? 1 : 0) * way || x.id - y.id;
    });
  }

  function renderLedger() {
    var found = matching();
    var all = sorted(state.status === 'all' ? found : found.filter(function (d) { return d.status === state.status; }));
    var pages = Math.max(1, Math.ceil(all.length / PAGE_SIZE));
    state.page = Math.min(state.page, pages - 1);
    var start = state.page * PAGE_SIZE;
    var slice = all.slice(start, start + PAGE_SIZE);

    table.innerHTML =
      '<thead><tr>' + COLUMNS.map(function (c) {
        var on = c[0] === state.sort;
        return '<th scope="col"' + (on ? ' aria-sort="' + (state.down ? 'descending' : 'ascending') + '"' : '') + '><button type="button" class="edu-sort" data-sort="' + c[0] + '">' + esc(c[1]) + '<span aria-hidden="true">' + (on ? (state.down ? '↓' : '↑') : '') + '</span></button></th>';
      }).join('') + '</tr></thead><tbody>' +
      (slice.map(function (item) {
        return '<tr><td>' + esc(item.name) + '</td><td>' + esc(item.owner) + '</td><td>' + badge(item.status) + '</td>' +
          '<td>' + cell(area.a, item) + '</td><td>' + cell(area.b, item) + '</td><td>' + dueDate(item.due) + '</td></tr>';
      }).join('') || '<tr><td colspan="6">Nothing matches. Clear the search or pick another filter.</td></tr>') + '</tbody>';

    if (counter) {
      counter.textContent = all.length
        ? plain(start + 1) + '–' + plain(start + slice.length) + ' of ' + plain(all.length)
        : 'No records';
    }
    if (pager) {
      pager.querySelector('[data-page="prev"]').disabled = state.page === 0;
      pager.querySelector('[data-page="next"]').disabled = state.page >= pages - 1;
      pager.querySelector('[data-page-label]').textContent = 'Page ' + (state.page + 1) + ' of ' + pages;
    }
    if (filters) {
      Array.prototype.forEach.call(filters.querySelectorAll('[data-status]'), function (b) {
        var key = b.getAttribute('data-status');
        b.classList.toggle('active', key === state.status);
        b.setAttribute('aria-pressed', String(key === state.status));
        b.querySelector('span').textContent = plain(key === 'all' ? found.length : count(found, key));
      });
    }
  }

  function change(next) {
    Object.keys(next).forEach(function (k) { state[k] = next[k]; });
    state.page = 0;
    renderLedger();
  }

  // Sorting redraws the table, so focus goes back to the heading that was used
  table.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-sort]');
    if (!btn) return;
    var key = btn.getAttribute('data-sort');
    change({ sort: key, down: state.sort === key ? !state.down : false });
    table.querySelector('[data-sort="' + key + '"]').focus();
  });

  if (search) search.addEventListener('input', function () { change({ words: search.value.trim().toLowerCase() }); });

  if (filters) {
    filters.innerHTML = STATUSES.map(function (s) {
      return '<button type="button" class="chip" data-status="' + s.key + '">' + s.label + ' · <span></span></button>';
    }).join('');
    filters.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-status]');
      if (btn) change({ status: btn.getAttribute('data-status') });
    });
  }

  // --- Breakdown: one bar per group; choosing one narrows the ledger ----------
  if (groupList) {
    var groups = {};
    data.forEach(function (d) { (groups[d.group] = groups[d.group] || []).push(d); });
    var names = (area.group.order || Object.keys(groups).sort(function (x, y) { return groups[y].length - groups[x].length; }))
      .filter(function (n) { return groups[n]; });
    var most = Math.max.apply(null, names.map(function (n) { return groups[n].length; }));
    groupList.innerHTML = names.map(function (n) {
      var list = groups[n];
      return '<li><button type="button" class="edu-group" data-group="' + esc(n) + '" aria-pressed="false"><span class="edu-group__name">' + esc(n) + '</span><strong>' + plain(list.length) + '</strong>' +
        '<span class="edu-group__track" aria-hidden="true"><span style="width: ' + (100 * list.length / most) + '%"></span></span>' +
        '<span class="edu-group__note">' + plain(count(list, 'live')) + ' live' + (area.b.bar ? ' · ' + area.b.label.toLowerCase() + ' ' + average(list, 'b') + '%' : '') + '</span></button></li>';
    }).join('');
    groupList.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-group]');
      if (!btn) return;
      var name = btn.getAttribute('data-group');
      change({ group: state.group === name ? null : name });
      Array.prototype.forEach.call(groupList.querySelectorAll('[data-group]'), function (b) {
        b.setAttribute('aria-pressed', String(b.getAttribute('data-group') === state.group));
      });
    });
  }

  if (pager) {
    pager.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-page]');
      if (!btn || btn.disabled) return;
      state.page += btn.getAttribute('data-page') === 'next' ? 1 : -1;
      renderLedger();
    });
  }

  renderLedger();

  // On a phone the page links scroll sideways; start with this page's in view
  var nav = document.querySelector('.nav-links');
  var here = nav && nav.querySelector('[aria-current]');
  if (here) nav.scrollLeft += here.getBoundingClientRect().left - nav.getBoundingClientRect().left - 16;
})();

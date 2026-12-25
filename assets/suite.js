/* ============================================================================
   Domain suites — shared behaviour.

   Tables    sortable columns; long ones are paged and get search + CSV export
   Toolbars  search, filter selects, Export and Refresh act on the records on
             the page (table rows and record cards)
   Hubs      [data-action="filter-tools"] and [data-action="density"]
   Grids     long card grids collapse to the first two rows

   Progressive enhancement: with JavaScript off, every row and card is there.
   ============================================================================ */

(function () {
  'use strict';

  var PAGE_SIZE = 20;
  var MIN_ROWS = 31; // shorter tables are not paged

  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }
  function text(el) { return (el.textContent || '').replace(/\s+/g, ' ').trim(); }
  function plural(n, word) { return n.toLocaleString('en-US') + ' ' + word + (n === 1 ? '' : 's'); }
  function button(label, cls) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = cls || '';
    b.textContent = label;
    return b;
  }

  // --------------------------------------------------------------------------
  // Toast — short confirmations, announced politely
  // --------------------------------------------------------------------------
  var toastEl, toastTimer;
  function toast(message) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'suite-toast';
      toastEl.setAttribute('role', 'status');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = message;
    toastEl.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-on'); }, 2800);
  }

  // --------------------------------------------------------------------------
  // Tables
  // --------------------------------------------------------------------------
  var RANK = { critical: 4, high: 3, medium: 2, moderate: 2, standard: 1, low: 1 };
  var AGO = { min: 1, hour: 60, day: 1440 };

  // "$1,824,600" → 1824600, "3m 52s" → 232, "High" → 3, "2 days ago" → a moment
  // two days back; anything else is text
  function sortKey(value) {
    var v = value.trim();
    var rank = RANK[v.toLowerCase()];
    if (rank) return rank;
    // A- sits between A and B+
    if (/^[A-F][+-]?$/.test(v)) return v.charCodeAt(0) * 3 + ({ '+': -1, '-': 1 }[v.charAt(1)] || 0);
    var ago = v.match(/^(\d+) (min|hour|day)s? ago$/);
    if (ago) return Date.now() - ago[1] * AGO[ago[2]] * 6e4;
    var clocked = v.match(/^(Today|Yesterday|[A-Z][a-z]{2} \d{1,2},?)(?: (\d{1,2}):(\d\d)(?: (AM|PM))?)?$/);
    if (clocked) return moment(clocked);
    var time = v.match(/^(?:(\d+)h\s*)?(\d+)m(?:\s*(\d+)s)?$/);
    if (time) return (+time[1] || 0) * 3600 + +time[2] * 60 + (+time[3] || 0);
    var num = v.match(/^[-+]?\$?([\d,]*\.?\d+)\s*([KMB])?\b(?![-\/:])/i);
    if (num && !/^\d{1,2} [A-Z][a-z]{2}/.test(v) && !/^\d+:\d/.test(v)) {
      var scale = { K: 1e3, M: 1e6, B: 1e9 }[(num[2] || '').toUpperCase()] || 1;
      return parseFloat(num[1].replace(/,/g, '')) * scale * (v.charAt(0) === '-' ? -1 : 1);
    }
    var date = /^(\d{1,2} )?[A-Z][a-z]{2}( \d{1,2})?(,? \d{4})?$/.test(v) && (/\d{4}/.test(v) ? Date.parse(v) : nearestDate(v));
    return date || v.toLowerCase();
  }

  // "Today 9:15 AM", "Yesterday", "Dec 23 9:00 AM"
  function moment(m) {
    var today = new Date().setHours(0, 0, 0, 0);
    var day = m[1] === 'Today' ? today : m[1] === 'Yesterday' ? today - 864e5 : nearestDate(m[1].replace(',', ''));
    var hour = m[4] ? m[2] % 12 + (m[4] === 'PM' ? 12 : 0) : +m[2] || 0;
    return day + (hour * 60 + (+m[3] || 0)) * 6e4;
  }

  // "Jan 3" beside "Dec 30": without a year, the closest one to today is meant
  function nearestDate(v) {
    var year = new Date().getFullYear();
    return [year - 1, year, year + 1].map(function (y) { return Date.parse(v + ' ' + y); }).sort(function (a, b) {
      return Math.abs(a - Date.now()) - Math.abs(b - Date.now());
    })[0];
  }

  function compare(a, b) {
    if (typeof a === 'number' && typeof b === 'number') return a - b;
    if (typeof a === 'number') return -1;
    if (typeof b === 'number') return 1;
    return a.localeCompare(b, 'en', { numeric: true });
  }

  function Table(table) {
    var self = this;
    this.el = table;
    this.body = table.tBodies[0];
    this.rows = $$('tr', this.body);
    this.original = this.rows.slice();
    this.text = new Map(this.rows.map(function (r) { return [r, text(r).toLowerCase()]; }));
    this.heads = table.tHead ? $$('th', table.tHead) : [];
    this.shown = this.rows;
    this.page = 0;
    this.paged = this.rows.length >= MIN_ROWS;
    this.host = table.closest('.table-container') || table;

    if (this.rows.length > 2) this.heads.forEach(function (th, i) { self.makeSortable(th, i); });
    if (this.paged) this.addPager();
    this.render();
  }

  Table.prototype.name = function () {
    var node = this.host;
    while (node && node !== document.body) {
      for (var p = node.previousElementSibling; p; p = p.previousElementSibling) {
        if (/section-title|card-title|card__title/.test(p.className) || /^H[2-4]$/.test(p.tagName)) return text(p);
        var inner = p.querySelector && p.querySelector('.section-title, .card-title, .card__title, h2, h3');
        if (inner) return text(inner);
      }
      node = node.parentElement;
    }
    return 'Records';
  };

  Table.prototype.makeSortable = function (th, i) {
    var self = this;
    var label = text(th);
    if (!label || /^actions?$/i.test(label)) return;
    var btn = button(label, 'th-sort');
    th.textContent = '';
    th.appendChild(btn);
    btn.addEventListener('click', function () {
      var dir = th.getAttribute('aria-sort') === 'ascending' ? 'descending' : 'ascending';
      self.heads.forEach(function (h) { h.removeAttribute('aria-sort'); });
      th.setAttribute('aria-sort', dir);
      var sign = dir === 'ascending' ? 1 : -1;
      var keyed = self.original.map(function (row) { return [sortKey(row.cells[i] ? text(row.cells[i]) : ''), row]; });
      keyed.sort(function (a, b) { return sign * compare(a[0], b[0]); });
      self.order(keyed.map(function (k) { return k[1]; }));
    });
  };

  Table.prototype.order = function (rows) {
    var body = this.body;
    var shown = new Set(this.shown);
    this.rows = rows;
    rows.forEach(function (row) { body.appendChild(row); });
    this.shown = rows.filter(function (row) { return shown.has(row); });
    this.page = 0;
    this.render();
  };

  // For pages that create records, such as SAS Jobs
  Table.prototype.add = function (row) {
    this.rows.push(row);
    this.original.push(row);
    this.text.set(row, text(row).toLowerCase());
    this.filter(function () { return true; });
  };

  Table.prototype.addPager = function () {
    var self = this;
    var foot = document.createElement('div');
    foot.className = 'table-tools table-tools--foot';
    foot.innerHTML = '<span class="table-count" aria-live="polite"></span><div class="table-pager"></div>';
    this.count = foot.firstChild;
    this.prev = button('← Previous');
    this.next = button('Next →');
    this.label = document.createElement('span');
    this.label.className = 'table-count';
    [this.prev, this.label, this.next].forEach(function (el) { foot.lastChild.appendChild(el); });
    this.prev.addEventListener('click', function () { self.page--; self.render(); });
    this.next.addEventListener('click', function () { self.page++; self.render(); });
    this.host.parentNode.insertBefore(foot, this.host.nextSibling);
  };

  // Search + export above a long table on pages that have no toolbar of their own
  Table.prototype.addSearch = function () {
    var self = this;
    var tools = document.createElement('div');
    tools.className = 'table-tools table-tools--head';
    var input = document.createElement('input');
    input.type = 'search';
    input.className = 'table-search';
    input.placeholder = 'Search these records';
    input.setAttribute('aria-label', 'Search ' + this.name());
    var wrap = document.createElement('div');
    wrap.className = 'table-pager';
    var csv = button('Export CSV');
    wrap.appendChild(csv);
    tools.appendChild(input);
    tools.appendChild(wrap);
    input.addEventListener('input', function () {
      var q = input.value.trim().toLowerCase();
      self.filter(function (row) { return self.text.get(row).indexOf(q) !== -1; });
    });
    csv.addEventListener('click', function () { exportCsv([self]); });
    this.host.parentNode.insertBefore(tools, this.host);
  };

  Table.prototype.filter = function (keep) {
    this.shown = this.rows.filter(keep);
    this.page = 0;
    this.render();
  };

  Table.prototype.render = function () {
    var total = this.shown.length;
    var pages = this.paged ? Math.max(1, Math.ceil(total / PAGE_SIZE)) : 1;
    var start = this.page * PAGE_SIZE;
    var visible = new Set(this.paged ? this.shown.slice(start, start + PAGE_SIZE) : this.shown);
    this.rows.forEach(function (row) { row.hidden = !visible.has(row); });

    if (!total && !this.empty) {
      this.empty = this.body.insertRow();
      this.empty.className = 'table-empty';
      var cell = this.empty.insertCell();
      cell.colSpan = this.heads.length || 1;
      cell.textContent = 'No records match these filters.';
    } else if (total && this.empty) {
      this.empty.remove();
      this.empty = null;
    }

    if (!this.paged) return;
    this.count.textContent = total
      ? (start + 1) + '–' + Math.min(start + PAGE_SIZE, total) + ' of ' + total.toLocaleString('en-US')
      : '0 records';
    this.label.textContent = 'Page ' + (this.page + 1) + ' of ' + pages;
    this.prev.disabled = this.page === 0;
    this.next.disabled = this.page >= pages - 1;
  };

  // --------------------------------------------------------------------------
  // CSV export — every row that matches the current filters, not just the page
  // --------------------------------------------------------------------------
  function csvCell(value) {
    // A leading = + - @ would run as a formula in a spreadsheet
    if (/^[=@]/.test(value) || /^[+-](?![\d.$]|-?$)/.test(value)) value = "'" + value;
    return /[",\n]/.test(value) ? '"' + value.replace(/"/g, '""') + '"' : value;
  }

  function exportCsv(list) {
    var count = 0;
    var blocks = list.filter(function (t) { return t.shown.length; }).map(function (t) {
      count += t.shown.length;
      var lines = [];
      if (list.length > 1) lines.push(csvCell(t.name()));
      lines.push(t.heads.map(function (h) { return csvCell(text(h)); }).join(','));
      t.shown.forEach(function (row) {
        lines.push(Array.prototype.map.call(row.cells, function (c) { return csvCell(text(c)); }).join(','));
      });
      return lines.join('\r\n');
    });
    if (!count) return toast('Nothing to export: no records match.');

    var page = location.pathname.split('/').pop().replace(/\.html$/, '') || 'export';
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + blocks.join('\r\n\r\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = page + '-' + new Date().toISOString().slice(0, 10) + '.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    toast('Exported ' + plural(count, 'record') + ' to CSV.');
  }

  var tables = $$('table').filter(function (t) {
    return t.tBodies[0] && t.tBodies[0].rows.length && !t.hasAttribute('data-static');
  }).map(function (t) { return new Table(t); });

  // --------------------------------------------------------------------------
  // Toolbars
  // --------------------------------------------------------------------------
  var CARDS = '.segment-card, .agency-card, .campaign-card, .agent-card, .regulation-card, main .alert-card, .container .alert-card';
  var PERIOD = /^(period|time|timeframe|window|activity)\b/i;

  function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  function dayRange(value) {
    var m = value.trim().match(/^(\d+)(?:-(\d+)|\+) days$/i);
    return m && [+m[1], m[2] ? +m[2] : Infinity];
  }

  // "High Risk" → /\bhigh/, "Excellent (A)" also matches a cell that is just "A"
  function optionTest(option) {
    // "70+" is a threshold
    var min = option.match(/^(\d+)\+$/);
    if (min) return function (value) { return /^\d+$/.test(value.trim()) && +value >= +min[1]; };

    // "31-60 Days" and "90+ Days" match any cell whose day range overlaps
    var days = dayRange(option);
    if (days) return function (value) {
      var cell = dayRange(value);
      return !!cell && cell[0] <= days[1] && cell[1] >= days[0];
    };

    var paren = (option.match(/\(([^)]+)\)/) || [])[1];
    var stem = option.replace(/\([^)]*\)/g, '').toLowerCase()
      .split(/\b/).filter(function (w) { return !/^(risk|only|days?|laws|dpd|cfpb)$/.test(w); }).join('').replace(/\s+/g, ' ').trim()
      .replace(/s\b/g, '').replace(/(ion|ed)$/, '');
    var word = new RegExp('(^|[^a-z0-9])' + escapeRe(stem) + (stem.length <= 4 && !/\+$/.test(stem) ? 's?(?![a-z0-9])' : ''), 'i');
    var grades = paren && /^[A-F](\/[A-F])*$/.test(paren) ? paren.split('/') : null;
    return function (value) {
      if (grades && grades.indexOf(value.trim().charAt(0)) !== -1 && /^[A-F][+-]?$/.test(value.trim())) return true;
      return word.test(value);
    };
  }

  function setupToolbar(bar) {
    var search = bar.querySelector('.search-box input, input[type="search"]');
    var selects = $$('select', bar);
    var cards = $$(CARDS);
    var cardText = new Map(cards.map(function (c) { return [c, text(c).toLowerCase()]; }));

    var status = document.createElement('p');
    status.className = 'toolbar-status';
    status.setAttribute('role', 'status');
    bar.parentNode.insertBefore(status, bar.nextSibling);

    if (search) {
      search.type = 'search';
      if (!search.getAttribute('aria-label')) search.setAttribute('aria-label', search.placeholder || 'Search records');
    }

    // Work out once what each select can filter: a column whose heading shares a
    // word with the label, or failing that any cell. A table that carries none of
    // the select's values is left alone instead of being emptied.
    var filters = selects.map(function (select) {
      var group = select.closest('.filter-group');
      var named = group.querySelector('label, .filter-label');
      var label = (named ? text(named) : (group.firstChild.textContent || '').trim()).replace(/:$/, '');
      select.setAttribute('aria-label', label);
      var tests = Array.prototype.map.call(select.options, function (o, i) { return i ? optionTest(o.text) : null; });
      if (!/^(all|global)\b/i.test(select.options[0].text)) tests[0] = optionTest(select.options[0].text);
      var any = function (value) { return tests.some(function (t) { return t && t(value); }); };
      var words = label.toLowerCase().split(/\s+/).filter(function (w) { return !/^(level|status|range|type)$/.test(w) || label.indexOf(' ') < 0; });

      var scope = new Map();
      if (!PERIOD.test(label)) tables.forEach(function (t) {
        var cols = t.heads.map(function (h, i) { return i; });
        var matched = cols.filter(function (i) {
          var head = text(t.heads[i]).toLowerCase();
          return words.some(function (w) { return head.indexOf(w) !== -1; });
        });
        var hits = function (list) {
          return list.filter(function (i) { return t.rows.some(function (r) { return r.cells[i] && any(text(r.cells[i])); }); });
        };
        var use = hits(matched);
        if (!use.length) use = hits(cols);
        if (use.length) scope.set(t, use);
      });
      var onCards = !PERIOD.test(label) && cards.some(function (c) { return any(cardText.get(c)); });
      return { select: select, label: label, tests: tests, scope: scope, onCards: onCards, period: PERIOD.test(label) };
    });

    // A select whose first option is a real value ("60+") starts unfiltered
    function active(f) { return f.select.selectedIndex > 0; }

    function apply() {
      var q = search ? search.value.trim().toLowerCase() : '';
      var on = filters.filter(active);
      var shown = 0, total = 0;

      tables.forEach(function (t) {
        t.filter(function (row) {
          if (q && t.text.get(row).indexOf(q) === -1) return false;
          return on.every(function (f) {
            var cols = f.scope.get(t);
            if (!cols) return true;
            var test = f.tests[f.select.selectedIndex];
            return cols.some(function (i) { return row.cells[i] && test(text(row.cells[i])); });
          });
        });
        // A table without the filtered field is left alone and left out of the count
        if (!on.length || on.some(function (f) { return f.scope.has(t); })) {
          shown += t.shown.length;
          total += t.rows.length;
        }
      });
      cards.forEach(function (card) {
        var value = cardText.get(card);
        var keep = (!q || value.indexOf(q) !== -1) && on.every(function (f) {
          return !f.onCards || f.tests[f.select.selectedIndex](value);
        });
        card.hidden = !keep;
        if (on.length && !on.some(function (f) { return f.onCards; })) return;
        total++;
        if (keep) shown++;
      });

      status.textContent = '';
      if (!q && !on.length) return;
      if (total) status.appendChild(document.createTextNode('Showing ' + shown.toLocaleString('en-US') + ' of ' + plural(total, 'record') + '. '));
      var inert = on.filter(function (f) { return f.period || (!f.scope.size && !f.onCards); });
      if (inert.length) {
        status.appendChild(document.createTextNode(inert.map(function (f) { return f.label; }).join(' and ') +
          ' has no effect here: the sample data is a single snapshot without it. '));
      }
      var clear = button('Clear filters', 'toolbar-clear');
      clear.addEventListener('click', function () { reset(); (search || selects[0]).focus(); });
      status.appendChild(clear);
    }

    function reset() {
      if (search) search.value = '';
      selects.forEach(function (s) { s.selectedIndex = 0; });
      apply();
    }

    var timer;
    if (search) search.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(apply, 120); });
    selects.forEach(function (s) { s.addEventListener('change', apply); });

    $$('.btn', bar).forEach(function (btn) {
      var label = text(btn);
      var run = null;
      if (/^export/i.test(label)) run = function () { exportCsv(tables); };
      else if (/^refresh/i.test(label)) run = function () {
        reset();
        tables.forEach(function (t) {
          t.heads.forEach(function (h) { h.removeAttribute('aria-sort'); });
          t.order(t.original);
        });
        toast('Sample data reloaded. Filters and sorting are cleared.');
      };
      else if (/^alerts/i.test(label)) run = function () {
        var first = document.querySelector('.alert-card');
        if (first) first.scrollIntoView({ block: 'center' });
      };
      if (!run) return;
      if (btn.tagName === 'A') btn.setAttribute('role', 'button');
      btn.addEventListener('click', function (e) { e.preventDefault(); run(); });
      if (btn.tagName === 'A') btn.addEventListener('keydown', function (e) {
        if (e.key === ' ') { e.preventDefault(); run(); }
      });
    });
  }

  var toolbars = $$('.toolbar').filter(function (b) {
    return !b.hasAttribute('data-local') && b.querySelector('select, .search-box input');
  });
  toolbars.forEach(setupToolbar);
  if (!toolbars.length) tables.forEach(function (t) { if (t.paged) t.addSearch(); });

  // --------------------------------------------------------------------------
  // Hubs — find a tool by name, and a compact view that is remembered
  // --------------------------------------------------------------------------
  $$('[data-action="filter-tools"]').forEach(function (btn) {
    var section = btn.closest('.section, section.card') || document;
    var tools = $$('.tool-card, .tool-item', section);
    var anchor = section.querySelector('.tabs');
    if (!tools.length || !anchor) return;

    var row = document.createElement('div');
    row.className = 'table-tools table-tools--head';
    row.hidden = true;
    row.innerHTML = '<input type="search" class="table-search" placeholder="Filter by name or description" aria-label="Filter tools">' +
      '<span class="table-count" role="status"></span>';
    anchor.parentNode.insertBefore(row, anchor.nextSibling);
    var input = row.firstChild;

    function apply() {
      var q = input.value.trim().toLowerCase();
      var n = 0;
      tools.forEach(function (t) {
        t.hidden = q !== '' && text(t).toLowerCase().indexOf(q) === -1;
        if (!t.hidden) n++;
      });
      row.lastChild.textContent = q ? n + ' of ' + tools.length + ' match across all tabs' : '';
    }
    input.addEventListener('input', apply);
    btn.setAttribute('aria-expanded', 'false');
    btn.addEventListener('click', function () {
      row.hidden = !row.hidden;
      btn.setAttribute('aria-expanded', String(!row.hidden));
      if (row.hidden) { input.value = ''; apply(); } else input.focus();
    });
  });

  // --------------------------------------------------------------------------
  // Tabs — roles, selected state and arrow keys. The pages switch the panels
  // themselves, in switchTab(event, 'panel-id').
  // --------------------------------------------------------------------------
  $$('.tabs').forEach(function (bar) {
    var tabs = $$('.tab', bar);
    if (tabs.length < 2) return;
    bar.setAttribute('role', 'tablist');

    function sync() {
      tabs.forEach(function (tab) {
        var on = tab.classList.contains('active');
        tab.setAttribute('aria-selected', String(on));
        tab.tabIndex = on ? 0 : -1;
      });
    }

    tabs.forEach(function (tab, i) {
      var id = ((tab.getAttribute('onclick') || '').match(/,\s*'([^']+)'/) || [])[1];
      var panel = id && document.getElementById(id);
      tab.type = 'button';
      tab.setAttribute('role', 'tab');
      if (panel) {
        if (!tab.id) tab.id = 'tab-' + id;
        tab.setAttribute('aria-controls', id);
        panel.setAttribute('role', 'tabpanel');
        panel.setAttribute('aria-labelledby', tab.id);
      }
      tab.addEventListener('click', sync);
      tab.addEventListener('keydown', function (e) {
        var to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        var next = tabs[(to + tabs.length) % tabs.length];
        next.focus();
        next.click();
      });
    });
    sync();
  });

  var DENSITY = 'byheir-suite-density';
  var densityBtns = $$('[data-action="density"]');
  function setDensity(compact, save) {
    document.documentElement.classList.toggle('is-compact', compact);
    densityBtns.forEach(function (b) { b.setAttribute('aria-pressed', String(compact)); });
    if (save) try { localStorage.setItem(DENSITY, compact ? 'compact' : ''); } catch (e) {}
  }
  var saved = '';
  try { saved = localStorage.getItem(DENSITY); } catch (e) {}
  setDensity(saved === 'compact', false);
  densityBtns.forEach(function (b) {
    b.addEventListener('click', function () {
      setDensity(!document.documentElement.classList.contains('is-compact'), true);
    });
  });

  window.suite = { toast: toast, tables: tables };

  // --------------------------------------------------------------------------
  // Long card grids: show the first two rows' worth, with a toggle for the rest
  // --------------------------------------------------------------------------
  var GRID_PREVIEW = 8;
  var GRID_MIN = 16; // smaller grids are left alone

  $$('.grid').forEach(function (grid) {
    var cards = Array.prototype.filter.call(grid.children, function (c) { return c.classList.contains('card'); });
    if (cards.length < GRID_MIN || cards.length !== grid.children.length) return;

    var extra = cards.slice(GRID_PREVIEW);
    var open = false;

    var tools = document.createElement('div');
    tools.className = 'table-tools table-tools--foot';
    tools.innerHTML = '<span class="table-count" aria-live="polite"></span>' +
      '<div class="table-pager"><button type="button" aria-expanded="false"></button></div>';
    var count = tools.querySelector('.table-count');
    var btn = tools.querySelector('button');

    function render() {
      extra.forEach(function (card) { card.hidden = !open; });
      count.textContent = 'Showing ' + (open ? cards.length : GRID_PREVIEW) + ' of ' + cards.length;
      btn.textContent = open ? 'Show fewer' : 'Show all ' + cards.length;
      btn.setAttribute('aria-expanded', String(open));
    }

    btn.addEventListener('click', function () {
      open = !open;
      render();
      if (!open) grid.scrollIntoView({ block: 'nearest' });
    });

    grid.parentNode.insertBefore(tools, grid.nextSibling);
    render();
  });
})();

/* ============================================================================
   Sample dates — the demos were written as of a fixed day, so a "live" queue
   would look older every week. This moves every date on the page forward by
   the same whole number of weeks, so weekdays and gaps between dates hold.

   <script src="../assets/demo-dates.js" data-as-of="2025-12-19" defer></script>

   Load it before suite.js, which reads the tables. A date without a year means
   the one closest to data-as-of. Whole months and quarters keep their distance
   from the as-of month instead, so "last month" stays last month. Add
   data-fixed-date to an element to leave it alone. With JavaScript off, the
   original dates show.

   Rounding down to whole weeks leaves the page's "today" up to six days behind
   the real one. So data-as-of must not be earlier than any date the page calls
   done, or a finished item could land in the future.
   ============================================================================ */

(function () {
  'use strict';

  var DAY = 864e5;
  var FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var MONTHS = FULL.map(function (m) { return m.slice(0, 3); });

  var asOf = Date.parse(document.currentScript.getAttribute('data-as-of'));
  var now = new Date();
  var today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  var shift = Math.floor((today - asOf) / DAY / 7) * 7 * DAY;

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  // The moved date, as { y, m, d }
  function moved(y, m, d) {
    if (!y) {
      var base = new Date(asOf).getUTCFullYear();
      y = [base - 1, base, base + 1].sort(function (a, b) {
        return Math.abs(Date.UTC(a, m, d) - asOf) - Math.abs(Date.UTC(b, m, d) - asOf);
      })[0];
    }
    var date = new Date(Date.UTC(+y, m, +d) + shift);
    return { y: date.getUTCFullYear(), m: date.getUTCMonth(), d: date.getUTCDate() };
  }

  // The moved month (or quarter: span 3), as { y, m }, counted from the as-of month
  function movedSpan(y, m, span) {
    var from = new Date(asOf);
    var to = new Date(asOf + shift);
    var count = function (year, month) { return year * 12 / span + Math.floor(month / span); };
    var n = count(+y, m) - count(from.getUTCFullYear(), from.getUTCMonth()) + count(to.getUTCFullYear(), to.getUTCMonth());
    return { y: Math.floor(n * span / 12), m: (n * span) % 12 };
  }

  function range(name, from, to, year) {
    var p = moved(year, MONTHS.indexOf(name), from);
    var q = moved(year, MONTHS.indexOf(name), to);
    return MONTHS[p.m] + ' ' + p.d + (p.m === q.m ? '–' : ' – ' + MONTHS[q.m] + ' ') + q.d + (year ? ', ' + q.y : '');
  }

  function like(day, sample) { return sample.charAt(0) === '0' ? pad(day) : String(day); }

  var M = '(' + MONTHS.join('|') + ')';
  // Each rule: what to find, and how to write the moved date the same way
  var RULES = [
    // 2025-12-19
    ['(20\\d\\d)-(\\d\\d)-(\\d\\d)', function (g) {
      var p = moved(g[0], g[1] - 1, g[2]);
      return p.y + '-' + pad(p.m + 1) + '-' + pad(p.d);
    }],
    // 02 Sep 2025
    ['(\\d{1,2}) ' + M + ' (20\\d\\d)', function (g) {
      var p = moved(g[2], MONTHS.indexOf(g[1]), g[0]);
      return pad(p.d) + ' ' + MONTHS[p.m] + ' ' + p.y;
    }],
    // Dec 11-15, 2025
    [M + ' (\\d{1,2})[-–](\\d{1,2}), (20\\d\\d)', function (g) { return range(g[0], g[1], g[2], g[3]); }],
    // Dec 11-15
    [M + ' (\\d{1,2})[-–](\\d{1,2})', function (g) { return range(g[0], g[1], g[2]); }],
    // Dec 19, 2025
    [M + ' (\\d{1,2}), (20\\d\\d)', function (g) {
      var p = moved(g[2], MONTHS.indexOf(g[0]), g[1]);
      return MONTHS[p.m] + ' ' + like(p.d, g[1]) + ', ' + p.y;
    }],
    // Dec 19
    [M + ' (\\d{1,2})', function (g) {
      var p = moved(null, MONTHS.indexOf(g[0]), g[1]);
      return MONTHS[p.m] + ' ' + like(p.d, g[1]);
    }],
    // December 2025
    ['(' + FULL.join('|') + ') (20\\d\\d)', function (g) {
      var p = movedSpan(g[1], FULL.indexOf(g[0]), 1);
      return FULL[p.m] + ' ' + p.y;
    }],
    // Q2 2026
    ['Q([1-4]) (20\\d\\d)', function (g) {
      var p = movedSpan(g[1], (g[0] - 1) * 3, 3);
      return 'Q' + (p.m / 3 + 1) + ' ' + p.y;
    }]
  ];
  // One pass over all of them, so a moved date is never moved twice
  var ANY = new RegExp('\\b(?:' + RULES.map(function (r) { return r[0].replace(/\((?!\?)/g, '(?:'); }).join('|') + ')\\b', 'g');
  RULES = RULES.map(function (r) { return [new RegExp('^' + r[0] + '$'), r[1]]; });

  function convert(text) {
    return text.replace(ANY, function (found) {
      for (var i = 0; i < RULES.length; i++) {
        var g = found.match(RULES[i][0]);
        if (g) return RULES[i][1](g.slice(1));
      }
      return found;
    });
  }

  window.demoDate = shift > 0 ? convert : function (text) { return text; };
  if (shift <= 0) return;

  var walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  var node;
  while ((node = walk.nextNode())) {
    if (!/\d/.test(node.data) || node.parentElement.closest('script, style, footer, [data-fixed-date]')) continue;
    var next = convert(node.data);
    if (next !== node.data) node.data = next;
  }

  Array.prototype.forEach.call(document.querySelectorAll('input[value]:not([data-fixed-date])'), function (el) {
    var value = el.getAttribute('value');
    if (convert(value) !== value) el.setAttribute('value', convert(value));
  });
})();

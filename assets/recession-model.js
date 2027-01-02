/* ============================================================================
   Draw a recession: the model. A million made-up loans, month by month.

   Each loan is one square of a grid: credit score runs left to right, and the
   share of income that goes to debt runs bottom to top. Each month a loan can
   fall a month behind, catch up, be paid off, or be written off after four
   missed payments. How likely that is depends on the loan, on unemployment
   three months earlier, and on who the borrower works for.

   Neighbours on the grid share an employer. Some kinds of work feel a
   recession more than others, and an employer can close, which puts its people
   behind together. That is why trouble comes in patches.

   Every loan has its own stream of random numbers, fixed for good. So when the
   unemployment line moves, the luck stays the same and only the economy
   changes: any difference on screen was caused by the line.

   The whole model is one function with nothing outside it, because the page
   also runs it, as text, inside background workers. The rates are set by hand
   to behave plausibly. They are not fitted to any lender's data.
   ============================================================================ */

(function (root, make) {
  if (typeof module === 'object' && module.exports) module.exports = make;
  else root.recessionModel = make;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MONTHS = 60;
  // States: 0 on time, 1-3 months behind, 4 written off, 5 paid off, 6 never lent
  var LOST = 4, PAID = 5, NONE = 6;
  var LEVELS = 256;
  var SCORE = [560, 820];
  var DTI = [0.10, 0.50];
  var FUNDING = 0.05, RUNNING = 0.04, RECOVERED = 0.12, PLAN_COST = 30;

  // Mixes a loan's number into a seed (splitmix-style); never zero
  function mix(n) {
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b) ^ 0x5bd1e995;
    n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d);
    n = Math.imul(n ^ (n >>> 12), 0x297a2d39);
    return ((n ^ (n >>> 15)) >>> 0) || 1;
  }

  // Kinds of work, and how hard a recession hits each (1 is average)
  var WORK = [['construction', 1.55], ['travel and restaurants', 1.45], ['manufacturing', 1.2], ['shops', 1.1], ['offices', 0.95], ['schools', 0.6], ['health care', 0.5], ['government', 0.45]];
  var TOWN = 28; // employers along each edge
  function employer(x, y, side) {
    // The nearest of a jittered lattice of points: a patchwork of uneven cells
    var u = (x + 0.5) / side * TOWN, v = (y + 0.5) / side * TOWN, cx = Math.floor(u), cy = Math.floor(v), best = 1e9, id = 0;
    for (var j = Math.max(0, cy - 1); j <= Math.min(TOWN - 1, cy + 1); j++) for (var i = Math.max(0, cx - 1); i <= Math.min(TOWN - 1, cx + 1); i++) {
      var h = mix(j * TOWN + i + 7001), dx = i + (h % 997) / 997 - u, dy = j + ((h >>> 12) % 997) / 997 - v, d = dx * dx + dy * dy;
      if (d < best) { best = d; id = j * TOWN + i; }
    }
    return id;
  }
  function work(id) { return mix(id + 9001) % WORK.length; }

  // The month each employer closes, if it does. Same luck every run, as with the loans.
  function closures(unemployment) {
    var shut = new Uint8Array(TOWN * TOWN);
    for (var e = 0; e < shut.length; e++) {
      var h = mix(e + 5003), hit = WORK[work(e)][1];
      for (var m = 1; m <= MONTHS && !shut[e]; m++) {
        h = mix(h + m);
        var heat = unemployment[Math.max(0, m - 2)] - 4;
        if (h / 4294967296 < Math.min(0.05, 0.0007 * Math.exp(0.36 * heat * hit))) shut[e] = m;
      }
    }
    return shut;
  }

  // One loan's details, from its place on the grid
  function loan(x, y, side) {
    var h = mix(y * side + x + 1), h2 = mix(h);
    return {
      score: Math.round(SCORE[0] + (x + 0.5) / side * (SCORE[1] - SCORE[0])),
      dti: DTI[1] - (y + 0.5) / side * (DTI[1] - DTI[0]),
      amount: 2000 + Math.round(Math.pow((h % 1000) / 1000, 1.7) * 280) * 100,
      term: 24 + (h2 % 5) * 12
    };
  }
  function rate(score) { return 0.08 + (820 - score) / 260 * 0.14; }

  // How risky a loan is before the economy has its say, as a power of e
  function risk(score, dti) { return -4.95 + (700 - score) / 100 * 1.02 + (dti - 0.3) / 0.1 * 0.24; }
  var LOW = -7.0, HIGH = -2.4;

  /* A band of rows of the grid. run() fills `out` with every loan's state for
     every month, and returns the money, month by month. */
  function Band(side, from, to) {
    var n = (to - from) * side;
    var seed = new Uint32Array(n), rng = new Uint32Array(n), level = new Uint8Array(n), term = new Uint8Array(n);
    var job = new Uint16Array(n), kind = new Uint8Array(n);
    var amount = new Float32Array(n), earn = new Float32Array(n), score = new Uint16Array(n);
    for (var y = from, i = 0; y < to; y++) for (var x = 0; x < side; x++, i++) {
      var l = loan(x, y, side);
      seed[i] = mix((y * side + x) ^ 0x9e3779b9);
      level[i] = Math.max(0, Math.min(LEVELS - 1, Math.round((risk(l.score, l.dti) - LOW) / (HIGH - LOW) * (LEVELS - 1))));
      term[i] = l.term; amount[i] = l.amount; score[i] = l.score;
      earn[i] = rate(l.score) / 12;
      job[i] = employer(x, y, side); kind[i] = work(job[i]);
    }

    var shade = new Uint8Array(n);
    for (i = 0; i < n; i++) shade[i] = mix(job[i] + 41) % 3;

    return {
      shade: shade, // so each employer's patch can be told from the next
      size: n * (MONTHS + 1),
      run: function (o, out) {
        rng.set(seed);
        var lent = 0, i, m, s;
        var keep = o.cutoff;
        for (i = 0; i < n; i++) {
          if (score[i] < keep) out[i] = NONE; else { out[i] = 0; lent += amount[i]; }
        }
        var counts = [], interest = [], losses = [], costs = [], owed = [];
        var first = new Int32Array(8);
        for (i = 0; i < n; i++) first[out[i]]++;
        counts.push(Array.from(first)); interest.push(0); losses.push(0); costs.push(0); owed.push(lent);

        var fall = new Float64Array(LEVELS * WORK.length), TOP = 4294967296;
        var shut = closures(o.unemployment), blow = new Float64Array(shut.length);
        for (m = 1; m <= MONTHS; m++) {
          var heat = o.unemployment[Math.max(0, m - 3)] - 4;
          for (var w = 0; w < WORK.length; w++) for (s = 0; s < LEVELS; s++) {
            fall[w * LEVELS + s] = TOP * Math.min(0.5, Math.exp(LOW + s / (LEVELS - 1) * (HIGH - LOW) + 0.17 * heat * WORK[w][1]));
          }
          // For a few months after an employer closes, its people are far likelier to miss a payment
          for (w = 0; w < shut.length; w++) blow[w] = shut[w] && m >= shut[w] && m < shut[w] + 5 ? TOP * 0.13 : 0;
          // Once behind, the next step down and the way back up
          var ease = o.plans ? 0.72 : 1, h = Math.max(-2, heat);
          var down1 = TOP * Math.min(0.9, (0.40 + 0.022 * h) * ease), up1 = TOP * (1 - Math.max(0.05, 0.42 - 0.018 * h));
          var down2 = TOP * Math.min(0.9, (0.60 + 0.018 * h) * ease), up2 = TOP * (1 - Math.max(0.04, 0.20 - 0.010 * h));
          var down3 = TOP * Math.min(0.95, (0.74 + 0.014 * h) * ease), up3 = TOP * (1 - Math.max(0.02, 0.10 - 0.005 * h));
          var early = TOP * 0.992;

          var was = (m - 1) * n, now = m * n;
          var c = new Int32Array(8), got = 0, lost = 0, bal = 0, helped = 0;
          for (i = 0; i < n; i++) {
            s = out[was + i];
            if (s < 4) {
              var r = rng[i];
              r ^= r << 13; r ^= r >>> 17; r ^= r << 5;
              rng[i] = r; r = r >>> 0;
              var left = 1 - m / term[i];
              var b = left > 0 ? amount[i] * left : amount[i] * 0.02;
              if (s === 0) {
                if (left <= 0) s = PAID;
                else { got += b * earn[i]; if (r < fall[kind[i] * LEVELS + level[i]] + blow[job[i]]) s = 1; else if (r > early) s = PAID; }
              } else {
                helped++;
                if (s === 1) { if (r < down1) s = 2; else if (r > up1) s = 0; }
                else if (s === 2) { if (r < down2) s = 3; else if (r > up2) s = 0; }
                else if (r < down3) { s = LOST; lost += b * (1 - RECOVERED); }
                else if (r > up3) s = 0;
              }
              if (s < 4) bal += b;
            }
            out[now + i] = s;
            c[s]++;
          }
          counts.push(Array.from(c)); interest.push(got); losses.push(lost); owed.push(bal);
          costs.push(bal * (FUNDING + RUNNING) / 12 + (o.plans ? helped * PLAN_COST : 0));
        }
        return { lent: lent, counts: counts, interest: interest, losses: losses, costs: costs, owed: owed };
      }
    };
  }

  // Adds the bands together and works out the lender's cushion over time
  function total(parts, cushion) {
    var t = { lent: 0, counts: [], capital: [], lost: [], behind: [], owed: [], fails: null };
    parts.forEach(function (p) { t.lent += p.lent; });
    var cash = t.lent * cushion, lost = 0;
    for (var m = 0; m <= MONTHS; m++) {
      var c = [0, 0, 0, 0, 0, 0, 0], owed = 0;
      parts.forEach(function (p) {
        for (var s = 0; s < 7; s++) c[s] += p.counts[m][s];
        cash += p.interest[m] - p.losses[m] - p.costs[m];
        lost += p.losses[m]; owed += p.owed[m];
      });
      var open = c[0] + c[1] + c[2] + c[3];
      t.counts.push(c); t.lost.push(lost); t.owed.push(owed);
      t.behind.push(open ? (c[1] + c[2] + c[3]) / open : 0);
      t.capital.push(t.lent ? cash / t.lent : 0);
      if (t.fails === null && cash < 0) t.fails = m;
    }
    t.profit = cash - t.lent * cushion;
    return t;
  }

  // A smooth monthly line through points six months apart, never overshooting them
  function curve(points) {
    var out = [], k = points.length - 1, step = MONTHS / k, d = [], t = [];
    for (var i = 0; i < k; i++) d.push(points[i + 1] - points[i]);
    for (i = 0; i <= k; i++) {
      var a = i ? d[i - 1] : d[0], b = i < k ? d[i] : d[k - 1];
      t.push(a * b <= 0 ? 0 : 2 * a * b / (a + b));
    }
    for (var m = 0; m <= MONTHS; m++) {
      i = Math.min(k - 1, Math.floor(m / step));
      var u = (m - i * step) / step, u2 = u * u, u3 = u2 * u;
      out.push((2 * u3 - 3 * u2 + 1) * points[i] + (u3 - 2 * u2 + u) * t[i] + (3 * u2 - 2 * u3) * points[i + 1] + (u3 - u2) * t[i + 1]);
    }
    return out;
  }

  return { MONTHS: MONTHS, SCORE: SCORE, DTI: DTI, LOST: LOST, PAID: PAID, NONE: NONE, WORK: WORK, loan: loan, rate: rate, employer: employer, work: work, closures: closures, Band: Band, total: total, curve: curve };
});

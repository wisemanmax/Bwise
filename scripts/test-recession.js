#!/usr/bin/env node
/* The loan model behind "Draw a recession" (assets/recession-model.js). The
   page makes claims about it, so those are what this checks: same luck every
   run, worse economies never help, and splitting the work changes nothing.
   No dependencies. */

'use strict';
const M = require('../assets/recession-model.js')();

const errors = [];
const check = (ok, message) => { if (!ok) errors.push(message); };
const SIDE = 160, N = SIDE * SIDE;

const whole = M.Band(SIDE, 0, SIDE);
function run(points, { cutoff = 600, plans = false, cushion = 0.05 } = {}) {
  const out = new Uint8Array(whole.size);
  const part = whole.run({ unemployment: M.curve(points), cutoff, plans }, out);
  return { out, part, t: M.total([part], cushion) };
}
const flat = (u) => Array(11).fill(u);
const CALM = flat(4), SPIKE = [4, 14, 8, 6, 5, 4.5, 4, 4, 4, 4, 4], WORST = [4, 7, 11, 14, 15, 15, 14, 13, 12, 11, 10];

// Same line, same result, to the last loan
const calm = run(CALM), again = run(CALM);
check(Buffer.compare(Buffer.from(calm.out), Buffer.from(again.out)) === 0, 'the same line gave two different results');

// Split between workers, the loans do exactly what they do in one piece
const parts = [[0, 50], [50, 51], [51, SIDE]].map(([from, to]) => {
  const band = M.Band(SIDE, from, to), out = new Uint8Array(band.size);
  const part = band.run({ unemployment: M.curve(SPIKE), cutoff: 600, plans: false }, out);
  return { from, to, out, part };
});
const spike = run(SPIKE);
let differ = 0;
for (const p of parts) {
  const n = (p.to - p.from) * SIDE;
  for (let m = 0; m <= M.MONTHS; m++) for (let i = 0; i < n; i++) if (p.out[m * n + i] !== spike.out[m * N + p.from * SIDE + i]) differ++;
}
check(differ === 0, `${differ} loan-months changed when the grid was split between workers`);
const joined = M.total(parts.map((p) => p.part), 0.05);
check(Math.abs(joined.profit - spike.t.profit) < 1 && joined.fails === spike.t.fails, 'the money does not add up across workers');

// Every loan is somewhere, and written off or paid off is for good
for (const [name, r] of Object.entries({ calm, spike })) {
  r.t.counts.forEach((c, m) => check(c.reduce((a, b) => a + b) === N, `${name}, month ${m}: the counts do not add up to every loan`));
  let back = 0;
  for (let m = 1; m <= M.MONTHS; m++) for (let i = 0; i < N; i++) { const was = r.out[(m - 1) * N + i]; if (was >= 4 && r.out[m * N + i] !== was) back++; }
  check(back === 0, `${name}: ${back} finished loans came back`);
}

// Higher unemployment always writes off more, and more employers close
let last = -1, shut = -1;
for (const u of [0, 2, 4, 6, 8, 10, 12, 14, 16]) {
  const lost = run(flat(u)).t.counts[M.MONTHS][M.LOST], closed = M.closures(M.curve(flat(u))).filter(Boolean).length;
  check(lost > last, `${u}% unemployment wrote off ${lost} loans, no more than a lower rate`);
  check(closed >= shut, `${u}% unemployment closed fewer employers than a lower rate`);
  last = lost; shut = closed;
}
// ...and raising one point never rescues many of the same loans
let saved = 0, hurt = 0;
for (let i = 0; i < N; i++) {
  const a = calm.out[M.MONTHS * N + i] === M.LOST, b = spike.out[M.MONTHS * N + i] === M.LOST;
  if (a && !b) saved++; if (b && !a) hurt++;
}
check(saved < hurt / 50, `a spike rescued ${saved} loans and lost ${hurt}; the luck is not being held still`);

// The choices on the page matter, in the direction the words say
const lostAt = (o) => { const t = run(SPIKE, o).t, c = t.counts[M.MONTHS]; return c[4] / (N - c[6]); };
check(lostAt({ cutoff: 700 }) < lostAt({ cutoff: 600 }), 'lending only to higher scores did not lower the share written off');
check(lostAt({ plans: true }) < lostAt({}), 'hardship plans did not lower the share written off');
check(run(CALM, { cutoff: 700 }).t.profit < calm.t.profit, 'turning people down costs nothing in calm times, so there is no choice to make');
check(calm.t.fails === null, 'the lender fails in calm times');
check(spike.t.fails !== null, 'a sudden spike no longer sinks the lender at the starting settings');
check(run(SPIKE, { plans: true }).t.fails === null, 'hardship plans no longer save the lender from a sudden spike');
check(run(WORST).t.fails !== null, 'the worst case no longer sinks the lender');
check(run(WORST, { cutoff: 700, plans: true, cushion: 0.12 }).t.fails === null, 'nothing survives the worst case, though the page asks people to try');
check(run(WORST, { cutoff: 760 }).t.counts.every((c) => c.every(Number.isFinite)), 'the highest cutoff breaks the sums');

// The line goes through its points and stays inside them
const zig = [0, 16, 0, 16, 16, 0, 3, 3, 9, 2, 16], c = M.curve(zig);
check(c.length === M.MONTHS + 1 && zig.every((v, i) => Math.abs(c[i * 6] - v) < 1e-9), 'the line misses its points');
check(c.every((v) => v >= -1e-9 && v <= 16 + 1e-9), 'the line overshoots');

// The function has to survive being turned into text for a worker
const copy = new Function('return (' + require('../assets/recession-model.js') + ')()')();
check(copy.Band(10, 0, 10).size === 10 * 10 * 61, 'the model does not work as worker source');

if (errors.length) { console.error(errors.join('\n')); console.error(`\n${errors.length} problems`); process.exit(1); }
console.log(`Loan model: same luck every run, worse is always worse, ${(N * 61).toLocaleString('en-US')} loan-months identical when split`);

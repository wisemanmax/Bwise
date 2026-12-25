#!/usr/bin/env node
/* assets/demo-dates.js moves the demos' sample dates to the present. It runs
   on 20-odd pages and depends on today's date, so a slip would only show up
   weeks later. This runs it with the clock set to awkward days. No dependencies. */

'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const code = fs.readFileSync(path.join(__dirname, '../assets/demo-dates.js'), 'utf8');

// Loads the script as a page would, on the given day, and returns its demoDate()
function on(today, asOf) {
  const RealDate = Date;
  const noon = new RealDate(`${today}T12:00:00`).getTime();
  class FakeDate extends RealDate {
    constructor(...args) { if (args.length) super(...args); else super(noon); }
    static now() { return noon; }
  }
  const window = {};
  const nothing = { nextNode: () => null };
  const document = {
    currentScript: { getAttribute: () => asOf },
    body: {},
    documentElement: {},
    createTreeWalker: () => nothing,
    querySelector: () => null,
    querySelectorAll: () => []
  };
  vm.runInNewContext(code, { window, document, Date: FakeDate, NodeFilter: { SHOW_TEXT: 4 } });
  return window.demoDate;
}

const AS_OF = '2025-12-19';
const cases = [
  // today, text, expected
  ['2025-12-19', 'Due Jan 4, 2026', 'Due Jan 4, 2026'],
  ['2025-12-25', 'Due Jan 4, 2026', 'Due Jan 4, 2026'],
  ['2025-12-26', 'Dec 19, 2025', 'Dec 26, 2025'],
  ['2025-12-26', 'Dec 27', 'Jan 3'],
  ['2026-12-25', 'Last Updated: Dec 19, 2025 08:42 AM', 'Last Updated: Dec 25, 2026 08:42 AM'],
  ['2026-12-25', '2025-12-19', '2026-12-25'],
  ['2026-12-25', 'CLX-2025-01754', 'CLX-2025-01754'],
  ['2026-12-25', '45 May Street', '45 May Street'],
  ['2028-03-03', 'Dec 19, 2025', 'Mar 3, 2028']
];

const errors = [];
for (const [today, text, expected] of cases) {
  const got = on(today, AS_OF)(text);
  if (got !== expected) errors.push(`${today}: "${text}" became "${got}", expected "${expected}"`);
}

// Every date moves by the same whole number of weeks, so weekdays hold
const move = on('2027-02-10', AS_OF);
for (let i = -60; i < 60; i++) {
  const from = new Date(Date.UTC(2025, 11, 19 + i)).toISOString().slice(0, 10);
  const days = (Date.parse(move(from)) - Date.parse(from)) / 864e5;
  if (days !== 413) errors.push(`2027-02-10: ${from} moved ${days} days, expected 413`);
}

if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}
console.log(`${cases.length + 120} sample dates move correctly`);

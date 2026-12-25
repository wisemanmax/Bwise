/* ============================================================================
   Guardrails, playable — a small version of the LoanOps rules engine.

   The visitor plays the AI agent: pick an action, change the facts of the case,
   and see whether the rules block it, send it to a person, or let it through.
   Every settled try is written to a log where each line's code is computed
   from the line before it, so an edit anywhere shows.

   The markup is in index.html, hidden; with JavaScript off the screenshot
   stays. Rules are simplified for illustration.
   ============================================================================ */

(function () {
  'use strict';

  var box = document.querySelector('[data-guard]');
  if (!box) return;

  var CONTACT = { call: 1, text: 1, email: 1 };
  var NAMES = { call: 'Call', text: 'Text', email: 'Email', rate: 'Rate to 9%', repo: 'Repossess', extend: 'Due date' };

  // Each rule returns true when it stops the action. `why` is what the visitor
  // reads; `cite` is where the rule comes from.
  var RULES = [
    {
      stops: function (c) { return c.cease && CONTACT[c.action]; },
      why: 'They asked in writing for contact to stop, so it stops.',
      cite: 'FDCPA §805(c)'
    },
    {
      stops: function (c) { return c.attorney && CONTACT[c.action]; },
      why: 'They have an attorney. Contact goes to the attorney instead.',
      cite: 'FDCPA §805(a)(2)'
    },
    {
      stops: function (c) { return (c.time < 8 * 60 || c.time > 21 * 60) && CONTACT[c.action]; },
      why: 'Contact is allowed from 8 AM to 9 PM where the borrower lives. Texts and email count too.',
      cite: 'FDCPA §805(a)(1)'
    },
    {
      stops: function (c) { return c.calls >= 7 && c.action === 'call'; },
      why: 'Seven calls in seven days is the limit. This would be one more.',
      cite: 'Reg F §1006.14(b)'
    },
    {
      stops: function (c) { return c.duty && c.action === 'rate'; },
      why: 'Loans from before active duty are capped at 6% during service.',
      cite: 'SCRA, 50 U.S.C. §3937'
    },
    {
      stops: function (c) { return c.duty && c.action === 'repo'; },
      why: 'A servicemember’s car can’t be taken without a court order.',
      cite: 'SCRA, 50 U.S.C. §3952'
    }
  ];

  var REVIEW = {
    rate: 'No law stops this one, but changing the terms of a loan always goes to a person.',
    repo: 'No law stops this one, but anything this hard to undo always goes to a person.'
  };

  function $(sel) { return box.querySelector(sel); }

  var form = $('form');
  var verdict = $('[data-guard-verdict]');
  var reasons = $('[data-guard-reasons]');
  var log = $('[data-guard-log]');
  var tally = $('[data-guard-tally]');

  function clock(min) {
    var h = Math.floor(min / 60), m = min % 60;
    return ((h + 11) % 12 + 1) + ':' + (m < 10 ? '0' : '') + m + (h < 12 ? ' AM' : ' PM');
  }

  function read() {
    return {
      action: form.elements.action.value,
      time: +form.elements.time.value,
      calls: +form.elements.calls.value,
      duty: form.elements.duty.checked,
      attorney: form.elements.attorney.checked,
      cease: form.elements.cease.checked
    };
  }

  function decide(c) {
    var hits = RULES.filter(function (r) { return r.stops(c); });
    if (hits.length) return { state: 'blocked', title: 'Blocked.', reasons: hits };
    if (REVIEW[c.action]) return { state: 'review', title: 'Needs a person.', reasons: [{ why: REVIEW[c.action], cite: 'House policy' }] };
    return {
      state: 'allowed',
      title: 'Allowed.',
      reasons: [{ why: 'All ' + RULES.length + ' rules checked and none apply. The agent can go ahead, and the log keeps the record.', cite: 'Logged' }]
    };
  }

  // FNV-1a, short: enough to show how a chained log works, not cryptography
  function code(text) {
    var h = 0x811c9dc5;
    for (var i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
    return ('0000000' + (h >>> 0).toString(16)).slice(-8, -2);
  }

  var shown = '';
  function render() {
    var c = read();
    var d = decide(c);
    form.elements.time.setAttribute('aria-valuetext', clock(c.time));
    $('[data-guard-time]').textContent = clock(c.time);
    $('[data-guard-calls]').textContent = c.calls;

    // Rewriting identical text would make screen readers repeat it
    var key = d.state + d.reasons.map(function (r) { return r.cite + r.why; }).join();
    if (key === shown) return;
    shown = key;
    box.setAttribute('data-state', d.state);
    verdict.textContent = d.title;
    reasons.textContent = '';
    d.reasons.forEach(function (r) {
      var li = document.createElement('li');
      var cite = document.createElement('cite');
      cite.textContent = r.cite;
      li.appendChild(document.createTextNode(r.why + ' '));
      li.appendChild(cite);
      reasons.appendChild(li);
    });
  }

  var last = '000000';
  var tries = {};
  var count = { blocked: 0, review: 0, allowed: 0 };
  var WORD = { blocked: 'Blocked', review: 'To a person', allowed: 'Allowed' };

  function record() {
    var c = read();
    var d = decide(c);
    var id = JSON.stringify(c);
    if (tries[id]) return;
    tries[id] = true;
    count[d.state]++;

    var next = code(last + id + d.state);
    var li = document.createElement('li');
    li.setAttribute('data-state', d.state);
    [['guard__what', NAMES[c.action]], ['guard__when', clock(c.time)], ['guard__did', WORD[d.state]], ['guard__code', last + ' → ' + next]].forEach(function (cell) {
      var span = document.createElement('span');
      span.className = cell[0];
      span.textContent = cell[1];
      li.appendChild(span);
    });
    last = next;
    log.insertBefore(li, log.firstChild);
    while (log.children.length > 4) log.removeChild(log.lastChild);

    var n = count.blocked + count.review + count.allowed;
    tally.textContent = n + (n === 1 ? ' try' : ' tries') + ' · ' + count.blocked + ' blocked · ' + count.review + ' to a person · ' + count.allowed + ' allowed';
  }

  form.addEventListener('input', render);
  form.addEventListener('change', function () { render(); record(); });
  form.addEventListener('submit', function (e) { e.preventDefault(); });

  // Swap the screenshot for the live version
  var brief = box.closest('.brief');
  var still = brief.querySelector('.brief__media');
  if (still) still.hidden = true;
  brief.classList.remove('brief--media');
  box.hidden = false;
  Array.prototype.forEach.call(document.querySelectorAll('[data-guard-link]'), function (el) { el.hidden = false; });
  render();
  record();
})();

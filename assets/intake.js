/* ============================================================================
   Intake forms — the five "new case" forms and the hubs they return to.

   On a form ([data-intake]): checks answers beside each field, tracks which
   sections are done, keeps a draft in localStorage, and works out bands,
   ratios and deadlines from the answers, with the rule in plain words.
   On a hub: shows what was just submitted from this tab, until dismissed.

   Everything is demo data and stays in the browser. The rates and policy
   limits are samples; the laws named are real.

   In the markup
     data-kind        money, pct, int, ssn4, phone, email, ip, vin
     data-min/max     limits for numbers
     data-not-after   "today", "now", or the id of another date field
     data-not-before  the same, the other way
     data-days        default date, in days from today
     data-when/is     show this block only when a select has one of the values
     data-live/why    where a worked-out value and its rule are written
   ============================================================================ */

(function () {
  'use strict';

  var DAY = 864e5, HOUR = 36e5;
  var DRAFT = 'byheir-intake-draft-';
  var SEQ = 'byheir-intake-seq';
  var ADDED = 'byheir-intake-added';
  var here = document.currentScript.src;

  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }
  function make(tag, cls, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function plural(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }

  // Storage can be blocked, full, or hold something another version wrote
  function read(store, key) {
    try { return { ok: true, value: JSON.parse(window[store].getItem(key)) }; }
    catch (e) { return { ok: false, corrupt: e instanceof SyntaxError, value: null }; }
  }
  function write(store, key, value) {
    try {
      if (value === null) window[store].removeItem(key);
      else window[store].setItem(key, JSON.stringify(value));
      return true;
    } catch (e) { return false; }
  }

  // --------------------------------------------------------------------------
  // Submitted records travel in sessionStorage: "just added" ends with the tab.
  // window.name carries them when storage is blocked.
  // --------------------------------------------------------------------------
  function isRecord(r) {
    return r && typeof r === 'object' && typeof r.id === 'string' && typeof r.hub === 'string' &&
      Array.isArray(r.facts) && Array.isArray(r.next) && typeof r.page === 'string';
  }
  function getAdded() {
    var list = read('sessionStorage', ADDED).value;
    if (!list && window.name.indexOf(ADDED) === 0) {
      try { list = JSON.parse(window.name.slice(ADDED.length)); } catch (e) { list = null; }
    }
    return Array.isArray(list) ? list.filter(isRecord) : [];
  }
  function setAdded(list) {
    if (write('sessionStorage', ADDED, list.length ? list.slice(-6) : null)) {
      if (window.name.indexOf(ADDED) === 0) window.name = '';
    } else {
      window.name = list.length ? ADDED + JSON.stringify(list.slice(-6)) : '';
    }
  }

  var form = document.querySelector('form[data-intake]');
  if (!form) return hub();

  // --------------------------------------------------------------------------
  // Reading and writing values
  // --------------------------------------------------------------------------
  function number(text) {
    var m = String(text).replace(/[$,%\s]/g, '').match(/^(-?\d*\.?\d+)([km])?$/i);
    return m ? parseFloat(m[1]) * ({ k: 1e3, m: 1e6 }[(m[2] || '').toLowerCase()] || 1) : NaN;
  }
  function money(n) {
    var cents = Math.abs(n % 1) > 0.004;
    return (n < 0 ? '-' : '') + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
  }
  function pct(n, places) { return (Math.round(n * 1000) / 10).toFixed(places === undefined ? 1 : places) + '%'; }
  function trim(n) { return String(Math.round(n * 1000) / 1000); }

  // A date input gives a day with no time zone; read it as a local day
  function toDate(text) {
    var m = String(text).match(/^(\d{4})-(\d\d)-(\d\d)(?:T(\d\d):(\d\d))?/);
    return m ? new Date(+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)) : null;
  }
  function isoDay(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function isoMinute(d) { return isoDay(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function today() { var d = new Date(); d.setHours(0, 0, 0, 0); return d; }
  function day(d) { return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }); }
  function when(ms) { return new Date(ms).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); }
  function clock(ms) { return new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); }

  function byId(id) { return document.getElementById(id); }
  // Empty when a field is hidden, or holds something that does not pass its check
  var v = {
    text: function (id) { var el = byId(id); return el && !el.disabled ? el.value.trim() : ''; },
    num: function (id) { var el = byId(id); return el && !el.disabled && !problem(el) ? number(el.value) : NaN; },
    date: function (id) { var el = byId(id); return el && !problem(el) ? toDate(el.value) : null; },
    on: function (id) { return byId(id).checked; }
  };

  // --------------------------------------------------------------------------
  // What each form works out, and what its record says
  // --------------------------------------------------------------------------
  function out(value, why, tone) { return { value: value, why: why, tone: tone || '' }; }
  function need(what) { return out('Not yet', 'Needs ' + what + '.', 'wait'); }
  function hours(text) { var m = text.match(/(\d+) (hour|day)/); return m ? m[1] * (m[2] === 'day' ? 24 : 1) : 0; }
  function sentence(parts) { return parts.filter(Boolean).join(' '); }

  var FORMS = {};

  FORMS.collections = {
    hub: 'collections', hubPage: 'collections-toolkit.html', noun: 'case', prefix: 'CLX', id: 'case-id',
    live: function (now) {
      var L = {};
      var dpd = v.num('days-past-due'), score = v.num('risk-score'), balance = v.num('balance'), worth = v.num('valuation');

      // [from this many days, name, share of the balance usually recovered]
      var BUCKETS = [[120, '120+ days', 0.15], [90, '90 to 119 days', 0.35], [60, '60 to 89 days', 0.55], [30, '30 to 59 days', 0.7], [0, 'Under 30 days', 0.85]];
      var BANDS = [[720, 'Low', 0.1], [650, 'Moderate', 0], [600, 'High', -0.1], [0, 'Severe', -0.2]];
      var bucket = BUCKETS.filter(function (b) { return dpd >= b[0]; })[0];
      var band = BANDS.filter(function (b) { return score >= b[0]; })[0];

      L.bucket = bucket ? out(bucket[1], plural(dpd, 'day') + ' past due.') : need('days past due');
      L.band = band
        ? out(band[1], 'Score ' + score + '. 720 and up is Low, 650 Moderate, 600 High, below that Severe.', { Low: 'good', Severe: 'bad', High: 'watch' }[band[1]])
        : need('a risk score');

      if (bucket && band) {
        var level = dpd >= 90 || score < 600 ? 1 : dpd >= 60 || score < 650 ? 2 : 3;
        var chosen = +v.text('priority').charAt(9);
        L.priority = out('Priority ' + level, 'Priority 1 at 90 days or a Severe score, 2 at 60 days or a High score, otherwise 3.' +
          (chosen !== level ? ' You chose Priority ' + chosen + '.' : ''), chosen !== level ? 'watch' : '');
      } else L.priority = need('days past due and a risk score');

      if (bucket && band && !isNaN(balance)) {
        var rate = Math.max(0.05, bucket[2] + band[2]);
        L.recovery = out(money(Math.round(balance * rate)), money(balance) + ' × ' + pct(rate, 0) + '. Sample rates: ' + pct(bucket[2], 0) + ' for ' + bucket[1].toLowerCase() +
          (band[2] ? ', ' + (band[2] > 0 ? 'plus' : 'less') + ' ' + Math.abs(band[2] * 100) + ' points for a ' + band[1] + ' risk score.' : ', no change for a Moderate score.'));
      } else L.recovery = need('a balance, days past due and a risk score');

      L.due = out(when(now + hours(v.text('next-action')) * HOUR), v.text('next-action') + ' from submitting.');

      L.coverage = byId('valuation').disabled ? out('None', 'This product has no collateral.')
        : isNaN(balance) || isNaN(worth) ? need('a balance and an estimated value')
          : out(pct(worth / balance, 0), money(worth) + ' ÷ ' + money(balance) + '. ' +
            (worth >= balance ? 'The collateral is worth more than the debt.' : 'The debt is ' + money(balance - worth) + ' more than the collateral.'), worth < balance ? 'watch' : 'good');

      var texts = /SMS|Digital/.test(v.text('preferred-channel')) && !v.on('consent-sms');
      L.contact = v.on('cease') ? out('No', 'They asked in writing for contact to stop. Only a few notices are still allowed (FDCPA §805(c)).', 'bad')
        : v.on('attorney') ? out('Attorney only', 'Contact goes to the attorney, not the borrower (FDCPA §805(a)(2)).', 'watch')
          : out(texts ? 'Yes, but no texts' : 'Yes', '8 AM to 9 PM where they live, and at most 7 calls in 7 days (FDCPA and Reg F).' +
            (texts ? ' There is no agreement to texts on file.' : ''), texts ? 'watch' : 'good');
      return L;
    },
    record: function (L) {
      var promise = v.date('promise');
      return {
        who: v.text('full-name'),
        facts: [['Account', v.text('account-number') + ', ' + v.text('product').toLowerCase()], ['Balance', money(v.num('balance'))],
          ['Bucket', L.bucket.value], ['Risk band', L.band.value], ['Priority', v.text('priority')], ['Expected recovery', L.recovery.value + ' (sample rates)']],
        next: [
          v.text('collector') + ' picks up the case. First action is due by ' + L.due.value + '.',
          L.contact.value === 'No' ? 'All calls, texts and emails stop. The case goes to compliance.'
            : L.contact.value === 'Attorney only' ? 'Letters and calls go to the attorney on file.'
              : 'Contact by ' + v.text('preferred-channel').toLowerCase().replace('sms', 'text').replace(' + ', ' and ') + ', 8 AM to 9 PM local time.' + (L.contact.value === 'Yes' ? '' : ' Texts wait for consent.'),
          promise ? 'If the promised payment has not arrived by ' + day(promise) + ', the case goes back in the queue.' : 'With no promise to pay on file, the first call asks for one.',
          v.text('escalation') === 'None' ? '' : 'Held for ' + v.text('escalation').toLowerCase() + ' before anything goes out.'
        ]
      };
    }
  };

  FORMS.credit = {
    hub: 'credit', hubPage: 'credit-underwriting.html', noun: 'application', prefix: 'APP', id: 'application-id',
    live: function (now) {
      var L = {};
      var amount = v.num('amount'), rate = v.num('rate'), months = parseInt(v.text('term'), 10);
      var income = v.num('monthly-income'), housing = v.num('housing'), debt = v.num('monthly-debt');
      var fico = v.num('fico'), late = v.num('delinquencies'), used = v.num('utilization'), worth = v.num('appraised');
      var secured = !byId('appraised').disabled;

      var r = rate / 1200;
      var payment = r ? amount * r / (1 - Math.pow(1 + r, -months)) : amount / months;
      L.payment = isNaN(payment) ? need('an amount and a rate')
        : out(money(Math.round(payment)), months + ' equal payments at ' + trim(rate) + '%. Interest comes to ' + money(Math.round(payment * months - amount)) + '.');

      var dti = (debt + housing + payment) / income;
      L.dti = isNaN(dti) ? need('income, housing, other debt and the loan terms')
        : out(pct(dti), '(' + money(housing) + ' housing + ' + money(debt) + ' other debt + ' + money(Math.round(payment)) + ' for this loan) ÷ ' + money(income) + ' income. The limit is 40%.', dti > 0.4 ? 'bad' : 'good');

      var ltv = amount / worth;
      L.ltv = !secured ? out('None', 'This product has no collateral.')
        : isNaN(ltv) ? need('an amount and an appraised value')
          : out(pct(ltv), money(amount) + ' ÷ ' + money(worth) + '. The limit is 95%.', ltv > 0.95 ? 'bad' : 'good');

      L.tier = isNaN(fico) ? need('a FICO score')
        : out(fico >= 720 ? 'Tier A' : fico >= 680 ? 'Tier B' : fico >= 620 ? 'Tier C' : 'Below policy', 'FICO ' + fico + '. 720 and up is Tier A, 680 Tier B, 620 Tier C.', fico < 620 ? 'bad' : '');

      var speed = v.text('priority');
      L.due = out(when(now + hours(speed) * HOUR), hours(speed) + ' hours from submitting (' + speed.split(',')[0].toLowerCase() + ').');

      var docs = $$('#section-decision input[type="checkbox"]').filter(function (el) { return !el.checked; });
      var screens = $$('#section-borrower input[type="checkbox"]').filter(function (el) { return !el.checked; });
      function rule(label, known, ok, detail) { return { state: !known ? 'wait' : ok ? 'pass' : 'miss', label: label, detail: known ? detail : 'waiting for an answer' }; }
      L.checks = [
        rule('FICO 620 or higher', !isNaN(fico), fico >= 620, String(fico)),
        rule('Debt-to-income 40% or lower', !isNaN(dti), dti <= 0.4, pct(dti)),
        secured && rule('Loan-to-value 95% or lower', !isNaN(ltv), ltv <= 0.95, pct(ltv)),
        rule('One late payment at most in 24 months', !isNaN(late), late <= 1, String(late)),
        rule('Half of card limits in use, or less', !isNaN(used), used <= 50, trim(used) + '%'),
        rule('Identity, OFAC and fraud screening passed', true, !screens.length, screens.length ? plural(screens.length, 'check') + ' open' : 'all passed')
      ].filter(Boolean);

      var missed = L.checks.filter(function (c) { return c.state === 'miss'; }).length;
      var suggest = L.checks.some(function (c) { return c.state === 'wait'; }) ? need('the rest of the numbers')
        : fico < 620 || dti > 0.5 ? out('Decline', 'FICO is under 620 or debt-to-income is over 50%.', 'bad')
          : missed ? out('Refer to a person', plural(missed, 'check') + ' missed, but none that means an automatic no.', 'watch')
            : docs.length ? out('Conditional approval', 'Every check passes. ' + (docs.length === 1 ? 'One document is' : docs.length + ' documents are') + ' still missing.', 'good')
              : out('Approve', 'Every check passes and all documents are in.', 'good');
      if (suggest.tone !== 'wait' && v.text('decision') !== suggest.value) suggest.why += ' You chose ' + v.text('decision').toLowerCase() + ', so the reason below matters.';
      L.outcome = suggest;
      L.missingDocs = docs.map(function (el) { return el.parentNode.textContent.trim().replace(/^[A-Z](?=[a-z])/, function (c) { return c.toLowerCase(); }); });
      return L;
    },
    record: function (L) {
      var decision = v.text('decision');
      return {
        who: v.text('full-name'),
        facts: [['Loan', money(v.num('amount')) + ' ' + v.text('loan-type').toLowerCase().replace('smb', 'SMB') + ', ' + v.text('term')], ['Payment', L.payment.value + ' a month'],
          ['Debt-to-income', L.dti.value], ['Loan-to-value', L.ltv.value], ['Pricing tier', L.tier.value], ['Decision', decision + (decision === L.outcome.value ? '' : ' (policy suggests ' + L.outcome.value.toLowerCase() + ')')]],
        next: [
          v.text('underwriter') + ' confirms the decision by ' + L.due.value + '.',
          L.missingDocs.length ? 'The borrower is asked for: ' + L.missingDocs.join(', ') + '.' : 'All documents are in, so nothing more is asked of the borrower.',
          decision === 'Decline' ? 'An adverse action notice with the reasons goes out by ' + day(new Date(today().getTime() + 30 * DAY)) + ', within 30 days (ECOA, Reg B).'
            : decision === 'Refer to a person' ? 'A senior underwriter looks at the checks that missed.'
              : 'The offer goes out at ' + L.tier.value + ' pricing, ' + trim(v.num('rate')) + '% for ' + v.text('term') + '.'
        ]
      };
    }
  };

  FORMS.fraud = {
    hub: 'fraud', hubPage: 'fraud-risk.html', noun: 'case', prefix: 'FRD', id: 'case-id',
    live: function (now) {
      var L = {};
      var score = v.num('score'), loss = v.num('loss'), found = v.date('detected');
      if (isNaN(score) || isNaN(loss)) L.severity = L.due = need('a risk score and the amount at risk');
      else {
        var s = score >= 85 && loss >= 5e4 ? ['Critical', 1] : score >= 85 || loss >= 1e4 ? ['High', 2] : score >= 60 || loss >= 1e3 ? ['Medium', 8] : ['Low', 24];
        L.severity = out(s[0], 'High at a score of 85 or $10,000 at risk. Critical at 85 with $50,000. Medium at 60 or $1,000.', { Critical: 'bad', High: 'bad', Medium: 'watch', Low: 'good' }[s[0]]);
        L.due = out(when(now + s[1] * HOUR), plural(s[1], 'hour') + ' from submitting, for ' + s[0].toLowerCase() + ' severity.');
      }

      var txns = v.num('txns'), minutes = v.num('minutes');
      L.velocity = isNaN(txns / minutes) ? need('transactions and minutes')
        : out((Math.round(txns / minutes * 600) / 10).toLocaleString('en-US') + ' an hour', plural(txns, 'transaction') + ' in ' + plural(minutes, 'minute') + ', scaled to an hour.');

      var status = v.text('sar'), known = v.text('suspect') === 'Yes';
      if (isNaN(loss) || !found) L.sar = need('the amount at risk and the detection date');
      else if (loss < 5000) L.sar = out('Not required', money(loss) + ' is under the $5,000 line for banks (31 CFR 1020.320). One can still be filed.');
      else if (status === 'Filed') L.sar = out('Filed', 'Keep a copy and the evidence for 5 years.', 'good');
      else {
        var by = new Date(found.getFullYear(), found.getMonth(), found.getDate() + (known ? 30 : 60));
        var late = by < today();
        L.sar = out((late ? 'Late, was due ' : 'File by ') + day(by), 'At $5,000 or more a bank files within 30 days of detection, or 60 while no suspect is known (31 CFR 1020.320).' +
          (status === 'Not required' ? ' You marked it not required.' : ''), late || status === 'Not required' ? 'bad' : 'watch');
        L.sarDue = by;
      }
      return L;
    },
    record: function (L) {
      return {
        who: v.text('case-type') + ', ' + v.text('customer'),
        facts: [['Account', v.text('account')], ['Severity', L.severity.value], ['Amount at risk', money(v.num('loss'))], ['Risk score', v.num('score') + ' / 100'], ['Velocity', L.velocity.value], ['SAR', L.sar.value]],
        next: [
          v.text('assignment') + ' picks up the case. First response is due by ' + L.due.value + '.',
          v.on('frozen') ? 'The account stays frozen while they work.' : 'The account is not frozen yet, so that comes first: ' + v.text('containment').toLowerCase() + '.',
          L.sarDue ? 'The SAR goes to ' + v.text('reviewer') + ', due ' + day(L.sarDue) + '. The customer must not be told about it.' : '',
          v.text('discovery') === 'Customer report' ? 'If it was an unauthorized electronic transfer, Reg E gives 10 business days to finish or to credit the customer meanwhile.' : '',
          'Next update in ' + v.text('next-update') + '.'
        ]
      };
    }
  };

  FORMS.servicing = {
    hub: 'servicing', hubPage: 'servicing-cexp.html', noun: 'case', prefix: 'SVC', id: 'case-id',
    live: function (now) {
      var L = {};
      var contacts = v.num('contacts'), severity = v.text('severity'), refund = v.num('refund'), opened = v.date('open-date');
      var chosen = +v.text('priority').charAt(9), limit = hours(v.text('priority'));

      if (isNaN(contacts)) L.priority = need('the number of contacts');
      else {
        var level = Math.max(1, { High: 2, Medium: 3, Low: 4 }[severity] - (contacts >= 4 ? 1 : 0));
        level = Math.min(3, level);
        L.priority = out('Priority ' + level, 'High severity starts at 2, medium and low at 3. Four or more contacts moves high and medium up one.' +
          (chosen !== level ? ' You chose Priority ' + chosen + '.' : ''), chosen !== level ? 'watch' : '');
      }

      if (!opened) L.sla = need('the time it was opened');
      else {
        var by = opened.getTime() + limit * HOUR, late = Math.floor((now - by) / HOUR);
        L.sla = by < now ? out('Overdue', 'It was due ' + when(by) + ', ' + (late > 48 ? plural(Math.floor(late / 24), 'day') : late ? plural(late, 'hour') : 'less than an hour') + ' ago.', 'bad')
          : out(when(by), limit + ' hours after it was opened, for Priority ' + chosen + '.');
      }

      var effort = parseInt(v.text('effort'), 10), worse = v.text('sentiment') === 'Getting worse';
      if (isNaN(contacts)) L.repeat = need('the number of contacts');
      else {
        var signs = [contacts >= 3 && plural(contacts, 'contact') + ' in 30 days', effort >= 4 && 'high effort', worse && 'mood getting worse'].filter(Boolean);
        L.repeat = out(['Low', 'Medium', 'High', 'High'][signs.length], (signs.length ? 'Because of ' + signs.join(' and ') + '. ' : '') + 'Counts 3 or more contacts, effort of 4 or 5, and a worsening mood: one is Medium, two is High.', ['good', 'watch', 'bad', 'bad'][signs.length]);
      }

      L.approval = isNaN(refund) ? need('a refund amount')
        : !refund ? out('None needed', 'There is no refund.')
          : out(refund <= 250 ? 'Specialist' : refund <= 2500 ? 'Manager' : 'Finance', money(refund) + '. Up to $250 the specialist decides, up to $2,500 a manager, above that finance.');

      var stops = [v.text('verification') !== 'Complete' && 'the identity check is ' + v.text('verification').toLowerCase(), v.text('audit') !== 'None' && 'an audit review is needed'].filter(Boolean);
      L.release = refund === 0 ? out('No refund', 'Nothing to send.')
        : stops.length ? out('Not yet', 'Waiting because ' + stops.join(' and ') + '.', 'watch')
          : out('Once approved', 'The identity check is complete and there is no audit flag.', 'good');
      return L;
    },
    record: function (L) {
      var refund = v.num('refund');
      return {
        who: v.text('customer-name'),
        facts: [['Account', v.text('account')], ['Issue', v.text('issue-category')], ['Priority', v.text('priority').split(',')[0]], ['Resolve by', L.sla.value], ['Refund', refund ? money(refund) : 'None'], ['Repeat contact risk', L.repeat.value]],
        next: [
          v.text('owner') + ' picks it up. ' + (L.sla.value === 'Overdue' ? 'It is already overdue, so it goes to the top of the list.' : 'It is due by ' + L.sla.value + '.'),
          refund ? { Specialist: 'The specialist can approve the refund on the spot.', Manager: 'A manager approves the refund.', Finance: 'Finance reviews the refund.' }[L.approval.value] + (L.release.tone === 'watch' ? ' It is held: ' + L.release.why.replace('Waiting because ', '') : '') : '',
          v.text('next-step') + '. Follow up ' + v.text('follow-up').toLowerCase() + '.',
          L.repeat.value === 'High' ? 'With a high chance of a repeat contact, someone calls the customer first.' : ''
        ]
      };
    }
  };

  FORMS.mock = {
    hub: 'fraud', hubPage: 'fraud-risk.html', noun: 'review', prefix: 'MR', id: 'review-id',
    live: function () {
      var L = {};
      var score = v.num('risk-score'), decision = v.text('decision').split(' ')[0], sure = v.text('confidence');
      var signals = $$('[id^="sig-"]').filter(function (el) { return el.checked; }).length;
      var proof = $$('[id^="ev-"]').filter(function (el) { return el.checked; }).length;
      var words = (v.text('evidence-notes').match(/\S+/g) || []).length;
      var basics = [['case-id', 'a case ID'], ['reviewer', 'a reviewer'], ['review-date', 'a date'], ['impact', 'a possible loss']]
        .filter(function (f) { return !v.text(f[0]) || problem(byId(f[0])); }).map(function (f) { return f[1]; });

      var fit, fitWhy, right = isNaN(score) ? '' : score >= 80 ? 'confirm or escalate' : score >= 50 ? 'escalate' : 'dismiss';
      if (!right) { fit = 0; fitWhy = 'add a risk score first'; }
      else if (right.indexOf(decision.toLowerCase()) === -1) { fit = 0; fitWhy = 'a score of ' + score + ' points to ' + right; }
      else if (decision === 'Confirm' && sure === 'Low') { fit = 10; fitWhy = 'low confidence should escalate, not confirm'; }
      else { fit = 20; fitWhy = decision.toLowerCase() + ' fits a score of ' + score; }

      function line(label, got, max, detail) { return { state: got === max ? 'pass' : got ? 'part' : 'miss', label: label, points: got, max: max, detail: detail }; }
      var step = v.text('next-step'), who = v.text('owner');
      L.checks = [
        line('The basics', basics.length ? 0 : 10, 10, basics.length ? 'missing ' + basics.join(', ') : 'case, reviewer, date and loss are filled in'),
        line('Signals matched', Math.min(signals, 3) * 5, 15, signals + ' ticked, 5 points each up to 3'),
        line('Evidence attached', proof * 5, 25, proof + ' of 5 attached, 5 points each'),
        line('Evidence summary', words >= 25 ? 20 : words >= 10 ? 10 : 0, 20, plural(words, 'word') + ': 10 words earns 10, 25 earns 20'),
        line('Outcome fits the score', fit, 20, fitWhy),
        line('Follow-up', (step ? 5 : 0) + (who ? 5 : 0), 10, step && who ? 'there is a next step and someone to do it' : 'missing ' + [!step && 'a next step', !who && 'someone to do it'].filter(Boolean).join(' and '))
      ];
      var total = L.checks.reduce(function (sum, c) { return sum + c.points; }, 0);
      var gap = L.checks.slice().sort(function (a, b) { return (b.max - b.points) - (a.max - a.points); })[0];
      L.grade = total >= 90 ? 'Ready for sign-off' : total >= 70 ? 'Needs small fixes' : 'Send back for more work';
      L.score = out(total + ' / 100', L.grade + '.' + (total < 100 ? ' Most points to gain: ' + gap.label.toLowerCase() + ', ' + (gap.max - gap.points) + '.' : ''), total >= 90 ? 'good' : total >= 70 ? 'watch' : 'bad');
      L.fit = out(fit === 20 ? 'Yes' : fit ? 'Partly' : right ? 'No' : 'Not yet', '', fit === 20 ? 'good' : 'watch');
      return L;
    },
    record: function (L) {
      return {
        who: 'review of ' + v.text('case-id'),
        facts: [['Score', L.score.value], ['Result', L.grade], ['Outcome', v.text('decision')], ['Risk score given', v.num('risk-score') + ' / 100'], ['Possible loss', money(v.num('impact'))], ['Reviewer', v.text('reviewer')]],
        next: [
          L.grade === 'Ready for sign-off' ? 'The risk lead and compliance sign off.' : L.grade === 'Needs small fixes' ? 'It comes back to ' + v.text('reviewer') + ' for small fixes, then goes to sign-off.' : 'It goes back to ' + v.text('reviewer') + '. Sign-off needs 90 points.',
          v.text('next-step') ? v.text('next-step') + (v.text('owner') ? ' (' + v.text('owner') + ')' : '') + '.' : '',
          'Mock reviews never touch the real case.'
        ]
      };
    }
  };

  // --------------------------------------------------------------------------
  // Checking a field. Returns what to say, or an empty string.
  // --------------------------------------------------------------------------
  function nameOf(el) {
    var label = form.querySelector('label[for="' + el.id + '"]');
    return label.textContent.replace(/\s*\*\s*$/, '').trim();
  }
  var EMPTY = {
    money: 'Enter an amount.', pct: 'Enter a percentage.', int: 'Enter a number.', ssn4: 'Enter the last 4 digits.',
    phone: 'Enter a 10-digit phone number.', email: 'Enter an email address.', date: 'Pick a date.', 'datetime-local': 'Pick a date and time.'
  };

  function limitDate(ref) {
    if (ref === 'now') return { at: new Date(), name: 'now' };
    if (ref === 'today') return { at: today(), name: 'today' };
    var el = byId(ref);
    return { at: toDate(el.value), name: 'the date in “' + nameOf(el) + '”' };
  }

  function problem(el) {
    if (el.disabled || el.readOnly || el.type === 'checkbox') return '';
    var d = el.dataset, text = el.value.trim();
    if (el.validity && el.validity.badInput) return 'Finish the date: month, day and year.';
    if (!text) return el.required ? EMPTY[d.kind || el.type] || 'Fill this in.' : '';

    var digits = text.replace(/\D/g, '');
    if (d.kind === 'money' || d.kind === 'pct' || d.kind === 'int') {
      var n = number(text);
      if (isNaN(n)) return 'Use a number, such as ' + { money: '1,250 or 1.2k', pct: '6.2', int: d.min > 9 ? d.min : '12' }[d.kind] + '.';
      if (d.kind === 'int' && n % 1) return 'Use a whole number.';
      var show = d.kind === 'money' ? money : d.kind === 'pct' ? function (x) { return x + '%'; } : function (x) { return (+x).toLocaleString('en-US'); };
      if (d.min !== undefined && n < +d.min) return 'Too low: ' + (d.min === '0' ? 'it can’t be below zero.' : 'the least it can be is ' + show(+d.min) + '.');
      if (d.max !== undefined && n > +d.max) return 'Too high: the most it can be is ' + show(+d.max) + '.';
    }
    if (d.kind === 'ssn4' && digits.length !== 4) return 'Enter 4 digits. There ' + (digits.length === 1 ? 'is 1' : 'are ' + digits.length) + ' so far.';
    if (d.kind === 'phone') {
      if (digits.length === 11 && digits.charAt(0) === '1') digits = digits.slice(1);
      if (digits.length !== 10) return 'A US number has 10 digits. This has ' + digits.length + '.';
      if (/^[01]/.test(digits)) return 'US area codes don’t start with 0 or 1.';
    }
    if (d.kind === 'email' && !/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(text)) {
      return text.indexOf('@') === -1 ? 'An email needs an @, like name@example.com.' : 'Check the part after the @, like name@example.com.';
    }
    if (d.kind === 'ip') {
      var parts = text.split('.');
      if (parts.length !== 4 || !parts.every(function (p) { return /^\d{1,3}$/.test(p) && +p < 256; })) return 'Use four numbers from 0 to 255, like 203.0.113.21.';
    }
    if (d.kind === 'vin') {
      if (text.length !== 17) return 'A VIN has 17 characters. This has ' + text.length + '.';
      if (/[^A-HJ-NPR-Z0-9]/i.test(text)) return 'A VIN uses letters and numbers, but never I, O or Q.';
    }
    if (d.pattern && !new RegExp('^(?:' + d.pattern + ')$').test(text)) return d.patternMsg;
    if (d.notAfter || d.notBefore) {
      var at = toDate(text), limit = limitDate(d.notAfter || d.notBefore);
      if (!at || at.getFullYear() < 1900) return 'Check the year.';
      if (d.notAfter && limit.at && at > limit.at) return 'This can’t be after ' + limit.name + '.';
      limit = d.notBefore && limitDate(d.notBefore);
      if (limit && limit.at && at < limit.at) return 'This can’t be before ' + limit.name + '.';
    }
    return '';
  }

  // Tidy an answer once the person leaves the field, and say so if it changed meaning
  function tidy(el) {
    var text = el.value.trim(), kind = el.dataset.kind, note = '';
    if (!text || el.type === 'date' || el.type === 'datetime-local' || el.tagName === 'SELECT' || el.type === 'checkbox') return '';
    var n = number(text);
    if (kind === 'money' && !isNaN(n)) {
      el.value = money(n);
      if (/[km]\s*$/i.test(text)) note = 'Read as ' + money(n) + '.';
    } else if (kind === 'pct' && !isNaN(n)) el.value = trim(n) + '%';
    else if (kind === 'int' && !isNaN(n)) el.value = trim(n);
    else if (kind === 'phone' && !problem(el)) {
      var d = text.replace(/\D/g, '').slice(-10);
      el.value = '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6);
    } else if (kind === 'vin') el.value = text.toUpperCase();
    return note;
  }

  // Full Social Security numbers are never kept, wherever they are typed
  var SSN = /\b\d{3}([- ])\d{2}\1(\d{4})\b/g;
  function scrub(el) {
    if (el.dataset.kind === 'ssn4') {
      var digits = el.value.replace(/\D/g, '');
      if (digits.length > 4) say(el, 'Only the last 4 digits are kept.', false);
      if (digits.slice(-4) !== el.value) el.value = digits.slice(-4);
    } else if ((el.tagName === 'TEXTAREA' || el.type === 'text') && el.value.search(SSN) !== -1) {
      el.value = el.value.replace(SSN, '***-**-$2');
      say(el, 'That looked like a Social Security number, so only the last 4 digits were kept.', false);
    }
  }

  // --------------------------------------------------------------------------
  // Messages beside fields
  // --------------------------------------------------------------------------
  function say(el, message, isError) {
    var id = el.id + '-note';
    var note = byId(id);
    var hint = byId(el.id + '-hint');
    if (!message) {
      if (note) note.remove();
    } else {
      if (!note) {
        note = make('p');
        note.id = id;
        el.insertAdjacentElement('afterend', note);
      }
      note.className = isError ? 'intake-error' : 'intake-hint intake-hint--note';
      note.textContent = message;
    }
    if (isError && message) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid');
    var refs = [message && id, hint && hint.id].filter(Boolean).join(' ');
    if (refs) el.setAttribute('aria-describedby', refs); else el.removeAttribute('aria-describedby');
  }
  function check(el) {
    var message = problem(el);
    var shown = byId(el.id + '-note');
    if (message || el.getAttribute('aria-invalid') || (shown && shown.classList.contains('intake-error'))) say(el, message, true);
    return message;
  }

  var config = FORMS[form.dataset.intake];
  var fields = $$('input, select, textarea', form);
  var sections = $$('.intake-section', form);
  var navLinks = $$('.intake-nav a');
  var draftText = document.querySelector('[data-intake-draft]');
  var blankBtn = document.querySelector('[data-intake-blank]');
  var clearBtn = document.querySelector('[data-intake-sample]');
  var undoBtn = document.querySelector('[data-intake-undo]');
  var problemsBox = form.querySelector('[data-intake-problems]');
  var noticeBox = form.querySelector('[data-intake-notice]');
  var recapBox = form.querySelector('[data-intake-recap]');
  var narrow = window.matchMedia('(max-width: 768px)');
  var baseId = byId(config.id).value;
  var sampleText = draftText.textContent;
  var live = {}, editing = '', undo = null, dirty = false, busy = false, storageOk = true, timer;

  var speaker = make('p', 'intake-sr');
  speaker.setAttribute('role', 'status');
  document.body.appendChild(speaker);
  function speak(message) { speaker.textContent = message; }

  // --------------------------------------------------------------------------
  // Drawing: worked-out values, sections, the summary before submitting
  // --------------------------------------------------------------------------
  function showWhen() {
    $$('[data-when]', form).forEach(function (block) {
      var on = block.dataset.is.split('|').indexOf(byId(block.dataset.when).value) !== -1;
      block.hidden = !on;
      $$('input, select, textarea', block).forEach(function (el) { el.disabled = !on; });
    });
  }

  function drawChecks() {
    var list = form.querySelector('[data-intake-checks]');
    if (!list || !live.checks) return;
    var WORD = { pass: 'Pass', miss: 'Miss', wait: 'Waiting', part: 'Partly' };
    list.textContent = '';
    live.checks.forEach(function (c) {
      var li = make('li');
      li.dataset.state = c.state;
      li.appendChild(make('span', 'intake-score__mark', c.max ? c.points + ' / ' + c.max : WORD[c.state]));
      li.appendChild(make('strong', '', c.label));
      li.appendChild(make('span', 'intake-score__why', c.detail));
      list.appendChild(li);
    });
  }

  function draw() {
    showWhen();
    var before = live;
    live = config.live(Date.now());
    $$('[data-live]').forEach(function (el) {
      var item = live[el.dataset.live];
      el.textContent = item.value;
      el.dataset.tone = item.tone;
    });
    $$('[data-why]').forEach(function (el) { el.textContent = live[el.dataset.why].why; });
    drawChecks();
    return before;
  }

  function sectionState(section) {
    var list = $$('input, select, textarea', section);
    var empty = list.filter(function (el) { return el.required && !el.disabled && !el.value.trim() && !(el.validity && el.validity.badInput); }).length;
    var wrong = list.filter(problem).length - empty;
    return { empty: empty, wrong: wrong, done: !empty && !wrong };
  }

  function drawSections() {
    var done = 0;
    sections.forEach(function (section, i) {
      var s = sectionState(section);
      // The score section asks nothing itself, so it is done when the rest is
      var waiting = s.done && !section.querySelector('[required]') && done < i;
      var state = s.wrong ? 'fix' : s.empty || waiting ? 'todo' : 'done';
      var text = s.wrong ? s.wrong + ' to fix' : s.empty ? s.empty + ' to fill in' : waiting ? 'Waiting' : 'Complete';
      if (state === 'done') done++;
      section.dataset.state = navLinks[i].dataset.state = state;
      section.querySelector('[data-state-text]').textContent = text;
      navLinks[i].querySelector('[data-state-text]').textContent = text;
      navLinks[i].querySelector('.intake-nav__n').textContent = state === 'done' ? '✓' : state === 'fix' ? '!' : i + 1;
    });
    document.querySelector('[data-intake-count]').textContent = done + ' of ' + sections.length + ' sections complete';
    drawRecap(done === sections.length);
  }

  function factList(facts) {
    var dl = make('dl', 'intake-facts');
    facts.forEach(function (f) {
      var row = make('div');
      row.appendChild(make('dt', '', String(f[0])));
      row.appendChild(make('dd', '', String(f[1])));
      dl.appendChild(row);
    });
    return dl;
  }

  function drawRecap(ready) {
    recapBox.hidden = !ready;
    recapBox.textContent = '';
    if (!ready) return;
    recapBox.appendChild(make('h3', '', 'What will be submitted'));
    recapBox.appendChild(factList([['ID', byId(config.id).value]].concat(config.record(live).facts)));
  }

  // --------------------------------------------------------------------------
  // Draft
  // --------------------------------------------------------------------------
  function values() {
    var all = {};
    fields.forEach(function (el) { if (!el.readOnly) all[el.id] = el.type === 'checkbox' ? el.checked : el.value; });
    return all;
  }
  function apply(all) {
    fields.forEach(function (el) {
      if (el.readOnly || !Object.prototype.hasOwnProperty.call(all, el.id)) return;
      var value = all[el.id];
      if (el.type === 'checkbox') { if (typeof value === 'boolean') el.checked = value; return; }
      if (typeof value !== 'string') return;
      if (el.tagName === 'SELECT') {
        if (Array.prototype.some.call(el.options, function (o) { return o.value === value; })) el.value = value;
      } else el.value = value;
      scrub(el);
    });
  }

  function status(message) { draftText.textContent = message; }
  function buttons() {
    clearBtn.hidden = !dirty;
    undoBtn.hidden = !undo;
    blankBtn.hidden = !fields.some(function (el) { return !el.readOnly && (el.type === 'checkbox' ? el.checked : el.tagName !== 'SELECT' && el.value); });
  }

  function save() {
    clearTimeout(timer);
    timer = 0;
    var now = Date.now();
    storageOk = write('localStorage', DRAFT + form.dataset.intake, { saved: now, editing: editing, values: values() });
    status(storageOk ? 'Draft saved at ' + clock(now) + ', in this browser only.' : 'This browser is blocking storage, so there is no draft. Keep this tab open until you submit.');
  }
  function changed() {
    dirty = true;
    undo = null;
    buttons();
    clearTimeout(timer);
    timer = setTimeout(save, 500);
  }
  function flush() { if (timer && !busy) save(); }

  function redraw() {
    fields.forEach(function (el) { say(el, ''); });
    problemsBox.hidden = true;
    draw();
    drawSections();
    buttons();
  }

  function swap(fn, message) {
    var was = { values: values(), dirty: dirty, editing: editing };
    fn();
    undo = was;
    redraw();
    status(message);
    speak(message);
  }

  blankBtn.addEventListener('click', function () {
    swap(function () {
      fields.forEach(function (el) {
        if (el.readOnly) return;
        if (el.type === 'checkbox') el.checked = false;
        else if (el.tagName === 'SELECT') el.selectedIndex = 0;
        else el.value = '';
      });
      dirty = true;
      save();
    }, 'Cleared. Fields marked * are needed.');
    var first = fields.filter(function (el) { return el.required; })[0];
    goTo(first);
  });
  clearBtn.addEventListener('click', function () {
    swap(function () {
      clearTimeout(timer);
      timer = 0;
      write('localStorage', DRAFT + form.dataset.intake, null);
      fresh();
    }, 'Draft cleared. This is the sample ' + config.noun + ' again.');
    undoBtn.focus();
  });
  undoBtn.addEventListener('click', function () {
    var back = undo;
    apply(back.values);
    setId(back.editing);
    dirty = back.dirty;
    undo = null;
    redraw();
    if (dirty) save(); else { write('localStorage', DRAFT + form.dataset.intake, null); status(sampleText); }
    speak('Your answers are back.');
    blankBtn.focus();
  });

  // --------------------------------------------------------------------------
  // Sections: links open them, and on phones they work one at a time
  // --------------------------------------------------------------------------
  function open(section, focus) {
    section.open = true;
    section.scrollIntoView({ block: 'start' });
    if (focus) section.querySelector('summary').focus({ preventScroll: true });
  }
  navLinks.forEach(function (link) {
    link.addEventListener('click', function (e) {
      e.preventDefault();
      if (narrow.matches) sections.forEach(function (s) { s.open = false; });
      open(byId(link.hash.slice(1)), true);
    });
  });

  // focus() alone does not scroll when the field already has it
  function goTo(el) {
    el.closest('details').open = true;
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: 'center' });
  }

  function firstProblem(list) {
    var bad = list.filter(function (el) { return check(el); });
    if (!bad.length) return false;
    goTo(bad[0]);
    return true;
  }
  $$('[data-intake-next]', form).forEach(function (btn) {
    btn.addEventListener('click', function () {
      var section = btn.closest('details');
      var stuck = firstProblem($$('input, select, textarea', section));
      drawSections();
      if (stuck) return;
      section.open = false;
      open(sections[sections.indexOf(section) + 1], true);
    });
  });

  function drawProblems(focusFirst) {
    var bad = fields.filter(problem);
    problemsBox.textContent = '';
    problemsBox.hidden = !bad.length;
    if (!bad.length) return false;
    problemsBox.appendChild(make('p', 'intake-problems__title', plural(bad.length, 'field') + (bad.length === 1 ? ' needs' : ' need') + ' a look before this can be submitted'));
    function link(el) {
      var a = make('a', '', nameOf(el));
      a.href = '#' + el.id;
      a.addEventListener('click', function (e) { e.preventDefault(); goTo(el); });
      return a;
    }
    var ul = make('ul'), empty = make('li', '', 'Still empty: '), blanks = 0;
    bad.forEach(function (el) {
      say(el, problem(el), true);
      if (!el.value && !(el.validity && el.validity.badInput)) {
        if (blanks++) empty.appendChild(document.createTextNode(', '));
        empty.appendChild(link(el));
        return;
      }
      var li = make('li');
      li.appendChild(link(el));
      li.appendChild(document.createTextNode(': ' + problem(el)));
      ul.appendChild(li);
    });
    if (blanks) ul.appendChild(empty);
    problemsBox.appendChild(ul);
    if (focusFirst) goTo(bad[0]);
    return true;
  }

  // --------------------------------------------------------------------------
  // Events
  // --------------------------------------------------------------------------
  form.noValidate = true;
  var ssn = form.querySelector('[data-kind="ssn4"]');
  if (ssn) ssn.removeAttribute('maxlength'); // it would keep the first 4 digits of a pasted number, not the last

  form.addEventListener('input', function (e) {
    var el = e.target;
    var note = byId(el.id + '-note');
    if (note && !el.getAttribute('aria-invalid')) say(el, '');
    scrub(el);
    if (el.getAttribute('aria-invalid')) check(el);
    draw();
    changed();
  });

  // Leaving a field by pressing a button fires "change" mid-click. A message drawn
  // then would push the button away from under the pointer, so it waits for the click.
  var pressing = false, waiting = [];
  document.addEventListener('pointerdown', function () { pressing = true; }, true);
  ['pointerup', 'pointercancel'].forEach(function (type) {
    document.addEventListener(type, function () {
      pressing = false;
      setTimeout(function () { waiting.splice(0).forEach(settle); }, 0);
    }, true);
  });
  form.addEventListener('change', function (e) {
    if (pressing) waiting.push(e.target); else settle(e.target);
  });

  // An answer is finished: tidy it, check it, redraw what depends on it
  function settle(el) {
    if (busy) return;
    var note = tidy(el);
    check(el);
    if (note && !el.getAttribute('aria-invalid')) say(el, note, false);
    // Another date may depend on this one
    if (el.type === 'date') fields.forEach(function (f) { if (f.dataset.notBefore === el.id || f.dataset.notAfter === el.id) check(f); });
    var before = lastSpoken;
    draw();
    drawSections();
    if (!problemsBox.hidden) drawProblems(false);
    changed();
    lastSpoken = spoken();
    speak(Object.keys(lastSpoken).filter(function (k) { return before[k] !== lastSpoken[k]; }).map(function (k) { return k + ': ' + lastSpoken[k]; }).join('. '));
  }

  // Worked-out values by label, to announce only what an answer changed
  var lastSpoken = {};
  function spoken() {
    var all = {};
    $$('[data-cell]', form).forEach(function (cell) { all[cell.querySelector('dt').textContent] = cell.querySelector('[data-live]').textContent; });
    if (live.score) all.Score = live.score.value;
    return all;
  }

  // Enter in one of thirty-odd fields means "done with this answer", not "submit"
  form.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT' || e.target.type === 'checkbox') return;
    e.preventDefault();
    e.target.dispatchEvent(new Event('change', { bubbles: true }));
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (busy) return;
    fields.forEach(tidy);
    draw();
    var bad = drawProblems(true);
    drawSections();
    if (bad) return;
    busy = true;
    clearTimeout(timer);

    var record = config.record(live);
    record.id = byId(config.id).value;
    record.hub = config.hub;
    record.noun = config.noun;
    record.page = location.pathname.split('/').pop();
    record.next = record.next.filter(Boolean);
    record.values = values();
    record.fresh = true;
    if (!editing) bump();
    setAdded(getAdded().filter(function (r) { return r.id !== record.id; }).concat(record));
    write('localStorage', DRAFT + form.dataset.intake, null);
    location.href = config.hubPage;
  });

  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', function () { if (document.hidden) flush(); });
  setInterval(function () { if (!document.hidden) draw(); }, 60000); // deadlines count from now

  // --------------------------------------------------------------------------
  // IDs: this year, and one higher after each submission
  // --------------------------------------------------------------------------
  function count() {
    var n = (read('localStorage', SEQ).value || {})[config.prefix];
    return n > 0 && n < 1e4 ? Math.floor(n) : 0;
  }
  function bump() {
    var all = read('localStorage', SEQ).value;
    if (!all || typeof all !== 'object') all = {};
    all[config.prefix] = count() + 1;
    write('localStorage', SEQ, all);
  }
  function setId(id) {
    editing = id || '';
    var parts = baseId.split('-'), n = String(+parts[2] + count());
    while (n.length < parts[2].length) n = '0' + n;
    var next = parts[0] + '-' + new Date().getFullYear() + '-' + n;
    // With storage blocked there is no count, so step past what this tab has sent
    getAdded().forEach(function (r) { if (r.id === next) next = next.replace(/\d+$/, function (d) { return ('0000000' + (+d + 1)).slice(-d.length); }); });
    byId(config.id).value = editing || next;
  }

  function edit(record) {
    apply(record.values);
    setId(record.id);
    dirty = true;
  }

  // --------------------------------------------------------------------------
  // Start, also when Back brings the page out of the browser's memory
  // --------------------------------------------------------------------------
  function fresh() {
    fields.forEach(function (el) {
      if (el.dataset.days !== undefined) el.setAttribute('value', isoDay(new Date(today().getTime() + el.dataset.days * DAY)));
      if (el.type === 'datetime-local') el.setAttribute('value', isoMinute(new Date()));
    });
    var caseRef = config.prefix === 'MR' && byId('case-id');
    if (caseRef) {
      // Review the fraud case sent from this tab, if there is one
      var sent = getAdded().filter(function (r) { return /^FRD-/.test(r.id); }).pop();
      caseRef.setAttribute('value', sent ? sent.id : 'FRD-' + new Date().getFullYear() + '-00412');
    }
    form.reset();
    setId('');
    dirty = false;
  }

  function start() {
    busy = false;
    undo = null;
    fresh();
    status(sampleText);
    noticeBox.hidden = true;

    var stored = read('localStorage', DRAFT + form.dataset.intake);
    var draft = stored.value;
    var mine = getAdded().filter(function (r) { return r.page === location.pathname.split('/').pop() && r.values; }).pop();
    storageOk = stored.ok || stored.corrupt;

    if (location.hash === '#edit' && mine) {
      edit(mine);
      history.replaceState(null, '', location.pathname);
      save();
      status('Changing ' + mine.id + '. Submit again to update it.');
    } else if (draft && typeof draft === 'object' && draft.values && typeof draft.values === 'object') {
      apply(draft.values);
      if (typeof draft.editing === 'string') setId(draft.editing);
      dirty = true;
      status('Draft restored' + (draft.saved > 0 ? ' from ' + when(draft.saved) : '') + (editing ? ', changing ' + editing : '') + '.');
    } else {
      if (draft || stored.corrupt) {
        write('localStorage', DRAFT + form.dataset.intake, null);
        status('Your saved draft could not be read, so this is the sample again.');
      } else if (!storageOk) status('This browser is blocking storage, so there is no draft. ' + sampleText);
      if (mine) {
        noticeBox.textContent = mine.id + ' was submitted. This is a new ' + config.noun + '. ';
        var btn = make('button', 'toolbar-clear', 'Change ' + mine.id + ' instead');
        btn.type = 'button';
        btn.addEventListener('click', function () {
          swap(function () { edit(mine); save(); }, 'Changing ' + mine.id + '. Submit again to update it.');
          noticeBox.hidden = true;
          open(sections[0], true);
        });
        noticeBox.appendChild(btn);
        noticeBox.hidden = false;
      }
    }

    redraw();
    // On a phone every section open at once is a very long page
    if (narrow.matches) {
      var first = sections.filter(function (s) { return s.dataset.state !== 'done'; })[0] || sections[0];
      sections.forEach(function (s) { s.open = s === first; });
    }
    lastSpoken = spoken();
  }

  var bar = document.querySelector('.demo-back');
  function measure() { document.documentElement.style.setProperty('--intake-top', (bar ? bar.offsetHeight : 0) + 'px'); }
  measure();
  window.addEventListener('resize', measure);
  window.addEventListener('pageshow', function (e) { if (e.persisted) start(); });
  start();

  // --------------------------------------------------------------------------
  // Hub: the panel for what this tab just added
  // --------------------------------------------------------------------------
  function hub() {
    var name = document.documentElement.dataset.suite;
    var host = document.querySelector('#main .container') || document.getElementById('main');

    function show() {
      var old = document.querySelector('.intake-added');
      if (old) old.remove();
      var all = getAdded();
      var mine = all.filter(function (r) { return r.hub === name; });
      var record = mine[mine.length - 1];
      if (!record || !host) return;

      var panel = make('section', 'card intake-added');
      panel.setAttribute('aria-labelledby', 'intake-added-title');
      panel.appendChild(make('p', 'intake-added__label', 'You just added this'));
      var title = make('h2', 'section-title', record.id + (record.who ? ', ' + record.who : ''));
      title.id = 'intake-added-title';
      title.tabIndex = -1;
      panel.appendChild(title);
      panel.appendChild(make('p', 'intake-added__note', 'It is kept in this browser tab only. The numbers on this page are sample data and don’t count it.' +
        (mine.length > 1 ? ' Also added: ' + mine.slice(0, -1).map(function (r) { return r.id; }).join(', ') + '.' : '')));

      var cols = make('div', 'intake-added__cols');
      cols.appendChild(factList(record.facts.filter(Array.isArray)));
      var next = make('div');
      next.appendChild(make('h3', '', 'What would happen next'));
      var ol = make('ol');
      record.next.forEach(function (line) { ol.appendChild(make('li', '', String(line))); });
      next.appendChild(ol);
      cols.appendChild(next);
      panel.appendChild(cols);

      var tools = make('div', 'intake-buttons');
      // The page name came out of storage, so only a plain file name is linked
      if (/^[a-z-]+\.html$/.test(record.page)) {
        var again = make('a', 'btn btn-secondary', 'Add another ' + (record.noun === 'application' || record.noun === 'review' ? record.noun : 'case'));
        again.href = record.page;
        var change = make('a', 'btn btn-secondary', 'Change its answers');
        change.href = record.page + '#edit';
        tools.appendChild(change);
        tools.appendChild(again);
      }
      var close = make('button', 'btn btn-primary', 'Dismiss');
      close.type = 'button';
      close.addEventListener('click', function () {
        setAdded(getAdded().filter(function (r) { return r.hub !== name; }));
        panel.remove();
        var h1 = document.querySelector('h1');
        if (h1) { h1.tabIndex = -1; h1.focus({ preventScroll: true }); }
      });
      tools.appendChild(close);
      panel.appendChild(tools);
      host.insertBefore(panel, host.firstChild);

      if (record.fresh) {
        delete record.fresh;
        setAdded(all);
        title.focus({ preventScroll: true });
        panel.scrollIntoView({ block: 'start' });
      }
    }

    if (getAdded().some(function (r) { return r.hub === name; })) {
      // The hubs do not carry intake.css; fetch it only when there is a panel to draw
      var link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = here.replace(/intake\.js.*$/, 'intake.css');
      link.onload = link.onerror = show;
      document.head.appendChild(link);
    }
    window.addEventListener('pageshow', function (e) { if (e.persisted) show(); });
  }
})();

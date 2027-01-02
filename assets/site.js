/* ============================================================================
   Site search — ⌘K / Ctrl K (or "/") from any page.
   Loaded on the homepage and every sub-page except the ones that own that
   shortcut themselves (Snowsight, SQL Playground) or are full-screen apps.

   PAGES is the index. `npm run check` fails if a page is missing from it.
   Fields: file | title | group | extra search words

   Also here, for the same pages: "Keep exploring" links at the end of each
   sub-page, taken from the same index, and click-to-load embeds.
   ============================================================================ */

(function () {
  'use strict';

  var PAGES = [
    'pages/watch.html|Watch the film (1:39)|Portfolio|video tour demo reel overview trailer',
    'index.html#work|Selected work|Portfolio|projects gallery screenshots',
    'index.html#guardrails|Guardrails: try to break the rules|Portfolio|play interactive ai agent fdcpa scra game',
    'index.html#experience|Experience|Portfolio|sallie mae lendkey history career',
    'index.html#skills|Skills|Portfolio|stack tools databricks sigma snowflake power bi',
    'index.html#contact|Contact|Portfolio|email hire linkedin',
    'assets/byheir-wise-resume.pdf|Resume (PDF)|Portfolio|cv download',
    'pages/for-hiring-managers.html|For hiring managers|Portfolio|resume evidence proof impact numbers',

    'pages/case-study.html|Operations Command Center|Case studies|kpi alerts workflow',
    'pages/cowork.html|Cowork|Case studies|autonomous agents pipeline orchestration',
    'pages/the-builder.html|The Builder|Case studies|chat deploy app builder audit',
    'pages/ironlog.html|IronLog|Case studies|fitness pwa supabase react',
    'pages/sql-playground-case-study.html|SQL Playground: the case study|Case studies|sqlite wasm lending',

    'pages/ai-collector.html|Talk to the AI collector|Live demos|voice call phone agent guardrails fdcpa reg f qa speech',
    'pages/recession.html|Draw a recession|Live demos|simulation million loans unemployment credit risk stress test',
    'pages/loanops-control-plane.html|LoanOps Agent Control Plane|Live demos|ai copilot guardrails audit trail human approval',
    'pages/dashboard.html|Operations Dashboard|Live demos|sla alerts workload command center',
    'pages/power-bi-dashboards.html|Power BI Dashboards|Live demos|executive reporting reconciliation',
    'pages/sql-playground.html|SQL Playground|Live demos|query snowflake challenges',
    'pages/Snowsight.html|Snowsight SQL workbench|Live demos|snowflake duckdb worksheet',
    'pages/refi-intelligence.html|Refi Intelligence|Live demos|cohort heatmap funnel savings',
    'pages/banking.html|Meridian Banking PWA|Live demos|mobile passkey transfers cards',
    'pages/ai-search.html|AI Search|Live demos|cognitive canvas',
    'pages/login.html|Sign-in flow|Live demos|login sso okta',

    'pages/collections-toolkit.html|Collections Toolkit|Collections|hub',
    'pages/collections-account-segmentation.html|Account Segmentation|Collections|dpd risk propensity',
    'pages/collections-agency-management.html|Agency Management|Collections|third party vendor placements',
    'pages/collections-call-scripts-dialer.html|Call Scripts & Dialer|Collections|campaign agents',
    'pages/collections-communication-hub.html|Collections Communication Hub|Collections|sms email campaigns',
    'pages/collections-compliance-center.html|Compliance Center|Collections|fdcpa reg f tcpa cfpb',
    'pages/collections-payment-processing.html|Payment Processing|Collections|ach ledger settlement',
    'pages/collections-performance-reports.html|Performance Reports|Collections|kpi',
    'pages/collections-qa-dashboard.html|QA Dashboard|Collections|quality coaching review',
    'pages/collections-skip-trace.html|Skip Trace Tools|Collections|locate contact',
    'pages/collections-toolkit-new-case.html|New collections case|Collections|intake form',

    'pages/credit-underwriting.html|Credit Underwriting|Credit|hub',
    'pages/credit-adverse-action.html|Adverse Action Letters|Credit|fcra ecoa decline',
    'pages/credit-decision-engine.html|Decision Engine|Credit|rules automation',
    'pages/credit-document-processing.html|Document Processing|Credit|ocr',
    'pages/credit-income-verification.html|Income Verification|Credit|employment paystub',
    'pages/credit-manual-review.html|Manual Review Queue|Credit|underwriter',
    'pages/credit-performance-analytics.html|Credit Performance Analytics|Credit|vintage loss',
    'pages/credit-policy-management.html|Policy Management|Credit|governance',
    'pages/credit-pre-qualification.html|Pre-Qualification Engine|Credit|offers soft pull',
    'pages/credit-scoring.html|Credit Scoring|Credit|bureau fico model',
    'pages/credit-underwriting-new-application.html|New credit application|Credit|intake form',

    'pages/fraud-risk.html|Fraud & Risk|Fraud|hub',
    'pages/fraud-alert-management.html|Alert Management|Fraud|triage',
    'pages/fraud-block-lists.html|Block Lists|Fraud|devices ip accounts',
    'pages/fraud-identity-verification.html|Identity Verification|Fraud|kyc aml biometric',
    'pages/fraud-investigation-portal.html|Investigation Portal|Fraud|cases evidence',
    'pages/fraud-link-analysis.html|Link Analysis|Fraud|network ring graph',
    'pages/fraud-real-time-monitoring.html|Real-Time Monitoring|Fraud|transactions velocity',
    'pages/fraud-risk-mock-review.html|Mock Review|Fraud|training form',
    'pages/fraud-risk-new-case.html|New fraud case|Fraud|intake form',

    'pages/servicing-cexp.html|Servicing & Customer Experience|Servicing|hub cexp',
    'pages/servicing-account-management.html|Account Management|Servicing|customer 360',
    'pages/servicing-account-updates.html|Account Updates|Servicing|address profile',
    'pages/servicing-communication-hub.html|Servicing Communication Hub|Servicing|messages',
    'pages/servicing-feedback-surveys.html|Feedback & Surveys|Servicing|csat nps',
    'pages/servicing-loss-mitigation.html|Loss Mitigation|Servicing|hardship deferral workout',
    'pages/servicing-support-portal.html|Support Portal|Servicing|tickets chat',
    'pages/servicing-cexp-new-case.html|New servicing case|Servicing|intake form',

    'pages/education-overview.html|Education Command Center|Education|hub overview',
    'pages/education-dashboard.html|Education Dashboard|Education|learning assignments',
    'pages/education-analytics.html|Engagement Analytics|Education|learning outcomes',
    'pages/education-cohorts.html|Cohorts|Education|classes',
    'pages/education-content-studio.html|Content Studio|Education|authoring',
    'pages/education-library.html|Learning Library|Education|catalog courses',
    'pages/education-modules.html|Modules|Education|courses',
    'pages/education-quizzes.html|Quizzes|Education|assessment',
    'pages/education-settings.html|Learning Settings|Education|governance',
    'pages/education-tests.html|Tests & Exams|Education|certification',

    'pages/data-analytics.html|Data & Analytics|Operations|warehouse pipelines governance',
    'pages/sas-jobs.html|SAS Jobs|Operations|batch etl schedule logs',
    'pages/compliance-matrix.html|Compliance Matrix|Operations|regulatory controls departments',

    'pages/html.html|HTML examples|Engineering|semantic accessible markup',
    'pages/css.html|CSS examples|Engineering|design tokens animation layout',
    'pages/javascript.html|JavaScript examples|Engineering|playground patterns event loop',
    'pages/backend.html|Backend systems|Engineering|.net api data platform',
    'pages/mock-api.html|Mock API blueprint|Engineering|endpoints auth jobs',
    'pages/platform-lab.html|Platform Delivery Lab|Engineering|devops security',
    'pages/cicd.html|CI/CD blueprint|Engineering|pipeline quality gates release'
  ].map(function (line) {
    var p = line.split('|');
    return { url: p[0], title: p[1], group: p[2], hay: (p[1] + ' ' + p[2] + ' ' + p[3]).toLowerCase() };
  });

  // Code blocks and wide tables that scroll must be reachable by keyboard
  function focusScrollers() {
    var boxes = document.querySelectorAll('pre, table, .card, .pattern-code, .animation-code, .component-code, .edu-table-wrap, .table-container, .data-table, .gantt');
    Array.prototype.forEach.call(boxes, function (el) {
      if (el.hasAttribute('tabindex')) return;
      if (el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1) return;
      if (!/auto|scroll/.test(getComputedStyle(el).overflow)) return;
      if (el.querySelector('a[href], button, input, select, textarea, [tabindex]')) return;
      el.tabIndex = 0;
    });
  }
  window.addEventListener('load', focusScrollers);

  // Demos hosted elsewhere load on request: [data-embed] holds the address
  Array.prototype.forEach.call(document.querySelectorAll('[data-embed-load]'), function (btn) {
    var box = btn.closest('[data-embed]');
    btn.hidden = false;
    btn.addEventListener('click', function () {
      var frame = document.createElement('iframe');
      frame.src = box.getAttribute('data-embed');
      frame.title = box.getAttribute('data-embed-title');
      frame.allow = 'clipboard-write; fullscreen';
      box.insertBefore(frame, box.firstChild);
      box.classList.add('is-loaded');
      btn.remove();
      frame.focus();
    });
  });

  // Site root, from this script's own URL — works on Pages, localhost and file://
  var root = new URL('..', document.currentScript.src).href;
  var isMac = /Mac|iPhone|iPad/.test(navigator.platform || '');
  var MAX = 9;

  var dialog, input, list, none, results = [], cursor = 0;

  // --------------------------------------------------------------------------
  // Pages seen lately, newest first, for the search box before you type
  // --------------------------------------------------------------------------
  var RECENT = 'byheir-recent';
  // The host also serves pages without ".html"
  var path = location.href.split(/[?#]/)[0];
  var here = PAGES.filter(function (p) { return path === root + p.url || path + '.html' === root + p.url; })[0];
  var isHome = path === root || path === root + 'index.html';
  var recent;
  function readRecent() {
    recent = [];
    try { recent = JSON.parse(localStorage.getItem(RECENT)) || []; } catch (e) {}
    if (!Array.isArray(recent)) recent = [];
  }
  readRecent();
  if (here) {
    recent = [here.url].concat(recent.filter(function (u) { return u !== here.url; })).slice(0, 6);
    try { localStorage.setItem(RECENT, JSON.stringify(recent)); } catch (e) {}
  }

  // --------------------------------------------------------------------------
  // Keep exploring — sub-pages used to end with no way on but Back
  // --------------------------------------------------------------------------
  var STARS = ['pages/ai-collector.html', 'pages/recession.html', 'pages/loanops-control-plane.html', 'pages/banking.html', 'pages/cowork.html', 'pages/sql-playground.html', 'pages/refi-intelligence.html', 'pages/power-bi-dashboards.html'];

  function keepExploring() {
    if (!here || !document.querySelector('.demo-back, .back-bar, .nav-container, .top-nav') || document.documentElement.hasAttribute('data-no-next')) return;
    var group = PAGES.filter(function (p) { return p.group === here.group && /^pages\//.test(p.url); });
    var at = group.indexOf(here);
    var picks = [];
    var add = function (p) { if (p && p !== here && picks.indexOf(p) === -1 && picks.length < 3) picks.push(p); };
    if (group.length > 2) { add(group[(at + 1) % group.length]); add(group[(at + 2) % group.length]); }
    // One of the main demos, a different one from page to page
    var turn = PAGES.indexOf(here);
    for (var i = 0; i < STARS.length; i++) {
      var url = STARS[(turn + i) % STARS.length];
      if (recent.indexOf(url) === -1 || i >= STARS.length - 3) add(PAGES.filter(function (p) { return p.url === url; })[0]);
    }

    var nav = document.createElement('nav');
    nav.className = 'site-next';
    nav.setAttribute('aria-label', 'Keep exploring');
    var title = document.createElement('p');
    title.className = 'site-next__title';
    title.textContent = 'Keep exploring';
    nav.appendChild(title);
    var ul = document.createElement('ul');
    picks.forEach(function (p) {
      var li = document.createElement('li');
      var a = document.createElement('a');
      a.href = root + p.url;
      var g = document.createElement('small');
      g.textContent = p.group;
      var t = document.createElement('span');
      t.textContent = p.title;
      a.appendChild(g);
      a.appendChild(t);
      li.appendChild(a);
      ul.appendChild(li);
    });
    nav.appendChild(ul);
    var end = document.createElement('p');
    end.className = 'site-next__end';
    [['index.html#work', 'All work'], ['index.html#contact', 'Get in touch']].forEach(function (l) {
      var a = document.createElement('a');
      a.href = root + l[0];
      a.textContent = l[1];
      end.appendChild(a);
    });
    nav.appendChild(end);
    document.body.appendChild(nav);
  }
  keepExploring();

  // Every word must match. Title starts beat word starts, which beat the rest.
  function search(q) {
    var words = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) {
      var seen = PAGES.filter(function (p) { return p !== here && recent.indexOf(p.url) !== -1; })
        .sort(function (a, b) { return recent.indexOf(a.url) - recent.indexOf(b.url); }).slice(0, 3);
      var rest = PAGES.filter(function (p) {
        return p !== here && seen.indexOf(p) === -1 && (/^(Case studies|Live demos)$/.test(p.group) || /#guardrails|for-hiring-managers/.test(p.url));
      });
      return seen.concat(rest).slice(0, MAX);
    }
    return PAGES.map(function (p, i) {
      var title = p.title.toLowerCase(), score = 0;
      var all = words.every(function (w) {
        if (p.hay.indexOf(w) === -1) return false;
        score += title.indexOf(w) === 0 ? 8 : (' ' + title).indexOf(' ' + w) !== -1 ? 5 : title.indexOf(w) !== -1 ? 3 : (' ' + p.hay).indexOf(' ' + w) !== -1 ? 2 : 1;
        return true;
      });
      return { p: p, s: all ? score : 0, i: i };
    }).filter(function (r) { return r.s; })
      .sort(function (a, b) { return b.s - a.s || a.i - b.i; })
      .slice(0, MAX).map(function (r) { return r.p; });
  }

  function render() {
    results = search(input.value);
    cursor = 0;
    list.textContent = '';
    results.forEach(function (p, i) {
      var a = document.createElement('a');
      a.id = 'site-search-' + i;
      a.className = 'site-search__item';
      // On the homepage its own sections are a jump, not a reload
      a.href = isHome ? p.url.replace(/^index\.html(?=#)/, '') : root + p.url;
      a.tabIndex = -1;
      a.setAttribute('role', 'option');
      var t = document.createElement('span');
      t.textContent = p.title;
      var g = document.createElement('small');
      g.textContent = !input.value.trim() && p !== here && recent.indexOf(p.url) !== -1 ? 'Seen lately' : p.group;
      a.appendChild(t);
      a.appendChild(g);
      a.addEventListener('pointermove', function () { if (cursor !== i) mark(i); });
      a.addEventListener('click', close);
      list.appendChild(a);
    });
    list.hidden = !results.length;
    input.setAttribute('aria-expanded', String(!!results.length));
    none.textContent = results.length ? '' : 'No pages match “' + input.value.trim() + '”.';
    mark(0);
  }

  function mark(i) {
    cursor = i;
    Array.prototype.forEach.call(list.querySelectorAll('[role="option"]'), function (el, n) {
      el.setAttribute('aria-selected', String(n === i));
      if (n === i) el.scrollIntoView({ block: 'nearest' });
    });
    if (results.length) input.setAttribute('aria-activedescendant', 'site-search-' + i);
    else input.removeAttribute('aria-activedescendant');
  }

  function build() {
    dialog = document.createElement('dialog');
    dialog.className = 'site-search';
    dialog.setAttribute('aria-label', 'Search the site');
    dialog.innerHTML =
      '<input class="site-search__input" type="text" role="combobox" aria-expanded="true" aria-controls="site-search-list" ' +
        'aria-autocomplete="list" aria-label="Search pages" placeholder="Search pages, demos and tools" autocomplete="off" spellcheck="false">' +
      '<div class="site-search__list" id="site-search-list" role="listbox" aria-label="Pages"></div>' +
      '<p class="site-search__none" role="status"></p>' +
      '<p class="site-search__hint" aria-hidden="true"><kbd>↑</kbd><kbd>↓</kbd> move <kbd>↵</kbd> open <kbd>esc</kbd> close</p>';
    document.body.appendChild(dialog);
    input = dialog.querySelector('input');
    list = dialog.querySelector('.site-search__list');
    none = dialog.querySelector('.site-search__none');

    input.addEventListener('input', render);
    dialog.addEventListener('click', function (e) { if (e.target === dialog) close(); });
    dialog.addEventListener('keydown', function (e) {
      e.stopPropagation();
      if (!e.key || e.isComposing) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); return close(); }
      if (!results.length) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); mark((cursor + 1) % results.length); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); mark((cursor - 1 + results.length) % results.length); }
      else if (e.key === 'Enter') { e.preventDefault(); list.querySelectorAll('[role="option"]')[cursor].click(); }
    });
  }

  function open() {
    if (!dialog) build();
    if (dialog.open) return;
    input.value = '';
    readRecent(); // other pages may have been opened since this one loaded
    render();
    dialog.showModal();
    input.focus();
  }

  function close() { if (dialog.open) dialog.close(); }

  if (!window.HTMLDialogElement) return;

  document.addEventListener('keydown', function (e) {
    if (!e.key) return; // browser autofill sends key events without one
    var typing = e.target.closest && e.target.closest('input, textarea, select, [contenteditable]');
    var combo = (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k';
    var slash = e.key === '/' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey;
    if (!combo && !slash) return;
    e.preventDefault();
    open();
  });

  // Triggers: any [data-site-search] in the markup, or one added to the back bar
  var bar = document.querySelector('.demo-back');
  if (bar && !document.querySelector('[data-site-search]')) {
    var trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'site-search-trigger';
    trigger.setAttribute('data-site-search', '');
    trigger.innerHTML = '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><circle cx="7" cy="7" r="4.6" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10.5 10.5 14 14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>' +
      '<span>Search</span><kbd aria-hidden="true">' + (isMac ? '⌘K' : 'Ctrl K') + '</kbd>';
    // Before the menu button where there is one, so it stays last on phones
    bar.insertBefore(trigger, bar.querySelector('.nav-toggle'));
  }
  Array.prototype.forEach.call(document.querySelectorAll('[data-site-search]'), function (btn) {
    btn.hidden = false;
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.addEventListener('click', open);
  });
})();

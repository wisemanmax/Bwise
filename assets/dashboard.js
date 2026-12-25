/* ============================================================================
   Operations and Education dashboards — behaviour they share.

   Preferences     theme and accent are remembered between visits
   Notifications   acknowledge, clear, filter; the bell's dot follows the count
   Insights        a falling number is only red when lower is worse
   Saved views     keep the current filters as a chip of your own
   Shareable link  the current filters are kept in the address
   ============================================================================ */

(function () {
  'use strict';

  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }

  // --------------------------------------------------------------------------
  // Toast — short confirmations, announced politely
  // --------------------------------------------------------------------------
  var toastEl, toastTimer;
  function toast(message) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'dash-toast';
      toastEl.setAttribute('role', 'status');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = message;
    toastEl.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-on'); }, 3200);
  }
  window.dash = { toast: toast };

  // --------------------------------------------------------------------------
  // Theme and accent. The page's own buttons apply them and this remembers
  // them; a script at the top of <body> puts them back before the first paint.
  // --------------------------------------------------------------------------
  [['data-theme-mode', 'byheir-dash-theme'], ['data-accent', 'byheir-dash-accent']].forEach(function (pair) {
    var attr = pair[0];
    $$('[' + attr + ']').forEach(function (btn) {
      btn.addEventListener('click', function () {
        try { localStorage.setItem(pair[1], btn.getAttribute(attr)); } catch (e) {}
      });
    });
  });

  // --------------------------------------------------------------------------
  // The three pop-outs: Escape gives focus back to the button that opened them
  // --------------------------------------------------------------------------
  var menuBtn = document.querySelector('.header__menu');
  var sidenav = document.querySelector('.sidenav');
  var popouts = [
    [sidenav, menuBtn],
    [document.getElementById('notification-panel'), document.querySelector('.header__notification')],
    [document.querySelector('.settings-menu'), document.querySelector('.settings-toggle')]
  ].filter(function (p) { return p[0] && p[1]; });
  // Capture, so this runs while the pop-out still holds focus
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    popouts.forEach(function (p) { if (p[0].contains(document.activeElement)) p[1].focus(); });
  }, true);
  var navClose = document.querySelector('.sidenav__brand-close');
  if (menuBtn && navClose) {
    menuBtn.addEventListener('click', function () { navClose.focus(); });
    navClose.addEventListener('click', function () { menuBtn.focus(); });
  }

  // --------------------------------------------------------------------------
  // Notifications
  // --------------------------------------------------------------------------
  var panel = document.getElementById('notification-panel');
  var bell = document.querySelector('.header__notification');
  if (panel && bell) {
    var dot = bell.querySelector('.header__notification-dot');
    var filters = $$('[data-notification-filter]', panel);
    var clear = document.getElementById('clear-notifications');
    var level = 'all';
    var empty = document.createElement('p');
    empty.className = 'notification-empty';
    empty.setAttribute('role', 'status');
    panel.appendChild(empty);

    var items = function () { return $$('[data-notification]', panel); };

    var render = function () {
      var all = items();
      var shown = 0;
      all.forEach(function (item) {
        item.hidden = level !== 'all' && item.getAttribute('data-notification') !== level;
        if (!item.hidden) shown++;
      });
      empty.textContent = !all.length ? 'You’re all caught up.' : !shown ? 'Nothing at this level.' : '';
      if (dot) dot.hidden = !all.length;
      if (clear) clear.disabled = !all.length;
      bell.setAttribute('aria-label', all.length ? 'Notifications, ' + all.length + ' new' : 'Notifications, none new');
    };

    filters.forEach(function (btn) {
      btn.addEventListener('click', function () {
        level = btn.getAttribute('data-notification-filter');
        filters.forEach(function (b) {
          b.classList.toggle('is-active', b === btn);
          b.setAttribute('aria-pressed', String(b === btn));
        });
        render();
      });
    });

    // Taking away the button that has focus would drop focus to the top of the
    // page, so it moves to the next one. The page's outside-click handler must
    // not see these clicks: their target is no longer inside the panel.
    panel.tabIndex = -1;
    var dismiss = function (list, e) {
      e.stopPropagation();
      list.forEach(function (item) { item.parentNode.removeChild(item); });
      render();
      (panel.querySelector('[data-notification]:not([hidden]) .acknowledge-btn') || panel).focus();
    };
    $$('.acknowledge-btn', panel).forEach(function (btn) {
      btn.addEventListener('click', function (e) { dismiss([btn.closest('[data-notification]')], e); });
    });
    if (clear) clear.addEventListener('click', function (e) { dismiss(items(), e); });
    render();
  }

  // --------------------------------------------------------------------------
  // Insight cards marked data-lower-better: a drop is an improvement
  // --------------------------------------------------------------------------
  function tone() {
    $$('.insight-card').forEach(function (card) {
      var change = card.querySelector('.insight-change');
      if (!change) return;
      var down = /^\s*-/.test(change.textContent);
      change.classList.toggle('is-negative', card.hasAttribute('data-lower-better') ? !down : down);
    });
  }
  tone();
  $$('[data-range]').forEach(function (btn) { btn.addEventListener('click', tone); });

  // --------------------------------------------------------------------------
  // Saved views and the shareable address. The page owns the filters:
  // filterState, applyFilters() and the [data-filter-control] selects are
  // top-level in its own script, and applyFilters() fires "dash:filter".
  // --------------------------------------------------------------------------
  var saveBtn = document.querySelector('[data-save-view]');
  if (saveBtn && typeof filterState === 'object') {
    var KEY = 'byheir-dash-views-' + document.documentElement.getAttribute('data-dash');
    var group = document.querySelector('.chip-group .chip-pill[data-view]').parentNode;
    var controls = $$('[data-filter-control]');
    var search = document.querySelector('.search__input');
    var defaults = JSON.parse(JSON.stringify(filterState));
    var keys = Object.keys(defaults);
    var views = [];
    try { views = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) {}
    views = Array.isArray(views) ? views.filter(function (v) { return v && typeof v === 'object'; }) : [];

    var store = function () { try { localStorage.setItem(KEY, JSON.stringify(views)); } catch (e) {} };

    var optionOf = function (control, value) {
      return $$('option', control).filter(function (o) { return o.value === value; })[0];
    };

    // Any stored or linked state, cut down to filters and values this page has
    var tidy = function (state) {
      var out = {};
      keys.forEach(function (k) {
        var value = typeof state[k] === 'string' ? state[k] : defaults[k];
        var control = controls.filter(function (c) { return c.getAttribute('data-filter-control') === k; })[0];
        var known = k === 'search' || (control ? optionOf(control, value)
          : $$('[data-' + k + ']').some(function (b) { return b.getAttribute('data-' + k) === value; }));
        out[k] = known ? value.slice(0, 80) : defaults[k];
      });
      return out;
    };

    var same = function (a, b) {
      return keys.every(function (k) { return a[k].trim().toLowerCase() === b[k].trim().toLowerCase(); });
    };

    var nameOf = function (state) {
      var words = [];
      var chip = group.querySelector('.chip-pill[data-view="' + state.view + '"]');
      if (state.view !== 'all' && chip) words.push(chip.textContent.trim());
      controls.forEach(function (c) {
        var value = state[c.getAttribute('data-filter-control')];
        if (value !== 'all') words.push(optionOf(c, value).textContent.trim());
      });
      if (state.range !== defaults.range) words.push(document.querySelector('[data-range="' + state.range + '"]').textContent.trim());
      if (state.search.trim()) words.push('“' + state.search.trim().slice(0, 24) + '”');
      return words.join(' · ');
    };

    var use = function (state) {
      keys.forEach(function (k) { filterState[k] = state[k]; });
      controls.forEach(function (c) { c.value = filterState[c.getAttribute('data-filter-control')]; });
      if (search) search.value = filterState.search;
      ['view', 'range'].forEach(function (k) {
        if (!(k in defaults)) return;
        $$('button[data-' + k + ']').forEach(function (b) {
          var on = b.getAttribute('data-' + k) === filterState[k];
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-pressed', String(on));
        });
      });
      applyFilters();
    };

    var markCurrent = function () {
      $$('.saved-view', group).forEach(function (el, i) {
        var on = same(views[i], filterState);
        el.classList.toggle('is-current', on);
        el.firstChild.setAttribute('aria-pressed', String(on));
      });
    };

    var drawViews = function () {
      $$('.saved-view', group).forEach(function (el) { el.parentNode.removeChild(el); });
      views.forEach(function (state, i) {
        var chip = document.createElement('span');
        chip.className = 'saved-view';
        var open = document.createElement('button');
        open.type = 'button';
        open.textContent = nameOf(state);
        open.addEventListener('click', function () { use(state); });
        var drop = document.createElement('button');
        drop.type = 'button';
        drop.textContent = '×';
        drop.setAttribute('aria-label', 'Remove view ' + nameOf(state));
        drop.addEventListener('click', function (e) {
          e.stopPropagation();
          views.splice(i, 1);
          store();
          drawViews();
          saveBtn.focus();
        });
        chip.appendChild(open);
        chip.appendChild(drop);
        group.appendChild(chip);
      });
      markCurrent();
    };

    saveBtn.addEventListener('click', function () {
      var state = tidy(filterState);
      var name = nameOf(state);
      if (!name) return toast('Pick a filter or search for something first, then save it here.');
      if (views.some(function (v) { return same(v, state); })) return toast('That view is already saved.');
      views.push(state);
      store();
      drawViews();
      toast('Saved “' + name + '” in this browser.');
    });

    // The address carries whatever is not at its default, so a copied link
    // opens the same view. Other parameters (?tour=…) are left alone.
    var writeAddress = function () {
      var params = new URLSearchParams(location.search);
      keys.forEach(function (k) {
        if (filterState[k].trim() && filterState[k] !== defaults[k]) params.set(k, filterState[k].trim());
        else params.delete(k);
      });
      var query = params.toString();
      var next = location.pathname + (query ? '?' + query : '') + location.hash;
      if (next !== location.pathname + location.search + location.hash) {
        // Safari refuses more than 100 changes in 30 seconds
        try { history.replaceState(history.state, '', next); } catch (e) {}
      }
    };

    var copyBtn = document.querySelector('[data-copy-view]');
    if (copyBtn) copyBtn.addEventListener('click', function () {
      var blocked = function () { toast('Your browser blocked copying. The link is in the address bar.'); };
      if (!navigator.clipboard) return blocked();
      navigator.clipboard.writeText(location.href).then(function () { toast('Link to this view copied.'); }, blocked);
    });

    views = views.map(tidy).filter(nameOf);
    drawViews();
    var linked = {};
    new URLSearchParams(location.search).forEach(function (value, k) { linked[k] = value; });
    linked = tidy(linked);
    if (!same(linked, defaults)) use(linked);
    document.addEventListener('dash:filter', function () { writeAddress(); markCurrent(); });
  }
})();

/* ============================================================================
   Operations and Education dashboards — behaviour they share.

   Preferences     theme and accent are remembered between visits
   Notifications   acknowledge, clear, filter; the bell's dot follows the count
   Insights        a falling number is only red when lower is worse
   Saved views     keep the current filters as a chip of your own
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
  // Theme and accent. The page's own buttons apply them; this remembers them.
  // --------------------------------------------------------------------------
  [['data-theme-mode', 'byheir-dash-theme'], ['data-accent', 'byheir-dash-accent']].forEach(function (pair) {
    var attr = pair[0];
    var saved = null;
    try { saved = localStorage.getItem(pair[1]); } catch (e) {}
    $$('[' + attr + ']').forEach(function (btn) {
      if (saved && btn.getAttribute(attr) === saved) btn.click();
      btn.addEventListener('click', function () {
        try { localStorage.setItem(pair[1], btn.getAttribute(attr)); } catch (e) {}
      });
    });
  });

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
  // Saved views. The page owns the filters: filterState, applyFilters() and the
  // [data-filter-control] selects are top-level in its own script.
  // --------------------------------------------------------------------------
  var saveBtn = document.querySelector('[data-save-view]');
  if (saveBtn && typeof filterState === 'object') {
    var KEY = 'byheir-dash-views-' + document.documentElement.getAttribute('data-dash');
    var group = document.querySelector('.chip-group .chip-pill[data-view]').parentNode;
    var controls = $$('[data-filter-control]');
    var search = document.querySelector('.search__input');
    var views = [];
    try { views = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) {}
    if (!Array.isArray(views)) views = [];

    var store = function () { try { localStorage.setItem(KEY, JSON.stringify(views)); } catch (e) {} };

    var nameOf = function (state) {
      var words = [];
      var chip = group.querySelector('.chip-pill[data-view="' + state.view + '"]');
      if (state.view !== 'all' && chip) words.push(chip.textContent.trim());
      controls.forEach(function (c) {
        var value = state[c.getAttribute('data-filter-control')];
        var option = value && value !== 'all' && $$('option', c).filter(function (o) { return o.value === value; })[0];
        if (option) words.push(option.textContent.trim());
      });
      if (state.search.trim()) words.push('“' + state.search.trim().slice(0, 24) + '”');
      return words.join(' · ');
    };

    var use = function (state) {
      Object.keys(filterState).forEach(function (k) { filterState[k] = state[k] || (k === 'search' ? '' : 'all'); });
      controls.forEach(function (c) { c.value = filterState[c.getAttribute('data-filter-control')]; });
      if (search) search.value = filterState.search;
      $$('.chip-pill[data-view]', group).forEach(function (b) {
        var on = b.getAttribute('data-view') === filterState.view;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', String(on));
      });
      applyFilters();
    };

    var draw = function () {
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
          draw();
          saveBtn.focus();
        });
        chip.appendChild(open);
        chip.appendChild(drop);
        group.appendChild(chip);
      });
    };

    saveBtn.addEventListener('click', function () {
      var state = {};
      Object.keys(filterState).forEach(function (k) { state[k] = filterState[k]; });
      var name = nameOf(state);
      if (!name) return toast('Pick a filter or search for something first, then save it here.');
      if (views.some(function (v) { return nameOf(v) === name; })) return toast('That view is already saved.');
      views.push(state);
      store();
      draw();
      toast('Saved “' + name + '” in this browser.');
    });
    draw();
  }

  // "Reporting window: Week 32" → the current ISO week
  var week = document.querySelector('[data-iso-week]');
  if (week) {
    var now = new Date();
    var thursday = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
    thursday.setUTCDate(thursday.getUTCDate() + 4 - (thursday.getUTCDay() || 7));
    var dayOfYear = (thursday - Date.UTC(thursday.getUTCFullYear(), 0, 1)) / 864e5;
    week.textContent = Math.floor(dayOfYear / 7) + 1;
  }
})();

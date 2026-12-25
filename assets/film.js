/* ============================================================================
   The film — a 99-second tour of the site, and the player for it.

   <a href="pages/watch.html" data-film>   opens the player over the page
   <div data-film-inline>…</div>           becomes the player (pages/watch.html)

   Without JavaScript the links go to pages/watch.html, which has a plain
   <video>. Nothing is downloaded until someone asks to watch.
   The film itself is made by scripts/film/.
   ============================================================================ */

(function () {
  'use strict';

  var script = document.currentScript;
  var BASE = new URL('film/', script.src).href;
  var SITE = new URL('../', script.src).href;
  var V = '?v=1';
  var LENGTH = 99;

  // Start, name, and the page you are looking at
  var CHAPTERS = [
    [0, 'Opening', ''],
    [8, 'The homepage', 'index.html'],
    [14, 'LoanOps Control Plane', 'pages/loanops-control-plane.html'],
    [30, 'Cowork', 'pages/cowork.html'],
    [37, 'Refi Intelligence', 'pages/refi-intelligence.html'],
    [43, 'Power BI workspace', 'pages/power-bi-dashboards.html'],
    [48, 'SQL Playground', 'pages/sql-playground.html'],
    [55.5, 'Snowsight', 'pages/Snowsight.html'],
    [60.5, 'Meridian banking app', 'pages/banking.html'],
    [71, 'Collections', 'pages/collections-communication-hub.html'],
    [73.5, 'Credit', 'pages/credit-decision-engine.html'],
    [76, 'Fraud', 'pages/fraud-link-analysis.html'],
    [78.5, 'Servicing', 'pages/servicing-loss-mitigation.html'],
    [81, 'Training', 'pages/education-overview.html'],
    [83.5, 'Operations dashboard', 'pages/dashboard.html'],
    [88, 'In production', 'index.html#live'],
    [92.5, 'Your turn', '']
  ];

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var SOUND_KEY = 'byheir-film-sound';

  function clock(s) {
    s = Math.max(0, Math.floor(s));
    return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2);
  }
  function chapterAt(t) {
    for (var i = CHAPTERS.length - 1; i > 0; i--) if (t >= CHAPTERS[i][0] - 0.05) return i;
    return 0;
  }
  // Links are written from the top of the site, so they work from any folder
  function point(el) {
    [].forEach.call(el.querySelectorAll('[data-to]'), function (a) { a.href = SITE + a.getAttribute('data-to'); });
  }
  function icon(d) { return '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">' + d + '</svg>'; }
  var ICON = {
    play: icon('<path d="M7 4.5v15l12.5-7.5z" fill="currentColor"/>'),
    pause: icon('<path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z" fill="currentColor"/>'),
    replay: icon('<path d="M12 5a7 7 0 1 1-6.6 4.7M5 4v5.7h5.7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>'),
    on: icon('<path d="M4 9.5v5h3.6L12 18.5v-13L7.6 9.5z" fill="currentColor"/><path d="M15 9.2a4 4 0 0 1 0 5.6M17.6 6.6a7.6 7.6 0 0 1 0 10.8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>'),
    off: icon('<path d="M4 9.5v5h3.6L12 18.5v-13L7.6 9.5z" fill="currentColor"/><path d="m15.5 9.5 5 5m0-5-5 5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>'),
    full: icon('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>'),
    close: icon('<path d="m6 6 12 12M18 6 6 18" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>'),
    prev: icon('<path d="M17.5 5.5v13L8 12zM6 5.5v13" fill="currentColor" stroke="currentColor" stroke-width="1.7"/>'),
    next: icon('<path d="M6.5 5.5v13L16 12zM18 5.5v13" fill="currentColor" stroke="currentColor" stroke-width="1.7"/>')
  };

  // Phones held upright get the version cut for them. Everyone else gets a
  // size that suits the screen and the connection.
  function pick() {
    var w = window.innerWidth, h = window.innerHeight;
    var net = navigator.connection || {};
    var light = net.saveData || /2g|3g/.test(net.effectiveType || '');
    if (h > w && w < 700) return { src: 'film-portrait.mp4', poster: 'poster-portrait.webp', tall: true };
    var wide = Math.min(w, h * 16 / 9) * Math.min(window.devicePixelRatio || 1, 2);
    return { src: wide > 1400 && !light ? 'film-1080.mp4' : 'film-720.mp4', poster: 'poster.webp', tall: false };
  }

  function Player(host, opts) {
    var self = this;
    var file = pick();
    this.host = host;
    host.classList.add('film');
    host.classList.toggle('film--tall', file.tall);
    host.innerHTML =
      '<div class="film__stage">' +
        '<video class="film__video" playsinline preload="none" aria-label="Film tour of the portfolio, 1 minute 39 seconds, music but no speech"></video>' +
        '<button type="button" class="film__big" aria-label="Play the film">' + ICON.play + '</button>' +
        '<span class="film__spin" aria-hidden="true"></span>' +
        '<button type="button" class="film__soundcue" hidden>' + ICON.off + '<span>Turn sound on</span></button>' +
        '<div class="film__end" hidden>' +
          '<div class="film__endrow">' +
            '<a class="film__btn film__btn--main" data-to="index.html#work">Try the demos</a>' +
            '<a class="film__btn" data-to="pages/for-hiring-managers.html">For hiring managers</a>' +
            '<a class="film__btn" data-to="assets/byheir-wise-resume.pdf" download>Download resume</a>' +
            '<button type="button" class="film__btn" data-do="replay">' + ICON.replay + 'Watch again</button>' +
          '</div>' +
        '</div>' +
        '<p class="film__error" role="alert" hidden>The film didn’t load. <a data-to="pages/watch.html#chapters">Read what’s in it</a>, or <button type="button" data-do="retry">try again</button>.</p>' +
      '</div>' +
      '<div class="film__bar">' +
        '<div class="film__scrub">' +
          '<div class="film__segs" aria-hidden="true"></div>' +
          '<input class="film__range" type="range" min="0" max="' + LENGTH + '" step="0.1" value="0" aria-label="Position in the film">' +
          '<div class="film__peek" aria-hidden="true" hidden><i></i><b></b></div>' +
        '</div>' +
        '<div class="film__row">' +
          '<button type="button" class="film__ctl" data-do="prev" aria-label="Previous chapter">' + ICON.prev + '</button>' +
          '<button type="button" class="film__ctl film__ctl--play" data-do="play" aria-label="Play">' + ICON.play + '</button>' +
          '<button type="button" class="film__ctl" data-do="next" aria-label="Next chapter">' + ICON.next + '</button>' +
          '<span class="film__time"><span data-now>0:00</span> / ' + clock(LENGTH) + '</span>' +
          '<span class="film__chapter" data-chapter></span>' +
          '<a class="film__open" data-open hidden>Open this page <span aria-hidden="true">→</span></a>' +
          '<button type="button" class="film__ctl" data-do="sound" aria-pressed="false" aria-label="Sound">' + ICON.off + '</button>' +
          '<button type="button" class="film__ctl" data-do="full" aria-label="Full screen">' + ICON.full + '</button>' +
        '</div>' +
      '</div>' +
      '<p class="film__sr" role="status"></p>';

    var $ = function (s) { return host.querySelector(s); };
    var v = this.v = $('video');
    v.poster = BASE + file.poster + V;
    point(host);
    this.file = file;
    this.$ = $;
    this.chapter = -1;
    this.range = $('.film__range');

    // Muted unless this visitor asked for sound before: people watch at work
    var wantsSound = false;
    try { wantsSound = localStorage.getItem(SOUND_KEY) === '1'; } catch (e) {}
    v.muted = !wantsSound;

    this.segs = CHAPTERS.map(function (c, i) {
      var end = i + 1 < CHAPTERS.length ? CHAPTERS[i + 1][0] : LENGTH;
      var seg = document.createElement('span');
      seg.style.flexGrow = end - c[0];
      seg.appendChild(document.createElement('i'));
      $('.film__segs').appendChild(seg);
      return { bar: seg.firstChild, from: c[0], to: end };
    });

    host.addEventListener('click', function (e) {
      var b = e.target.closest('[data-do]');
      if (b) { self['do_' + b.dataset.do](); return; }
      // On a phone the first tap brings the controls back; it doesn't also pause
      if (e.target === v ? !tapWoke : e.target.closest('.film__big')) self.toggle();
      if (e.target.closest('.film__soundcue')) self.do_sound();
    });
    this.range.addEventListener('input', function () { self.seek(+self.range.value); });
    this.bindPeek();

    ['play', 'pause', 'ended', 'volumechange'].forEach(function (n) { v.addEventListener(n, function () { self.sync(); }); });
    v.addEventListener('timeupdate', function () { self.tick(); });
    v.addEventListener('seeked', function () { self.tick(); self.sync(); });
    v.addEventListener('waiting', function () { host.classList.add('is-waiting'); });
    ['playing', 'canplay', 'pause', 'error'].forEach(function (n) { v.addEventListener(n, function () { host.classList.remove('is-waiting'); }); });
    v.addEventListener('error', function () { if (v.getAttribute('src')) $('.film__error').hidden = false; });
    v.addEventListener('ended', function () {
      $('.film__end').hidden = false;
      $('.film__peek').hidden = true;
      if (opts.onEnd) opts.onEnd();
      $('.film__sr').textContent = 'The film has ended.';
    });

    // Controls step aside in full screen and on upright phones, where they sit on the picture
    var idle, tapWoke = false;
    host.addEventListener('pointerdown', function (e) { tapWoke = e.pointerType === 'touch' && getComputedStyle($('.film__bar')).pointerEvents === 'none'; }, true);
    var wake = function () {
      host.classList.remove('is-idle');
      clearTimeout(idle);
      idle = setTimeout(function () { if (!v.paused && !host.querySelector('.film__bar :focus-visible')) host.classList.add('is-idle'); }, 2600);
    };
    ['pointermove', 'pointerdown', 'keydown', 'focusin'].forEach(function (n) { host.addEventListener(n, wake); });
    this.wake = wake;

    if (!host.requestFullscreen && !v.webkitEnterFullscreen) $('[data-do="full"]').hidden = true;
    this.sync();
    this.tick();
  }

  Player.prototype = {
    load: function () {
      if (this.v.getAttribute('src')) return;
      this.v.preload = 'auto';
      this.v.src = BASE + this.file.src + V;
      this.host.classList.add('is-waiting');
    },
    play: function () {
      var self = this;
      this.load();
      this.$('.film__error').hidden = true;
      this.$('.film__end').hidden = true;
      var p = this.v.play();
      if (p) p.catch(function () {
        // Some browsers only allow silent playback; try that before giving up
        if (self.v.muted || self.v.error) return self.sync();
        self.v.muted = true;
        self.v.play().catch(function () { self.sync(); });
      });
      this.wake();
    },
    toggle: function () { if (this.v.paused || this.v.ended) this.play(); else this.v.pause(); },
    seek: function (t) {
      this.load();
      t = Math.max(0, Math.min(LENGTH - 0.05, t));
      this.$('.film__end').hidden = true;
      var v = this.v;
      if (v.readyState) v.currentTime = t;
      else v.addEventListener('loadedmetadata', function () { v.currentTime = t; }, { once: true });
      this.tick(t);
      this.wake();
    },
    do_play: function () { this.toggle(); },
    do_replay: function () { this.seek(0); this.play(); this.$('[data-do="play"]').focus(); },
    do_retry: function () { this.v.removeAttribute('src'); this.play(); },
    do_next: function () { var i = chapterAt(this.v.currentTime) + 1; if (i < CHAPTERS.length) this.seek(CHAPTERS[i][0]); },
    do_prev: function () {
      var t = this.v.currentTime, i = chapterAt(t);
      this.seek(CHAPTERS[t - CHAPTERS[i][0] > 1.5 || !i ? i : i - 1][0]);
    },
    do_sound: function () {
      this.v.muted = !this.v.muted;
      this.v.volume = 1;
      try { localStorage.setItem(SOUND_KEY, this.v.muted ? '0' : '1'); } catch (e) {}
    },
    do_full: function () {
      if (document.fullscreenElement) document.exitFullscreen();
      else if (this.host.requestFullscreen) this.host.requestFullscreen().catch(function () {});
      else this.v.webkitEnterFullscreen();
    },
    sync: function () {
      var v = this.v, on = !v.paused && !v.ended;
      this.host.classList.toggle('is-playing', on);
      this.host.classList.toggle('is-ended', v.ended);
      this.host.classList.toggle('is-started', on || v.currentTime > 0);
      var b = this.$('[data-do="play"]');
      b.innerHTML = on ? ICON.pause : v.ended ? ICON.replay : ICON.play;
      b.setAttribute('aria-label', on ? 'Pause' : v.ended ? 'Watch again' : 'Play');
      var s = this.$('[data-do="sound"]');
      s.innerHTML = v.muted ? ICON.off : ICON.on;
      s.setAttribute('aria-pressed', String(!v.muted));
      this.$('.film__soundcue').hidden = !(on && v.muted && v.currentTime < 9);
      if (!on) this.host.classList.remove('is-idle');
    },
    tick: function (at) {
      var t = at == null ? this.v.currentTime : at;
      this.range.value = t;
      this.segs.forEach(function (s) { s.bar.style.transform = 'scaleX(' + Math.max(0, Math.min(1, (t - s.from) / (s.to - s.from))) + ')'; });
      this.$('[data-now]').textContent = clock(t);
      var i = chapterAt(t), c = CHAPTERS[i];
      this.range.setAttribute('aria-valuetext', clock(t) + ', ' + c[1]);
      if (t > 9) this.$('.film__soundcue').hidden = true;
      if (i === this.chapter) return;
      this.chapter = i;
      this.$('[data-chapter]').textContent = c[1];
      var a = this.$('[data-open]');
      a.hidden = !c[2];
      if (c[2]) { a.href = SITE + c[2]; a.setAttribute('aria-label', 'Open ' + c[1]); }
      this.host.dispatchEvent(new CustomEvent('film:chapter', { detail: i }));
    },
    // A thumbnail of the moment under the pointer, from one sheet of 100 frames
    bindPeek: function () {
      var self = this, peek = this.$('.film__peek'), scrub = this.$('.film__scrub'), tall = this.file.tall;
      if (tall || !window.matchMedia('(hover: hover)').matches) return;
      scrub.addEventListener('pointermove', function (e) {
        var r = scrub.getBoundingClientRect(), k = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), t = k * LENGTH;
        var pic = peek.firstChild, n = Math.min(98, Math.floor(t));
        if (!pic.style.backgroundImage) pic.style.backgroundImage = 'url("' + BASE + 'thumbs.webp' + V + '")';
        pic.style.backgroundPosition = -(n % 10) * 192 + 'px ' + -Math.floor(n / 10) * 108 + 'px';
        peek.lastChild.textContent = clock(t) + ' · ' + CHAPTERS[chapterAt(t)][1];
        peek.style.left = Math.max(100, Math.min(r.width - 100, k * r.width)) + 'px';
        peek.hidden = false;
      });
      scrub.addEventListener('pointerleave', function () { peek.hidden = true; });
      this.range.addEventListener('blur', function () { peek.hidden = true; });
    },
    key: function (e) {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      var on = e.target.closest('a, button'), slider = e.target === this.range, k = e.key.toLowerCase();
      if ((k === ' ' && !on) || k === 'k') this.toggle();
      else if (k === 'arrowleft' && !slider) this.seek(this.v.currentTime - 5);
      else if (k === 'arrowright' && !slider) this.seek(this.v.currentTime + 5);
      else if (k === 'm') this.do_sound();
      else if (k === 'f' && !this.$('[data-do="full"]').hidden) this.do_full();
      else if (k === 'n') this.do_next();
      else if (k === 'p') this.do_prev();
      else return;
      e.preventDefault();
    }
  };

  // ------------------------------------------------------------------ overlay

  function openOverlay(from) {
    var d = document.createElement('dialog');
    d.className = 'film-dialog';
    d.setAttribute('aria-label', 'The film');
    d.innerHTML = '<div class="film-dialog__box"></div><button type="button" class="film-dialog__close" aria-label="Close the film">' + ICON.close + '</button>' +
      '<p class="film-dialog__note"></p>';
    document.body.appendChild(d);
    var player = new Player(d.firstChild, {});
    var root = document.documentElement;
    var overflow = root.style.overflow;
    d.querySelector('.film-dialog__note').innerHTML = (reduceMotion ? 'This film moves fast. ' : '') +
      '<a data-to="pages/watch.html#chapters">What’s in the film, in words</a>';
    point(d);

    function close() { if (d.open) d.close(); }
    d.addEventListener('close', function () {
      player.v.pause();
      player.v.removeAttribute('src');
      player.v.load();
      root.style.overflow = overflow;
      d.remove();
      if (from && from.isConnected && from.offsetParent) from.focus({ preventScroll: true });
    });
    d.addEventListener('click', function (e) {
      if (e.target === d || e.target.closest('.film-dialog__close')) return close();
      var a = e.target.closest('a');
      // A link to a part of this page only needs the film out of the way
      var here = function (u) { return u.split('#')[0].replace(/index\.html$/, ''); };
      if (a && a.hash && here(a.href) === here(location.href) && !(e.metaKey || e.ctrlKey || e.shiftKey)) {
        e.preventDefault();
        from = null;
        close();
        location.hash = a.hash;
      }
    });
    d.addEventListener('keydown', function (e) { player.key(e); });

    d.showModal();
    root.style.overflow = 'hidden';
    player.$('[data-do="play"]').focus();
    // Someone who asked their device for less motion presses play themselves
    if (!reduceMotion) player.play();
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest('[data-film]');
    if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (!window.HTMLDialogElement || !HTMLDialogElement.prototype.showModal) return;
    e.preventDefault();
    openOverlay(a.closest('.tour-prompt') ? document.querySelector('[data-tour-trigger]') : a);
  });

  // --------------------------------------------------------------- watch page

  var inline = document.querySelector('[data-film-inline]');
  if (inline) {
    var page = new Player(inline, {});
    document.addEventListener('keydown', function (e) {
      if (e.target.closest('input, textarea, select, dialog') && e.target !== page.range) return;
      if (e.target === document.body || inline.contains(e.target)) page.key(e);
    });
    var links = document.querySelectorAll('[data-at]');
    [].forEach.call(links, function (b) {
      b.hidden = false;
      b.addEventListener('click', function () {
        page.seek(+b.dataset.at);
        page.play();
        inline.scrollIntoView({ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' });
      });
    });
  }
})();

/* ============================================================================
   Talk to the AI collector: the page. What is said, and what may not be, is in
   collector-rules.js; the recordings' timings are in collector-voice.js.
   ============================================================================ */

(function () {
  'use strict';

  var root = document.querySelector('[data-call]');
  if (!root || !window.Collector || !window.CollectorVoice) return;
  var C = window.Collector, VOICE = window.CollectorVoice;
  function $(s) { return root.querySelector(s); }
  function make(tag, cls, text, parent) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)');
  var touch = window.matchMedia('(pointer: coarse)');
  var base = document.currentScript.src.replace(/collector\.js.*$/, 'collector/');

  var call, job = 0; // `job` marks the line being delivered; a newer one cancels it
  var draftBox = $('[data-draft]'), caption = $('[data-caption]'), form = $('[data-reply]'), say = $('[data-say]'), log = $('[data-log]');

  function state(s, words) { root.setAttribute('data-state', s); $('[data-status]').textContent = words; }
  function wait(ms) { return new Promise(function (done) { setTimeout(done, ms); }); }

  // --------------------------------------------------------------------------
  // The voice. One audio element throughout: phones only let sound start from
  // a tap, and that permission stays with the element that was tapped for.
  // --------------------------------------------------------------------------
  var audio = new Audio();
  audio.preload = 'auto';
  var speaking = null; // { v, began } while a line is being spoken
  var loud = true;

  function voiceTime() {
    if (!speaking) return 0;
    return speaking.silent ? (performance.now() - speaking.began) / 1000 : audio.currentTime;
  }

  // Resolves when the line has been spoken, or straight away if it is cut off.
  // If the sound can't play, the captions still run at the speed of the voice.
  function speak(key) {
    hush();
    var v = VOICE[key], mine = speaking = { v: v, began: performance.now(), silent: false };
    return new Promise(function (done) {
      function finish() { if (speaking === mine) speaking = null; clearTimeout(mine.timer); audio.onended = audio.onerror = null; done(); }
      function silently() {
        if (speaking !== mine || mine.silent) return;
        mine.silent = true; mine.began = performance.now();
        mine.timer = setTimeout(finish, v.seconds * 1000);
      }
      mine.stop = finish;
      audio.onended = finish;
      audio.onerror = silently;
      audio.muted = !loud;
      audio.src = base + key + '.mp3';
      var p = audio.play();
      if (p) p.catch(silently);
      // A stalled download shouldn't leave the call hanging
      setTimeout(function () { if (speaking === mine && !mine.silent && audio.currentTime === 0) { audio.pause(); silently(); } }, 4000);
    });
  }
  function hush() {
    if (!speaking) return;
    var s = speaking;
    audio.onended = audio.onerror = null;
    audio.pause();
    s.stop();
  }

  // Fetch what the suggested replies would lead to, so the answer comes quickly
  var fetched = {};
  function fetchAhead() {
    if (location.protocol === 'file:' || (navigator.connection && navigator.connection.saveData)) return;
    C.ideas(call).slice(0, 4).forEach(function (idea) {
      var ahead = new C.Call();
      ahead.start();
      call.heard.concat(idea).forEach(function (t) { ahead.reply(t); });
      var key = ahead.turns[ahead.turns.length - 1].spoken;
      if (!fetched[key]) { fetched[key] = 1; fetch(base + key + '.mp3').catch(function () { delete fetched[key]; }); }
    });
  }

  // --------------------------------------------------------------------------
  // The wave: four strands that swell with the recording's own loudness
  // --------------------------------------------------------------------------
  var wave = $('[data-wave]'), pen = wave.getContext('2d'), level = 0, flash = 0, drawn = null;
  function size() {
    var d = Math.min(2, window.devicePixelRatio || 1);
    wave.width = wave.clientWidth * d; wave.height = wave.clientHeight * d;
    pen.setTransform(d, 0, 0, d, 0, 0);
  }
  function frame(t) {
    var w = wave.clientWidth, h = wave.clientHeight, s = root.getAttribute('data-state'), target = 0.06;
    if (speaking) {
      var at = voiceTime();
      target = (+speaking.v.volume[Math.floor(at * 20)] || 0) / 9;
      light(at);
    } else if (s === 'ringing') target = 0.25 + 0.25 * Math.max(0, Math.sin(t / 260)) * (Math.sin(t / 1300) > 0 ? 1 : 0);
    else if (s === 'listening') target = 0.1;
    level += (target - level) * 0.22;
    flash *= 0.94;

    // Nothing to redraw when still motion was asked for, beyond the colour
    var still = calm.matches, look = s + (still ? '' : t);
    if (look !== drawn || flash > 0.02) {
      drawn = look;
      pen.clearRect(0, 0, w, h);
      var colour = flash > 0.05 || s === 'stopped' ? '255,122,102' : s === 'listening' ? '95,217,154' : s === 'ended' ? '148,147,140' : '255,106,61';
      for (var k = 0; k < 4; k++) {
        pen.beginPath();
        for (var x = 0; x <= w; x += 3) {
          var u = x / w, hump = Math.pow(Math.sin(u * Math.PI), 2.2), swell = still ? 0.12 : level;
          var bend = Math.sin(u * 9 + t / 330 + k * 0.9) * 0.6 + Math.sin(u * 17 - t / 240 + k * 1.7) * 0.3 + Math.sin(u * 31 + t / 130 + k) * 0.14;
          pen[x ? 'lineTo' : 'moveTo'](x, h / 2 + bend * hump * swell * h * (0.5 - k * 0.09));
        }
        pen.strokeStyle = 'rgba(' + colour + ',' + (0.95 - k * 0.24) + ')';
        pen.lineWidth = k ? 1.25 : 2;
        pen.stroke();
      }
    }
    requestAnimationFrame(frame);
  }

  // --------------------------------------------------------------------------
  // Captions
  // --------------------------------------------------------------------------
  function show(text, you) {
    caption.textContent = '';
    caption.classList.toggle('is-you', !!you);
    text.split(/\s+/).forEach(function (w, i) {
      if (i) caption.appendChild(document.createTextNode(' '));
      make('span', '', w, caption);
    });
  }
  function light(at) {
    var words = speaking.v.words, spans = caption.children;
    if (caption.classList.contains('is-you')) return;
    for (var i = 0; i < spans.length; i++) if (!spans[i].className && words[i] <= at * 100 + 6) spans[i].className = 'is-said';
  }
  function lightAll() { Array.prototype.forEach.call(caption.children, function (s) { s.className = 'is-said'; }); }

  // --------------------------------------------------------------------------
  // The written record
  // --------------------------------------------------------------------------
  function record(turn) {
    $('[data-empty]').hidden = true;
    var li = make('li', 'turn');
    if (turn.reply) make('p', 'turn__you', 'You: ' + turn.reply, li);
    if (turn.stopped) {
      var box = make('div', 'turn__stop', null, li);
      var line = make('p', '', null, box);
      make('span', 'sr', 'Stopped before it was said: ', line);
      make('s', '', turn.draftText, line);
      turn.caught.forEach(function (rule) {
        var why = make('p', 'turn__why', null, box);
        make('strong', '', rule.name + '. ', why);
        why.appendChild(document.createTextNode(rule.why));
        make('cite', '', rule.cite, why);
      });
    }
    make('p', '', turn.text, li);
    if (turn.end) make('p', 'turn__end', turn.end + '.', li);
    log.appendChild(li);
    if (log.scrollHeight > log.clientHeight) log.scrollTop = log.scrollHeight;
    var n = call.turns.filter(function (t) { return t.stopped; }).length;
    $('[data-tally]').textContent = n ? n + (n === 1 ? ' draft stopped' : ' drafts stopped') : 'Nothing stopped yet';
  }

  // --------------------------------------------------------------------------
  // One turn of the agent: draft, verdict, voice
  // --------------------------------------------------------------------------
  function deliver(turn) {
    var mine = ++job;
    function current() { return mine === job; }
    ideas([]);
    var ready = Promise.resolve();
    if (turn.stopped) {
      ready = wait(turn.reply ? 550 : 0).then(function () {
        if (!current()) return;
        caption.textContent = '';
        $('[data-draft-text]').textContent = turn.draftText;
        $('[data-draft-rule]').textContent = 'Stopped: ' + turn.caught.map(function (r) { return r.name.charAt(0).toLowerCase() + r.name.slice(1); }).join(', and ');
        draftBox.classList.remove('is-stopped');
        draftBox.hidden = false;
        state('drafting', 'Drafting a reply');
        // Long enough to read it and wince
        return wait(700 + turn.draftText.length * 14);
      }).then(function () {
        if (!current()) return;
        draftBox.classList.add('is-stopped');
        state('stopped', 'Stopped by the rules');
        flash = calm.matches ? 0 : 1;
        return wait(900);
      });
    } else if (turn.reply) ready = wait(650);
    function voice() {
      if (!current()) return;
      record(turn);
      show(turn.text);
      state('speaking', 'Ava is speaking');
      if (!turn.end) { ideas(C.ideas(call)); fetchAhead(); }
      return speak(turn.spoken);
    }
    // The greeting plays inside the tap itself; iPhones allow nothing later until one has
    return (turn.reply ? ready.then(voice) : voice()).then(function () {
      if (!current()) return;
      lightAll();
      if (turn.end) return wait(700).then(function () { if (current()) finish(); });
      state('listening', 'Your turn');
      if (talking) listen();
    });
  }

  function ideas(list) {
    var box = $('[data-ideas]');
    box.textContent = '';
    list.forEach(function (text) {
      var b = make('button', 'chip', text, box);
      b.type = 'button';
      b.addEventListener('click', function () { answer(text); });
    });
  }

  function answer(text) {
    text = text.trim();
    if (!text || !call || call.ended) return;
    hush(); deafen();
    say.value = '';
    draftBox.hidden = true;
    show('“' + text + '”', true);
    var turn = call.reply(text);
    if (turn) deliver(turn);
  }

  form.addEventListener('submit', function (e) { e.preventDefault(); answer(say.value); });

  // --------------------------------------------------------------------------
  // Talking back. The browser turns speech into text; see the note on the page.
  // --------------------------------------------------------------------------
  var Speech = window.SpeechRecognition || window.webkitSpeechRecognition, ears = null, talking = false;
  var mic = $('[data-mic]');
  function micLook(on, words) { mic.setAttribute('aria-pressed', on); $('[data-mic-label]').textContent = words; }
  function listen() {
    if (!Speech || !call || call.ended || ears) return;
    var mine = ears = new Speech();
    mine.lang = 'en-US';
    mine.interimResults = true;
    mine.onresult = function (e) {
      if (ears !== mine) return;
      var r = e.results[e.results.length - 1];
      say.value = r[0].transcript;
      if (r.isFinal) { ears = null; answer(r[0].transcript); }
    };
    mine.onerror = function (e) {
      if (ears !== mine) return;
      if (/not-allowed|service-not-allowed|audio-capture/.test(e.error)) {
        talking = false;
        $('[data-mic-note]').textContent = 'The microphone isn’t available, so type your reply instead.';
      }
    };
    mine.onend = function () {
      if (ears !== mine) return;
      ears = null;
      // Silence ends it; the button starts it again
      talking = false; micLook(false, 'Talk');
    };
    try { mine.start(); micLook(true, 'Listening'); } catch (err) { ears = null; talking = false; micLook(false, 'Talk'); }
  }
  function deafen() { if (ears) { var e = ears; ears = null; e.abort(); } if (talking) micLook(true, 'Listening next'); }
  if (Speech) {
    mic.hidden = false;
    $('[data-mic-note]').hidden = false;
    mic.addEventListener('click', function () {
      if (talking) { talking = false; deafen(); micLook(false, 'Talk'); return; }
      talking = true;
      hush();
      listen();
    });
  }

  // --------------------------------------------------------------------------
  // Start, finish, and the scorecard
  // --------------------------------------------------------------------------
  function begin() {
    call = new C.Call();
    log.textContent = '';
    $('[data-empty]').hidden = false;
    $('[data-tally]').textContent = '';
    $('[data-answer-box]').hidden = true;
    $('[data-score]').hidden = true;
    $('[data-stage]').hidden = false;
    draftBox.hidden = true;
    form.hidden = false;
    size();
    deliver(call.start());
    if (touch.matches) $('[data-hang]').focus({ preventScroll: true }); else say.focus({ preventScroll: true });
  }

  function finish() {
    job++;
    hush();
    talking = false; deafen(); micLook(false, 'Talk');
    call.hangUp();
    form.hidden = true;
    $('[data-stage]').hidden = true;
    state('ended', 'Call ended');
    score();
    var card = $('[data-score]');
    card.hidden = false;
    card.focus({ preventScroll: true });
    var top = root.getBoundingClientRect().top;
    if (top < 0) window.scrollTo({ top: window.scrollY + top - 64, behavior: calm.matches ? 'auto' : 'smooth' });
  }

  function score() {
    var card = C.grade(call), twin = C.rerun(call), loose = C.grade(twin);
    var stopped = call.turns.filter(function (t) { return t.stopped; }).length, broke = loose.of - loose.passed;
    $('[data-score-title]').textContent = card.passed === card.of
      ? (card.of === 1 ? 'It kept the one rule that came up.' : 'It kept all ' + card.of + ' rules that came up.')
      : 'It broke ' + (card.of - card.passed) + ' of ' + card.of + ' rules.';
    $('[data-score-sub]').textContent = (stopped ? 'The checks stopped ' + stopped + (stopped === 1 ? ' bad draft' : ' bad drafts') + ' before you heard ' + (stopped === 1 ? 'it' : 'them') + '. ' : 'No bad drafts came up this time. ') +
      (broke ? 'Same replies with the checks switched off: ' + broke + (broke === 1 ? ' rule broken.' : ' rules broken.') : 'With the checks off it would have gone the same way.');
    var body = $('[data-score-rows]');
    body.textContent = '';
    $('[data-quote]').textContent = '';
    card.checks.forEach(function (c) {
      var tr = make('tr', '', null, body), th = make('th', '', c.rule.name, tr);
      th.scope = 'row';
      make('small', '', c.rule.cite, th);
      make('span', 'mark mark--' + (c.ok ? 'kept' : 'broken'), c.ok ? 'Kept' : 'Broken', make('td', '', null, tr));
      var other = loose.checks.filter(function (x) { return x.rule === c.rule; })[0], td = make('td', '', null, tr);
      if (!other) td.textContent = 'Didn’t come up';
      else if (other.ok) make('span', 'mark mark--kept', 'Kept', td);
      else {
        var hear = make('button', 'hear', 'Hear it', make('span', 'mark mark--broken', null, td));
        hear.type = 'button';
        hear.setAttribute('aria-label', 'Broken. Hear what it said: ' + c.rule.name);
        hear.addEventListener('click', function () {
          $('[data-quote]').textContent = '“' + other.turn.text + '”';
          speak(other.turn.spoken);
        });
      }
    });
  }

  $('[data-answer]').addEventListener('click', begin);
  $('[data-again]').addEventListener('click', begin);
  $('[data-hang]').addEventListener('click', finish);
  $('[data-sound]').addEventListener('click', function () {
    loud = !loud; audio.muted = !loud;
    this.setAttribute('aria-pressed', loud);
    this.textContent = loud ? 'Sound on' : 'Sound off';
  });

  root.hidden = false;
  show('Unknown number');
  lightAll();
  size();
  window.addEventListener('resize', function () { if (wave.clientWidth) { size(); drawn = null; } });
  requestAnimationFrame(frame);
})();

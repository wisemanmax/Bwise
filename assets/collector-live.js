/* ============================================================================
   Live Ava: a phone line to an ElevenLabs agent. The browser sends the caller's
   voice and gets back what the agent wrote, and the sound of it. The sound is
   held until the page has read the words, so a stopped line is never heard.

   Her prompt and limits are in scripts/collector-agent.js. This id is public
   by design: ElevenLabs takes calls for it only from byheir.com, and only so
   many a day.
   ============================================================================ */

(function () {
  'use strict';

  var AGENT = 'agent_4901mba1dp3wfr99pfppp2ad1z7m';
  var LINE = 'wss://api.elevenlabs.io/v1/convai/conversation?agent_id=' + AGENT;
  var RATE = 16000, SECONDS = 180;
  var Context = window.AudioContext || window.webkitAudioContext;

  // Runs on the audio thread: brings the microphone down to 16 kHz, a tenth of a second at a time
  function earWorklet() {
    registerProcessor('ear', class extends AudioWorkletProcessor {
      constructor() { super(); this.step = sampleRate / 16000; this.at = 0; this.sum = 0; this.count = 0; this.out = new Int16Array(1600); this.n = 0; }
      process(inputs) {
        var mic = inputs[0][0];
        if (!mic) return true;
        for (var i = 0; i < mic.length; i++) {
          this.sum += mic[i]; this.count++; this.at++;
          if (this.at < this.step) continue;
          this.at -= this.step;
          this.out[this.n++] = Math.max(-1, Math.min(1, this.sum / this.count)) * 32767;
          this.sum = this.count = 0;
          if (this.n === this.out.length) { this.port.postMessage(this.out.slice().buffer); this.n = 0; }
        }
        return true;
      }
    });
  }

  function toText(buffer) {
    var bytes = new Uint8Array(buffer), s = '';
    for (var i = 0; i < bytes.length; i += 4096) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 4096));
    return btoa(s);
  }
  function letters(s) { return s.toLowerCase().replace(/[^a-z0-9]/g, ''); }

  /* Opens the line. Call it from a tap, or phones won't allow sound. `on` has:
       open(hasMic)        the call is connected
       heard(text)         something the caller said
       wrote(text, line)   a line the agent wrote; call line.play() or line.drop()
       cut()               the caller talked over the agent
       closed(why)         'ended', 'busy' (out of calls), or 'failed' */
  function connect(on) {
    var ctx = new Context(), gain = ctx.createGain(), meter = ctx.createAnalyser(), wave = new Float32Array(512);
    meter.fftSize = 512;
    gain.connect(meter); meter.connect(ctx.destination);
    // A moment of silence inside the tap is what lets an iPhone make sound later
    var hush = ctx.createBufferSource();
    hush.buffer = ctx.createBuffer(1, 1, 22050); hush.connect(ctx.destination); hush.start(0);
    ctx.resume();

    var ws = null, mic = null, ears = null, ear = null, muted = false, opened = 0, spoke = false, over = false, timers = [];
    var current = null; // the newest line whose words have come
    var loose = [];     // sound that has come ahead of its words
    var playing = null, cutAt = -1;

    // One thing the agent wrote, and its sound as it arrives
    function Line(text, id) {
      this.text = text; this.id = id;
      this.letters = letters(text); this.used = 0; this.timed = false;
      this.chunks = []; this.sources = []; this.length = 0; this.marks = [];
      this.verdict = null; this.whole = false; this.next = this.began = 0;
    }
    // Sound comes in order, so it is this line's until every word has been accounted for
    Line.prototype.complete = function () {
      return this.whole || (this.timed ? this.used >= this.letters.length - 1 : this.length >= this.letters.length * 0.11 + 0.5);
    };
    Line.prototype.add = function (c) {
      var l = this;
      if (c.words) {
        var t = letters(c.words.join('')), at = l.letters.indexOf(t, Math.max(0, l.used - 2));
        l.timed = true;
        l.used = t && at !== -1 && at < l.used + 30 ? at + t.length : l.used + t.length;
        c.words.forEach(function (w, i) { l.marks.push([w, l.length + c.starts[i] / 1000]); });
      }
      l.length += c.buffer.duration;
      l.chunks.push(c.buffer);
      if (l.verdict === 'play') l.sound(c.buffer);
    };
    Line.prototype.sound = function (buffer) {
      var l = this, s = ctx.createBufferSource();
      s.buffer = buffer; s.connect(gain);
      l.next = Math.max(l.next, ctx.currentTime + 0.04);
      if (!l.began) l.began = l.next;
      s.start(l.next);
      l.next += buffer.duration;
      l.sources.push(s);
      s.onended = function () { l.settle(); };
    };
    // Done when all that came has been played and no more is due. Resolves then, or when stopped.
    Line.prototype.play = function () {
      var l = this;
      if (playing && playing !== l) playing.stop();
      playing = l; l.verdict = 'play'; l.next = l.began = 0;
      return new Promise(function (done) {
        l.done = done;
        l.chunks.forEach(function (b) { l.sound(b); });
        l.settle();
      });
    };
    Line.prototype.settle = function () {
      var l = this;
      clearTimeout(l.wait);
      if (l.verdict !== 'play' || ctx.currentTime < l.next - 0.02) return;
      l.wait = setTimeout(function () { if (l.verdict === 'play' && ctx.currentTime >= l.next - 0.02) l.stop(); }, l.complete() || over ? 80 : 2500);
    };
    Line.prototype.drop = function () { this.verdict = 'drop'; };
    Line.prototype.stop = function () {
      if (this.verdict === 'drop') return;
      this.verdict = 'over';
      clearTimeout(this.wait);
      this.sources.forEach(function (s) { s.onended = null; try { s.stop(); } catch (e) { /* already done */ } });
      this.sources = [];
      if (playing === this) playing = null;
      if (this.done) { var d = this.done; this.done = null; d(); }
    };
    // Seconds into the line
    Line.prototype.time = function () { return this.began ? Math.max(0, ctx.currentTime - this.began) : 0; };

    function send(o) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); }

    function message(e) {
      var m = JSON.parse(e.data), part;
      if (window.CollectorLive.trace) window.CollectorLive.trace(m);
      if (m.type === 'ping') send({ type: 'pong', event_id: m.ping_event.event_id });
      else if (m.type === 'conversation_initiation_metadata') {
        opened = Date.now();
        // Connected but silent is no use to anyone
        timers.push(setTimeout(function () { if (!spoke) end('failed'); }, 10000));
        on.open(!!mic);
      } else if (m.type === 'audio') {
        part = m.audio_event;
        if (!part.audio_base_64 || part.event_id < cutAt) return;
        var raw = atob(part.audio_base_64), n = raw.length >> 1, a = part.alignment;
        if (!n) return;
        var buffer = ctx.createBuffer(1, n, RATE), out = buffer.getChannelData(0);
        for (var i = 0; i < n; i++) { var v = raw.charCodeAt(i * 2) | raw.charCodeAt(i * 2 + 1) << 8; out[i] = (v > 32767 ? v - 65536 : v) / 32768; }
        var chunk = { buffer: buffer, words: a && a.chars && a.chars.length ? a.chars : null, starts: a && a.char_start_times_ms || [] };
        if (current && !current.complete()) current.add(chunk); else loose.push(chunk);
      } else if (m.type === 'agent_response') {
        part = m.agent_response_event;
        // Notes on how to say it, like [warmly], are not for reading out
        var text = (part.agent_response || '').replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim();
        if (!text) return;
        spoke = true;
        var l = current = new Line(text, part.event_id);
        loose.splice(0).forEach(function (c) { l.add(c); });
        on.wrote(text, l);
      } else if (m.type === 'agent_response_complete') {
        if (current) { current.whole = true; current.settle(); }
      } else if (m.type === 'user_transcript') {
        part = m.user_transcription_event.user_transcript;
        if (!part || !part.trim()) return;
        silence();
        on.heard(part.trim());
      } else if (m.type === 'interruption') {
        cutAt = m.interruption_event.event_id;
        loose = [];
        silence();
        on.cut();
      }
    }

    // Stop what is being said, and ignore whatever of it is still on the way
    function silence() {
      if (playing) playing.stop();
      if (current) { current.stop(); current.whole = true; }
    }

    function end(why) {
      if (over) return;
      over = true;
      timers.forEach(clearTimeout);
      if (mic) mic.getTracks().forEach(function (t) { t.stop(); });
      if (ears) ears.close();
      if (ws) ws.close();
      // Let her finish the goodbye she is in the middle of
      if (playing) playing.settle();
      on.closed(why);
    }

    function dial() {
      if (over) return;
      ws = new WebSocket(LINE, ['convai']);
      ws.onopen = function () { send({ type: 'conversation_initiation_client_data' }); };
      ws.onmessage = function (e) { if (!over) message(e); };
      ws.onclose = function (e) { end(opened ? 'ended' : /limit|quota|credit|concurren|capacity|exceed/i.test(e.reason) ? 'busy' : 'failed'); };
      timers.push(setTimeout(function () { end(opened ? 'ended' : 'failed'); }, (SECONDS + 15) * 1000));
      timers.push(setTimeout(function () { if (!opened) end('failed'); }, 12000));
    }

    // The microphone first, so nobody's minutes go on a permission box
    var ask = navigator.mediaDevices && window.AudioWorkletNode
      ? navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: { ideal: 1 } } })
      : Promise.reject(new Error('no microphone'));
    ask.then(function (stream) {
      if (over) { stream.getTracks().forEach(function (t) { t.stop(); }); return; }
      mic = stream;
      ears = new Context();
      ears.resume();
      var code = URL.createObjectURL(new Blob(['(' + earWorklet + ')()'], { type: 'text/javascript' }));
      return ears.audioWorklet.addModule(code).then(function () {
        URL.revokeObjectURL(code);
        var node = new AudioWorkletNode(ears, 'ear'), from = ears.createMediaStreamSource(stream), none = ears.createGain();
        ear = ears.createAnalyser(); ear.fftSize = 512;
        none.gain.value = 0;
        from.connect(ear); from.connect(node); node.connect(none); none.connect(ears.destination);
        node.port.onmessage = function (e) { if (opened && !muted && !over) send({ user_audio_chunk: toText(e.data) }); };
      });
    }).catch(function () {
      if (mic) mic.getTracks().forEach(function (t) { t.stop(); });
      mic = null; // they can type instead
    }).then(dial);

    function loudness(a) {
      if (!a) return 0;
      a.getFloatTimeDomainData(wave);
      for (var i = 0, s = 0; i < wave.length; i++) s += wave[i] * wave[i];
      return Math.min(1, Math.sqrt(s / wave.length) * 4);
    }

    return {
      say: function (text) { loose = []; silence(); send({ type: 'user_message', text: text }); },
      typing: function () { send({ type: 'user_activity' }); },
      // Tells the agent something without it counting as the caller's turn
      note: function (text) { send({ type: 'contextual_update', text: text }); },
      // One of the recordings, through the same speaker
      file: function (url) {
        return fetch(url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
          .then(function (b) { return new Promise(function (yes, no) { ctx.decodeAudioData(b, yes, no); }); })
          .then(function (buffer) {
            var s = ctx.createBufferSource(), began = ctx.currentTime;
            s.buffer = buffer; s.connect(gain); s.start();
            return {
              time: function () { return ctx.currentTime - began; },
              stop: function () { s.onended = null; try { s.stop(); } catch (e) { /* already done */ } },
              done: new Promise(function (yes) { s.onended = yes; })
            };
          });
      },
      quiet: function () { loose = []; silence(); },
      mute: function (yes) { muted = yes; },
      sound: function (yes) { gain.gain.value = yes ? 1 : 0; },
      level: function () { return playing ? loudness(meter) : muted || over ? 0 : loudness(ear) * 0.6; },
      playing: function () { return playing; },
      left: function () { return opened ? Math.max(0, SECONDS - Math.floor((Date.now() - opened) / 1000)) : SECONDS; },
      hang: function () { end('ended'); },
      over: function () { return over; },
      close: function () { end('ended'); if (playing) playing.stop(); ctx.close(); }
    };
  }

  window.CollectorLive = {
    connect: connect,
    // ElevenLabs refuses calls from anywhere else, so don't offer one there
    here: !!(Context && window.WebSocket && window.Promise) && /(^|\.)byheir\.com$/.test(location.hostname)
  };
})();

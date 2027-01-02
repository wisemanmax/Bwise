#!/usr/bin/env node
/* Records the AI collector's lines: one MP3 per entry in LINES, plus
   assets/collector-voice.js with the time each word starts and a rough volume
   curve, which is what the captions and the moving ring on the page follow.

   Only lines whose words changed are recorded again, because each character
   spoken is charged to the ElevenLabs account.

     ELEVENLABS_API_KEY=... node scripts/collector-voice.js

   Needs curl and ffmpeg. */

'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile, execFileSync } = require('child_process');
const { LINES } = require('../assets/collector-rules.js');

const VOICE = 'SAz9YHcvj6GT2YYXdXww'; // River: calm, neutral
const MODEL = 'eleven_v4';
const KEY = process.env.ELEVENLABS_API_KEY;
const dir = path.join(__dirname, '../assets/collector');
const index = path.join(__dirname, '../assets/collector-voice.js');
if (!KEY) { console.error('Set ELEVENLABS_API_KEY'); process.exit(1); }

fs.mkdirSync(dir, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'voice-'));
const old = fs.existsSync(index) ? require(index) : {};

function speak(text, out) {
  const body = path.join(tmp, path.basename(out) + '.body');
  fs.writeFileSync(body, JSON.stringify({ text, model_id: MODEL, seed: 7 }));
  return new Promise((done, fail) => execFile('curl', ['-sS', '--fail-with-body', '-m', '90', '-X', 'POST',
    `https://api.elevenlabs.io/v1/text-to-speech/${VOICE}/with-timestamps?output_format=mp3_44100_128`,
    '-H', `xi-api-key: ${KEY}`, '-H', 'content-type: application/json', '-d', '@' + body, '-o', out],
  (e) => e ? fail(new Error(`${e.message} ${fs.existsSync(out) ? fs.readFileSync(out, 'utf8').slice(0, 300) : ''}`)) : done(JSON.parse(fs.readFileSync(out, 'utf8')))));
}

// Start of each word, in hundredths of a second
function wordStarts(a) {
  const starts = [];
  let inWord = false;
  a.characters.forEach((ch, i) => {
    const space = /\s/.test(ch);
    if (!space && !inWord) starts.push(Math.round(a.character_start_times_seconds[i] * 100));
    inWord = !space;
  });
  return starts;
}

// Loudness 20 times a second, 0-9
function volume(file) {
  const pcm = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', '8000', '-f', 's16le', '-'], { maxBuffer: 1 << 28 });
  const levels = [];
  for (let i = 0; i + 800 <= pcm.length; i += 800) {
    let sum = 0;
    for (let j = 0; j < 800; j += 2) sum += pcm.readInt16LE(i + j) ** 2;
    levels.push(Math.sqrt(sum / 400));
  }
  const top = Math.max(...levels) || 1;
  return levels.map((l) => Math.min(9, Math.round(Math.sqrt(l / top) * 9))).join('');
}

async function record(key, text) {
  const mp3 = path.join(dir, key + '.mp3');
  if (old[key] && old[key].text === text && fs.existsSync(mp3)) return [key, old[key]];
  const data = await speak(text, path.join(tmp, key + '.json'));
  const raw = path.join(tmp, key + '.mp3');
  fs.writeFileSync(raw, Buffer.from(data.audio_base64, 'base64'));
  // Even out the loudness, so one line isn't quieter than the next
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', raw, '-af', 'loudnorm=I=-18:TP=-1.5:LRA=7', '-ar', '44100', '-ac', '1', '-b:a', '64k', mp3]);
  const seconds = +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', mp3]).toString();
  console.log(key, seconds.toFixed(1) + 's');
  return [key, { text, seconds: +seconds.toFixed(2), words: wordStarts(data.alignment), volume: volume(mp3) }];
}

(async () => {
  const jobs = Object.entries(LINES);
  const made = {};
  await Promise.all([0, 1, 2].map(async () => {
    while (jobs.length) { const [k, v] = await record(...jobs.shift()); made[k] = v; }
  }));
  const rows = Object.keys(LINES).map((k) => `  ${JSON.stringify(k)}: ${JSON.stringify(made[k])}`);
  fs.writeFileSync(index, `/* Made by scripts/collector-voice.js. Do not edit by hand.\n   Word starts are in hundredths of a second; volume is 20 steps a second. */\n(function (root, v) {\n  if (typeof module === 'object' && module.exports) module.exports = v;\n  else root.CollectorVoice = v;\n})(typeof self !== 'undefined' ? self : this, {\n${rows.join(',\n')}\n});\n`);
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.mp3') && !(f.slice(0, -4) in LINES)) fs.unlinkSync(path.join(dir, f));
  fs.rmSync(tmp, { recursive: true });
})().catch((e) => { console.error(e.message); process.exit(1); });

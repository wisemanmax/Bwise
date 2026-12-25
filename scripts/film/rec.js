// Deterministic page recorder: every frame advances the page's clock and its CSS animations by exactly 1/FPS.
const { chromium, SITE, FILM } = require('./common.js');
const fs = require('fs');
const PREVIEW = process.argv.includes('--preview');
const FPS = PREVIEW ? 10 : 60;
const only = process.argv[2] && !process.argv[2].startsWith('--') ? new RegExp(process.argv[2]) : /./;
const BASE = SITE;
const OUT = PREVIEW ? 'prev/' : 'clips/';
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const STEP = () => {
  // runs in page
  const m = window.__an || (window.__an = new WeakMap());
  window.__stepAnims = (dt) => {
    for (const a of document.getAnimations({ subtree: true })) {
      let s = m.get(a);
      if (s === undefined) {
        if (a.playState === 'finished' || a.playState === 'idle') continue;
        s = 0;
        try {
          a.pause();
        } catch (e) {
          continue;
        }
      }
      s += dt;
      m.set(a, s);
      try {
        const end = a.effect.getComputedTiming().endTime;
        if (end !== Infinity && s >= end) {
          a.finish();
          m.delete(a);
        } else a.currentTime = s;
      } catch (e) {}
    }
  };
};
class Rec {
  constructor(p, name, o) {
    this.p = p;
    this.name = name;
    this.o = o;
    this.n = 0;
    this.cur = { x: o.vw * 0.62, y: o.vh * 0.7 };
    this.log = [];
    this.marks = {};
    this.acc = 0;
    this.down = 0;
    this.shot = true;
    this.fps = FPS;
  }
  async frame(fn) {
    const dt = 1000 / FPS;
    this.acc += dt;
    const ms = Math.floor(this.acc);
    this.acc -= ms;
    await this.p.clock.runFor(ms);
    if (fn) await fn();
    await this.p.evaluate((dt) => window.__stepAnims && window.__stepAnims(dt), dt).catch(() => {});
    if (this.shot) {
      await this.p.screenshot({
        path: `${OUT}${this.name}/${String(this.n).padStart(5, '0')}.jpg`,
        type: 'jpeg',
        quality: PREVIEW ? 70 : 93,
        caret: 'initial',
      });
      this.log.push([Math.round(this.cur.x * 10) / 10, Math.round(this.cur.y * 10) / 10, this.down ? 1 : 0]);
      this.n++;
    }
  }
  async hold(s) {
    for (let i = 0; i < Math.round(s * FPS); i++) await this.frame();
  }
  mark(k) {
    this.marks[k] = this.n / FPS;
  }
  async box(sel) {
    const l = typeof sel === 'string' ? this.p.locator(sel).first() : sel;
    const b = await l.boundingBox();
    if (!b) throw Error(this.name + ': no box ' + sel);
    return b;
  }
  async rect(k, sel) {
    const b = await this.box(sel);
    (this.rects = this.rects || {})[k] = [b.x, b.y, b.width, b.height].map(Math.round);
  }
  async move(sel, s = 0.5, off) {
    const b = Array.isArray(sel) ? { x: sel[0], y: sel[1], width: 0, height: 0 } : await this.box(sel);
    const to = { x: b.x + (off ? off[0] * b.width : b.width / 2), y: b.y + (off ? off[1] * b.height : b.height / 2) };
    const f = { ...this.cur };
    const N = Math.max(1, Math.round(s * FPS));
    for (let i = 1; i <= N; i++) {
      const k = ease(i / N);
      const arc = Math.sin(Math.PI * k) * Math.min(40, Math.hypot(to.x - f.x, to.y - f.y) * 0.08);
      this.cur = { x: f.x + (to.x - f.x) * k, y: f.y + (to.y - f.y) * k - arc };
      await this.frame(() => this.p.mouse.move(this.cur.x, this.cur.y));
    }
  }
  async click(sel, s = 0.5, off) {
    if (sel) await this.move(sel, s, off);
    await this.p.mouse.down();
    this.down = 1;
    for (let i = 0; i < Math.max(1, Math.round(0.07 * FPS)); i++) await this.frame();
    await this.p.mouse.up();
    this.down = 0;
    await this.frame();
  }
  async type(text, cps = 22) {
    let k = 0;
    const N = Math.ceil((text.length / cps) * FPS);
    for (let i = 1; i <= N; i++) {
      const w = Math.floor((i / N) * text.length);
      const ch = text.slice(k, w);
      k = w;
      await this.frame(async () => {
        if (ch) await this.p.keyboard.insertText(ch);
      });
    }
  }
  async scroll(to, s = 1, root) {
    const get = (r) => {
      const e = r ? document.querySelector(r) : document.scrollingElement;
      return e.scrollTop;
    };
    const f = await this.p.evaluate(get, root);
    if (typeof to === 'string') {
      to = await this.p.evaluate((q) => {
        const e = document.querySelector(q);
        return e.getBoundingClientRect().top + scrollY - 24;
      }, to);
    }
    const N = Math.round(s * FPS);
    for (let i = 1; i <= N; i++) {
      const y = f + (to - f) * ease(i / N);
      await this.frame(() =>
        this.p.evaluate(
          ([y, r]) => {
            const e = r ? document.querySelector(r) : document.scrollingElement;
            e.scrollTo({ top: y, behavior: 'instant' });
          },
          [y, root],
        ),
      );
    }
  }
  async drag(from, to, s = 1) {
    await this.move(from, 0.4);
    await this.p.mouse.down();
    this.down = 1;
    const f = { ...this.cur };
    const N = Math.round(s * FPS);
    for (let i = 1; i <= N; i++) {
      const k = ease(i / N);
      this.cur = { x: f.x + (to[0] - f.x) * k, y: f.y + (to[1] - f.y) * k };
      await this.frame(() => this.p.mouse.move(this.cur.x, this.cur.y));
    }
    await this.p.mouse.up();
    this.down = 0;
  }
  async warm(s = 4) {
    const o = this.shot;
    for (let t = 0; t < s * 1000; t += 100) {
      await this.p.clock.runFor(100);
      await this.p.evaluate(() => window.__stepAnims && window.__stepAnims(100)).catch(() => {});
      await this.p.waitForTimeout(25);
    }
  }
}
async function run(b, name, def) {
  const o = { vw: 1280, vh: 800, dpr: 2, theme: 'dark', ...def };
  fs.rmSync(OUT + name, { recursive: true, force: true });
  fs.mkdirSync(OUT + name, { recursive: true });
  const c = await b.newContext({
    viewport: { width: o.vw, height: o.vh },
    deviceScaleFactor: PREVIEW ? 0.5 : o.dpr,
    timezoneId: 'America/New_York',
    locale: 'en-US',
    isMobile: !!o.mobile,
    hasTouch: !!o.mobile,
  });
  await c.addInitScript((t) => {
    try {
      localStorage.setItem('byheir-tour-seen', '1');
      localStorage.setItem('byheir-theme', t);
    } catch (e) {}
  }, o.theme);
  await c.addInitScript(STEP);
  if (o.init) await c.addInitScript(o.init);
  const p = await c.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message.slice(0, 120)));
  await p.clock.install({ time: new Date('2026-12-22T09:41:00-05:00') });
  const t0 = Date.now();
  try {
    await p.goto(BASE + o.url, { waitUntil: 'load', timeout: 60000 });
    await p.addStyleTag({
      content:
        '.demo-back,.site-back,.tour-prompt,.site-next{display:none!important}*{scrollbar-width:none!important}html{scroll-behavior:auto!important}' +
        (o.css || ''),
    });
    const r = new Rec(p, name, o);
    await r.warm(o.warm || 4);
    await def.go(r, p);
    fs.writeFileSync(
      OUT + name + '/meta.json',
      JSON.stringify({ fps: FPS, n: r.n, vw: o.vw, vh: o.vh, cursor: r.log, marks: r.marks, rects: r.rects || {} }),
    );
    console.log(
      name,
      r.n,
      'frames',
      (r.n / FPS).toFixed(2) + 's',
      JSON.stringify(r.marks),
      errs.length ? errs : '',
      (((Date.now() - t0) / 1000) | 0) + 's wall',
    );
  } catch (e) {
    console.log('FAIL', name, e.message.slice(0, 400));
    await p.screenshot({ path: OUT + name + '/FAIL.jpg', type: 'jpeg' }).catch(() => {});
  }
  await c.close();
}
(async () => {
  const defs = require('./clips.js');
  const q = Object.keys(defs).filter((k) => only.test(k));
  const b = await chromium.launch({ args: ['--font-render-hinting=none'] });
  let i = 0;
  await Promise.all(
    [0, 1, 2, 3].map(async () => {
      while (i < q.length) {
        const k = q[i++];
        await run(b, k, defs[k]);
      }
    }),
  );
  await b.close();
})();

// node render.js out fps [--port] [a b]  → frames as out/000000.jpg, four browsers in parallel
const { chromium, SITE, FILM } = require('./common.js');
const fs = require('fs');
const [out, fps] = [process.argv[2], +process.argv[3]];
const port = process.argv.includes('--port');
const nums = process.argv
  .slice(4)
  .filter((x) => !x.startsWith('--'))
  .map(Number);
const A = nums[0] ?? 0,
  B = nums[1] ?? 99;
fs.mkdirSync(out, { recursive: true });
const W = port ? 1080 : 1920,
  H = port ? 1920 : 1080;
const todo = [];
for (let n = Math.round(A * fps); n < Math.round(B * fps); n++)
  if (!fs.existsSync(`${out}/${String(n).padStart(6, '0')}.jpg`)) todo.push(n);
const total = todo.length;
let done = 0;
const t0 = Date.now();
// short runs of neighbouring frames per worker, so footage is read in order
const chunks = [];
for (let i = 0; i < todo.length; i += 40) chunks.push(todo.slice(i, i + 40));
(async () => {
  await Promise.all(
    [0, 1, 2, 3].map(async () => {
      const b = await chromium.launch();
      const p = await b.newPage({ viewport: { width: W, height: H } });
      p.on('pageerror', (e) => console.log('ERR', e.message.slice(0, 200)));
      await p.goto(`${FILM}film.html?port=${port ? 1 : 0}`);
      await p.evaluate(() => ready);
      const c = await p.context().newCDPSession(p);
      const shot = async () =>
        (await c.send('Page.captureScreenshot', { format: 'jpeg', quality: 96, optimizeForSpeed: true })).data;
      await p.evaluate(() => {
        clean(true);
        return seek(29.68);
      });
      const s = await shot();
      await p.evaluate((u) => setTear(u), 'data:image/jpeg;base64,' + s);
      await p.evaluate(() => clean(false));
      while (chunks.length) {
        for (const n of chunks.shift()) {
          await p.evaluate((t) => seek(t), n / fps);
          const f = `${out}/${String(n).padStart(6, '0')}.jpg`;
          fs.writeFileSync(f + '.t', Buffer.from(await shot(), 'base64'));
          fs.renameSync(f + '.t', f);
          if (++done % 200 === 0) console.log(done + '/' + total, (((Date.now() - t0) / done) | 0) + 'ms/frame');
        }
      }
      await b.close();
    }),
  );
  console.log('DONE', total, (((Date.now() - t0) / 1000) | 0) + 's');
})();

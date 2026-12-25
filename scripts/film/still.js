// node still.js out.jpg [--port] [--prev] t1 t2 ...  → contact sheet
const { chromium, SITE, FILM } = require('./common.js');
const fs = require('fs');
const a = process.argv.slice(2);
const out = a[0];
const port = a.includes('--port'),
  prev = a.includes('--prev');
const ts = a
  .slice(1)
  .filter((x) => !x.startsWith('--'))
  .map(Number);
(async () => {
  const b = await chromium.launch();
  const W = port ? 1080 : 1920,
    H = port ? 1920 : 1080;
  fs.rmSync('st', { recursive: true, force: true });
  fs.mkdirSync('st');
  let i = 0;
  const N = Math.min(3, ts.length);
  await Promise.all(
    Array.from({ length: N }, async () => {
      const p = await b.newPage({ viewport: { width: W, height: H } });
      p.on('pageerror', (e) => console.log('ERR', e.message.slice(0, 200)));
      p.on('console', (m) => m.type() === 'error' && console.log('con', m.text().slice(0, 120)));
      await p.goto(`${FILM}film.html?port=${port ? 1 : 0}&dir=${prev ? 'prev/' : 'clips/'}`);
      await p.evaluate(() => ready);
      if (ts.some((t) => t > 29.6 && t < 30.8)) {
        await p.evaluate(() => {
          clean(true);
          return seek(29.68);
        });
        const s = await p.screenshot({ type: 'jpeg', quality: 95 });
        await p.evaluate((u) => setTear(u), 'data:image/jpeg;base64,' + s.toString('base64'));
        await p.evaluate(() => clean(false));
      }
      while (i < ts.length) {
        const k = i++;
        const t0 = Date.now();
        await p.evaluate((t) => seek(t), ts[k]);
        await p.screenshot({ path: `st/${String(k).padStart(3, '0')}.jpg`, type: 'jpeg', quality: 88 });
        if (k < 4) console.log(ts[k], Date.now() - t0 + 'ms');
      }
    }),
  );
  await b.close();
  require('child_process').execFileSync('python3', [
    '-c',
    `
from PIL import Image,ImageDraw;import glob
f=sorted(glob.glob('st/*.jpg'));ts='${ts.join(',')}'.split(',');n=${port ? 6 : 3};w=${port ? 320 : 640};im=[Image.open(x) for x in f];h=int(w*im[0].height/im[0].width);R=Image.new('RGB',(n*(w+6),((len(f)+n-1)//n)*(h+6)))
for i,x in enumerate(im):
    y=x.resize((w,h),Image.LANCZOS);ImageDraw.Draw(y).text((6,h-14),ts[i],fill=(255,80,80));R.paste(y,((i%n)*(w+6),(i//n)*(h+6)))
R.save('${out}',quality=86)`,
  ]);
})();

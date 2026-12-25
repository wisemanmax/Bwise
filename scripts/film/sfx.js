const { chromium, SITE, FILM } = require('./common.js');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.goto(`${FILM}film.html?dir=${process.argv[2] || 'clips/'}`);
  await p.evaluate(() => ready);
  const c = await p.evaluate(() => sfx());
  const ty = await p.evaluate(() => {
    const M = META.sql.marks;
    const L = [];
    for (let t = T.sql; t < T.snow; t += 0.02) {
      draw(t);
      const s = frames.sql.want / frames.sql.m.fps;
      if (s >= M.type && s <= M.run) L.push(t);
    }
    return [L[0], L[L.length - 1]];
  });
  require('fs').writeFileSync('sfx.json', JSON.stringify({ clicks: c, type: ty }));
  console.log(JSON.stringify(c), ty);
  await b.close();
})();

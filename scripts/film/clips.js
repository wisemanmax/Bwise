const P = 'pages/';
const set = (p, s, v) =>
  p.$eval(
    s,
    (el, v) => {
      el.value = v;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    },
    v,
  );
// Glide a range input: real pointer drag, thumb position worked out from its value
const slide = async (r, p, sel, to, s) => {
  const b = await r.box(sel);
  const { min, max, v } = await p.$eval(sel, (e) => ({ min: +e.min, max: +e.max, v: +e.value }));
  const x = (v) => b.x + 9 + ((b.width - 18) * (v - min)) / (max - min),
    y = b.y + b.height / 2;
  await r.move([x(v), y], 0.35);
  await p.mouse.down();
  r.down = 1;
  const f = x(v),
    t = x(to),
    F = r.fps || 60;
  const N = Math.round(s * F);
  const e = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
  for (let i = 1; i <= N; i++) {
    r.cur = { x: f + (t - f) * e(i / N), y };
    await r.frame(() => p.mouse.move(r.cur.x, r.cur.y));
  }
  await p.mouse.up();
  r.down = 0;
};
const FICO = `SELECT
  CASE
    WHEN b.FICO_SCORE < 580 THEN '1. <580 (Deep Sub)'
    WHEN b.FICO_SCORE < 620 THEN '2. 580-619 (Sub)'
    WHEN b.FICO_SCORE < 680 THEN '3. 620-679 (Near Prime)'
    WHEN b.FICO_SCORE < 740 THEN '4. 680-739 (Prime)'
    ELSE                          '5. 740+ (Super Prime)'
  END AS FICO_BAND,`;
module.exports = {
  home: {
    url: 'index.html',
    css: '.site-header{position:absolute!important}',
    async go(r, p) {
      await r.hold(1.2);
      await r.scroll(600, 1.4);
      await r.rect('facts', '.facts');
      await r.hold(1.5);
      await r.scroll(430, 0.9);
      await r.rect('stageImg', '.hero__shot--back img');
      await r.hold(0.15);
    },
  },
  loanops: {
    url: P + 'loanops-control-plane.html',
    warm: 4,
    css: 'body{min-height:2600px!important}.site-footer{visibility:hidden}',
    async go(r, p) {
      await p.evaluate(() => scrollTo(0, 270));
      await r.hold(0.5);
      r.mark('pick');
      await r.click(p.locator('.case-item').nth(1), 0.55);
      await r.hold(0.3);
      r.mark('run');
      await r.click('.btn-primary', 0.45);
      await r.hold(3.2);
      r.mark('rec');
      await r.scroll(560, 0.9);
      await r.rect('cites', '.cite');
      await r.hold(1.3);
      r.mark('guard');
      await r.scroll(270, 0.55);
      await r.click('#tab-guardrails', 0.4);
      await r.hold(1.7);
      r.mark('back');
      await r.click('#tab-analyst', 0.35);
      await r.scroll(620, 0.6);
      r.mark('approve');
      await r.rect('approve', '.btn-green');
      await r.click('.btn-green', 0.45);
      await r.hold(1.1);
      r.mark('tamper');
      await r.rect('tamper', 'text=Tamper with the log');
      await r.click('text=Tamper with the log', 0.5);
      await r.hold(0.4);
      await r.scroll(270, 0.6);
      r.mark('verify');
      await r.rect('verify', 'text=Verify chain');
      await r.click('text=Verify chain', 0.45);
      await r.hold(2.2);
    },
  },
  refi: {
    url: P + 'refi-intelligence.html',
    warm: 5,
    async go(r, p) {
      await p
        .locator('button[aria-label*="ismiss"],button[aria-label*="lose"]')
        .first()
        .click({ timeout: 1500 })
        .catch(() => {});
      await r.hold(1.0);
      r.mark('cohort');
      await r.scroll(1500, 1.2);
      await r.rect('heat', '.cohort-wrap');
      await r.hold(1.8);
      r.mark('sim');
      await r.scroll(3310, 1.2);
      await r.hold(0.2);
      await slide(
        r,
        p,
        '.sim-slider >> nth=0',
        await p
          .locator('.sim-slider')
          .first()
          .evaluate((e) => +e.min + (e.max - e.min) * 0.25),
        1.1,
      );
      await r.hold(1.6);
    },
  },
  powerbi: {
    url: P + 'power-bi-dashboards.html',
    warm: 5,
    async go(r, p) {
      await r.hold(0.6);
      await r.click('text=QTD', 0.5);
      await r.hold(0.5);
      r.mark('reports');
      await r.scroll(740, 0.9);
      await r.hold(0.8);
      r.mark('viewer');
      await r.scroll(2060, 1.0);
      await r.click('#tab-vintage', 0.4);
      await r.hold(1.6);
    },
  },
  sql: {
    url: P + 'sql-playground.html',
    warm: 5,
    css: 'body{padding-bottom:500px!important}',
    async go(r, p) {
      await r.hold(0.5);
      await r.click('text=Loss curve by FICO band', 0.55);
      await r.hold(1);
      r.mark('type');
      await p.evaluate(() => {
        const cm = document.querySelector('.CodeMirror').CodeMirror;
        cm.setValue('');
        cm.focus();
      });
      await r.type(FICO, 150);
      await p
        .evaluate(() => {
          const cm = document.querySelector('.CodeMirror').CodeMirror;
          const q = CHALLENGES.find((c) => /Loss curve by FICO/.test(c.title));
          cm.setValue(q.solution.replace(/COUNT\(\*\)/, 'COUNT(1)') + '\n-- charge-offs by credit tier');
          cm.setCursor(cm.lineCount(), 0);
        })
        .catch((e) => console.log('sql set', e.message.slice(0, 100)));
      await r.hold(0.25);
      r.mark('run');
      await r.click('#btn-run', 0.45);
      await r.hold(0.5);
      r.mark('result');
      await r.scroll((await p.evaluate(() => scrollY)) + 700, 0.9);
      await r.rect('ok', 'text=1 of 21 solved');
      await r.hold(0.6);
      r.mark('chart');
      await r.click('#viz-chart', 0.4);
      await r.hold(2);
    },
  },
  snow: {
    url: P + 'Snowsight.html',
    warm: 6,
    async go(r, p) {
      await r.click('#templatesBtn', 0.45);
      await r.hold(0.35);
      await r.click('text=Monthly Order Cohorts', 0.45);
      await r.hold(0.3);
      r.mark('run');
      await r.click('#runBtn', 0.4);
      await r.hold(0.8);
      r.mark('chart');
      await r.click(p.locator('.result-tab').nth(1), 0.35);
      await r.hold(1.8);
    },
  },
  ops: {
    url: P + 'dashboard.html',
    theme: 'light',
    warm: 4,
    async go(r, p) {
      await r.hold(0.6);
      await r.click('text=30 Days', 0.5);
      await r.hold(0.7);
      await r.scroll(660, 0.9);
      await r.hold(1);
    },
  },
  collections: {
    url: P + 'collections-communication-hub.html',
    theme: 'light',
    async go(r, p) {
      const y = await p.evaluate(
        () => document.querySelector('#ccVerdict').closest('.lab').getBoundingClientRect().top + scrollY - 90,
      );
      await p.evaluate((y) => scrollTo(0, y), y);
      await r.hold(0.4);
      await r.move('#ccTime', 0.5);
      for (const t of ['13:00', '16:30', '19:45', '21:30']) {
        await set(p, '#ccTime', t);
        await r.hold(0.18);
      }
      await r.hold(0.5);
      await r.click('#ccLawyer', 0.4);
      await r.hold(1.2);
    },
  },
  credit: {
    url: P + 'credit-decision-engine.html',
    theme: 'light',
    async go(r, p) {
      const y = await p.evaluate(
        () => document.querySelector('#cutoffsVerdict').closest('.lab').getBoundingClientRect().top + scrollY - 60,
      );
      await p.evaluate((y) => scrollTo(0, y), y);
      await r.hold(0.4);
      await slide(r, p, '#approveAt', 760, 1.0);
      await r.hold(0.2);
      await slide(r, p, '#approveAt', 640, 1.0);
      await r.hold(0.8);
    },
  },
  fraud: {
    url: P + 'fraud-link-analysis.html',
    theme: 'light',
    async go(r, p) {
      await p.evaluate(() => scrollTo(0, 570));
      await r.hold(0.5);
      await r.click(p.locator('#network button').nth(1), 0.45);
      await r.hold(0.7);
      await r.click(p.locator('#network button').nth(0), 0.35);
      await r.hold(0.5);
      await r.click(p.locator('#network input[type=checkbox]').nth(2), 0.5);
      await r.hold(1.2);
    },
  },
  alerts: {
    url: P + 'fraud-alert-management.html',
    theme: 'light',
    async go(r, p) {
      await p.evaluate(() => scrollTo(0, 520));
      await r.hold(0.4);
      await slide(r, p, '#alert-score', 50, 0.9);
      await r.hold(0.2);
      await slide(r, p, '#alert-score', 84, 1.0);
      await r.hold(0.8);
    },
  },
  servicing: {
    url: P + 'servicing-loss-mitigation.html',
    theme: 'light',
    async go(r, p) {
      await p.evaluate(() => scrollTo(0, 740));
      await r.hold(0.4);
      await r.move('select[name=cut]', 0.5);
      await set(p, 'select[name=cut]', '75');
      await r.hold(0.6);
      await r.move('select[name=extend]', 0.35);
      await set(p, 'select[name=extend]', '36');
      await r.hold(1.3);
    },
  },
  education: {
    url: P + 'education-overview.html',
    theme: 'light',
    async go(r, p) {
      await p.evaluate(() => scrollTo(0, 300));
      await r.hold(0.4);
      await r.click(p.locator('.edu-group').nth(3), 0.55);
      await r.hold(0.5);
      await r.scroll(1330, 1);
      await r.hold(1);
    },
  },
  bankOn: {
    url: P + 'banking.html',
    vw: 390,
    vh: 844,
    dpr: 3,
    mobile: true,
    theme: 'light',
    warm: 3,
    async go(r, p) {
      await r.hold(0.8);
      await r.click('#onbNext', 0.4);
      await r.hold(1);
    },
  },
  bank: {
    url: P + 'banking.html',
    vw: 390,
    vh: 844,
    dpr: 3,
    mobile: true,
    theme: 'light',
    warm: 3,
    async go(r, p) {
      r.shot = false;
      await p.evaluate(() => finishOnboard());
      await r.warm(1);
      for (const k of '135791') {
        await p.keyboard.press(k);
        await r.warm(0.1);
      }
      await r.warm(1.5);
      r.shot = true;
      await r.hold(0.2);
      for (const k of '135791') {
        await p.keyboard.press(k);
        await r.hold(0.13);
      }
      r.mark('home');
      await r.hold(2.6);
      r.mark('scroll');
      await r.scroll(
        620,
        1.2,
        await p.evaluate(() => {
          const e = [...document.querySelectorAll('*')].find(
            (e) =>
              e.scrollHeight > e.clientHeight + 300 &&
              getComputedStyle(e).overflowY !== 'visible' &&
              e.offsetParent !== null &&
              e.clientHeight > 500,
          );
          if (e && !e.id) e.id = '__sc';
          return e ? '#' + e.id : null;
        }),
      );
      await r.hold(1.2);
    },
  },
  bankCards: {
    url: P + 'banking.html',
    vw: 390,
    vh: 844,
    dpr: 3,
    mobile: true,
    theme: 'light',
    warm: 3,
    async go(r, p) {
      r.shot = false;
      await p.evaluate(() => finishOnboard());
      await r.warm(1);
      for (let i = 0; i < 2; i++) {
        for (const k of '135791') {
          await p.keyboard.press(k);
          await r.warm(0.1);
        }
        await r.warm(1.5);
      }
      await r.warm(4);
      await p.evaluate(() => DEEP_LINKS.cards());
      await r.warm(1);
      r.shot = true;
      await r.hold(1.2);
      r.mark('lock');
      await r.click('#freezeBtn', 0.45);
      await r.hold(2.6);
    },
  },
};

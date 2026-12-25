const { chromium, SITE, FILM } = require('./common.js');
const fs = require('fs');
fs.mkdirSync('stills', { recursive: true });
const L =
  `index loanops-control-plane:d refi-intelligence:d power-bi-dashboards:d sql-playground:d Snowsight:d dashboard collections-toolkit credit-underwriting fraud-risk servicing-cexp education-overview cowork:d case-study:d the-builder:d ironlog:d for-hiring-managers:d compliance-matrix:d fraud-link-analysis:l:560 credit-decision-engine:l:300 collections-payment-processing:l:300 servicing-loss-mitigation:l:700 fraud-alert-management:l:500 education-dashboard credit-scoring mock-api:d css:d javascript:d cicd:d data-analytics collections-qa-dashboard sas-jobs platform-lab:d html:d fraud-real-time-monitoring servicing-support-portal`.split(
    ' ',
  );
(async () => {
  const b = await chromium.launch();
  let i = 0;
  await Promise.all(
    [0, 1].map(async () => {
      while (i < L.length) {
        const k = i++;
        const [f, t, y] = L[k].split(':');
        const c = await b.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
        await c.addInitScript(
          (t) => {
            localStorage.setItem('byheir-tour-seen', '1');
            localStorage.setItem('byheir-theme', t);
          },
          t === 'd' || f === 'index' ? 'dark' : 'light',
        );
        const p = await c.newPage();
        try {
          await p.goto(SITE + (f === 'index' ? 'index' : 'pages/' + f) + '.html');
          await p.addStyleTag({ content: '.demo-back,.tour-prompt{display:none!important}' });
          await p.waitForTimeout(3500);
          if (y) await p.evaluate((y) => scrollTo(0, y), +y);
          await p.waitForTimeout(500);
          await p.screenshot({ path: `stills/${String(k).padStart(2, '0')}.jpg`, type: 'jpeg', quality: 90 });
        } catch (e) {
          console.log(f, e.message.slice(0, 80));
        }
        await c.close();
      }
    }),
  );
  await b.close();
})();

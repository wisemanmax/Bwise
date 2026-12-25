// Small timeline library. Everything on screen is a pure function of t, so any frame can be drawn in any order.
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x),
  lerp = (a, b, k) => a + (b - a) * k;
const E = {
  lin: (k) => k,
  io: (k) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2),
  io5: (k) => (k < 0.5 ? 16 * k ** 5 : 1 - (-2 * k + 2) ** 5 / 2),
  o: (k) => 1 - (1 - k) ** 3,
  ox: (k) => (k >= 1 ? 1 : 1 - 2 ** (-10 * k)),
  ix: (k) => (k <= 0 ? 0 : 2 ** (10 * k - 10)),
  i: (k) => k * k * k,
  back: (k) => 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2,
  sin: (k) => 0.5 - Math.cos(Math.PI * k) / 2,
};
const pr = (t, a, b, e = 'io') => E[e](clamp((t - a) / (b - a)));
// keys: [time, {props}, ease-into-this-key]; missing props carry over
function track(t, keys) {
  let acc = {};
  const full = keys.map(([a, p, e]) => [a, (acc = { ...acc, ...p }), e || 'io']);
  if (t <= full[0][0]) return full[0][1];
  for (let i = 1; i < full.length; i++) {
    const [b, q, e] = full[i],
      [a, p] = full[i - 1];
    if (t <= b) {
      const k = pr(t, a, b, e),
        o = {};
      for (const n in q) o[n] = typeof q[n] === 'number' ? lerp(p[n] ?? q[n], q[n], k) : q[n];
      return o;
    }
  }
  return full[full.length - 1][1];
}
const lin = (t, keys) => {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++)
    if (t <= keys[i][0]) {
      const [a, x] = keys[i - 1],
        [b, y] = keys[i];
      return lerp(x, y, (t - a) / (b - a));
    }
  return keys[keys.length - 1][1];
};
const rnd = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const el = (tag, cls, parent, html) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  (parent || document.getElementById('stage')).appendChild(e);
  return e;
};
const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, at, parent) => {
  const e = document.createElementNS(NS, tag);
  for (const k in at) e.setAttribute(k, at[k]);
  parent && parent.appendChild(e);
  return e;
};

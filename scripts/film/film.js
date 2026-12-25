const Q = new URLSearchParams(location.search);
const PORT = Q.get('port') === '1';
const DIR = Q.get('dir') || 'clips/';
const W = PORT ? 1080 : 1920,
  H = PORT ? 1920 : 1080,
  CX = W / 2,
  CY = H / 2;
const S = document.getElementById('stage');
S.style.width = W + 'px';
S.style.height = H + 'px';
const T = {
  open: 0,
  drop: 4,
  home: 8,
  loan: 14,
  cow: 30,
  refi: 37,
  pbi: 43,
  sql: 48,
  snow: 55.5,
  bank: 60.5,
  suites: 71,
  ops: 83.5,
  prod: 88,
  end: 92.5,
  stop: 99,
};
const jobs = [];
let META = {};
// ---------- backdrop
const bg = el('div', 'full', S);
const blobs = [0, 1, 2].map(() => el('div', 'blob', bg));
const floor = el('div', '', S);
floor.id = 'floor';
const COL = [
  [0, ['#ff6a3d', '#7a2410', '#23150f']],
  [14, ['#00d9f5', '#0b4a66', '#1a1033']],
  [30, ['#ff6a3d', '#5b1d6e', '#0b2b45']],
  [37, ['#00d9f5', '#0a5a4c', '#3a2c05']],
  [43, ['#f2c811', '#1d4ed8', '#101a3a']],
  [48, ['#00f5a0', '#0b5d6b', '#05251c']],
  [55.5, ['#29b5e8', '#114a8a', '#0a1a30']],
  [60.5, ['#3d5afe', '#7c3aed', '#0ea5b7']],
  [71, ['#3d5afe', '#7c3aed', '#0ea5b7']],
  [88, ['#ff6a3d', '#1a7f64', '#40210f']],
  [92.5, ['#ff6a3d', '#7a2410', '#23150f']],
];
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, k) => {
  a = hex(a);
  b = hex(b);
  return a.map((x, i) => Math.round(lerp(x, b[i], k))).join();
};
function backdrop(t) {
  let i = COL.length - 1;
  while (i && COL[i][0] > t) i--;
  const k = i ? pr(t, COL[i][0] - 0.5, COL[i][0] + 0.7) : 1,
    A = (COL[i - 1] || COL[i])[1],
    B = COL[i][1];
  const P = [
    [0.82, 0.1, 1, 0.34],
    [0.12, 0.95, 1.1, 0.42],
    [0.5, 0.5, 1.3, 0.45],
  ];
  blobs.forEach((b, j) => {
    const [x, y, s, o] = P[j];
    const c = mix(A[j], B[j], k);
    b.style.background = `radial-gradient(closest-side,rgba(${c},${o}),rgba(${c},${o * 0.45}) 45%,transparent)`;
    b.style.transform = `translate(${W * (x + 0.06 * Math.sin(t * 0.45 + j * 2))}px,${H * (y + 0.07 * Math.cos(t * 0.38 + j))}px) scale(${s})`;
  });
  const f = track(t, [
    [0, { o: 0 }],
    [T.drop, { o: 0 }],
    [T.drop + 1, { o: 0.9 }],
    [T.suites, { o: 0.9 }],
    [T.suites + 0.5, { o: 0 }],
    [T.prod, { o: 0 }],
    [T.prod + 0.6, { o: 0.9 }],
    [T.stop, { o: 0.8 }],
  ]);
  floor.style.opacity = f.o;
  floor.style.transform = `perspective(700px) rotateX(62deg) translateY(${(t * 46) % 120}px)`;
}
// ---------- frames
const frames = {};
function frame(id, clip, url, o = {}) {
  const ph = !!o.phone;
  const e = el('div', 'fr' + (ph ? ' ph' : ''), S);
  const bar = ph ? 0 : 40;
  if (!ph) el('div', 'bar', e, `<i></i><i></i><i></i><span>${url}</span>`);
  const f = (frames[id] = { e, clip, bar, ph, id });
  if (o.img) {
    const im = el('img', '', e);
    im.src = o.img;
    f.vw = o.vw;
    f.vh = o.vh;
    im.style.cssText = `width:${o.vw}px;height:${o.vh}px`;
    f.m = null;
  } else {
    const m = META[clip];
    f.vw = m.vw;
    f.vh = m.vh;
    f.m = m;
    f.cv = el('canvas', '', e);
    f.cv.width = m.vw * 2;
    f.cv.height = m.vh * 2;
    f.cv.style.cssText = `width:${m.vw}px;height:${m.vh}px`;
    f.cx = f.cv.getContext('2d');
    f.cx.imageSmoothingQuality = 'high';
  }
  e.style.width = f.vw + 'px';
  e.style.height = f.vh + bar + 'px';
  f.sheen = el('div', 'sheen', e);
  f.sv = svg('svg', { class: 'ov', width: f.vw, height: f.vh }, e);
  f.boxes = [];
  if (!o.img) {
    f.cur = svg('g', {}, f.sv);
    f.rip = svg('circle', { r: 1, fill: 'none', stroke: '#ff6a3d' }, f.sv);
    if (ph) {
      svg('circle', { r: 19, fill: 'rgba(20,22,30,.28)', stroke: 'rgba(255,255,255,.9)', 'stroke-width': 2 }, f.cur);
    } else
      svg(
        'path',
        {
          d: 'M2 1 L2 21 L7.2 16.4 L10.6 24.4 L14.3 22.8 L10.9 15 L18 14.6 Z',
          fill: '#fff',
          stroke: '#0a0b0e',
          'stroke-width': 1.6,
          'stroke-linejoin': 'round',
        },
        f.cur,
      );
  }
  return f;
}
function box(id, r, a, b, pad = 8, color = '#ff6a3d') {
  const f = frames[id];
  const g = svg(
    'rect',
    {
      x: r[0] - pad,
      y: r[1] - pad,
      width: r[2] + 2 * pad,
      height: r[3] + 2 * pad,
      rx: 10,
      fill: 'rgba(255,106,61,.06)',
      stroke: color,
      'stroke-width': 2.5,
      pathLength: 1,
      'stroke-dasharray': 1,
    },
    f.sv,
  );
  f.boxes.push({ g, a, b });
}
function hide(id) {
  const f = frames[id];
  f.e.style.display = 'none';
}
// p: fx,fy focus in page px · vw page px across the stage · sx,sy stage point · rx,ry,rz · o · blur · z order
function show(id, t, p, src) {
  const f = frames[id];
  if (!p || p.o <= 0.003) {
    hide(id);
    return;
  }
  const e = f.e;
  e.style.display = '';
  const z = p.zoom ?? W / p.vw,
    fx = p.fx ?? f.vw / 2,
    fy = (p.fy ?? f.vh / 2) + f.bar;
  const sx = p.sx ?? CX,
    sy = p.sy ?? CY;
  e.style.transformOrigin = `${fx}px ${fy}px`;
  e.style.transform = `translate(${sx - fx}px,${sy - fy}px) perspective(${2600 / z}px) scale(${z}) rotateX(${p.rx || 0}deg) rotateY(${p.ry || 0}deg) rotateZ(${p.rz || 0}deg)`;
  e.style.opacity = p.o ?? 1;
  e.style.zIndex = p.zi ?? 10;
  e.style.filter = p.blur > 0.4 ? `blur(${p.blur / z}px)` : '';
  e.style.clipPath = p.clip || '';
  f.sheen.style.transform = `translateX(${(p.ry || 0) * 2.2 + (p.sh || 0) * 100 - 15}%)`;
  f.sheen.style.opacity = Math.min(1, Math.abs(p.ry || 0) / 10 + (p.sh ? 1 : 0));
  for (const b of f.boxes) {
    const k = pr(t, b.a, b.a + 0.55, 'io'),
      q = 1 - pr(t, b.b - 0.25, b.b, 'lin');
    b.g.setAttribute('stroke-dashoffset', 1 - k);
    b.g.style.opacity = t < b.a || t > b.b ? 0 : q;
    b.g.setAttribute('stroke-width', 4 / z);
  }
  if (f.m) {
    const s = clamp(src, 0, (f.m.n - 1) / f.m.fps),
      n = Math.round(s * f.m.fps);
    f.want = n;
    const c = s * f.m.fps,
      i = Math.floor(c),
      A = f.m.cursor[i],
      B = f.m.cursor[Math.min(f.m.n - 1, i + 1)],
      k = c - i;
    const x = lerp(A[0], B[0], k),
      y = lerp(A[1], B[1], k),
      cs = ((f.ph ? 1 : 1.9) / z) * (PORT ? 1.15 : 1);
    let dn = -1;
    for (let j = i; j > Math.max(0, i - f.m.fps * 0.45); j--)
      if (f.m.cursor[j][2]) {
        dn = j;
      }
    let pressed = A[2];
    f.cur.setAttribute('transform', `translate(${x},${y}) scale(${f.ph ? (pressed ? 0.85 : 1) : cs * (pressed ? 0.85 : 1)})`);
    f.cur.style.opacity = f.ph ? (dn >= 0 ? 1 : 0) : (p.cur ?? 1);
    if (dn >= 0) {
      const k = (c - dn) / (f.m.fps * 0.45),
        C = f.m.cursor[dn];
      f.rip.setAttribute('cx', C[0]);
      f.rip.setAttribute('cy', C[1]);
      f.rip.setAttribute('r', (6 + 60 * E.o(k)) / (f.ph ? 1.6 : z));
      f.rip.setAttribute('stroke-width', (5 * (1 - k)) / z);
      f.rip.style.opacity = 1 - k;
    } else f.rip.style.opacity = 0;
    if (f.have !== n)
      jobs.push(
        (async () => {
          const r = await fetch(`${DIR}${f.clip}/${String(n).padStart(5, '0')}.jpg`);
          const b = await createImageBitmap(await r.blob());
          f.cx.drawImage(b, 0, 0, f.cv.width, f.cv.height);
          b.close();
          f.have = n;
        })(),
      );
  }
}
// ---------- captions
const caps = [];
function cap(a, b, o) {
  const e = el('div', 'cap' + (o.lt ? ' lt' : ''), S);
  if (o.k) el('div', 'k', e, o.k);
  const ws = [];
  const L = PORT && o.pl ? o.pl : o.l;
  for (const line of L) {
    const l = el('span', 'l', e);
    l.style.fontSize = (PORT ? o.ps || o.s * 0.92 : o.s) + 'px';
    l.style.lineHeight = 1.02;
    if (o.c) l.style.textAlign = 'center';
    let em = false;
    for (let w of line.split(' ')) {
      if (w[0] === '*') {
        em = true;
        w = w.slice(1);
      }
      const end = w.endsWith('*');
      if (end) w = w.slice(0, -1);
      const x = el('span', 'w', l);
      const y = el(em ? 'em' : 'b', '', x, w);
      if (em) {
        y.style.display = 'inline-block';
      }
      ws.push(y);
      if (end) em = false;
    }
  }
  const sub = (o.sub || []).map((x, i) => {
    const d = el('div', 'sb', e, x);
    if (!i) d.style.marginTop = '34px';
    return d;
  });
  e.style.zIndex = 60;
  caps.push({ e, a, b, o, ws, sub, k: e.querySelector('.k') });
}
let CLEAN = false;
function captions(t) {
  let scr = 0;
  for (const c of caps) {
    const on = !CLEAN && t >= c.a - 0.05 && t <= c.b + 0.4;
    c.e.style.display = on ? '' : 'none';
    if (!on) continue;
    const { o } = c;
    c.ws.forEach((w, i) => {
      const k = pr(t, c.a + i * 0.055, c.a + i * 0.055 + 0.75, 'ox'),
        q = pr(t, c.b - 0.05 + i * 0.015, c.b + 0.3 + i * 0.015, 'i');
      w.style.transform = `translateY(${115 * (1 - k) - 115 * q}%) rotate(${6 * (1 - k)}deg)`;
    });
    const q = 1 - pr(t, c.b, c.b + 0.3, 'lin');
    if (c.k) {
      c.k.style.opacity = pr(t, c.a, c.a + 0.4, 'lin') * q;
      c.k.style.letterSpacing = lerp(0.3, 0.06, pr(t, c.a, c.a + 0.9, 'ox')) + 'em';
    }
    c.sub.forEach((x, i) => {
      x.style.opacity = pr(t, c.a + 0.6 + i * 0.25, c.a + 1.1 + i * 0.25, 'lin') * q;
      x.style.transform = `translateX(${(1 - pr(t, c.a + 0.6 + i * 0.25, c.a + 1.3 + i * 0.25, 'ox')) * -40}px)`;
    });
    const w = c.w || (c.w = c.e.offsetWidth),
      h = c.h || (c.h = c.e.offsetHeight);
    let x, y;
    const M = PORT ? 70 : 120;
    const d = (t - c.a) * (o.drift ?? 5);
    if (o.at === 'c') {
      x = CX - w / 2;
      y = (o.y ?? CY) - h / 2;
      const s = 1 + (t - c.a) * 0.012;
      c.e.style.transform = `translate(${x}px,${y}px) scale(${s})`;
    } else if (o.at === 'l') {
      x = M;
      y = PORT ? 250 : CY - h / 2 + (o.dy || 0);
      c.e.style.transform = `translate(${x + d}px,${y}px)`;
    } else {
      x = M - 20;
      y = PORT ? 230 : H - h - 84;
      c.e.style.transform = `translate(${x + d}px,${y}px)`;
      scr = Math.max(scr, pr(t, c.a - 0.2, c.a + 0.35, 'lin') * (1 - pr(t, c.b, c.b + 0.35, 'lin')));
    }
  }
  scrim.style.opacity = scr;
  const si = Math.floor((t - T.suites + 0.2) / SD);
  const col =
    si >= 0 && si < 5 && t < T.ops
      ? hex(SU[si][2])
          .map((v) => Math.round(v * 0.2))
          .join()
      : '6,7,9';
  if (scrim._c !== col) {
    scrim._c = col;
    scrim.style.background = `linear-gradient(${PORT ? '180deg' : '0deg'},rgba(${col},.95),rgba(${col},.8) 17%,rgba(${col},.34) 34%,transparent 47%)`;
  }
}
const scrim = el('div', 'full', S);
scrim.style.cssText += `;z-index:55;background:linear-gradient(${PORT ? '180deg' : '0deg'},rgba(6,7,9,.94),rgba(6,7,9,.72) 17%,rgba(6,7,9,.25) 34%,transparent 46%)`;
// ---------- wall of pages
const wall = el('div', '', S);
wall.style.cssText = 'left:0;top:0;width:0;height:0;transform-style:preserve-3d;z-index:5';
const tiles = [];
const ORDER = [
  13, 7, 28, 1, 22, 30, 9, 3, 19, 2, 8, 5, 18, 25, 11, 20, 4, 0, 6, 21, 14, 26, 10, 15, 23, 12, 17, 29, 24, 16, 33, 27, 35, 34,
  31,
];
ORDER.forEach((n, i) => {
  const e = el('div', 'tile', wall);
  const im = el('img', '', e);
  im.src = `stills/${String(n).padStart(2, '0')}.jpg`;
  tiles.push({ e, c: (i % 7) - 3, r: Math.floor(i / 7) - 2, i });
});
function drawWall(t, p) {
  if (!p || p.o <= 0.003) {
    wall.style.display = 'none';
    return;
  }
  wall.style.display = '';
  wall.style.opacity = p.o;
  wall.style.zIndex = p.zi ?? 5;
  wall.style.transform = `translate(${CX}px,${CY}px) perspective(1900px) translateZ(${p.z}px) rotateX(${p.rx}deg) rotateY(${p.ry}deg) rotateZ(${p.rz}deg) translate(${p.x}px,${p.y}px)`;
  for (const q of tiles) {
    const d = Math.hypot(q.c, q.r) * 0.09 + rnd(q.i) * 0.25,
      k = pr(t, p.a + d, p.a + d + 1.25, 'ox'),
      a = q.c * (p.curve ?? 9) * k;
    const X = q.c * 690,
      Y = q.r * 450;
    const w = Math.sin(t * 1.1 + q.c * 0.7 + q.r) * 10;
    q.e.style.transform = `translate(-320px,-200px) translate3d(${lerp(X * 2.6 + (rnd(q.i + 9) - 0.5) * 2600, X, k)}px,${lerp(Y * 2.6 + (rnd(q.i + 5) - 0.5) * 1800, Y, k)}px,${lerp(1500 + rnd(q.i) * 1400, (Math.abs(q.c) ** 2 * 34 * (p.curve ?? 9)) / 9 + w, k)}px) rotateY(${-a + (1 - k) * 140 * (rnd(q.i + 2) - 0.5)}deg) rotateX(${(1 - k) * 160 * (rnd(q.i + 3) - 0.5)}deg)`;
    q.e.style.opacity = clamp(k * 3);
  }
}
// ---------- Cowork diagram
const cow = svg('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}` }, S);
cow.style.cssText = 'left:0;top:0;z-index:12';
const LN = [0, 1, 2, 3, 4];
const LY = PORT ? (i) => 860 + i * 130 : (i) => 310 + i * 125,
  GX = PORT ? 690 : 1290,
  GY = PORT ? 1120 : 560,
  MX = PORT ? 930 : 1660;
const lanes = LN.map((i) =>
  svg(
    'path',
    {
      d: `M${PORT ? -20 : -20} ${LY(i)} H${GX - (PORT ? 300 : 460)} C${GX - (PORT ? 170 : 240)} ${LY(i)},${GX - (PORT ? 170 : 240)} ${GY},${GX - 90} ${GY}`,
      fill: 'none',
      stroke: 'rgba(236,234,227,.28)',
      'stroke-width': 2.5,
      pathLength: 1,
      'stroke-dasharray': 1,
    },
    cow,
  ),
);
const out = svg(
  'path',
  {
    d: `M${GX + 90} ${GY} H${MX - 60}`,
    fill: 'none',
    stroke: 'rgba(236,234,227,.28)',
    'stroke-width': 2.5,
    pathLength: 1,
    'stroke-dasharray': 1,
  },
  cow,
);
const dots = [];
for (let i = 0; i < 15; i++) dots.push(svg('circle', { r: 9, fill: '#ff6a3d' }, cow));
const votes = [-1, 0, 1].map((k) => {
  const g = svg('g', {}, cow);
  const y = GY + k * (PORT ? 150 : 165);
  return {
    g,
    y,
    ring: svg(
      'circle',
      { cx: GX, cy: y, r: PORT ? 52 : 58, fill: '#101116', stroke: 'rgba(236,234,227,.35)', 'stroke-width': 3 },
      g,
    ),
    arc: svg(
      'circle',
      {
        cx: GX,
        cy: y,
        r: PORT ? 52 : 58,
        fill: 'none',
        stroke: '#5fd99a',
        'stroke-width': 6,
        pathLength: 1,
        'stroke-dasharray': 1,
        transform: `rotate(-90 ${GX} ${y})`,
      },
      g,
    ),
    tick: svg(
      'path',
      {
        d: `M${GX - 22} ${y + 2} l15 16 l30 -34`,
        fill: 'none',
        stroke: '#5fd99a',
        'stroke-width': 8,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        pathLength: 1,
        'stroke-dasharray': 1,
      },
      g,
    ),
    x: svg(
      'path',
      {
        d: `M${GX - 18} ${y - 18} l36 36 M${GX + 18} ${y - 18} l-36 36`,
        fill: 'none',
        stroke: '#ff5a4d',
        'stroke-width': 8,
        'stroke-linecap': 'round',
      },
      g,
    ),
  };
});
const merge = svg('g', {}, cow);
svg('circle', { cx: MX, cy: GY, r: 60, fill: '#101116', stroke: 'rgba(236,234,227,.35)', 'stroke-width': 3 }, merge);
const mfill = svg('circle', { cx: MX, cy: GY, r: 60, fill: '#5fd99a' }, merge);
const mt = svg(
  'text',
  { x: MX, y: GY + 108, 'text-anchor': 'middle', fill: '#b9b7af', 'font-family': 'JetBrains Mono', 'font-size': PORT ? 22 : 24 },
  merge,
);
const mring = svg('circle', { cx: MX, cy: GY, r: 60, fill: 'none', stroke: '#5fd99a' }, merge);
const vlab = svg(
  'text',
  {
    x: GX,
    y: GY + (PORT ? 285 : 300),
    'text-anchor': 'middle',
    fill: '#b9b7af',
    'font-family': 'JetBrains Mono',
    'font-size': PORT ? 22 : 24,
  },
  cow,
);
vlab.textContent = 'three reviewer agents';
const llab = svg(
  'text',
  {
    x: PORT ? 70 : 120,
    y: LY(4) + (PORT ? 70 : 70),
    fill: '#b9b7af',
    'font-family': 'JetBrains Mono',
    'font-size': PORT ? 22 : 24,
  },
  cow,
);
llab.textContent = 'five lanes: spec → build';
const lens = lanes.map((l) => l.getTotalLength());
function cowork(t) {
  const a = T.cow;
  const on = t > a - 0.1 && t < T.refi + 0.7;
  cow.style.display = on ? '' : 'none';
  if (!on) return;
  const o = pr(t, a + 0.1, a + 0.5, 'lin');
  cow.style.opacity = o * (1 - pr(t, T.refi + 0.05, T.refi + 0.45, 'lin'));
  const zoom = track(t, [
    [a, { s: 1.18, x: -60 }],
    [a + 3, { s: 1, x: 0 }, 'o'],
    [T.refi - 0.6, { s: 1.04, x: -20 }],
    [T.refi + 0.4, { s: 3.2, x: 0 }, 'ix'],
  ]);
  cow.style.transformOrigin = `${MX}px ${GY}px`;
  cow.style.transform = `translateX(${zoom.x}px) scale(${zoom.s})`;
  lanes.forEach((l, i) => l.setAttribute('stroke-dashoffset', 1 - pr(t, a + 0.2 + i * 0.07, a + 1.2 + i * 0.07, 'io')));
  out.setAttribute('stroke-dashoffset', 1 - pr(t, a + 1, a + 1.6));
  // two rounds: all three yes, then one no
  const R = [
    [a + 1.9, [1, 1, 1]],
    [a + 4.4, [1, 1, 0]],
  ];
  const r = t < R[1][0] - 0.25 ? 0 : 1,
    [b, v] = R[r];
  votes.forEach((q, i) => {
    const k = pr(t, b + i * 0.28, b + i * 0.28 + 0.35, 'o'),
      s = pr(t, a + 0.9 + i * 0.1, a + 1.5 + i * 0.1, 'back');
    q.g.style.transformOrigin = `${GX}px ${q.y}px`;
    q.g.style.transform = `scale(${s})`;
    const c = v[i] ? '#5fd99a' : '#ff5a4d';
    q.arc.setAttribute('stroke', c);
    q.arc.setAttribute('stroke-dashoffset', 1 - k);
    q.tick.style.opacity = v[i] && k > 0 ? 1 : 0;
    q.tick.setAttribute('stroke-dashoffset', 1 - k);
    q.x.style.opacity = v[i] ? 0 : k;
  });
  const yes = pr(t, R[0][0] + 0.95, R[0][0] + 1.35, 'back') * (1 - pr(t, R[1][0] - 0.3, R[1][0] - 0.05));
  const no = pr(t, R[1][0] + 0.95, R[1][0] + 1.2);
  mfill.setAttribute('r', 60 * Math.max(yes, no));
  mfill.setAttribute('fill', no > 0 ? '#ff5a4d' : '#5fd99a');
  mt.textContent = no > 0 ? 'not merged' : yes > 0.05 ? 'merged' : 'merge';
  const rk = pr(t, R[0][0] + 1, R[0][0] + 1.9, 'o');
  mring.setAttribute('r', 60 + 130 * rk);
  mring.setAttribute('stroke-width', 10 * (1 - rk));
  mring.style.opacity = rk > 0 && rk < 1 ? 1 : 0;
  merge.style.opacity = pr(t, a + 1.1, a + 1.6);
  vlab.style.opacity = pr(t, a + 1.4, a + 1.9);
  llab.style.opacity = pr(t, a + 0.8, a + 1.3);
  dots.forEach((d, i) => {
    const l = i % 5,
      u = (t - a - 0.9) * 0.42 - (i / 15) * 1 - rnd(i) * 0.12;
    const k = ((u % 1) + 1) % 1;
    const show = u > 0 && !(no > 0 && k > 0.97);
    const p = lanes[l].getPointAtLength(lens[l] * clamp(k));
    d.setAttribute('cx', p.x);
    d.setAttribute('cy', p.y);
    d.setAttribute('r', 7 + 3 * Math.sin(k * 3.14));
    d.style.opacity = show ? Math.min(1, k * 8, (1 - k) * 8) : 0;
  });
}
// ---------- strips: the audit view tears into five lanes
const strips = LN.map(() => {
  const c = el('canvas', '', S);
  c.width = W;
  c.height = Math.ceil(H / 5);
  c.style.cssText = 'left:0;top:0;z-index:20';
  return c;
});
function tear(t) {
  const a = T.cow - 0.35,
    b = T.cow + 0.75;
  const on = t >= a && t < b;
  strips.forEach((c, i) => {
    c.style.display = on ? '' : 'none';
    if (!on) return;
    const k = pr(t, a + i * 0.05, b - 0.2 + i * 0.05, 'ix'),
      j = t < a + 0.25 ? Math.sin(t * 90 + i * 2) * 14 * (1 - k) : 0;
    c.style.transform = `translate(${(i % 2 ? 1 : -1) * k * W * 1.15 + j}px,${(i * H) / 5}px) skewX(${(i % 2 ? -1 : 1) * k * 24}deg)`;
  });
}
// ---------- phones, products
const sleep0 = 0;
// ---------- suites
const SU = [
  ['collections', 'Collections', '#3a41d6', 'Can we contact them *right now?*', 'byheir.com/pages/collections-communication-hub'],
  ['credit', 'Credit', '#17683f', 'Where should the *cutoff sit?*', 'byheir.com/pages/credit-decision-engine'],
  ['fraud', 'Fraud', '#a8261b', 'Who is *connected to whom?*', 'byheir.com/pages/fraud-link-analysis'],
  ['servicing', 'Servicing', '#6d35c9', 'What does relief *really cost?*', 'byheir.com/pages/servicing-loss-mitigation'],
  ['education', 'Training', '#0f6482', 'Who still has *work to finish?*', 'byheir.com/pages/education-overview'],
];
const panels = SU.map((s, i) => {
  const e = el('div', 'full', S);
  e.style.background = `radial-gradient(120% 120% at 80% 0%,color-mix(in srgb,${s[2]},white 16%),${s[2]} 45%,color-mix(in srgb,${s[2]},black 38%))`;
  e.style.zIndex = 30 + i;
  const g = el('div', 'giant', e, s[1]);
  g.style.position = 'absolute';
  g.style.fontSize = (PORT ? 430 : 560) + 'px';
  return { e, g };
});
const blinds = SU.map((s, i) => {
  const e = el('div', '', S);
  e.style.cssText = `left:${i * 20}%;top:0;width:20.1%;height:100%;z-index:46;background:${s[2]}`;
  return e;
});
const cream = el('div', 'full', S);
cream.style.cssText += ';background:radial-gradient(120% 90% at 80% 0%,#fffaf1,#efe9dd 60%,#ded6c6);z-index:44';
const SD = 2.5;
function suites(t) {
  SU.forEach((s, i) => {
    const a = T.suites + i * SD,
      b = a + SD;
    const on = t >= a - 0.45 && t < b + 0.35;
    const p = panels[i];
    p.e.style.display = on ? '' : 'none';
    if (!on) {
      hide(s[0]);
      return;
    }
    const k = pr(t, a - 0.42, a + 0.18, 'io5');
    const dir = i % 4;
    const c = 100 * (1 - k);
    p.e.style.clipPath =
      k >= 1
        ? ''
        : dir === 0
          ? `polygon(0 ${c * 1.3}%,100% ${c * 1.3 - 30 * (1 - k)}%,100% 130%,0 130%)`
          : dir === 1
            ? `polygon(${c * 1.3}% 0,130% 0,130% 100%,${c * 1.3 - 25 * (1 - k)}% 100%)`
            : dir === 2
              ? `polygon(0 -30%,100% -30%,100% ${130 - c * 1.3}%,0 ${130 - c * 1.3 - 30 * (1 - k)}%)`
              : `polygon(-30% 0,${130 - c * 1.3}% 0,${130 - c * 1.3 - 25 * (1 - k)}% 100%,-30% 100%)`;
    p.g.style.transform = `translate(${lerp(PORT ? 40 : 60, PORT ? -420 : -330, (t - a + 0.4) / (SD + 0.8)) * (i % 2 ? -1 : 1) + (i % 2 ? (PORT ? -700 : -220) : 0)}px,${PORT ? 170 : -70}px)`;
    const sg = i % 2 ? -1 : 1;
    const q = track(
      t,
      PORT
        ? [
            [
              a - 0.3,
              { fx: 640, fy: 400, vw: 1180, sx: CX + sg * 900, sy: H * 0.6, ry: -50 * sg, rx: 8, rz: 3 * sg, o: 1, zi: 30 + i },
            ],
            [a + 0.45, { vw: 1000, sx: CX, ry: -10 * sg, rx: 4, rz: 0 }, 'ox'],
            [b - 0.35, { vw: 820, ry: -3 * sg, rx: 1 }, 'sin'],
            [b + 0.2, { vw: 760 }, 'lin'],
          ]
        : [
            [
              a - 0.3,
              { fx: 640, fy: 400, vw: 1700, sx: CX + sg * 1500, sy: CY + 30, ry: -60 * sg, rx: 8, rz: 4 * sg, o: 1, zi: 30 + i },
            ],
            [a + 0.45, { vw: 1640, sx: CX + sg * 120, ry: -15 * sg, rx: 6, rz: 0.5 * sg }, 'ox'],
            [b - 0.35, { vw: 1330, sx: CX + sg * 40, ry: -4 * sg, rx: 2, rz: 0 }, 'sin'],
            [b + 0.2, { vw: 1260 }, 'lin'],
          ],
    );
    const m = META[s[0]],
      len = (m.n - 1) / m.fps;
    show(
      s[0],
      t,
      q,
      lin(t, [
        [a + 0.05, 0.2],
        [b + 0.1, len],
      ]),
    );
  });
}
// ---------- hud, flash, grain
const hud = el('div', '', S, '<span><span class="d"></span>Byheir Wise</span><span id="ch"></span>');
hud.id = 'hud';
hud.style.zIndex = 70;
const ch = hud.querySelector('#ch');
const CH = [
  [T.home, 'The homepage'],
  [T.loan, 'LoanOps Control Plane'],
  [T.cow, 'Cowork'],
  [T.refi, 'Refi Intelligence'],
  [T.pbi, 'Power BI workspace'],
  [T.sql, 'SQL Playground'],
  [T.snow, 'Snowsight'],
  [T.bank, 'Meridian banking app'],
  [T.suites, 'Five operations suites'],
  [T.ops, 'Operations dashboard'],
  [T.prod, 'In production'],
];
const flash = el('div', 'full', S);
flash.style.zIndex = 65;
const vig = el('div', 'full', S);
vig.style.cssText += ';z-index:64;background:radial-gradient(75% 75% at 50% 50%,transparent 60%,rgba(0,0,0,.42))';
const grain = el('canvas', 'full', S);
grain.width = W;
grain.height = H;
grain.style.zIndex = 66;
grain.style.opacity = 0.045;
grain.style.mixBlendMode = 'overlay';
{
  const g = grain.getContext('2d'),
    d = g.createImageData(W, H);
  let s = 7;
  for (let i = 0; i < d.data.length; i += 4) {
    s = (s * 16807) % 2147483647;
    const v = s % 256;
    d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
    d.data[i + 3] = 255;
  }
  g.putImageData(d, 0, 0);
}
const dot = el('div', '', S);
dot.style.cssText =
  'left:0;top:0;width:26px;height:26px;margin:-13px;border-radius:50%;background:#ff6a3d;box-shadow:0 0 60px 10px rgba(255,106,61,.6);z-index:62';
function furniture(t) {
  let i = -1;
  while (i + 1 < CH.length && CH[i + 1][0] <= t + 0.1) i++;
  hud.style.opacity = (CLEAN ? 0 : 1) * pr(t, T.home + 1.9, T.home + 2.5) * (1 - pr(t, T.end - 0.2, T.end + 0.3));
  if (i >= 0) {
    const k = pr(t, CH[i][0] - 0.1, CH[i][0] + 0.4, 'o');
    ch.textContent = CH[i][1];
    ch.style.display = 'inline-block';
    ch.style.transform = `translateY(${(1 - k) * -22}px)`;
    ch.style.opacity = k;
  }
  const dark = t > T.ops + 0.1 && t < T.prod - 0.1;
  vig.style.opacity = dark ? 0.25 : 1;
  const F = [
    [T.drop, 0.5, '255,190,160', 0.6],
    [T.loan, 0.25, '180,245,255', 0.4],
    [META.loanF, 0.5, '255,60,50', 0.6],
    [T.refi + 0.35, 0.2, '160,255,220', 0.4],
    [T.end + 0.1, 0.35, '255,190,160', 0.6],
  ];
  let c = 'transparent';
  for (const [a, o, rgb, d] of F) if (t >= a && t < a + d) c = `rgba(${rgb},${o * (1 - (t - a) / d) ** 2})`;
  flash.style.background = c;
}
// ---------- the edit
let A;
function build() {
  const m = META;
  const F = [
    ['home', 'home', 'byheir.com'],
    ['loan', 'loanops', 'byheir.com/pages/loanops-control-plane'],
    ['refi', 'refi', 'byheir.com/pages/refi-intelligence'],
    ['pbi', 'powerbi', 'byheir.com/pages/power-bi-dashboards'],
    ['sql', 'sql', 'byheir.com/pages/sql-playground'],
    ['snow', 'snow', 'byheir.com/pages/Snowsight'],
    ['ops', 'ops', 'byheir.com/pages/dashboard'],
    ...SU.map((s) => [s[0], s[0], s[4]]),
  ];
  F.forEach((f) => frame(...f));
  ['bankOn', 'bank', 'bankCards'].forEach((c) => frame(c, c, '', { phone: 1 }));
  frame('simD', null, 'wiseforge.dev', { img: 'img/simplicity-desktop.webp', vw: 1280, vh: 800 });
  frame('simP', null, '', { img: 'img/simplicity-phone.webp', vw: 390, vh: 848, phone: 1 });
  ['train', 'log', 'body'].forEach((n) =>
    frame('il-' + n, null, '', { img: `img/ironlog-${n}.webp`, vw: 390, vh: 848, phone: 1 }),
  );
  const L = m.loanops.marks,
    h = T.loan;
  A = {
    loan: [
      [h, 0],
      [h + 2, L.pick],
      [h + 3.4, L.run + 0.55],
      [h + 5.3, L.rec - 0.1],
      [h + 6.1, L.rec + 0.95],
      [h + 7.4, L.guard],
      [h + 8.3, L.guard + 1.1],
      [h + 9.6, L.back],
      [h + 10.5, L.approve - 0.05],
      [h + 11.5, L.approve + 1.1],
      [h + 12.3, L.tamper + 0.5],
      [h + 13.2, L.verify],
      [h + 13.75, L.verify + 0.6],
      [h + 16.3, L.verify + 2.6],
    ],
  };
  m.loanF = h + 13.7;
  const r = m.loanops.rects;
  box('loan', [r.cites[0], r.cites[1], 236, r.cites[3]], h + 6.2, h + 7.5, 6);
  box('loan', r.approve, h + 10.1, h + 11, 6);
  box('loan', r.verify, h + 12.7, h + 13.7, 6);
  box('refi', m.refi.rects.heat, T.refi + 2.7, T.refi + 4, 4);
  // words
  const c1 = PORT ? 96 : 112;
  cap(0.7, 3.6, {
    at: 'c',
    s: 150,
    ps: 112,
    c: 1,
    l: ['Seven years engineering', 'inside a *regulated bank.*'],
    pl: ['Seven years', 'engineering inside', 'a *regulated bank.*'],
  });
  cap(4.55, 6.75, { at: 'c', s: 230, ps: 170, c: 1, l: ['Here’s *what I build.*'], pl: ['Here’s *what*', '*I build.*'] });
  cap(h + 0.25, h + (PORT ? 3.15 : 2.1), {
    at: 'l',
    s: c1,
    k: 'LoanOps control plane',
    l: ['An AI agent', 'that *has to follow*', '*the rules.*'],
  });
  cap(h + 3.5, h + 5.35, { s: 86, l: ['It reads the case.'] });
  cap(h + 5.9, h + 7.5, { s: 86, l: ['It *cites the policy.*'] });
  cap(h + 8.1, h + 9.6, { s: 86, l: ['Guardrails *check it.*'] });
  cap(h + 10.1, h + 11.45, { s: 86, l: ['A person *signs off.*'] });
  cap(h + 11.75, h + 13.3, { s: 86, l: ['Now change one log entry…'] });
  cap(h + 13.8, h + 15.55, { s: 86, l: ['…and *the chain breaks.*'] });
  cap(T.cow + 0.35, T.cow + 3.9, {
    at: 'l',
    dy: PORT ? 0 : -345,
    s: 96,
    ps: 104,
    k: 'Cowork · autonomous pipeline',
    l: ['Five lanes. *Three votes.*'],
    pl: ['Five lanes.', '*Three votes.*'],
  });
  cap(T.cow + 4.4, T.refi - 0.35, {
    at: 'l',
    dy: PORT ? 0 : -345,
    s: 96,
    ps: 104,
    k: 'Cowork · autonomous pipeline',
    l: ['One no *stops it.*'],
  });
  const tb = (a, k, l, pl, s, hold) => cap(a + 0.3, PORT && hold ? hold : a + 1.95, { at: 'l', s: s || c1, k, l, pl });
  tb(T.refi + 0.25, 'Refi intelligence', ['5,000 applications,', '*sliced any way.*'], 0, 0, T.refi + 3.85);
  cap(T.refi + 4.2, T.pbi - 0.45, { s: 86, l: ['Move the policy. *See the cost.*'] });
  tb(T.pbi, 'Power BI workspace', ['Reporting built', '*for executives.*'], 0, 0, T.sql - 0.45);
  tb(T.sql, 'SQL Playground', ['Write real SQL.', '*Get it marked.*'], 0, 0, T.sql + 4.2);
  cap(T.sql + 4.55, T.snow - 0.5, { s: 86, l: ['Right answer, *instant chart.*'] });
  tb(T.snow, 'Snowsight, rebuilt', ['A warehouse', '*in a browser tab.*'], 0, 0, T.bank - 0.35);
  cap(T.bank + 0.35, T.bank + 5.6, { at: 'l', s: 124, ps: 120, k: 'Meridian banking app', l: ['A bank', '*in your pocket.*'] });
  cap(T.bank + 6.1, T.suites - 0.75, {
    at: 'l',
    s: 124,
    ps: 120,
    k: 'Meridian banking app',
    l: ['Lock the card.', '*It’s locked.*'],
  });
  SU.forEach((s, i) =>
    cap(T.suites + i * SD + 0.15, T.suites + (i + 1) * SD - 0.42, {
      s: 92,
      ps: 88,
      lt: 1,
      l: [s[3]],
      pl: s[3].split(' *').map((x, j) => (j ? '*' + x : x)),
      k: s[1] + ' suite',
    }),
  );
  cap(T.ops + 0.45, PORT ? T.prod - 0.45 : T.ops + 2.2, {
    at: 'l',
    s: c1,
    k: 'Operations dashboard',
    l: ['Every queue,', '*one board.*'],
    ink: 1,
  });
  cap(T.prod + 0.35, T.prod + 4.05, {
    at: 'l',
    s: c1,
    dy: -20,
    k: 'Shipped solo',
    l: ['And products', '*in production.*'],
    sub: ['Simplicity — a production AI product', 'IronLog — about 1,000 users'],
  });
  cap(T.end + 1.1, T.stop + 2, {
    at: 'c',
    s: 250,
    ps: 200,
    c: 1,
    y: PORT ? H * 0.44 : CY - 40,
    l: ['Now *you* drive.'],
    pl: ['Now *you*', 'drive.'],
  });
}
// where the LoanOps window sits on screen at the end of the homepage shot
function lift() {
  const si = META.home.rects.stageImg,
    fx = si[0] + si[2] / 2 - (PORT ? 0 : 120),
    fy = si[1] + (PORT ? 60 : 130),
    z = W / (PORT ? 760 : 900);
  return {
    fx: 640,
    fy: 400,
    vw: W / ((si[2] * z) / 1280),
    sx: CX + (si[0] + si[2] / 2 - fx) * z,
    sy: CY + (si[1] + si[3] / 2 - fy) * z,
  };
}
function draw(t) {
  jobs.length = 0;
  backdrop(t);
  // open + wall
  dot.style.display = t < 4.3 ? '' : 'none';
  {
    const k = pr(t, 0.1, 0.6, 'back'),
      g = pr(t, 3.55, 4.05, 'ix');
    dot.style.transform = `translate(${CX}px,${lerp(CY, PORT ? CY - 330 : CY - 240, pr(t, 0.45, 1, 'io')) + g * (PORT ? 330 : 240)}px) scale(${k * (1 + 0.18 * Math.sin(t * 6.28 * 2)) * (1 + g * 120)})`;
    dot.style.opacity = 1 - pr(t, 3.95, 4.25, 'lin');
  }
  const z0 = PORT ? -1500 : -900;
  if (t < T.home + 0.5)
    drawWall(
      t,
      t < T.drop - 0.1
        ? null
        : {
            a: T.drop - 0.3,
            o: 1 - pr(t, T.home + 0.1, T.home + 0.4, 'lin'),
            ...track(t, [
              [T.drop - 0.1, { z: -3200, rx: 38, ry: -26, rz: -14, x: 0, y: 0, curve: 9 }],
              [T.drop + 1.4, { z: z0, rx: 20, ry: -14, rz: -7 }, 'ox'],
              [T.drop + 2.9, { z: z0 + 140, rx: 14, ry: 10, rz: 4 }, 'sin'],
              [T.home + 0.15, { z: PORT ? 860 : 1267, rx: 0, ry: 0, rz: 0, curve: 0 }, 'io5'],
            ]),
          },
    );
  else
    drawWall(
      t,
      t < T.end - 0.3
        ? null
        : {
            a: T.end - 0.3,
            o: lerp(1, 0.5, pr(t, T.end + 0.9, T.end + 1.8)),
            ...track(t, [
              [T.end - 0.3, { z: 900, rx: -10, ry: 30, rz: 8, x: 0, y: 0, curve: 9 }],
              [T.end + 2.2, { z: z0 - 150, rx: 18, ry: -10, rz: -5 }, 'ox'],
              [T.stop + 1, { z: z0 - 420, rx: 15, ry: 6, rz: 2 }, 'sin'],
            ]),
          },
    );
  // home
  if (t > T.home + 0.05 && t < T.loan + 0.9) {
    const m = META.home,
      fa = m.rects.facts,
      si = m.rects.stageImg;
    const s = lin(t, [
      [T.home, 0],
      [T.home + 1.6, 1.2],
      [T.home + 2.9, 2.6],
      [T.home + 4.5, 4.1],
      [T.home + 5.4, 5],
      [20, 5.1],
    ]);
    const q = track(
      t,
      PORT
        ? [
            [T.home, { fx: 640, fy: 400, vw: 1080 / 1.5, sy: CY, o: 1, zi: 9, rx: 0, ry: 0 }],
            [T.home + 0.9, { fx: 470, fy: 300, vw: 900 }],
            [T.home + 1.6, { vw: 880 }, 'sin'],
            [T.home + 2.9, { fx: 330, fy: fa[1] + fa[3] / 2 - 120, vw: 640, ry: -3 }],
            [T.home + 4.5, { fx: 950, ry: 4 }, 'sin'],
            [T.loan - 0.3, { fx: si[0] + si[2] / 2, fy: si[1] + 60, vw: 760, ry: 0 }],
            [T.loan + 0.5, { vw: 420 }, 'i'],
          ]
        : [
            [T.home, { fx: 640, fy: 400, vw: 1280, o: 1, zi: 9, rx: 0, ry: 0 }],
            [T.home + 1.6, { fx: 520, fy: 300, vw: 1090, rx: 3, ry: -4 }, 'sin'],
            [T.home + 2.9, { fx: 500, fy: fa[1] + fa[3] / 2 - 130, vw: 980, ry: -3, rx: 3 }],
            [T.home + 4.5, { fx: 790, ry: 4 }, 'sin'],
            [T.loan - 0.3, { fx: si[0] + si[2] / 2 - 120, fy: si[1] + 130, vw: 900, ry: 0, rx: 0 }],
            [T.loan + 0.5, { vw: 560 }, 'i'],
          ],
    );
    q.o = pr(t, T.home + 0.05, T.home + 0.3, 'lin') * (1 - pr(t, T.loan, T.loan + 0.45, 'lin'));
    q.cur = 0;
    q.blur = 14 * pr(t, T.loan - 0.25, T.loan + 0.3, 'lin');
    show('home', t, q, s);
  } else hide('home');
  // loanops: lifts out of the homepage, tilts, then the camera goes in
  {
    const h = T.loan;
    if (t > h - 0.4 && t < T.cow - 0.3) {
      const tb = PORT
        ? { fx: 640, fy: 400, vw: 1380, sx: CX + 60, sy: H * 0.64, ry: -20, rx: 9, rz: 2 }
        : { fx: 640, fy: 400, vw: 1980, sx: 1410, sy: CY + 10, ry: -24, rx: 7, rz: 2 };
      const P = PORT,
        yy = P ? H * 0.6 : CY;
      const q = track(t, [
        [h - 0.4, { ...lift(), ry: 0, rx: 0, rz: 0, o: 0, zi: 14 }],
        [h - 0.28, { o: 1 }, 'lin'],
        [h + 0.65, { ...tb }, 'io'],
        [h + 2.1, { ...tb, ry: -17, rx: 5, vw: tb.vw * 0.95 }, 'lin'],
        [h + 2.9, { fx: P ? 330 : 560, fy: P ? 440 : 420, vw: P ? 760 : 1180, sx: CX, sy: yy, ry: -3, rx: 2, rz: 0 }],
        [h + 3.6, { fx: P ? 300 : 420, fy: P ? 460 : 430, vw: P ? 640 : 900, ry: 0, rx: 0 }, 'sin'],
        [h + 5.3, { fx: P ? 620 : 640, fy: P ? 300 : 350, vw: P ? 820 : 1040, ry: 2 }, 'sin'],
        [h + 6.2, { fx: P ? 590 : 600, fy: P ? 380 : 400, vw: P ? 760 : 860, ry: 0 }],
        [h + 7.5, { fx: P ? 590 : 600, vw: P ? 730 : 810 }, 'sin'],
        [h + 8.4, { fx: P ? 600 : 640, fy: P ? 250 : 330, vw: P ? 760 : 960, ry: -2 }],
        [h + 9.6, { fy: P ? 300 : 340, vw: P ? 730 : 900 }, 'sin'],
        [h + 10.4, { fx: P ? 540 : 560, fy: P ? 420 : 400, vw: P ? 680 : 760, ry: 0 }],
        [h + 11.3, { vw: P ? 660 : 720 }, 'sin'],
        [h + 12.2, { fx: P ? 940 : 900, fy: P ? 470 : 520, vw: P ? 660 : 820, ry: 3 }],
        [h + 13.2, { fx: P ? 960 : 960, fy: P ? 250 : 215, vw: P ? 620 : 760, ry: 0 }],
        [h + 15.7, { vw: P ? 560 : 680, fy: P ? 280 : 195 }, 'sin'],
      ]);
      const j = t > META.loanF && t < META.loanF + 0.5 ? (1 - (t - META.loanF) / 0.5) * 16 : 0;
      q.sx += Math.sin(t * 170) * j;
      q.sy += Math.cos(t * 140) * j;
      show('loan', t, q, lin(t, A.loan));
    } else hide('loan');
  }
  tear(t);
  cowork(t);
  // data rooms: each one swings in from the right while the last swings out left
  const P = PORT,
    yy = P ? H * 0.6 : CY;
  const room = (id, a, b, keys, src, first) => {
    if (t < a - 0.45 || t > b + 0.45) {
      hide(id);
      return;
    }
    const tb = P
      ? { fx: 640, fy: 400, vw: 1380, sx: CX + 60, sy: H * 0.64, ry: -20, rx: 9, rz: 2 }
      : { fx: 640, fy: 400, vw: 1980, sx: 1410, sy: CY + 10, ry: -24, rx: 7, rz: 2 };
    const q = track(t, [
      [a - 0.4, first ? { ...tb, o: 1, zi: 10, vw: tb.vw * 0.8 } : { ...tb, sx: W * 1.75, ry: -88, o: 1, zi: 11 }],
      [a + 0.5, { ...tb }, 'ox'],
      [a + 1.9, { ...tb, ry: -16, rx: 5, vw: tb.vw * 0.95 }, 'lin'],
      ...keys,
      ...(id === 'snow'
        ? []
        : [
            [b - 0.4, {}],
            [b + 0.4, { sx: -W * 0.75, ry: 80 }, 'ix'],
          ]),
    ]);
    q.blur = (first ? 0 : 14 * (1 - pr(t, a - 0.4, a + 0.15, 'lin'))) + (id === 'snow' ? 0 : 12 * pr(t, b - 0.1, b + 0.4, 'lin'));
    if (first) {
      const k = pr(t, a - 0.15, a + 0.55, 'io');
      q.clip = '';
      S.dataset.iris = k;
      q.o = k > 0.02 ? 1 : 0;
      frames[id].e.style.zIndex = 13;
    }
    show(id, t, q, src(t));
    if (first) {
      const k = pr(t, a - 0.1, a + 0.6, 'io');
      frames[id].e.style.opacity = k;
    }
  };
  const M = (n) => META[n].marks;
  room(
    'refi',
    T.refi,
    T.pbi,
    [
      [T.refi + 2.8, { fx: 640, fy: P ? 230 : 290, vw: P ? 1240 : 1370, sx: CX, sy: yy, ry: 0, rx: 0, rz: 0 }],
      [T.refi + 4, { vw: P ? 1180 : 1300 }, 'sin'],
      [T.refi + 4.7, { fx: 640, fy: P ? 250 : 290, vw: P ? 1240 : 1290 }],
      [T.pbi - 0.4, { vw: P ? 1200 : 1210 }, 'sin'],
    ],
    (t) =>
      lin(t, [
        [T.refi, 0],
        [T.refi + 1.5, M('refi').cohort],
        [T.refi + 2.6, M('refi').cohort + 1.2],
        [T.refi + 3.9, M('refi').sim],
        [T.refi + 4.5, M('refi').sim + 1.2],
        [T.pbi + 0.4, 8.2],
      ]),
    true,
  );
  room(
    'pbi',
    T.pbi,
    T.sql,
    [
      [T.pbi + 2.7, { fx: P ? 760 : 700, fy: 400, vw: P ? 1000 : 1220, sx: CX, sy: yy, ry: 3, rx: 2, rz: 0 }],
      [T.sql - 0.4, { fx: P ? 760 : 740, vw: P ? 900 : 1060, ry: 0, rx: 0 }, 'sin'],
    ],
    (t) =>
      lin(t, [
        [T.pbi, 0],
        [T.pbi + 1.6, 1.8],
        [T.pbi + 2.3, 2.7],
        [T.pbi + 2.8, 3.5],
        [T.pbi + 3.5, 4.5],
        [T.sql + 0.4, 6.9],
      ]),
  );
  room(
    'sql',
    T.sql,
    T.snow,
    [
      [T.sql + 2.7, { fx: P ? 700 : 760, fy: P ? 330 : 350, vw: P ? 760 : 960, sx: CX, sy: yy, ry: 0, rx: 0, rz: 0 }],
      [T.sql + 4.2, { fx: P ? 690 : 760, vw: P ? 740 : 900 }, 'sin'],
      [T.sql + 4.9, { fx: 760, fy: P ? 400 : 380, vw: P ? 900 : 1060 }],
      [T.snow - 0.4, { vw: P ? 860 : 980 }, 'sin'],
    ],
    (t) =>
      lin(t, [
        [T.sql, 0],
        [T.sql + 1.2, M('sql').type - 0.6],
        [T.sql + 1.8, M('sql').type],
        [T.sql + 3.6, M('sql').run],
        [T.sql + 4.4, M('sql').result],
        [T.sql + 5, M('sql').result + 0.9],
        [T.sql + 5.5, M('sql').chart],
        [T.snow + 0.4, M('sql').chart + 2.3],
      ]),
  );
  room(
    'snow',
    T.snow,
    T.bank + 0.4,
    [
      [T.snow + 2.5, { fx: P ? 760 : 700, fy: 400, vw: P ? 900 : 1180, sx: CX, sy: yy, ry: 0, rx: 0, rz: 0 }],
      [T.bank - 0.3, { vw: P ? 860 : 1080 }, 'sin'],
      [T.bank + 0.35, { fx: 640, fy: 400, vw: P ? 910 : 1700, sx: P ? CX : 1400, sy: P ? H * 0.63 : CY + 10 }, 'io5'],
    ],
    (t) =>
      lin(t, [
        [T.snow, 0],
        [T.snow + 1.7, M('snow').run - 0.3],
        [T.snow + 2.6, M('snow').run + 0.8],
        [T.snow + 3.2, M('snow').chart + 0.2],
        [T.bank + 0.5, 5.9],
      ]),
  );
  if (t > T.bank + 0.55) hide('snow');
  else if (t > T.bank - 0.25) {
    const k = pr(t, T.bank - 0.2, T.bank + 0.35, 'io');
    frames.snow.e.style.clipPath = `inset(0 ${k * 35.6}% 0 ${k * 35.6}% round ${k * 60}px)`;
    frames.snow.e.style.opacity = 1 - pr(t, T.bank + 0.3, T.bank + 0.5, 'lin');
  }
  // phones
  {
    const b = T.bank,
      e = T.suites,
      X = P ? CX : 1400,
      Y = P ? H * 0.63 : CY + 10,
      Z = P ? 1.06 : 0.96;
    const on = t > b + 0.1 && t < e + 0.3;
    const spin = 360 * pr(t, e - 1.25, e - 0.35, 'io5'),
      up = pr(t, e - 0.35, e + 0.15, 'ix') * -H * 1.25;
    const set = (id, off, src) => {
      if (!on) {
        hide(id);
        return;
      }
      const f = pr(t, b + 2.4, b + 3.5, 'ox');
      const pan = pr(t, b + 5.7, b + 6.6, 'io');
      const D = (P ? 330 : 375) * f;
      const raw = off - pan;
      const rel = Math.max(-1.15, raw),
        gone = clamp((-1.15 - raw) / 0.5); // which phone is in front
      const q = {
        zoom: Z * (1.1 - 0.2 * Math.min(1, Math.abs(rel))),
        sx: X + rel * D,
        sy: Y + up + Math.sin(t * 1.3 + off) * 9 + Math.abs(rel) * 26,
        ry: -rel * 30 * f + (off === 0 ? lerp(16, 0, pr(t, b + 0.3, b + 2)) : 0) + spin,
        rx: 4 * f,
        rz: rel * 2.5,
        zi: Math.round(24 - Math.abs(raw) * 4),
        o: (off === 0 ? pr(t, b + 0.25, b + 0.45, 'lin') : clamp(f * 4)) * (1 - gone),
      };
      const c = Math.cos((q.ry * Math.PI) / 180);
      q.sh = 0;
      show(id, t, q, src);
      frames[id].cv.style.opacity = c < 0 ? 0.0 : 1;
      frames[id].e.style.background = c < 0 ? 'linear-gradient(135deg,#1b2a8a,#0c0d18 45%,#4b1d8f)' : '#0c0d10';
    };
    const bm = M('bank');
    set(
      'bank',
      0,
      lin(t, [
        [b, 0],
        [b + 1, 0.15],
        [b + 2.3, bm.home],
        [b + 4, bm.scroll],
        [b + 5.3, bm.scroll + 1.2],
        [e, 6.5],
      ]),
    );
    set(
      'bankOn',
      -1,
      lin(t, [
        [b + 2.4, 0],
        [b + 5, 2.4],
        [e, 2.5],
      ]),
    );
    set(
      'bankCards',
      1,
      lin(t, [
        [b + 5.8, 0.4],
        [b + 6.9, M('bankCards').lock + 0.3],
        [e - 1, 3.6],
        [e, 4.2],
      ]),
    );
  }
  suites(t);
  // blinds and the operations dashboard
  {
    const a = T.ops;
    const on = t > a - 0.5 && t < a + 0.75;
    blinds.forEach((x, i) => {
      x.style.display = on ? '' : 'none';
      const k = pr(t, a - 0.45 + i * 0.045, a - 0.02 + i * 0.045, 'io'),
        q = pr(t, a + 0.02 + i * 0.05, a + 0.5 + i * 0.05, 'io5');
      x.style.transform = `translateY(${(i % 2 ? -1 : 1) * (100 * (1 - k)) - (i % 2 ? -1 : 1) * 101 * q}%)`;
    });
    const c = t > a - 0.02 && t < T.prod + 0.35;
    cream.style.display = c ? '' : 'none';
    const w = pr(t, T.prod - 0.35, T.prod + 0.3, 'io5');
    cream.style.clipPath = w > 0 ? `circle(${(1 - w) * 75}% at 50% 50%)` : '';
    if (c) {
      const q = track(
        t,
        P
          ? [
              [a, { fx: 640, fy: 400, vw: 1380, sx: CX + 60, sy: H * 0.7, ry: -24, rx: 12, rz: 2, o: 1, zi: 45 }],
              [a + 2, { vw: 1300, sy: H * 0.64, ry: -14, rx: 7 }, 'o'],
              [a + 2.9, { vw: 1120, sx: CX, sy: H * 0.55, ry: 0, rx: 0, rz: 0 }],
              [T.prod - 0.35, { vw: 1040 }, 'sin'],
              [T.prod + 0.25, { vw: 5000, rz: -20 }, 'ix'],
            ]
          : [
              [a, { fx: 640, fy: 400, vw: 2050, sx: 1380, sy: CY + 120, ry: -30, rx: 12, rz: 3, o: 1, zi: 45 }],
              [a + 2, { vw: 1880, sx: 1310, sy: CY + 10, ry: -15, rx: 5, rz: 1.5 }, 'o'],
              [a + 2.9, { vw: 1300, sx: CX, sy: CY, ry: 0, rx: 0, rz: 0 }],
              [T.prod - 0.35, { vw: 1190 }, 'sin'],
              [T.prod + 0.25, { vw: 7000, rz: -20 }, 'ix'],
            ],
      );
      show(
        'ops',
        t,
        q,
        lin(t, [
          [a, 0],
          [a + 1.8, 1.2],
          [a + 3.2, 2.8],
          [T.prod, 3.85],
        ]),
      );
    } else hide('ops');
  }
  // products
  {
    const a = T.prod,
      b = T.end;
    const on = t > a - 0.05 && t < b + 0.7;
    const put = (id, d, q) => {
      if (!on) {
        hide(id);
        return;
      }
      const k = pr(t, a + 0.05 + d, a + 1.1 + d, 'ox'),
        x = pr(t, b - 0.25 + d * 0.3, b + 0.45 + d * 0.3, 'ix');
      show(id, t, {
        ...q,
        sy: q.sy + (1 - k) * H * 0.9 - x * H * 1.2,
        ry: q.ry + (1 - k) * 60 + (t - a) * (q.w || 2),
        rx: (q.rx || 0) + x * 30,
        o: 1,
      });
    };
    if (P) {
      put('simD', 0, { zoom: 0.72, sx: CX + 90, sy: H * 0.53, ry: -14, rx: 6, zi: 20 });
      put('simP', 0.12, { zoom: 0.62, sx: 200, sy: H * 0.6, ry: 16, zi: 21 });
      put('il-train', 0.2, { zoom: 0.72, sx: 330, sy: H * 0.8, ry: 14, zi: 22 });
      put('il-body', 0.26, { zoom: 0.72, sx: 880, sy: H * 0.81, ry: -16, zi: 22 });
      put('il-log', 0.32, { zoom: 0.8, sx: 605, sy: H * 0.79, ry: -2, zi: 23 });
    } else {
      put('simD', 0, { zoom: 0.74, sx: 1330, sy: 350, ry: -16, rx: 5, zi: 20 });
      put('simP', 0.12, { zoom: 0.62, sx: 1735, sy: 470, ry: -20, zi: 21 });
      put('il-train', 0.2, { zoom: 0.7, sx: 960, sy: 760, ry: 12, zi: 22 });
      put('il-body', 0.26, { zoom: 0.7, sx: 1480, sy: 800, ry: -14, zi: 22 });
      put('il-log', 0.32, { zoom: 0.78, sx: 1220, sy: 745, ry: -3, zi: 23 });
    }
  }
  captions(t);
  {
    const o = t > T.ops - 0.1 && t < T.prod;
    for (const c of caps) if (c.o.ink) c.e.style.color = '#14151a';
  }
  endcard(t);
  furniture(t);
}
const url = el('div', '', S, 'byheir.com');
url.style.cssText = `left:0;right:0;top:${PORT ? H * 0.62 : CY + 150}px;text-align:center;z-index:61;font:500 ${PORT ? 44 : 44}px "JetBrains Mono";letter-spacing:.02em;color:#eceae3`;
const eshade = el('div', 'full', S);
eshade.style.cssText +=
  ';z-index:58;background:radial-gradient(60% 60% at 50% 48%,rgba(8,9,11,.9),rgba(8,9,11,.5) 70%,transparent)';
function endcard(t) {
  const k = pr(t, T.end + 1.9, T.end + 2.7, 'o');
  url.style.opacity = k;
  url.style.transform = `translateY(${(1 - k) * 30}px)`;
  const w = t < T.home ? pr(t, 4.4, 5, 'lin') * (1 - pr(t, 6.8, 7.3, 'lin')) * 0.75 : pr(t, T.end + 0.8, T.end + 1.6, 'lin');
  eshade.style.opacity = w;
}
// snapshot the last LoanOps frame for the tear
async function prepTear() {
  draw(T.cow - 0.32);
  await Promise.all(jobs);
}
window.seek = async (t) => {
  draw(t);
  await Promise.all(jobs);
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
};
window.sfx = () => {
  const ev = [];
  const last = {};
  for (let t = 0; t < T.stop; t += 1 / 60) {
    for (const id in frames) frames[id].want = null;
    draw(t);
    for (const id in frames) {
      const f = frames[id];
      if (!f.m || f.want == null || f.e.style.display === 'none') continue;
      const d = f.m.cursor[f.want][2];
      if (d && !last[id]) ev.push([+t.toFixed(3), id]);
      last[id] = d;
    }
  }
  return ev;
};
window.clean = (v) => {
  CLEAN = v;
};
window.setTear = async (src) => {
  const im = new Image();
  im.src = src;
  await im.decode();
  strips.forEach((c, i) => c.getContext('2d').drawImage(im, 0, (i * H) / 5, W, H / 5, 0, 0, W, Math.ceil(H / 5)));
};
window.ready = (async () => {
  const C = [
    'home',
    'loanops',
    'refi',
    'powerbi',
    'sql',
    'snow',
    'ops',
    'collections',
    'credit',
    'fraud',
    'servicing',
    'education',
    'bankOn',
    'bank',
    'bankCards',
  ];
  await Promise.all(
    C.map(async (c) => {
      META[c] = await (await fetch(DIR + c + '/meta.json')).json();
    }),
  );
  await Promise.all(
    ['400 20px "Instrument Serif"', 'italic 400 20px "Instrument Serif"', '500 20px "JetBrains Mono"'].map((f) =>
      document.fonts.load(f),
    ),
  );
  build();
  await Promise.all([...document.images].map((i) => i.decode().catch(() => {})));
  return true;
})();

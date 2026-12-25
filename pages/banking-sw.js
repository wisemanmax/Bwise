/* Meridian banking demo — service worker
 * Keeps the app shell (and its web font) available offline once visited.
 * It answers for this demo's own files only. The other projects in pages/
 * are never intercepted, cached or served from here.
 */
/* Keep VERSION in sync with the ?v= query on banking.css / banking.js in
 * banking.html — the versioned URLs are what get precached, so a release
 * that bumps both can never serve new HTML against stale CSS/JS. */
const VERSION = '5.2.0';
const PREFIX = 'meridian-app-';
const CACHE = PREFIX + VERSION;
const abs = u => new URL(u, self.location).href;
const PAGE = abs('./banking.html');
const SHELL = [
  './banking.html',
  './banking.css?v=' + VERSION,
  './banking.js?v=' + VERSION,
  './banking-manifest.webmanifest',
  './banking-icon.svg'
].map(abs);
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => {
  /* cache:'reload' skips the HTTP cache, so a release never precaches last week's files */
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k)));
    /* versions before 5.1 were registered for all of pages/ — retire that registration */
    if (self.registration.scope !== PAGE) { await self.registration.unregister(); return; }
    await self.clients.claim();
  })());
});

const keep = (req, res) => caches.open(CACHE).then(c => c.put(req, res));

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Network-first for the page itself so updates ship quickly when online,
  // but fall back to the cached copy offline.
  if (url.origin + url.pathname === PAGE) {
    e.respondWith((async () => {
      try {
        const fresh = await fetch(req);
        if (fresh.ok) e.waitUntil(keep(PAGE, fresh.clone()));
        return fresh;
      } catch (_) {
        return (await caches.match(PAGE)) || Response.error();
      }
    })());
    return;
  }

  const isFont = FONT_HOSTS.includes(url.hostname);
  if (!isFont && !SHELL.includes(url.href)) return;

  // Cache-first with a background refresh. The font stylesheet is a no-cors
  // request, so its response is opaque and has no readable status.
  e.respondWith((async () => {
    const cached = await caches.match(req);
    const live = fetch(req).then(async res => {
      if (res.ok || (isFont && res.type === 'opaque')) await keep(req, res.clone());
      return res;
    });
    if (cached) { e.waitUntil(live.catch(() => {})); return cached; }
    return live.catch(() => Response.error());
  })());
});

/* allow the page to ask the SW to update itself */
self.addEventListener('message', e => {
  if (e.data === 'skipWaiting') self.skipWaiting();
});

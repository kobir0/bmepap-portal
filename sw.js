/* BMEPAP service worker: app shell precache + runtime cache. Bump VERSION on every deploy. */
const VERSION = 'bmepap-v6.0.6';
const SHELL = ['./', 'index.html', 'assets/bd-geo.js', 'assets/app.js', 'assets/sync.js', 'assets/scan.js', 'assets/icons.js', 'assets/tailwind.css', 'assets/fonts.css',
  'assets/vendor/chart.umd.js', 'assets/fonts/hind-siliguri-bengali-400-normal.woff2', 'assets/fonts/hind-siliguri-bengali-600-normal.woff2',
  'assets/fonts/hind-siliguri-bengali-700-normal.woff2', 'assets/fonts/hind-siliguri-latin-400-normal.woff2', 'assets/fonts/hind-siliguri-latin-600-normal.woff2',
  'assets/fonts/hind-siliguri-latin-700-normal.woff2', 'assets/fonts/jetbrains-mono-latin-400-normal.woff2', 'assets/fonts/jetbrains-mono-latin-600-normal.woff2',
  'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => Promise.all(SHELL.map((u) => c.add(u).catch(() => {}))).then(() => {
    c.add('assets/vendor/xlsx.full.min.js').catch(() => {});   // big Excel library: cached in the background, never blocks install
  })).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;   // never touch Google Apps Script / other sites
  if (/\.apk$/i.test(url.pathname) || url.pathname.startsWith('/downloads/')) return;   // stream APK directly without caching
  if (req.mode === 'navigate') {
    // network first, but fall back to the cached page after 3.5 s so slow mobile data never shows a blank screen
    e.respondWith(new Promise((resolve) => {
      let done = false;
      const fallback = () => caches.match('index.html').then((r) => { if (!done) { done = true; resolve(r || fetch(req)); } });
      const t = setTimeout(fallback, 3500);
      fetch(req).then((r) => { clearTimeout(t); if (done) return; done = true; const cp = r.clone(); caches.open(VERSION).then((c) => c.put('index.html', cp)); resolve(r); })
        .catch(() => { clearTimeout(t); fallback(); });
    }));
    return;
  }
  // stale-while-revalidate for everything else
  e.respondWith(caches.open(VERSION).then(async (c) => {
    const hit = await c.match(req);
    const net = fetch(req).then((r) => { if (r && r.ok) c.put(req, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});

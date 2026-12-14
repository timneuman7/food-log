// Food Log offline worker.
// Network first (so a new food list reaches the phone the next time it is online),
// falling back to the cached copy after 4 s or when offline. Bump CACHE only if
// the list of core files changes; content updates arrive through the network path.
const CACHE = 'foodlog-v1';
const CORE = ['./', './index.html', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon-180.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const url = new URL(req.url);
  url.search = '';                       // ?selftest / ?v= share one cached copy
  // The download keeps going after the 4 s fallback and still refreshes the cache,
  // so a slow connection gets the new page on the next open instead of never.
  const net = fetch(req.url, { cache: 'no-cache' }).then(async res => {
    if (res && res.ok) await (await caches.open(CACHE)).put(url.href, res.clone());
    return res;
  });
  e.waitUntil(net.catch(() => {}));
  e.respondWith(networkFirst(req, url, net));
});

function withTimeout(p, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    p.then(v => { clearTimeout(t); resolve(v); }, err => { clearTimeout(t); reject(err); });
  });
}
async function networkFirst(req, url, net) {
  const cache = await caches.open(CACHE);
  try {
    return await withTimeout(net, 4000);
  } catch (err) {
    const hit = await cache.match(url.href);
    if (hit) return hit;
    if (req.mode === 'navigate') {
      const page = await cache.match(new URL('./index.html', location.href).href);
      if (page) return page;
    }
    throw err;
  }
}

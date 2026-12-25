// Only built application files belong in Cache Storage. User data stays in IndexedDB.
const ROOT = new URL('./', self.location.href);
const PREFIX = `glasstodo:${ROOT.pathname}:`;
const CACHE = PREFIX + '__VERSION__';
const ASSETS = __ASSETS__.map(path => new URL(path, ROOT).href);
const ENTRY = new URL('index.html', ROOT).href;
const MODULES = ASSETS.filter(url => /\.(js|css)$/.test(url));

async function installVersion() {
  const cache = await caches.open(CACHE);
  try {
    // The entry URL is shared across releases. Never reuse its HTTP cache during an upgrade.
    await cache.addAll(ASSETS.map(url => new Request(url, { cache: 'reload' })));
    const entry = await cache.match(ENTRY, { ignoreVary: true });
    const html = await entry.text();
    if (!MODULES.every(url => html.includes('./' + url.slice(ROOT.href.length)))) {
      throw new Error('GlassTodo entry and assets are from different releases');
    }
  } catch (error) {
    await caches.delete(CACHE);
    throw error;
  }
}
self.addEventListener('install', event => {
  event.waitUntil(installVersion());
});
// Do not skipWaiting: new versions activate after all old windows close.
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(PREFIX) && name !== CACHE).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== ROOT.origin || !url.pathname.startsWith(ROOT.pathname)) return;
  const page = event.request.mode === 'navigate' && (url.pathname === ROOT.pathname || url.pathname === ROOT.pathname + 'index.html');
  if (!page && !ASSETS.includes(url.href)) return;
  // A failed startup gets one fresh navigation, even when a worker controls the page.
  if (page && url.searchParams.has('gt-retry')) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // Precached, versioned app files have one representation. Vite serves
    // Vary: Origin, while module loads and precache fetches use different Origin headers.
    const cached = await cache.match(page ? ENTRY : event.request, {ignoreVary:true});
    return cached || fetch(event.request, { cache: 'reload' });
  })());
});

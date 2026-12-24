const CACHE_NAME = 'hoc-trac-nghiem-v2026-12-22-phys11-pendulum-energy';
const CORE_ASSETS = [
    './',
    './index.html',
    './de_thi.json'
];
const MATHJAX_ENTRY_URL = 'https://cdn.jsdelivr.net/npm/mathjax@3/es5/tex-mml-chtml.js';

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) =>
            Promise.all([
                ...CORE_ASSETS.map((url) => cache.add(url).catch(() => {})),
                fetch(MATHJAX_ENTRY_URL, { mode: 'cors' })
                    .then((res) => { if (res && res.ok) return cache.put(MATHJAX_ENTRY_URL, res); })
                    .catch(() => {})
            ])
        ).then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
        ).then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;

    const url = new URL(req.url);
    if (url.origin !== self.location.origin) {
        if (url.hostname === 'fonts.googleapis.com'
            || url.hostname === 'fonts.gstatic.com'
            || (url.hostname === 'cdn.jsdelivr.net' && url.pathname.indexOf('/npm/mathjax@3/') !== -1)) {
            event.respondWith(
                caches.open(CACHE_NAME).then((cache) =>
                    cache.match(req).then((cached) => {
                        if (cached) return cached;
                        return fetch(req).then((res) => {
                            const canCache = res && res.ok && (url.hostname !== 'cdn.jsdelivr.net' || res.type !== 'opaque');
                            if (canCache) {
                                event.waitUntil(cache.put(req, res.clone()).catch(() => {}));
                            }
                            return res;
                        }).catch(() => cached || new Response('', { status: 503 }));
                    })
                )
            );
        }
        return;
    }

    const isJsonBank = url.pathname.endsWith('/de_thi.json');
    if (isJsonBank) {
        const cacheKey = new Request('./de_thi.json');
        event.respondWith(
            fetch(req).then((res) => {
                if (res && res.ok) {
                    const copy = res.clone();
                    event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(cacheKey, copy)).catch(() => {}));
                    return res;
                }
                return caches.match(cacheKey).then((c) => c || res);
            }).catch(() => caches.match(cacheKey).then((c) => c || new Response(JSON.stringify({ error: 'offline' }), {
                status: 503,
                headers: { 'Content-Type': 'application/json' }
            })))
        );
        return;
    }

    const isCoreDoc = req.mode === 'navigate'
        || url.pathname.endsWith('/index.html')
        || url.pathname.endsWith('/');

    if (isCoreDoc) {
        const cacheKey = new Request('./index.html');
        event.respondWith(
            fetch(req).then((res) => {
                if (res && res.ok) {
                    const copy = res.clone();
                    event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(cacheKey, copy)).catch(() => {}));
                    return res;
                }
                return caches.match(cacheKey).then((c) => c || res);
            }).catch(() => caches.match(cacheKey).then((c) => c || caches.match('./')))
        );
    }
});

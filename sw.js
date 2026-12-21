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
                cache.addAll(CORE_ASSETS).catch(() => {}),
                fetch(MATHJAX_ENTRY_URL, { mode: 'cors' })
                    .then((res) => { if (res && (res.ok || res.type === 'opaque')) return cache.put(MATHJAX_ENTRY_URL, res); })
                    .catch(() => {})
            ])
        )
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
        )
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
                            if (res && (res.ok || res.type === 'opaque')) cache.put(req, res.clone());
                            return res;
                        });
                    })
                )
            );
        }
        return;
    }

    const isCoreDoc = req.mode === 'navigate'
        || url.pathname.endsWith('/index.html')
        || url.pathname.endsWith('/de_thi.json')
        || url.pathname.endsWith('/');

    if (isCoreDoc) {
        const cacheKey = url.pathname.endsWith('/de_thi.json') ? new Request('./de_thi.json') : req;
        event.respondWith(
            fetch(req).then((res) => {
                if (res && res.ok) {
                    const copy = res.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(cacheKey, copy));
                }
                return res;
            }).catch(() => caches.match(cacheKey).then((c) => c || caches.match('./index.html')))
        );
    }
});

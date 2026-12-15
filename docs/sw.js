// Lightweight Network-First Service Worker cho L2M Boss Attendance PWA
// Dùng cache: 'no-cache' để luôn kiểm tra ETag mới nhất trên GitHub Pages, tránh lệch bản HTML/CSS/JS.
const CACHE_NAME = 'l2m-boss-pwa-v2.8.1';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Chỉ xử lý asset cùng nguồn (không chặn Google Apps Script hay Gemini API)
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('version.json')) return;

  event.respondWith(
    fetch(req, { cache: 'no-cache' })
      .then((res) => {
        if (res && res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req))
  );
});

// Lightweight Network-First Service Worker cho L2M Boss Attendance PWA
// Luôn ưu tiên tải bản mới nhất từ GitHub Pages để người dùng không bao giờ bị kẹt ở bản cũ.
const CACHE_NAME = 'l2m-boss-pwa-v2.6.2';

self.addEventListener('install', (event) => {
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
    fetch(req)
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

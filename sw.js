const CACHE_NAME = 'gallery-2026-v4';

self.addEventListener('install', () => {
  self.skipWaiting();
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
  if (url.origin !== self.location.origin) return;

  // 音视频 Range 请求直接放行，避免 Cache API 处理 206 报错
  if (req.headers.has('range') || url.pathname.endsWith('.m4a')) {
    return;
  }

  // WebP 照片与四季背景：正常走 Cache-First；带 ?r= 重试参数时强制穿透网络并覆盖干净缓存
  if (url.pathname.endsWith('.webp')) {
    const cleanKey = new Request(url.origin + url.pathname);
    const isRetry = url.searchParams.has('r');

    event.respondWith(
      caches.open(CACHE_NAME).then((cache) => {
        if (isRetry) {
          return fetch(req).then((res) => {
            if (res && res.status === 200) {
              cache.put(cleanKey, res.clone());
            }
            return res;
          }).catch(() => cache.match(cleanKey));
        }

        return cache.match(cleanKey).then((hit) => {
          if (hit) return hit;
          return fetch(req).then((res) => {
            if (res && res.status === 200) {
              cache.put(cleanKey, res.clone());
            }
            return res;
          });
        });
      })
    );
    return;
  }

  // 主页面导航：Network-First（有网优先最新内容，弱网/断网秒开缓存）
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
  }
});

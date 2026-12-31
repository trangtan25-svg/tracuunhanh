/**
 * Service Worker cho phép mở ứng dụng tra cứu khi mạng yếu hoặc 0 vạch sóng ở sân đỗ / khoang tàu.
 * Chỉ cache app shell tĩnh; tuyệt đối không chặn hay cache /api/sheet, /api/chat hoặc POST.
 */
const SHELL_CACHE = "tracuunhanh-shell-v32";
const SHELL_ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./config.js",
  "./sample-data.js",
  "./offline-store.js",
  "./search-engine.js",
  "./qr-code.js",
  "./app.js",
  "./manifest.webmanifest",
  "./icon.svg"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL_ASSETS))
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.indexOf("tracuunhanh-shell-") === 0 && k !== SHELL_CACHE)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (!req || req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf("/api/") === 0) return;

  // HTML, JS, CSS: Network-First (2s) để luôn nhận bản cập nhật mới ngay khi F5; mất sóng mới dùng cache
  const isNav = req.mode === "navigate" || (req.headers.get("accept") || "").indexOf("text/html") !== -1;
  const isAppAsset = /\.(js|css|html|webmanifest)$/i.test(url.pathname);
  if (isNav || isAppAsset) {
    event.respondWith(
      Promise.race([
        fetch(req).then((networkRes) => {
          if (networkRes && networkRes.ok) {
            const clone = networkRes.clone();
            const cacheKey = isNav ? "./index.html" : req;
            caches.open(SHELL_CACHE).then((c) => c.put(cacheKey, clone)).catch(() => {});
          }
          return networkRes;
        }),
        new Promise((resolve, reject) => {
          setTimeout(() => reject(new Error("SW_NET_TIMEOUT")), 2000);
        })
      ]).catch(() =>
        caches.match(req).then((hit) => hit || (isNav ? (caches.match("./index.html") || caches.match("./")) : undefined))
      )
    );
    return;
  }

  // Biểu tượng / tài nguyên phụ khác: Stale-While-Revalidate
  event.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req)
        .then((networkRes) => {
          if (networkRes && networkRes.ok) {
            const clone = networkRes.clone();
            caches.open(SHELL_CACHE).then((c) => c.put(req, clone)).catch(() => {});
          }
          return networkRes;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});

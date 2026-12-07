const CACHE_NAME = "polyglot-dictation-cache-v5";
const OFFLINE_URL = "./offline";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll([
        "./",
        "./index.html",
        "./js/app.js",
        "./css/style.css",
        "./manifest.json",
        OFFLINE_URL,
      ]);
    }),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((name) => {
          if (name !== CACHE_NAME) {
            return caches.delete(name);
          }
        }),
      );
    }),
  );
});

self.addEventListener("fetch", (event) => {
  // Skip non-GET requests
  if (event.request.method !== "GET") return;

  // For API health check, don't intercept
  if (event.request.url.includes("/api/health")) {
    // Let the network handle health checks - this is used by the backend
    return;
  }

  // For navigation requests and same-origin requests
  if (
    event.request.mode === "navigate" ||
    event.request.method === "GET"
  ) {
    event.respondWith(
      fetch(event.request).then((response) => {
        // Stale-while-revalidate: serve from cache, update in background
        const copy = response.clone();
        caches.open(CACHE_NAME).then((cache) => {
          cache.put(event.request, copy);
        });
        return response;
      }).catch(() => {
        // Network failed, try cache
        return caches.match(event.request).then((cached) => {
          if (cached) return cached;
          // If all else fails, return offline page for HTML requests
          if (event.request.headers.get("accept").includes("text/html")) {
            return caches.match(OFFLINE_URL);
          }
        });
      }),
    );
  }
});
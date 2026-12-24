/* Calibre Crawler service worker — offline app shell. */
const CACHE = "cc-shell-v306";
const SHELL = [
  "/",
  "/index.html",
  "/reader",
  "/notebook",
  "/js/reader-main.js",
  "/js/english-frequency.js",
  "/favicon.svg",
  "/favicon.png",
  "/manifest.webmanifest",
  "/offline.html"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL))
  );
});

// The page shows an "Update ready" prompt; it asks the waiting worker to take
// over when the reader presses Reload. First install has no controller and
// activates at once.
self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;

  // API calls: network first, fall back to cache when offline.
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(
      fetch(req).catch(() => caches.match(req))
    );
    return;
  }

  // Everything else: cache first, then network, caching new responses.
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res && res.status === 200 && res.type === "basic") {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy));
        }
        return res;
      }).catch(() => {
        // A page with a query string (the reader at ?key=...) is not in the
        // cache by its full URL. Fall back to the cached page for its path,
        // so the reader shell still opens offline; the chapter itself comes
        // from the browser's offline chapter store.
        if (req.mode === "navigate") {
          return caches.match(url.pathname).then((shell) =>
            shell || caches.match("/offline.html"));
        }
      });
    })
  );
});
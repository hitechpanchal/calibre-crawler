/* Calibre Crawler service worker — offline app shell. */
const CACHE = "cc-shell-v458";
const SHELL = [
  "/",
  "/index.html",
  "/reader",
  "/guide",
  "/notebook",
  "/js/reader-main.js",
  "/js/user-fonts.js",
  "/js/cefr-words.json",
  "/favicon.svg",
  "/favicon.png",
  "/manifest.webmanifest",
  "/offline.html",
  // Every shipped font file, so the app keeps its faces offline.
  "/vendor/pdfjs/standard_fonts/FoxitDingbats.pfb",
  "/vendor/pdfjs/standard_fonts/FoxitFixed.pfb",
  "/vendor/pdfjs/standard_fonts/FoxitFixedBold.pfb",
  "/vendor/pdfjs/standard_fonts/FoxitFixedBoldItalic.pfb",
  "/vendor/pdfjs/standard_fonts/FoxitFixedItalic.pfb",
  "/vendor/pdfjs/standard_fonts/FoxitSerif.pfb",
  "/vendor/pdfjs/standard_fonts/FoxitSerifBold.pfb",
  "/vendor/pdfjs/standard_fonts/FoxitSerifBoldItalic.pfb",
  "/vendor/pdfjs/standard_fonts/FoxitSerifItalic.pfb",
  "/vendor/pdfjs/standard_fonts/FoxitSymbol.pfb",
  "/vendor/pdfjs/standard_fonts/LiberationSans-Bold.ttf",
  "/vendor/pdfjs/standard_fonts/LiberationSans-BoldItalic.ttf",
  "/vendor/pdfjs/standard_fonts/LiberationSans-Italic.ttf",
  "/vendor/pdfjs/standard_fonts/LiberationSans-Regular.ttf",
  "/vendor/quotecard/fonts/card/caveat-400.woff2",
  "/vendor/quotecard/fonts/card/cormorant-300.woff2",
  "/vendor/quotecard/fonts/card/courierprime-400.woff2",
  "/vendor/quotecard/fonts/card/dancingscript-400.woff2",
  "/vendor/quotecard/fonts/card/ebgaramond-400.woff2",
  "/vendor/quotecard/fonts/card/greatvibes-400.woff2",
  "/vendor/quotecard/fonts/card/ibmplexmono-400.woff2",
  "/vendor/quotecard/fonts/card/instrumentserif-400.woff2",
  "/vendor/quotecard/fonts/card/inter-400.woff2",
  "/vendor/quotecard/fonts/card/jetbrainsmono-400.woff2",
  "/vendor/quotecard/fonts/card/librebaskerville-400.woff2",
  "/vendor/quotecard/fonts/card/matangi-300.woff2",
  "/vendor/quotecard/fonts/card/montserrat-400.woff2",
  "/vendor/quotecard/fonts/card/newsreader-300.woff2",
  "/vendor/quotecard/fonts/card/oswald-400.woff2",
  "/vendor/quotecard/fonts/card/parisienne-400.woff2",
  "/vendor/quotecard/fonts/card/poppins-300.woff2",
  "/vendor/quotecard/fonts/card/spacemono-400.woff2",
  "/vendor/quotecard/fonts/card/spectral-300.woff2",
  "/vendor/quotecard/fonts/literata-italic-latin.woff2",
  "/vendor/quotecard/fonts/literata-latin.woff2",
  "/vendor/quotecard/fonts/playfairdisplay-latin.woff2",
  "/vendor/reader-fonts/accessibility/accessible-dfa.woff2",
  "/vendor/reader-fonts/accessibility/atkinson-bold-700.woff2",
  "/vendor/reader-fonts/accessibility/atkinson-italic-400.woff2",
  "/vendor/reader-fonts/accessibility/atkinson-italic-700.woff2",
  "/vendor/reader-fonts/accessibility/atkinson-regular-400.woff2",
  "/vendor/reader-fonts/accessibility/ia-writer-duo-bold.woff2",
  "/vendor/reader-fonts/accessibility/ia-writer-duo-bolditalic.woff2",
  "/vendor/reader-fonts/accessibility/ia-writer-duo-italic.woff2",
  "/vendor/reader-fonts/accessibility/ia-writer-duo-regular.woff2",
  "/vendor/reader-fonts/accessibility/lexend.woff2",
  "/vendor/reader-fonts/accessibility/opendyslexic-bold.woff2",
  "/vendor/reader-fonts/accessibility/opendyslexic-bolditalic.woff2",
  "/vendor/reader-fonts/accessibility/opendyslexic-italic.woff2",
  "/vendor/reader-fonts/accessibility/opendyslexic-regular.woff2",
  "/vendor/reader-fonts/librecaslon-400.woff2",
  "/vendor/reader-fonts/merriweather-400.woff2",
  "/vendor/reader-fonts/notosans-400.woff2",
  "/vendor/reader-fonts/notoserif-400.woff2",
  "/vendor/reader-fonts/roboto-400.woff2",
  "/vendor/reader-fonts/roboto-condensed-400.woff2",
  "/vendor/reader-fonts/cinzel-400.woff2",
  "/vendor/reader-fonts/barlow-condensed-400.woff2",
  "/vendor/reader-fonts/bebas-neue-400.woff2",
  "/vendor/reader-fonts/lato-400.woff2",
  "/vendor/reader-fonts/open-sans-400.woff2",
  "/vendor/reader-fonts/source-sans-3-400.woff2",
  "/vendor/reader-fonts/sourcecodepro-400.woff2",
  "/vendor/reader-fonts/sourceserif4-400.woff2",
  "/vendor/reader-fonts/ubuntu-400.woff2",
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
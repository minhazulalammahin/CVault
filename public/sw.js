const CACHE_NAME = "cvora-offline-v2";

const PRECACHE_ASSETS = [
  "/",
  "/scan",
  "/upload",
  "/review",
  "/candidates",
  "/history",
  "/analytics",
  "/export",
  "/settings",
  "/icon.svg",
  "/pdfjs/pdf.worker.min.mjs",
  "/tesseract/worker.min.js",
  "/tesseract/eng.traineddata.gz",
  "/tesseract/tesseract-core-simd-lstm.wasm.js",
  "/tesseract/tesseract-core-simd-lstm.wasm",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Cache-first for static Next bundles, OCR WASM/traineddata, PDF worker, and icons
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/tesseract/") ||
    url.pathname.startsWith("/pdfjs/") ||
    url.pathname === "/icon.svg"
  ) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy));
          }
          return res;
        });
      })
    );
    return;
  }

  // Network-first with cache fallback for app routes
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((m) => m || caches.match("/")))
  );
});


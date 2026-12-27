// Previous production cache: pet-habit-v1-3-2-production-release-20261225-wish
const CACHE_NAME = "pet-habit-v1-3-3-fast-start-20261226";
// Kept across releases, so that an update does not download every picture again.
const IMAGE_CACHE_NAME = "pet-habit-images-v1";
const HTML_NETWORK_TIMEOUT_MS = 1200;

// Only what the game needs to start. Pictures are saved the first time they are shown.
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./assets/vendor/react.production.min.js",
  "./assets/vendor/react-dom.production.min.js",
  "./src/analytics/traffic-source.js",
  "./src/analytics/google-sheet-schema.js",
  "./maggie-analytics.js",
  "./src/core/result.js",
  "./src/config/environment.js",
  "./src/core/feature-flags.js",
  "./src/adventure/adventure-foundation.js",
  "./src/adventure/forest-mini-game-pool-v1.js",
  "./src/adventure/mystery-forest-v1.js",
  "./src/adventure/forest-sudoku-v1.js",
  "./src/ui/movement-contract.js",
  "./src/ui/room-composition.js",
  "./src/platform/web-platform-adapter.js",
  "./src/analytics/analytics-manager.js",
  "./assets/vendor/supabase.min.js",
  "./src/data/repository.js",
  "./src/data/local-repository.js",
  "./src/data/pending-operations.js",
  "./src/data/mock-cloud-repository.js",
  "./src/data/supabase-cloud-repository.js",
  "./src/auth/supabase-auth-manager.js",
  "./src/core/conflict-manager.js",
  "./src/core/cloud-mapping-manager.js",
  "./src/core/cloud-migration-manager.js",
  "./src/core/save-manager.js",
  "./src/core/sync-manager.js",
  "./src/core/player-save-exporter.js",
  "./src/core/cloud-save-manager.js",
  "./src/core/app-boot.js",
  "./src/platform-foundation-init.js",
  "./assets/app/game.js?v=947aa300d6",
  "./assets/icons/favicon.png",
  "./assets/icons/apple-touch-icon.png",
  "./assets/icons/icon-192.png"
];

self.addEventListener("install", event => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(CORE_ASSETS.map(path => new Request(path, {cache:"no-cache"}))))
      .catch(() => undefined)
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME && key !== IMAGE_CACHE_NAME).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  let url;
  try{url = new URL(request.url);}catch(e){url = null;}
  if (url && (
    url.hostname === "script.google.com" ||
    url.hostname.endsWith(".googleusercontent.com") ||
    url.hostname.endsWith(".supabase.co") ||
    url.hostname === "cdn.jsdelivr.net" ||
    url.hostname === "accounts.google.com"
  )) return;
  if (request.method !== "GET") return;

  if (request.mode === "navigate") {
    const timeout = new Promise((_, reject) => {
      setTimeout(() => reject(new Error("html_network_timeout")), HTML_NETWORK_TIMEOUT_MS);
    });
    const network = fetch(request, {cache:"no-store"})
      .then(response => {
        const copy = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put("./index.html", copy));
        return response;
      });
    event.respondWith(
      Promise.race([network, timeout])
        .catch(() => caches.match("./index.html").then(cached => cached || network))
    );
    return;
  }

  if (url && url.origin === location.origin && /\.(png|webp|jpe?g|gif|svg)$/i.test(url.pathname)) {
    // Show the saved picture at once, then check for a newer one in the background.
    const saved = caches.open(IMAGE_CACHE_NAME).then(cache => cache.match(request));
    const fresh = fetch(request, {cache:"no-cache"}).then(response => {
      if (response.status !== 200) return response;
      const copy = response.clone();
      return caches.open(IMAGE_CACHE_NAME)
        .then(cache => cache.put(request, copy))
        .catch(() => undefined)
        .then(() => response);
    });
    event.waitUntil(fresh.catch(() => undefined));
    event.respondWith(saved.catch(() => undefined).then(cached => cached || fresh));
    return;
  }

  if (url && url.origin === location.origin && (url.searchParams.has("v") || url.pathname.includes("/assets/vendor/"))) {
    // game.js has its version in the address, and vendor files only change with a release (new CACHE_NAME).
    event.respondWith(
      caches.match(request).then(cached => cached || fetch(request).then(response => {
        if (response.status === 200) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
        }
        return response;
      }))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(cached => {
      const network = fetch(request, {cache:"no-store"}).then(response => {
        if (response && response.ok && url && url.origin === location.origin) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
        }
        return response;
      });
      return network.catch(() => cached);
    })
  );
});


const cacheName = "__DDM_CACHE__";
const assetCacheName = "__DDM_ASSET_CACHE__";
const assets = "__DDM_ASSETS__";
const root = self.registration.scope;
const assetUrls = new Set(assets.map(name => new URL(name, root).href));
const entryPaths = new Set([new URL(root).pathname, new URL("index.html", root).pathname]);
const reviewUrl = new URL("experimentar.html", root);
const hasReview = "__DDM_REVIEW__";

// A release that changes only the interface can reuse the existing photos.
// Check the actual entries in case an earlier installation was interrupted.
async function cacheAssets() {
  const cache = await caches.open(assetCacheName);
  const saved = new Set((await cache.keys()).map(request => request.url));
  const missing = [...assetUrls].filter(url => !saved.has(url));
  await cache.addAll(missing.map(url => new Request(url, {cache: "no-cache", redirect: "error"})));
}

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    // Fetch the canonical page directly. A cached redirect can fail on navigation.
    await Promise.all([
      cache.add(new Request(root, {cache: "reload", redirect: "error"})),
      cacheAssets()
    ]);
    if (hasReview) {
      // Static hosts may redirect .html to the clean URL. Cache the final page body
      // so both navigation forms work offline without replaying a redirect.
      const review = await fetch(reviewUrl, {cache: "reload"});
      if (!review.ok || new URL(review.url).origin !== self.location.origin) throw Error("Pré-visualização indisponível");
      await cache.put(reviewUrl, new Response(review.body, {headers: review.headers}));
    }
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith("ddm-postos-") && name !== cacheName && name !== assetCacheName)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

async function serve(request, cacheUrl, store = cacheName) {
  const cached = await caches.match(cacheUrl, {cacheName: store}).catch(() => undefined);
  if (cached && !cached.redirected) return cached;
  return fetch(request);
}

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (request.mode === "navigate" && entryPaths.has(url.pathname)) {
    event.respondWith(serve(request, root));
  } else if (hasReview && request.mode === "navigate" &&
      (url.pathname === reviewUrl.pathname || url.pathname === reviewUrl.pathname.slice(0, -5))) {
    event.respondWith(serve(request, reviewUrl.href));
  } else if (assetUrls.has(url.href)) {
    event.respondWith(serve(request, url.href, assetCacheName));
  }
});

/*
 * A deliberately small service worker.
 *
 * It exists so the browser will offer to install AREA, and so an installed
 * copy opens instead of showing a network error when the machine is offline.
 * It is NOT a caching layer for the API: workflows, runs and the catalogue
 * are always fetched from the network, because a stale workflow shown as
 * current is worse than no workflow at all.
 *
 * The rules:
 *   - API calls and anything that is not a GET: network only, never cached.
 *   - Navigations: network first, falling back to the cached shell so an
 *     installed app opens offline and can say so itself.
 *   - Build assets: they carry a content hash in the name, so they can be
 *     served from the cache and kept.
 *
 * skipWaiting and clients.claim together mean a new version takes over on
 * the next load rather than waiting for every tab to close — the classic way
 * a service worker strands people on an old build.
 */
// Bumped when a cached asset changes in place. v2: the brand mark moved
// from teal to blue and the old icons had to be evicted.
const VERSION = 'area-v2'
const SHELL = '/index.html'

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll([SHELL, '/'])).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (e) => {
  const { request } = e
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return          // the API lives elsewhere
  if (url.pathname.startsWith('/api/')) return             // never cache the API

  if (request.mode === 'navigate') {
    e.respondWith(
      fetch(request)
        .then((res) => {
          const copy = res.clone()
          caches.open(VERSION).then((c) => c.put(SHELL, copy))
          return res
        })
        .catch(() => caches.match(SHELL)),
    )
    return
  }

  // Hashed build output and fonts: cache first and keep, because a new build
  // gives them a new name. Nothing under these paths is ever edited in place.
  if (/\/assets\/|\/fonts\//.test(url.pathname)) {
    e.respondWith(
      caches.match(request).then((hit) => hit ?? fetch(request).then((res) => {
        const copy = res.clone()
        if (res.ok) caches.open(VERSION).then((c) => c.put(request, copy))
        return res
      })),
    )
    return
  }

  // Icons are NOT hashed: icon-192.png keeps that name for the life of the
  // product, so it is edited in place whenever the brand changes. Cache first
  // would serve the old mark for ever - which is exactly what happened when
  // the palette moved off teal and the installed app kept showing it.
  //
  // Stale while revalidate: answer from the cache so the icon still appears
  // offline, and refresh it in the background so the next load is correct.
  if (/\/icons\//.test(url.pathname)) {
    e.respondWith(
      caches.match(request).then((hit) => {
        const fresh = fetch(request).then((res) => {
          if (res.ok) {
            const copy = res.clone()
            caches.open(VERSION).then((c) => c.put(request, copy))
          }
          return res
        }).catch(() => hit)
        return hit ?? fresh
      }),
    )
  }
})

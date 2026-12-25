/*
 * The service worker: what makes the game work with no signal.
 *
 * This file is a template. `sw/build.ts` fills in the placeholders below from the
 * built bundle — Vite hashes its output names, so the list cannot be written down here —
 * and the finished `sw.js` lands at the root of `dist/`. Nothing registers it in
 * development; see `src/session/offline.ts` and the route registration in `main.ts`.
 *
 * Two caches separate the versioned shell from stable media:
 *
 * - The *shell* — both pages, the bundle, the manifest, the icons — is precached at
 *   install and served cache-first forever after. Its cache is named after the build, and
 *   a new build's worker deletes the old one on activation. An update therefore arrives
 *   whole, on the launch after the one that fetched it, and never as a new index.html
 *   pointing at scripts that are not there. There is deliberately no network-first here:
 *   a car with one bar of signal is exactly the case this exists for, and network-first
 *   would hang the boot screen on it.
 *
 * - The globe *textures* are precached too, but into the media cache, which is not
 *   named after the build: they do not change when the code does, and re-downloading
 *   three megabytes on every deploy is not a price worth paying. They are added one at a
 *   time and a failure is tolerated, because they are drop-in files that may not exist.
 *   Replace one under the same name and a device that has it cached keeps the old one
 *   until MEDIA_CACHE below is bumped.
 *
 * - Small discovery thumbnails are included in the media precache for offline controls
 *   and journal pictures. Full discovery photographs are never precached: requested on a
 *   find or deliberate opening, they enter the media cache after use and remain available
 *   offline. The two image sizes have different loading policies.
 *
 * HEAD requests are the game's own probes for optional files. Online they pass straight
 * through; offline, a probe for something the cache holds is answered from it, or the
 * game would fall back to a generated texture while the real one sat on the device.
 */

const VERSION = '__VERSION__';
const SHELL = __SHELL__;
const TEXTURES = __TEXTURES__;

const SHELL_CACHE = 'spaceninja-shell-' + VERSION;
const MEDIA_CACHE = 'spaceninja-media-v1';

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const shell = await caches.open(SHELL_CACHE);
      await shell.addAll(SHELL);
      const media = await caches.open(MEDIA_CACHE);
      await Promise.allSettled(
        TEXTURES.map(async (url) => {
          if (await media.match(url)) return;
          const response = await fetch(url);
          if (response.ok) await media.put(url, response);
        }),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name.startsWith('spaceninja-shell-') && name !== SHELL_CACHE)
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (new URL(request.url).origin !== self.location.origin) return;
  if (request.method === 'HEAD') {
    event.respondWith(probe(request));
  } else if (request.method !== 'GET') {
    return;
  } else if (request.mode === 'navigate') {
    // Only the actual game routes use its shell. A nested design preview must not
    // receive the game's HTML with module/asset URLs relative to the wrong directory.
    const path = new URL(request.url).pathname;
    const scope = new URL(self.registration.scope).pathname;
    if (path === scope || path === scope + 'index.html') event.respondWith(shell(request, 'index.html'));
    else if (path === scope + 'classic.html') event.respondWith(shell(request, 'classic.html'));
  } else {
    event.respondWith(resource(request));
  }
});

/** The game, or the older one with its query routes such as `?grownups` and `?voices`. */
async function shell(request, page) {
  const cached = await caches.match(new URL(page, self.registration.scope).href, {
    cacheName: SHELL_CACHE,
  });
  return cached ?? fetch(request);
}

async function resource(request) {
  // ignoreVary: shell files are content-hashed and media is keyed by URL, so a host's
  // `Vary: Origin` must not turn a module script's CORS-mode request into an offline miss.
  const cached = await caches.match(request, { ignoreSearch: true, ignoreVary: true });
  if (cached) return cached;
  const response = await fetch(request);
  // Only images are kept: that is the textures and the photographs, and nothing else
  // the page asks for at runtime is worth the space. Sourcemaps in particular are not.
  if (response.ok && (response.headers.get('content-type') ?? '').startsWith('image/')) {
    const media = await caches.open(MEDIA_CACHE);
    await media.put(request, response.clone());
  }
  return response;
}

async function probe(request) {
  try {
    return await fetch(request);
  } catch (error) {
    const cached = await caches.match(request.url, { ignoreSearch: true, ignoreVary: true });
    if (cached) return new Response(null, { status: 200, headers: cached.headers });
    throw error;
  }
}

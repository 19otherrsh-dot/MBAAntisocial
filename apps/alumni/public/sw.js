/*
 * Alumni Network service worker.
 *
 * Keeps three kinds of page for when there is no signal, because they are
 * needed exactly where signals are bad: a ticket, a membership card, and the
 * check-in page at the door. A page is kept only once someone has opened it,
 * and everything is dropped when they sign out.
 *
 * API responses are never kept here. They are other people's details.
 *
 * Bump VERSION to retire every cache on the next visit.
 */
const VERSION = 'v1';
const STATIC_CACHE = `static-${VERSION}`;
const PAGE_CACHE = `pages-${VERSION}`;
const KEPT = [
  [/^\/events\/[^/]+\/ticket$/, 'A ticket'],
  [/^\/membership\/card$/, 'Your membership card'],
  [/^\/door\/[^/]+$/, 'Check people in'],
];
const labelFor = (path) => (KEPT.find(([pattern]) => pattern.test(path)) || [])[1];

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== STATIC_CACHE && key !== PAGE_CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (url.pathname.startsWith('/_next/static/')) event.respondWith(cacheFirst(request));
  else if (request.mode === 'navigate') event.respondWith(networkFirst(request, url.pathname));
});

/** Build files are named after what is in them, so a kept one is never out of date. */
async function cacheFirst(request) {
  const cache = await caches.open(STATIC_CACHE);
  const kept = await cache.match(request, { ignoreVary: true });
  if (kept) return kept;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}

async function networkFirst(request, path) {
  if (!labelFor(path)) return fetch(request).catch(offlinePage);
  const cache = await caches.open(PAGE_CACHE);
  try {
    const response = await fetch(request);
    if (response.ok && !response.redirected) await cache.put(path, response.clone());
    // Sent elsewhere, or refused: whoever this is has no right to the page now.
    else if (response.status < 500) await cache.delete(path);
    return response;
  } catch {
    return (await cache.match(path, { ignoreVary: true })) || offlinePage();
  }
}

/** Instead of the browser's own error: what can still be opened. */
async function offlinePage() {
  const kept = await (await caches.open(PAGE_CACHE)).keys();
  const links = kept.map((request) => new URL(request.url).pathname).map((path) => `<li><a href="${encodeURI(path)}">${labelFor(path)}</a></li>`);
  const body = links.length ? `<p>These are saved on this phone:</p><ul>${links.join('')}</ul>` : '<p>Try again when you have a signal.</p>';
  return new Response(
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>You are offline</title><style>body{font:16px/1.6 system-ui,sans-serif;max-width:26rem;margin:20vh auto;padding:0 1rem;color-scheme:light dark}a{font-size:1.1rem;line-height:2.4}</style><h1>You are offline</h1>${body}</html>`,
    { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
  );
}

/** Keeps a page along with everything it is built from, and says whether it managed. */
async function keep(path) {
  if (!labelFor(path)) return false;
  const response = await fetch(path, { credentials: 'same-origin' });
  if (!response.ok || response.redirected) return false;
  const html = await response.clone().text();
  const files = new Set([...html.matchAll(/\/_next\/static\/[^"'\\\s)<>]+/g)].map(([file]) => file));
  await Promise.all([...files].map((file) => cacheFirst(new Request(file))));
  await (await caches.open(PAGE_CACHE)).put(path, response);
  return true;
}

self.addEventListener('message', (event) => {
  const { keep: path } = event.data || {};
  const [port] = event.ports;
  if (typeof path !== 'string' || !port) return;
  event.waitUntil(keep(path).catch(() => false).then((kept) => port.postMessage(kept)));
});

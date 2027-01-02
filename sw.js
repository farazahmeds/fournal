/* Fournal service worker: lets the app open with no connection.
   Network first, always: whenever the server can be reached you get the
   newest version (so a merge to main reaches installed apps on their next
   open), and the copy kept here is refreshed. Only with no connection does
   the saved copy answer. Requests to other sites (the login service,
   Google) are never touched. Your entries are not kept here; they live,
   encrypted, in the page's own storage. */
const CACHE = 'fournal-app';
const CORE = ['/', '/packages.js', '/packages.css', '/packages/catalog.json', '/packages/fournal-site.json', '/config.js', '/gkey.js', '/demo.js', '/word.js', '/slides.js', '/world/data.js', '/world/world.js', '/world/flags.png', '/world/crumple.webp', '/vendor/supabase.js', '/fonts/WebPlus_IBM_VGA_8x16.woff',
  '/fonts/JetBrainsMonoNL-Regular.woff2', '/fonts/JetBrainsMonoNL-Italic.woff2',
  '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/icon-180.png',
  /* maths (KaTeX), so formulas still draw offline; rarer fonts are kept once used */
  '/vendor/katex/katex.min.js', '/vendor/katex/katex.min.css',
  '/vendor/katex/fonts/KaTeX_Main-Regular.woff2', '/vendor/katex/fonts/KaTeX_Main-Italic.woff2', '/vendor/katex/fonts/KaTeX_Main-Bold.woff2', '/vendor/katex/fonts/KaTeX_Math-Italic.woff2', '/vendor/katex/fonts/KaTeX_AMS-Regular.woff2', '/vendor/katex/fonts/KaTeX_Size1-Regular.woff2', '/vendor/katex/fonts/KaTeX_Size2-Regular.woff2', '/vendor/katex/fonts/KaTeX_Size3-Regular.woff2', '/vendor/katex/fonts/KaTeX_Size4-Regular.woff2'];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(CORE.map(u =>
    fetch(u, {cache: 'no-cache'}).then(r => r.ok && c.put(u, r)).catch(() => {})))));
});
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  /* the MCP server and its sign-in (the connect page) always go to the network, never the cache */
  if (/^\/(mcp|oauth|api|connect|\.well-known)(\/|$)/.test(url.pathname)) return;
  const nav = req.mode === 'navigate';
  /* the app is one page: every navigation inside it is the same index.html,
     except the separate /privacy and /terms pages */
  const key = nav && !/^\/(privacy|terms)\b/.test(url.pathname) ? '/' : url.pathname;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const net = fetch(req, {cache: 'no-cache'}).then(r => {
      if (r.ok && r.type === 'basic') cache.put(key, r.clone());
      return r;
    });
    e.waitUntil(net.catch(() => {}));
    /* on a very slow connection, opening the app falls back to the saved
       copy after a few seconds rather than hanging (the new one is still saved) */
    const slow = nav ? new Promise(res => setTimeout(res, 4000)) : null;
    try {
      const r = await (slow ? Promise.race([net, slow]) : net);
      if (r) return r;
      const hit = await cache.match(key, {ignoreSearch: true});
      return hit || await net;
    } catch (err) {
      const hit = await cache.match(key, {ignoreSearch: true});
      if (hit) return hit;
      throw err;
    }
  })());
});

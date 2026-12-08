/**
 * TacticBoard Service Worker for Offline PWA Support
 */

const CACHE_NAME = 'tacticboard-offline-v2';

const PRECACHE_ASSETS = [
  '/',
  '/board',
  '/manifest.json',
  '/logo.png',
  '/favicon.svg',
  '/icons.svg',
];

async function collectViteBuildAssets() {
  try {
    const res = await fetch('/build/manifest.json', { cache: 'no-store' });
    if (!res.ok) return [];
    const manifest = await res.json();
    const urls = new Set();
    Object.values(manifest).forEach((entry) => {
      if (entry.file) urls.add(`/build/${entry.file}`);
      (entry.css || []).forEach((css) => urls.add(`/build/${css}`));
      (entry.assets || []).forEach((asset) => urls.add(`/build/${asset}`));
    });
    return Array.from(urls);
  } catch {
    return [];
  }
}

// Install: Pre-cache core shell + all Vite-built assets from manifest.json
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      const buildAssets = await collectViteBuildAssets();
      const assetsToCache = [...new Set([...PRECACHE_ASSETS, ...buildAssets])];
      for (const asset of assetsToCache) {
        try {
          await cache.add(asset);
        } catch (err) {
          console.warn('[PWA SW] Failed to precache:', asset, err);
        }
      }
    })
  );
  self.skipWaiting();
});

// Activate: Remove stale caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
    ))
  );
  self.clients.claim();
});

// Fetch: Network-first for navigation, stale-while-revalidate for static assets (never cache /api/)
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (!url.protocol.startsWith('http')) return;
  if (url.origin === self.location.origin && url.pathname.startsWith('/api/')) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((networkRes) => {
          if (networkRes && networkRes.ok) {
            const resClone = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, resClone));
          }
          return networkRes;
        })
        .catch(async () => {
          return (await caches.match(req))
            || (await caches.match('/board'))
            || (await caches.match('/'))
            || new Response(
              '<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><title>TacticBoard Offline</title></head><body style="font-family:sans-serif;background:#0d1117;color:#fff;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;text-align:center;"><div><h1 style="color:#0ea5e9;">TacticBoard Mode Offline</h1><a href="/board" style="color:#fff;">Buka Papan Taktik</a></div></body></html>',
              { headers: { 'Content-Type': 'text/html; charset=utf-8' } }
            );
        })
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      const fetchPromise = fetch(req)
        .then((networkRes) => {
          if (networkRes && networkRes.ok && (networkRes.type === 'basic' || networkRes.type === 'cors')) {
            const resClone = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, resClone));
          }
          return networkRes;
        })
        .catch(() => cached);

      return cached || fetchPromise;
    })
  );
});

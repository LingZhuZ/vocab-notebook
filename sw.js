/* 背单词 PWA Service Worker
   策略：
   - 页面导航 / 词库(words-data.js, words.json) → 网络优先，离线回退缓存
   - 音频 audio/*.wav → 缓存优先（生成后基本不变，省流量）
   - 样式/脚本/图标 → 先给缓存，后台静默更新
*/
const VERSION = 'v2026.12.19.1';
const SHELL_CACHE = 'vocab-shell-' + VERSION;
const AUDIO_CACHE = 'vocab-audio-v1';

const SHELL_ASSETS = [
  './',
  './index.html',
  './styles.css',
  './engine.js',
  './app.js',
  './words-data.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(SHELL_CACHE).then(function (cache) {
      return Promise.all(
        SHELL_ASSETS.map(function (url) {
          return cache.add(new Request(url, { cache: 'reload' })).catch(function () {
            return null;
          });
        })
      );
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (key) {
          return key !== SHELL_CACHE && key !== AUDIO_CACHE;
        }).map(function (key) {
          return caches.delete(key);
        })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

function isAudio(url) {
  return url.pathname.indexOf('/audio/') >= 0;
}

function isWordData(url) {
  return /\/words-data\.js$/.test(url.pathname) || /\/words\.json$/.test(url.pathname);
}

async function networkFirst(request, cacheName, fallbackUrl) {
  const cache = await caches.open(cacheName);
  try {
    const response = await fetch(request, { cache: 'no-cache' });
    if (response && response.ok) {
      cache.put(request, response.clone());
    }
    return response;
  } catch (error) {
    const cached = (await cache.match(request)) || (fallbackUrl ? await cache.match(fallbackUrl) : null);
    if (cached) return cached;
    throw error;
  }
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response && response.ok) {
    cache.put(request, response.clone());
  }
  return response;
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const network = fetch(request).then(function (response) {
    if (response && response.ok) {
      cache.put(request, response.clone());
    }
    return response;
  }).catch(function () {
    return null;
  });
  return cached || (await network) || Response.error();
}

self.addEventListener('fetch', function (event) {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, SHELL_CACHE, './index.html'));
    return;
  }
  if (isAudio(url)) {
    event.respondWith(cacheFirst(request, AUDIO_CACHE));
    return;
  }
  if (isWordData(url)) {
    event.respondWith(networkFirst(request, SHELL_CACHE, './words-data.js'));
    return;
  }
  event.respondWith(staleWhileRevalidate(request, SHELL_CACHE));
});

self.addEventListener('message', function (event) {
  if (event.data === 'skip-waiting') {
    self.skipWaiting();
  }
});

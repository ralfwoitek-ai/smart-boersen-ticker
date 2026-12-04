// ═══════════════════════════════════════════════
// SERVICE WORKER — Smart Börsen Ticker · sw.js
// Version: v2.7.2 · Stand: 04.12.2026
// Muss bei JEDER Änderung an index.html mit hochgezählt werden →
// Browser erkennt Änderung, löscht alten Cache, lädt neue Version.
// ───────────────────────────────────────────────
// Änderungsprotokoll
// v2.7.2 04.12.2026  gleiche Nummer wie App V2.7.2 (Regel-Check nur aktuelle Tageskurse)
// v2.7.1 03.12.2026  gleiche Nummer wie App V2.7.1 (Tag 0 = WARTEN, Reiter-Markierung)
// v2.7.0 03.12.2026  gleiche Nummer wie App V2.7.0 (3-Monitor-Ansicht)
// v2.6.9 03.12.2026  gleiche Nummer wie App V2.6.9 (Regel-Bilanz / Testdepot)
// v2.6.8 03.12.2026  gleiche Nummer wie App V2.6.8 (neuer Sprungtag im Regel-Check)
// v2.6.7 02.12.2026  gleiche Nummer wie App V2.6.7 (Beschriftung Trend, News-Titel)
// v2.6.6 02.12.2026  gleiche Nummer wie App V2.6.6 (Beobachten, Preisgrenzen, Unter Marke)
// v2.6.5 02.12.2026  gleiche Nummer wie App V2.6.5 (Protokoll-Datum, Bereinigung)
// v2.6.4 01.12.2026  gleiche Nummer wie App V2.6.4 (Regel-Check)
// v2.6.3 01.12.2026  gleiche Nummer wie App V2.6.3 (Schrift, Handelsblatt-News)
// v2.6.2 01.12.2026  gleiche Nummer wie App V2.6.2 (Mover-Volumen, Tages-Indikatoren, News-Filter)
// v2.6.1 30.11.2026  gleiche Nummer wie App V2.6.1 (News-Laufband orange/größer)
// v2.6.0 30.11.2026  gleiche Nummer wie App V2.6.0 (Reiter MOVER)
// v2.5.8 30.11.2026  Versionskopf; gleiche Nummer wie App V2.5.8
// v2.5.3 27.11.2026  Nur eigene Dateien aus dem Cache (EODHD-Kurse froren ein),
//                    Neuladen am Browser-Cache vorbei (cache:'reload')
// ═══════════════════════════════════════════════
const VERSION = 'v2.7.2';
const CACHE_NAME = `boersen-ticker-${VERSION}`;

// Dateien die gecached werden sollen
const CACHE_FILES = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
];

// ── INSTALL: neuen Cache befüllen ──────────────
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      // Einzeln cachen — wenn icon fehlt, kein Absturz
      // ✅ V2.5.3: cache:'reload' umgeht den Browser-Cache, sonst kann
      //    die ALTE index.html (GitHub Pages: bis 10 min) im neuen Cache landen
      return Promise.allSettled(
        CACHE_FILES.map(file =>
          cache.add(new Request(file, { cache: 'reload' })).catch(() => {/* Datei fehlt — ignorieren */})
        )
      );
    })
  );
  // Sofort übernehmen ohne auf Tab-Close zu warten
  self.skipWaiting();
});

// ── ACTIVATE: alte Caches löschen ─────────────
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(key => key.startsWith('boersen-ticker-') && key !== CACHE_NAME)
          .map(key => {
            console.log('[SW] Alter Cache gelöscht:', key);
            return caches.delete(key);
          })
      )
    ).then(() => self.clients.claim())
  );
});

// ── FETCH ──────────────────────────────────────
self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);

  // ✅ V2.5.3: Nur eigene App-Dateien (gleiche Domain, GET) aus dem Cache.
  //    Alles Fremde (Yahoo, Proxys, Finnhub, TwelveData, EODHD, Google-Tracking,
  //    Schriften …) geht immer direkt ins Netz. Vorher fehlte EODHD in der
  //    Ausnahmeliste → Kurse wurden eingefroren aus dem Cache geliefert.
  if (req.method !== 'GET' || url.origin !== self.location.origin) {
    return; // Browser erledigt den Request normal, ohne Service Worker
  }

  // App-Dateien: Cache-first, Netz als Fallback
  event.respondWith(
    caches.match(req).then(cached => {
      if (cached) return cached;
      return fetch(req).then(response => {
        // Nur gültige Antworten cachen
        if (!response || response.status !== 200 || response.type === 'opaque') {
          return response;
        }
        const toCache = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(req, toCache));
        return response;
      }).catch(() => new Response('Offline', { status: 503 }));
    })
  );
});

// ── SKIP_WAITING Nachricht empfangen ──────────
self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

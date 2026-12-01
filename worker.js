// ═══════════════════════════════════════════════════════════════
// Börsen-Ticker · eigener Zwischenserver (Cloudflare Worker) · worker.js
// Version: 2.2.0 · Stand: 01.12.2026
// 1) ?url=…   → leitet AUSSCHLIESSLICH Yahoo-Kursabfragen (/v8/finance/chart/…) weiter
// 2) ?feed=…  → liefert eine der FEST eingetragenen Nachrichtenquellen
// Alles andere wird abgelehnt, damit niemand den Worker als offenen
// Proxy missbrauchen kann.
// ───────────────────────────────────────────────────────────────
// Änderungsprotokoll
// 2.2.0 01.12.2026  Neue Nachrichtenquelle Handelsblatt Finanzen (?feed=handelsblatt)
// 2.1.0 30.11.2026  Versionsnummer in Antwort und Kopfzeile (X-Worker-Version)
// 2.0.0 30.11.2026  Nachrichtenquellen Yahoo DAX + Tagesschau Wirtschaft
// 1.0.0 30.11.2026  Erste Version: Yahoo-Kursabfragen mit Missbrauchssperre
// ═══════════════════════════════════════════════════════════════

const WORKER_VERSION = '2.2.0';

// Deine App-Adresse. Nur von dieser Seite aus darf der Browser den Worker nutzen.
const ALLOWED_ORIGINS = ['https://ralfwoitek-ai.github.io'];

const ALLOWED_HOSTS = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];
const ALLOWED_PATH = /^\/v8\/finance\/chart\/[^/]+$/;

// Nachrichtenquellen: nur diese festen Adressen, keine frei wählbaren
const FEEDS = {
  yahoo: 'https://feeds.finance.yahoo.com/rss/2.0/headline?s=%5EGDAXI&region=DE&lang=de-DE',
  tagesschau: 'https://www.tagesschau.de/wirtschaft/index~rss2.xml',
  handelsblatt: 'https://feeds.cms.handelsblatt.com/finanzen',
};

export default {
  async fetch(request) {
    const origin = request.headers.get('Origin') || '';
    const cors = {
      'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Vary': 'Origin',
      'X-Worker-Version': WORKER_VERSION,
      'Access-Control-Expose-Headers': 'X-Worker-Version',
    };

    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (request.method !== 'GET') return new Response('Nur GET erlaubt', { status: 405, headers: cors });

    // Fremde Webseiten abweisen (Aufruf direkt in der Adresszeile bleibt zum Testen erlaubt)
    if (origin && !ALLOWED_ORIGINS.includes(origin)) {
      return new Response('Herkunft nicht erlaubt', { status: 403, headers: cors });
    }

    const params = new URL(request.url).searchParams;

    // ── Nachrichten ──────────────────────────────
    const feed = params.get('feed');
    if (feed !== null) {
      const src = FEEDS[feed];
      if (!src) return new Response('Unbekannte Quelle', { status: 404, headers: cors });
      try {
        const up = await fetch(src, {
          headers: { 'User-Agent': 'Mozilla/5.0', 'Accept': 'application/rss+xml, application/xml, text/xml' },
          cf: { cacheTtl: 300, cacheEverything: true }, // Nachrichten max. alle 5 min neu holen
        });
        const body = await up.text();
        return new Response(body, {
          status: up.status,
          headers: { ...cors, 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=300' },
        });
      } catch (e) {
        return new Response('Nachrichtenquelle nicht erreichbar', { status: 502, headers: cors });
      }
    }

    // ── Kurse ────────────────────────────────────
    const target = params.get('url');
    if (!target) {
      return new Response(`Börsen-Ticker-Worker läuft ✓ · Version ${WORKER_VERSION} (Kurse + Nachrichten)`, {
        headers: { ...cors, 'Content-Type': 'text/plain; charset=utf-8' },
      });
    }

    let t;
    try { t = new URL(target); } catch { return new Response('Ungültige Adresse', { status: 400, headers: cors }); }
    if (t.protocol !== 'https:' || !ALLOWED_HOSTS.includes(t.hostname) || !ALLOWED_PATH.test(t.pathname)) {
      return new Response('Ziel nicht erlaubt', { status: 403, headers: cors });
    }

    try {
      const upstream = await fetch(t.toString(), {
        headers: { 'User-Agent': 'Mozilla/5.0', 'Accept': 'application/json' },
        cf: { cacheTtl: 15, cacheEverything: true }, // gleiche Abfrage max. alle 15 s an Yahoo
      });
      const body = await upstream.text();
      return new Response(body, {
        status: upstream.status,
        headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=15' },
      });
    } catch (e) {
      return new Response('Yahoo nicht erreichbar', { status: 502, headers: cors });
    }
  },
};

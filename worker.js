// ═══════════════════════════════════════════════════════════════
// Börsen-Ticker · eigener Zwischenserver (Cloudflare Worker)
// Leitet AUSSCHLIESSLICH Yahoo-Finance-Kursabfragen (/v8/finance/chart/…)
// an Yahoo weiter. Alles andere wird abgelehnt, damit niemand den Worker
// als offenen Proxy missbrauchen kann.
// ═══════════════════════════════════════════════════════════════

// Deine App-Adresse. Nur von dieser Seite aus darf der Browser den Worker nutzen.
const ALLOWED_ORIGINS = ['https://ralfwoitek-ai.github.io'];

const ALLOWED_HOSTS = ['query1.finance.yahoo.com', 'query2.finance.yahoo.com'];
const ALLOWED_PATH = /^\/v8\/finance\/chart\/[^/]+$/;

export default {
  async fetch(request) {
    const origin = request.headers.get('Origin') || '';
    const cors = {
      'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Vary': 'Origin',
    };

    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (request.method !== 'GET') return new Response('Nur GET erlaubt', { status: 405, headers: cors });

    // Fremde Webseiten abweisen (Aufruf direkt in der Adresszeile bleibt zum Testen erlaubt)
    if (origin && !ALLOWED_ORIGINS.includes(origin)) {
      return new Response('Herkunft nicht erlaubt', { status: 403, headers: cors });
    }

    const target = new URL(request.url).searchParams.get('url');
    if (!target) {
      return new Response('Börsen-Ticker-Worker läuft ✓', {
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

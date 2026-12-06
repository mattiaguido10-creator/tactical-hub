// Tactical Hub Pro — dependency-free local sync server.
// Serves the static app, proxies ESPN with CORS, caches JSON on disk with
// intelligent TTLs and exposes derived advanced metrics.
//
// Start:  node server/server.js
// Default: http://127.0.0.1:8787

import http from 'node:http';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { MARKET_SOURCES, collectMarketItems } from './market.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CACHE_DIR = path.join(__dirname, 'cache');
const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || '127.0.0.1';

const SITE_API = 'https://site.api.espn.com/apis/site/v2/sports/soccer';
const WEB_API = 'https://site.web.api.espn.com/apis/v2/sports/soccer';
const USER_AGENT = 'TacticalHubPro/2.0 (+local match-analysis cache)';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

const inflight = new Map();

function send(res, status, body, headers = {}) {
  res.writeHead(status, {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept',
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  });
  res.end(body);
}

function sendJson(res, status, payload, headers = {}) {
  send(res, status, JSON.stringify(payload), {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  });
}

function cacheFile(url) {
  const hash = crypto.createHash('sha1').update(url).digest('hex');
  return path.join(CACHE_DIR, `${hash}.json`);
}

function ttlFor(url, body) {
  const pathname = new URL(url).pathname;
  if (pathname.includes('/standings')) return 15 * 60 * 1000;
  if (pathname.includes('/news')) return 10 * 60 * 1000;
  if (pathname.includes('/scoreboard')) return 60 * 1000;
  if (pathname.includes('/roster')) return 6 * 60 * 60 * 1000;
  if (pathname.includes('/schedule')) return 30 * 60 * 1000;
  if (pathname.includes('/summary')) {
    const state = body?.header?.competitions?.[0]?.status?.type?.state;
    if (state === 'in') return 30 * 1000;
    if (state === 'post') return 7 * 24 * 60 * 60 * 1000;
    return 60 * 60 * 1000;
  }
  return 10 * 60 * 1000;
}

async function readCache(url) {
  try {
    const raw = await fs.readFile(cacheFile(url), 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    return null;
  }
}

async function writeCache(url, body, ttl) {
  const payload = { url, fetchedAt: Date.now(), ttl, body };
  await fs.mkdir(CACHE_DIR, { recursive: true });
  await fs.writeFile(cacheFile(url), JSON.stringify(payload), 'utf8');
}

const MARKET_TTL = 5 * 60 * 1000;

function marketCacheFile(league) {
  const safe = String(league || 'all').replace(/[^a-z0-9.-]/gi, '_');
  return path.join(CACHE_DIR, `market-${safe}.json`);
}

async function readMarketCache(league) {
  try {
    const raw = await fs.readFile(marketCacheFile(league), 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    return null;
  }
}

async function writeMarketCache(league, payload) {
  await fs.mkdir(CACHE_DIR, { recursive: true });
  await fs.writeFile(marketCacheFile(league), JSON.stringify({ league, fetchedAt: Date.now(), payload }), 'utf8');
}

async function fetchMarketFeed(league, force = false) {
  const cached = await readMarketCache(league);
  if (cached && !force && Date.now() - cached.fetchedAt < MARKET_TTL) {
    return { payload: cached.payload, cache: 'HIT', fetchedAt: cached.fetchedAt };
  }

  const feeds = await Promise.all(MARKET_SOURCES.map(async source => {
    try {
      const response = await fetch(source.url, {
        headers: {
          Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
          'User-Agent': USER_AGENT,
        },
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return { source, xml: await response.text() };
    } catch (err) {
      return { source, error: err.message };
    }
  }));

  const items = collectMarketItems(feeds);
  const scopedItems = league && league !== 'all'
    ? items.filter(item => (item.leagues || []).includes(league))
    : items;
  const payload = {
    ok: true,
    league: league || 'all',
    generatedAt: new Date().toISOString(),
    sources: MARKET_SOURCES.map(({ id, name, homepage, tier }) => ({ id, name, homepage, tier })),
    items: scopedItems,
    errors: feeds.filter(feed => feed.error).map(feed => ({ source: feed.source.name, error: feed.error })),
  };

  if (!scopedItems.length && cached) {
    return { payload: { ...cached.payload, cache: 'STALE' }, cache: 'STALE', fetchedAt: cached.fetchedAt };
  }
  await writeMarketCache(league, payload);
  return { payload, cache: scopedItems.length ? 'MISS' : 'EMPTY', fetchedAt: Date.now() };
}

async function fetchAndCache(url) {
  if (inflight.has(url)) return inflight.get(url);
  const job = (async () => {
    const existing = await readCache(url);
    if (existing && Date.now() - existing.fetchedAt < existing.ttl) {
      return { body: existing.body, cache: 'HIT', fetchedAt: existing.fetchedAt };
    }
    try {
      const response = await fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(25000),
      });
      if (!response.ok) throw new Error(`ESPN HTTP ${response.status}`);
      const body = await response.json();
      const ttl = ttlFor(url, body);
      await writeCache(url, body, ttl);
      return { body, cache: 'MISS', fetchedAt: Date.now() };
    } catch (err) {
      if (existing) {
        return { body: existing.body, cache: 'STALE', fetchedAt: existing.fetchedAt, warning: err.message };
      }
      throw err;
    }
  })();
  inflight.set(url, job);
  try {
    return await job;
  } finally {
    inflight.delete(url);
  }
}

function espnUrl(league, espnPath, search) {
  const isWeb = espnPath.startsWith('/standings');
  const host = isWeb ? WEB_API : SITE_API;
  const cleanPath = espnPath.startsWith('/') ? espnPath : `/${espnPath}`;
  return `${host}/${encodeURIComponent(league)}${cleanPath}${search || ''}`;
}

function statMap(entry) {
  const map = {};
  for (const stat of entry.stats || []) {
    if (stat?.name) map[stat.name] = Number(stat.value ?? stat.displayValue ?? 0);
  }
  return map;
}

function advancedMetrics(standingsJson) {
  const entries = standingsJson?.children?.[0]?.standings?.entries || [];
  return entries.map((entry, idx) => {
    const s = statMap(entry);
    const gp = s.gamesPlayed || 0;
    const pts = s.points || 0;
    const gf = s.pointsFor || 0;
    const ga = s.pointsAgainst || 0;
    const wins = s.wins || 0;
    const draws = s.ties || 0;
    const losses = s.losses || 0;
    const safeGp = gp || 1;
    return {
      rank: s.rank || idx + 1,
      teamId: String(entry.team?.id || ''),
      team: entry.team?.displayName || entry.team?.name || '',
      shortName: entry.team?.shortDisplayName || '',
      logo: entry.team?.logos?.[0]?.href || '',
      gamesPlayed: gp,
      wins,
      draws,
      losses,
      points: pts,
      goalsFor: gf,
      goalsAgainst: ga,
      goalDifference: gf - ga,
      pointsPerGame: Number((pts / safeGp).toFixed(2)),
      goalsForPerGame: Number((gf / safeGp).toFixed(2)),
      goalsAgainstPerGame: Number((ga / safeGp).toFixed(2)),
      goalDifferencePerGame: Number(((gf - ga) / safeGp).toFixed(2)),
      winPct: Number(((wins / safeGp) * 100).toFixed(1)),
      ppgIndex: Math.round((pts / safeGp / 3) * 100),
      attackIndex: Math.round((gf / safeGp / 3) * 100),
      defenseIndex: Math.round(Math.max(0, 100 - (ga / safeGp) * 33)),
      form: s.form || '',
      xg: s.expectedGoals ?? null,
      xga: s.expectedGoalsAgainst ?? null,
    };
  });
}

async function serveStatic(req, res) {
  const requestUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  let pathname;
  try {
    pathname = decodeURIComponent(requestUrl.pathname);
  } catch (err) {
    return send(res, 400, 'Bad request');
  }
  if (pathname === '/' || pathname === '') pathname = '/index.html';
  const filePath = path.resolve(ROOT, `.${pathname}`);
  if (!filePath.startsWith(ROOT)) return send(res, 403, 'Forbidden');
  try {
    const stat = await fs.stat(filePath);
    if (stat.isDirectory()) return send(res, 404, 'Not found');
    const data = await fs.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    send(res, 200, data, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=300',
    });
  } catch (err) {
    send(res, 404, 'Not found');
  }
}

async function handleApi(req, res, url) {
  if (req.method === 'OPTIONS') {
    return send(res, 204, '');
  }
  if (req.method !== 'GET') {
    return sendJson(res, 405, { ok: false, error: 'Method not allowed' });
  }

  if (url.pathname === '/api/health') {
    return sendJson(res, 200, {
      ok: true,
      service: 'tactical-hub-sync',
      version: '2.1.0',
      node: process.version,
      cacheDir: CACHE_DIR,
      marketSources: MARKET_SOURCES.map(source => source.name),
      now: new Date().toISOString(),
    });
  }

  if (url.pathname === '/api/market' || url.pathname.startsWith('/api/market/')) {
    const league = url.pathname === '/api/market'
      ? (url.searchParams.get('league') || 'all')
      : decodeURIComponent(url.pathname.slice('/api/market/'.length));
    const force = url.searchParams.get('refresh') === '1';
    try {
      const result = await fetchMarketFeed(league || 'all', force);
      return sendJson(res, 200, {
        ...result.payload,
        cache: result.cache,
        fetchedAt: result.fetchedAt,
      });
    } catch (err) {
      return sendJson(res, 502, { ok: false, error: 'Market feed failed', detail: err.message });
    }
  }

  if (url.pathname.startsWith('/api/espn/')) {
    const rest = url.pathname.slice('/api/espn/'.length);
    const slash = rest.indexOf('/');
    const league = decodeURIComponent(slash === -1 ? rest : rest.slice(0, slash));
    const espnPath = slash === -1 ? '/' : `/${rest.slice(slash + 1)}`;
    if (!league) return sendJson(res, 400, { ok: false, error: 'Missing league id' });
    const target = espnUrl(league, espnPath, url.search);
    try {
      const result = await fetchAndCache(target);
      return sendJson(res, 200, result.body, {
        'X-ESPN-Cache': result.cache,
        'X-ESPN-Fetched-At': String(result.fetchedAt || ''),
      });
    } catch (err) {
      return sendJson(res, 502, { ok: false, error: 'ESPN upstream failed', detail: err.message });
    }
  }

  if (url.pathname.startsWith('/api/metrics/') || url.pathname.startsWith('/api/advanced-metrics/')) {
    const prefix = url.pathname.startsWith('/api/metrics/') ? '/api/metrics/' : '/api/advanced-metrics/';
    const league = decodeURIComponent(url.pathname.slice(prefix.length));
    if (!league) return sendJson(res, 400, { ok: false, error: 'Missing league id' });
    const season = url.searchParams.get('season') || '2026';
    const target = `${WEB_API}/${encodeURIComponent(league)}/standings?season=${encodeURIComponent(season)}`;
    try {
      const result = await fetchAndCache(target);
      const metrics = advancedMetrics(result.body);
      return sendJson(res, 200, {
        ok: true,
        league,
        season,
        generatedAt: new Date().toISOString(),
        sourceCache: result.cache,
        metrics,
      });
    } catch (err) {
      return sendJson(res, 502, { ok: false, error: 'Metrics upstream failed', detail: err.message });
    }
  }

  if (url.pathname.startsWith('/api/sync/')) {
    const league = decodeURIComponent(url.pathname.slice('/api/sync/'.length));
    if (!league) return sendJson(res, 400, { ok: false, error: 'Missing league id' });
    const season = url.searchParams.get('season') || '2026';
    const standingsUrl = `${WEB_API}/${encodeURIComponent(league)}/standings?season=${encodeURIComponent(season)}`;
    const newsUrl = `${SITE_API}/${encodeURIComponent(league)}/news?limit=4`;
    try {
      const [standings, news] = await Promise.all([fetchAndCache(standingsUrl), fetchAndCache(newsUrl)]);
      return sendJson(res, 200, {
        ok: true,
        league,
        season,
        generatedAt: new Date().toISOString(),
        cache: { standings: standings.cache, news: news.cache },
        standings: advancedMetrics(standings.body),
        news: news.body?.articles || [],
      });
    } catch (err) {
      return sendJson(res, 502, { ok: false, error: 'Sync upstream failed', detail: err.message });
    }
  }

  return sendJson(res, 404, { ok: false, error: 'Unknown API endpoint' });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  try {
    if (url.pathname.startsWith('/api/')) return await handleApi(req, res, url);
    return await serveStatic(req, res);
  } catch (err) {
    console.error('[server] unhandled error', err);
    sendJson(res, 500, { ok: false, error: 'Internal server error' });
  }
});

server.listen(PORT, HOST, () => {
  console.log('');
  console.log('  Tactical Hub Pro — local sync server');
  console.log(`  App:    http://${HOST}:${PORT}/`);
  console.log(`  Health: http://${HOST}:${PORT}/api/health`);
  console.log(`  Cache:  ${CACHE_DIR}`);
  console.log('');
});

function shutdown() {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

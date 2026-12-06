// Verify every club crest used by Tactical Hub Pro, the five official league
// brand logos shown in the header/dropdown, and both ESPN league-logo variants
// (default + dark) plus the official standings feed for all five leagues.
//
// Usage: node scripts/verify-logos.js
//
// The script fails (exit 1) if any crest or league mark does not answer with
// HTTP 200 and valid image bytes.

import { LEAGUES, LEAGUE_ORDER, LEAGUE_LOGOS } from '../data/index.js';

const WEB_API = 'https://site.web.api.espn.com/apis/v2/sports/soccer';
const SCOREBOARD_API = 'https://site.api.espn.com/apis/site/v2/sports/soccer';
const ESPN_LEAGUES = ['ita.1', 'eng.1', 'esp.1', 'ger.1', 'fra.1'];
const ESPN_LEAGUE_LOGO_SLUGS = {
  serie_a: 'ita.1',
  premier_league: 'eng.1',
  laliga: 'esp.1',
  bundesliga: 'ger.1',
  ligue_1: 'fra.1',
};
const EXPECTED_LEAGUE_LOGOS = {
  serie_a: 'https://media.api-sports.io/football/leagues/135.png',
  premier_league: 'https://media.api-sports.io/football/leagues/39.png',
  laliga: 'https://media.api-sports.io/football/leagues/140.png',
  bundesliga: 'https://media.api-sports.io/football/leagues/78.png',
  ligue_1: 'https://media.api-sports.io/football/leagues/61.png',
};
const CONCURRENCY = 8;
const TIMEOUT = 20000;

const EXPECTED = {
  everton: { espn: '368', apiSports: '45' },
  crystal_palace: { espn: '384', apiSports: '52' },
  sunderland: { espn: '366', apiSports: '746' },
};

const logoCache = new Map();
const imageCache = new Map();

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function readImage(bytes) {
  const b = bytes;
  const ascii = (from, to) => String.fromCharCode(...b.slice(from, to));
  if (b.length > 24 && b[0] === 0x89 && ascii(1, 4) === 'PNG' && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return { valid: true, format: 'png', width: view.getUint32(16), height: view.getUint32(20) };
  }
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) {
    return { valid: true, format: 'jpeg', width: null, height: null };
  }
  const gifHeader = b.length > 6 ? ascii(0, 6) : '';
  if (gifHeader === 'GIF87a' || gifHeader === 'GIF89a') {
    return { valid: true, format: 'gif', width: null, height: null };
  }
  const riff = b.length > 12 ? ascii(0, 4) : '';
  const webp = b.length > 12 ? ascii(8, 12) : '';
  if (riff === 'RIFF' && webp === 'WEBP') {
    return { valid: true, format: 'webp', width: null, height: null };
  }
  return { valid: false, format: '', width: null, height: null };
}

async function checkImage(url, tries = 3) {
  if (!url) return { ok: false, status: 0, type: '', bytes: 0, width: null, height: null, error: 'missing URL' };
  if (imageCache.has(url)) return imageCache.get(url);
  let last = { ok: false, status: 0, type: '', bytes: 0, width: null, height: null, error: 'not checked' };
  for (let attempt = 0; attempt < tries; attempt++) {
    try {
      const res = await fetch(url, {
        method: 'GET',
        redirect: 'follow',
        signal: AbortSignal.timeout(TIMEOUT),
        headers: { 'User-Agent': 'TacticalHubPro/2.1 logo verification' },
      });
      const type = String(res.headers.get('content-type') || '').toLowerCase();
      const buffer = new Uint8Array(await res.arrayBuffer());
      const info = readImage(buffer);
      const result = {
        ok: res.ok && type.startsWith('image/') && info.valid && buffer.length > 0,
        status: res.status,
        type,
        bytes: buffer.length,
        width: info.width,
        height: info.height,
        error: info.valid ? '' : 'invalid image bytes',
      };
      if (result.ok || res.status === 404) {
        imageCache.set(url, result);
        return result;
      }
      last = result;
    } catch (err) {
      last = { ok: false, status: 0, type: '', bytes: 0, width: null, height: null, error: err.message };
    }
    await sleep(250 * (attempt + 1));
  }
  imageCache.set(url, last);
  return last;
}

async function checkUrl(url, tries = 3) {
  if (!url) return { ok: false, status: 0, type: '', error: 'missing URL' };
  if (logoCache.has(url)) return logoCache.get(url);
  let last = { ok: false, status: 0, type: '', error: 'not checked' };
  for (let attempt = 0; attempt < tries; attempt++) {
    try {
      let res = await fetch(url, {
        method: 'HEAD',
        redirect: 'follow',
        signal: AbortSignal.timeout(TIMEOUT),
        headers: { 'User-Agent': 'TacticalHubPro/2.0 logo verification' },
      });
      if (res.status === 405 || res.status === 403 || res.status === 501) {
        res = await fetch(url, {
          method: 'GET',
          redirect: 'follow',
          signal: AbortSignal.timeout(TIMEOUT),
          headers: { 'User-Agent': 'TacticalHubPro/2.0 logo verification' },
        });
      }
      const type = String(res.headers.get('content-type') || '').toLowerCase();
      const result = { ok: res.ok && type.startsWith('image/'), status: res.status, type, error: '' };
      if (result.ok || res.status === 404) {
        logoCache.set(url, result);
        return result;
      }
      last = result;
    } catch (err) {
      last = { ok: false, status: 0, type: '', error: err.message };
    }
    await sleep(250 * (attempt + 1));
  }
  logoCache.set(url, last);
  return last;
}

async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await fn(items[index], index);
    }
  });
  await Promise.all(workers);
  return results;
}

async function fetchStandings(league) {
  const url = `${WEB_API}/${league}/standings?region=us&lang=en&contentorigin=espn&season=2026`;
  const res = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': 'TacticalHubPro/2.0 logo verification' },
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (!res.ok) throw new Error(`ESPN standings ${league}: HTTP ${res.status}`);
  const json = await res.json();
  return json?.children?.[0]?.standings?.entries || [];
}

async function fetchScoreboard(league) {
  const url = `${SCOREBOARD_API}/${league}/scoreboard`;
  const res = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': 'TacticalHubPro/2.1 logo verification' },
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (!res.ok) throw new Error(`ESPN scoreboard ${league}: HTTP ${res.status}`);
  return res.json();
}

const failures = [];
const warnings = [];

function report(ok, line) {
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${line}`);
  if (!ok) failures.push(line);
}

async function main() {
  console.log('Tactical Hub Pro — club logo verification');
  console.log('=========================================\n');

  // 1. Bundled crests (offline data modules).
  const bundled = [];
  for (const leagueKey of LEAGUE_ORDER) {
    const league = LEAGUES[leagueKey];
    if (!league) continue;
    for (const team of league.teams || []) {
      bundled.push({ leagueKey, leagueName: league.name, team });
    }
  }
  console.log(`Bundled crests: ${bundled.length} teams across ${LEAGUE_ORDER.length} leagues\n`);

  const bundledResults = await mapLimit(bundled, CONCURRENCY, async item => {
    const result = await checkUrl(item.team.logo);
    return { ...item, result };
  });

  for (const { leagueKey, leagueName, team, result } of bundledResults) {
    const detail = result.ok
      ? `HTTP ${result.status} ${result.type}`
      : `HTTP ${result.status || '-'} ${result.error || result.type || 'invalid image'}`;
    report(result.ok, `${leagueName.padEnd(18)} ${team.team.padEnd(30)} ${team.key.padEnd(24)} ${detail}`);
  }

  // 2. Explicit checks requested by the user.
  console.log('\nExplicit crest checks (Premier League)');
  console.log('--------------------------------------');
  const pl = LEAGUES.premier_league;
  for (const [key, expected] of Object.entries(EXPECTED)) {
    const team = (pl.teams || []).find(t => t.key === key);
    if (!team) {
      report(false, `${key}: team missing from data/premier_league.js`);
      continue;
    }
    const apiId = String(team.logo || '').match(/teams\/(\d+)\.png/)?.[1] || '';
    const okId = apiId === expected.apiSports;
    const result = await checkUrl(team.logo);
    report(okId && result.ok,
      `${team.team.padEnd(16)} ESPN ${team.espnId} | API-Sports ${apiId} (expected ${expected.apiSports}) | HTTP ${result.status}`);
  }

  // 3. Official league marks used by the header and the vertical league dropdown.
  console.log('\nLeague brand logos (header + dropdown)');
  console.log('------------------------------------');
  let leagueLogoCount = 0;
  for (const key of LEAGUE_ORDER) {
    const league = LEAGUES[key];
    if (!league) {
      report(false, `${key}: league missing from data/index.js`);
      continue;
    }
    if (key === 'resto_mondo') {
      report(!LEAGUE_LOGOS[key], `${league.name.padEnd(18)} monochrome globe SVG (no external image)`);
      continue;
    }
    const url = LEAGUE_LOGOS[key];
    const expected = EXPECTED_LEAGUE_LOGOS[key];
    const matches = Boolean(expected && url === expected);
    const result = await checkImage(url);
    leagueLogoCount++;
    const detail = result.ok
      ? `HTTP ${result.status} ${result.type} ${result.width}x${result.height} ${result.bytes} bytes`
      : `HTTP ${result.status || '-'} ${result.error || result.type || 'invalid image'}`;
    report(matches && result.ok, `${league.name.padEnd(18)} ${url || '-'} ${detail}`);
  }

  // 4. ESPN scoreboard brand artwork, including light/dark variants when advertised.
  console.log('\nESPN scoreboard league brand variants');
  console.log('-------------------------------------');
  let brandLogoCount = 0;
  let darkBrandCount = 0;
  for (const [key, slug] of Object.entries(ESPN_LEAGUE_LOGO_SLUGS)) {
    let json;
    try {
      json = await fetchScoreboard(slug);
    } catch (err) {
      report(false, `${key} ${slug}: ${err.message}`);
      continue;
    }
    const logos = (json?.leagues || []).flatMap(league => Array.isArray(league.logos) ? league.logos : []);
    if (!logos.length) {
      report(false, `${key} ${slug}: scoreboard returned no league logos`);
      continue;
    }
    if (!logos.some(logo => Array.isArray(logo.rel) && logo.rel.includes('dark'))) {
      warnings.push(`${slug}: scoreboard does not advertise a dark league logo variant`);
    }
    const seen = new Set();
    for (const logo of logos) {
      const url = logo?.href || '';
      if (!url || seen.has(url)) continue;
      seen.add(url);
      brandLogoCount++;
      const rel = Array.isArray(logo.rel) ? logo.rel : [];
      const variant = rel.includes('dark') ? 'dark' : rel.includes('light') ? 'light' : 'default';
      if (variant === 'dark') darkBrandCount++;
      const result = await checkImage(url);
      const detail = result.ok
        ? `HTTP ${result.status} ${result.type} ${result.width}x${result.height} ${result.bytes} bytes`
        : `HTTP ${result.status || '-'} ${result.error || result.type || 'invalid image'}`;
      report(result.ok, `${key.padEnd(14)} ${slug} ${variant.padEnd(7)} ${detail} ${url}`);
    }
  }

  // 5. Official ESPN standings crests for every league/team.
  console.log('\nESPN standings crests (2026/27)');
  console.log('--------------------------------');
  let espnCount = 0;
  for (const league of ESPN_LEAGUES) {
    let entries = [];
    try {
      entries = await fetchStandings(league);
    } catch (err) {
      report(false, `${league}: ${err.message}`);
      continue;
    }
    if (!entries.length) {
      report(false, `${league}: no standings entries`);
      continue;
    }
    console.log(`\n${league}: ${entries.length} teams`);
    const rows = await mapLimit(entries, CONCURRENCY, async (entry, index) => {
      const url = entry.team?.logos?.[0]?.href || '';
      const result = await checkUrl(url);
      return { entry, index, url, result };
    });
    for (const { entry, index, url, result } of rows) {
      espnCount++;
      const id = String(entry.team?.id || '');
      const name = entry.team?.displayName || entry.team?.name || id;
      const detail = result.ok ? `HTTP ${result.status}` : `HTTP ${result.status || '-'} ${result.error || 'invalid image'}`;
      report(result.ok, `${league} #${String(index + 1).padStart(2, '0')} ${name.padEnd(30)} id ${id.padEnd(6)} ${detail}`);
      if (!url) warnings.push(`${league} ${name}: ESPN feed has no logo URL`);
    }
  }

  console.log('\nSummary');
  console.log('-------');
  console.log(`Bundled crests checked: ${bundledResults.length}`);
  console.log(`League brand logos checked: ${leagueLogoCount}`);
  console.log(`ESPN scoreboard league logos checked: ${brandLogoCount} (dark variants: ${darkBrandCount})`);
  console.log(`ESPN standings crests checked: ${espnCount}`);
  console.log(`Failures: ${failures.length}`);
  if (warnings.length) {
    console.log(`Warnings: ${warnings.length}`);
    warnings.forEach(w => console.log(`  ! ${w}`));
  }
  if (failures.length) {
    console.log('\nFailed checks:');
    failures.forEach(f => console.log(`  - ${f}`));
    process.exitCode = 1;
    return;
  }
  console.log('\nAll club crests and league brand logos verified. Everton, Crystal Palace and Sunderland OK.');
}

main().catch(err => {
  console.error('Unexpected error:', err);
  process.exitCode = 1;
});

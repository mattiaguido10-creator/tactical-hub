// Calciomercato: verified Tier-1 deal schema + editorial live feed.
// No transfer name, club or probability is generated client-side: bundled
// entries must be manually verified, while the feed only republishes headlines
// from the allow-listed outlets served by /api/market.

import {
  state, LEAGUES, LEAGUE_ORDER, escapeHtml, normStr,
  safeLSGet, safeLSSet,
} from './core.js';

export const TIER1_SOURCES = [
  { id: 'lequipe', name: "L'Équipe Mercato", homepage: 'https://www.lequipe.fr/Football/Mercato/', tier: 1, scope: 'Mercato' },
  { id: 'lequipe_football', name: "L'Équipe Football", homepage: 'https://www.lequipe.fr/Football/', tier: 1, scope: 'Calcio' },
  { id: 'rmc', name: 'RMC Sport Transferts', homepage: 'https://rmcsport.bfmtv.com/football/transferts/', tier: 1, scope: 'Mercato' },
  { id: 'rmc_ligue1', name: 'RMC Sport Ligue 1', homepage: 'https://rmcsport.bfmtv.com/football/ligue-1/', tier: 1, scope: 'Ligue 1' },
  { id: 'bbc', name: 'BBC Sport', homepage: 'https://www.bbc.com/sport/football', tier: 1, scope: 'Calcio' },
  { id: 'espn', name: 'ESPN FC', homepage: 'https://www.espn.com/soccer/', tier: 1, scope: 'Calcio' },
];

export const TIER1_REPORTERS = [
  'Fabrizio Romano', 'Gianluca Di Marzio', 'Matteo Moretto', 'David Ornstein',
  'Florian Plettenberg', 'Fabrice Hawkins', 'Loïc Tanzi', 'Santi Aouna',
];

export const PROBABILITY_BANDS = [
  { min: 85, max: 99, label: 'Accordo vicino', tone: 'green' },
  { min: 65, max: 80, label: 'Trattativa avanzata', tone: 'amber' },
  { min: 40, max: 60, label: 'Colloqui', tone: 'amber' },
  { min: 15, max: 35, label: 'Sondaggio', tone: 'gray' },
];

const MARKET_CACHE_KEY = 'th:market-feed:v1';
const MARKET_TTL = 5 * 60 * 1000;

function safeUrl(value) {
  const url = String(value || '').trim();
  return /^https?:\/\//i.test(url) ? url : '';
}

export function probabilityBand(probability) {
  const value = Number(probability);
  if (!Number.isFinite(value)) return { min: 0, max: 0, label: 'Non disponibile', tone: 'gray' };
  const exact = PROBABILITY_BANDS.find(band => value >= band.min && value <= band.max);
  if (exact) return exact;
  // Values in the gaps of the published scale (e.g. 81-84) fall back to the
  // nearest band so the colour always matches the editorial thresholds.
  return PROBABILITY_BANDS.reduce((best, band) => {
    const center = (band.min + band.max) / 2;
    const distance = Math.abs(Math.min(99, Math.max(15, value)) - center);
    return distance < best.distance ? { band, distance } : best;
  }, { band: PROBABILITY_BANDS[PROBABILITY_BANDS.length - 1], distance: Infinity }).band;
}

export function validateTransfer(entry) {
  if (!entry || typeof entry !== 'object') return null;
  const required = ['player', 'role', 'direction', 'otherClub', 'probability', 'status', 'source', 'date', 'url', 'note'];
  if (required.some(field => entry[field] === undefined || entry[field] === null || String(entry[field]).trim() === '')) return null;
  const probability = Number(entry.probability);
  if (!Number.isFinite(probability) || probability < 0 || probability > 100) return null;
  const direction = String(entry.direction).toLowerCase();
  if (!['in', 'out'].includes(direction)) return null;
  const url = safeUrl(entry.url);
  if (!url) return null;
  const date = String(entry.date);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  return {
    ...entry,
    player: String(entry.player).trim(),
    role: String(entry.role).trim(),
    direction,
    otherClub: String(entry.otherClub).trim(),
    probability: Math.round(probability),
    status: String(entry.status).trim(),
    source: String(entry.source).trim(),
    date,
    url,
    note: String(entry.note).trim(),
  };
}

function teamTransfers(team) {
  if (!Array.isArray(team?.transfers)) return [];
  return team.transfers.map(validateTransfer).filter(Boolean);
}

export function transfersForLeague(leagueKey = 'all') {
  const leagueKeys = leagueKey && leagueKey !== 'all' ? [leagueKey] : LEAGUE_ORDER;
  const out = [];
  for (const key of leagueKeys) {
    const league = LEAGUES[key];
    if (!league) continue;
    for (const team of league.teams || []) {
      for (const transfer of teamTransfers(team)) {
        out.push({ ...transfer, teamKey: team.key, teamName: team.team, leagueKey: key, leagueName: league.name });
      }
    }
  }
  return out.sort((a, b) => b.probability - a.probability);
}

function formatDate(value, withTime = false) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value || '');
  return date.toLocaleDateString('it-IT', withTime
    ? { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }
    : { day: '2-digit', month: 'short', year: 'numeric' });
}

function icon(name) {
  return `<svg class="icon" aria-hidden="true"><use href="#${name}"></use></svg>`;
}

function apiCandidates() {
  if (typeof location === 'undefined') return [];
  if (location.protocol === 'file:') return ['http://localhost:8787/api'];
  if (/(^|\.)github\.io$/i.test(location.hostname)) return [];
  if (/^(localhost|127\.0\.0\.1|\[::1\])$/i.test(location.hostname)) return [`${location.origin}/api`];
  return [`${location.origin}/api`];
}

function marketHasApi() {
  return apiCandidates().length > 0;
}

function loadCachedFeed() {
  const cached = safeLSGet(MARKET_CACHE_KEY, null);
  if (cached && Array.isArray(cached.items)) {
    state.marketFeed = cached;
    state.marketFeedAt = Number(cached.fetchedAt) || 0;
    state.marketFeedStatus = 'cache';
  }
}

function saveFeed(json) {
  const payload = {
    ...json,
    fetchedAt: Date.now(),
  };
  state.marketFeed = payload;
  state.marketFeedAt = payload.fetchedAt;
  safeLSSet(MARKET_CACHE_KEY, payload);
}

function updateMarketStatus() {
  const statusEl = document.getElementById('market-feed-status');
  const updatedEl = document.getElementById('market-feed-updated');
  const dot = document.getElementById('market-live-dot');
  if (!statusEl) return;
  const online = marketHasApi();
  const feed = state.marketFeed;
  let label = 'Live feed in attesa';
  let detail = 'Aggiornamento automatico ogni 5 minuti';
  let tone = 'idle';

  if (state.marketFeedStatus === 'loading') {
    label = 'Aggiornamento del live feed';
    detail = 'Interrogazione delle fonti Tier-1...';
    tone = 'loading';
  } else if (state.marketFeedStatus === 'error') {
    label = 'Live feed non disponibile';
    detail = feed?.items?.length ? 'Mostro l’ultima cache disponibile' : 'Riprova tra qualche minuto';
    tone = 'error';
  } else if (feed?.items?.length) {
    label = 'Live feed Tier-1 attivo';
    detail = `Ultimo aggiornamento: ${formatDate(feed.fetchedAt || state.marketFeedAt, true)}`;
    tone = 'live';
  } else if (!online) {
    label = 'Server locale non attivo';
    detail = 'Avvia start.bat per collegare le fonti Tier-1';
    tone = 'offline';
  } else if (state.marketFeedStatus === 'ok') {
    label = 'Nessuna voce al momento';
    detail = 'Le fonti Tier-1 non hanno pubblicato aggiornamenti mercato';
    tone = 'empty';
  }

  statusEl.innerText = label;
  if (updatedEl) updatedEl.innerText = detail;
  if (dot) {
    dot.classList.toggle('is-live', tone === 'live');
    dot.classList.toggle('is-loading', tone === 'loading');
    dot.classList.toggle('is-offline', tone === 'offline' || tone === 'error');
  }
}

function renderDealCard(transfer) {
  const band = probabilityBand(transfer.probability);
  const directionLabel = transfer.direction === 'in' ? 'Entrata' : 'Uscita';
  const route = transfer.direction === 'in'
    ? `${escapeHtml(transfer.otherClub)} <span class="market-route-arrow">→</span> ${escapeHtml(transfer.teamName)}`
    : `${escapeHtml(transfer.teamName)} <span class="market-route-arrow">→</span> ${escapeHtml(transfer.otherClub)}`;
  return `<article class="market-deal">
    <div class="market-deal-top">
      <span class="market-direction ${transfer.direction}">${directionLabel}</span>
      <span class="market-deal-role">${escapeHtml(transfer.role)}</span>
      <span class="market-deal-prob ${band.tone}">${transfer.probability}%</span>
    </div>
    <div class="market-deal-player">${escapeHtml(transfer.player)}</div>
    <div class="market-deal-route">${route}</div>
    <div class="market-prob-track" role="img" aria-label="Probabilità ${transfer.probability}%">
      <span class="market-prob-fill ${band.tone}" style="width:${transfer.probability}%"></span>
    </div>
    <div class="market-deal-status">${escapeHtml(transfer.status)}</div>
    <p class="market-deal-note">${escapeHtml(transfer.note)}</p>
    <div class="market-deal-meta">
      <a href="${escapeHtml(transfer.url)}" target="_blank" rel="noopener">${escapeHtml(transfer.source)} ${icon('i-arrow-up-right')}</a>
      <a href="${escapeHtml(transfer.url)}" target="_blank" rel="noopener">${escapeHtml(formatDate(transfer.date))}</a>
    </div>
  </article>`;
}

function renderDeals() {
  const list = document.getElementById('market-deals-list');
  const count = document.getElementById('market-deal-count');
  const countLabel = document.getElementById('market-deal-label');
  if (!list) return;
  const query = normStr(state.marketQuery);
  const direction = state.marketFilterDirection || 'all';
  const all = transfersForLeague(state.marketFilterLeague || 'all');
  const deals = all.filter(item => {
    if (direction !== 'all' && item.direction !== direction) return false;
    if (query && !normStr(`${item.player} ${item.role} ${item.teamName} ${item.otherClub} ${item.status} ${item.note}`).includes(query)) return false;
    return true;
  });

  if (!deals.length) {
    const isFiltered = Boolean(query) || direction !== 'all' || (state.marketFilterLeague || 'all') !== 'all';
    list.innerHTML = `<div class="market-empty">
      ${icon('i-check')}
      <strong>Nessuna trattativa Tier-1 confermata al momento</strong>
      <p>${isFiltered
        ? 'Nessuna voce corrisponde ai filtri selezionati. Rimuovi i filtri per vedere l’intero schedario.'
        : 'Lo schedario resta vuoto finché una trattativa non viene verificata su fonti Tier-1. Nessun nome, club o percentuale viene inventato.'}</p>
    </div>`;
  } else {
    list.innerHTML = deals.map(renderDealCard).join('');
  }
  if (count) count.innerText = String(deals.length);
  if (countLabel) countLabel.innerText = deals.length === 1 ? 'voce' : 'voci';
}

function feedItems() {
  const items = Array.isArray(state.marketFeed?.items) ? state.marketFeed.items : [];
  const league = state.marketFilterLeague || 'all';
  const source = state.marketFilterSource || 'all';
  const query = normStr(state.marketQuery);
  return items.filter(item => {
    if (league !== 'all' && !(item.leagues || []).includes(league)) return false;
    if (source !== 'all' && item.sourceId !== source) return false;
    if (query) {
      const haystack = normStr(`${item.title} ${item.summary} ${item.author} ${item.source}`);
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
}

function renderFeedItem(item) {
  const title = escapeHtml(item.title || 'Aggiornamento mercato');
  const summary = escapeHtml(item.summary || '');
  const url = safeUrl(item.link);
  const sourceUrl = safeUrl(item.sourceUrl) || '#';
  const leagueLabels = (item.leagues || []).map(key => LEAGUES[key]?.name).filter(Boolean);
  const chips = leagueLabels.map(name => `<span class="market-feed-chip">${escapeHtml(name)}</span>`).join('');
  return `<article class="market-feed-item">
    <div class="market-feed-top">
      <span class="market-tier-badge">Tier-1</span>
      <a class="market-feed-source" href="${escapeHtml(sourceUrl)}" target="_blank" rel="noopener">${escapeHtml(item.source || 'Fonte Tier-1')}</a>
      <a class="market-feed-date" href="${escapeHtml(url || '#')}" target="_blank" rel="noopener">${escapeHtml(item.published ? formatDate(item.published, true) : 'Data non disponibile')}</a>
    </div>
    <a class="market-feed-title" href="${escapeHtml(url || '#')}" target="_blank" rel="noopener">${title}</a>
    ${summary ? `<p class="market-feed-summary">${summary}</p>` : ''}
    <div class="market-feed-bottom">
      <span class="market-feed-author">${escapeHtml(item.author || 'Redazione')}</span>
      ${chips}
      ${item.reporterTier1 ? '<span class="market-reporter-badge">Reporter Tier-1</span>' : ''}
      <a class="market-feed-read" href="${escapeHtml(url || '#')}" target="_blank" rel="noopener">Leggi ${icon('i-arrow-up-right')}</a>
    </div>
  </article>`;
}

function renderFeed() {
  const list = document.getElementById('market-feed-list');
  const count = document.getElementById('market-feed-count');
  const countLabel = document.getElementById('market-feed-label');
  if (!list) return;
  const items = feedItems();
  if (!items.length) {
    const offline = !marketHasApi() && !state.marketFeed;
    const loading = state.marketFeedStatus === 'loading';
    const message = loading
      ? 'Caricamento del live feed Tier-1...'
      : offline
        ? 'Avvia il server locale con start.bat per collegare il live feed automatico.'
        : 'Nessun aggiornamento mercato Tier-1 al momento. Il feed si aggiorna automaticamente ogni 5 minuti.';
    list.innerHTML = `<div class="market-empty market-empty-feed">
      ${icon(loading ? 'i-timer' : 'i-newspaper')}
      <strong>${loading ? 'Aggiornamento in corso' : 'Nessuna voce Tier-1 al momento'}</strong>
      <p>${message}</p>
    </div>`;
  } else {
    list.innerHTML = items.slice(0, 30).map(renderFeedItem).join('');
  }
  if (count) count.innerText = String(items.length);
  if (countLabel) countLabel.innerText = items.length === 1 ? 'aggiornamento' : 'aggiornamenti';
}

function renderSourceFilter() {
  const select = document.getElementById('market-feed-source');
  if (!select) return;
  const sources = Array.isArray(state.marketFeed?.sources) && state.marketFeed.sources.length
    ? state.marketFeed.sources
    : TIER1_SOURCES;
  select.innerHTML = `<option value="all">Tutte le fonti</option>` + sources
    .map(source => `<option value="${escapeHtml(source.id)}">${escapeHtml(source.name)}</option>`)
    .join('');
  select.value = state.marketFilterSource || 'all';
}

function renderLeagueFilter() {
  const select = document.getElementById('market-feed-league');
  if (!select) return;
  const options = [`<option value="all">Tutte le leghe</option>`]
    .concat(LEAGUE_ORDER.map(key => {
      const league = LEAGUES[key];
      return league ? `<option value="${key}">${escapeHtml(league.name)}</option>` : '';
    }));
  select.innerHTML = options.join('');
  select.value = state.marketFilterLeague || 'all';
}

function renderSources() {
  const list = document.getElementById('market-sources-list');
  if (!list) return;
  const sources = Array.isArray(state.marketFeed?.sources) && state.marketFeed.sources.length
    ? state.marketFeed.sources
    : TIER1_SOURCES;
  list.innerHTML = sources.map(source => {
    const known = TIER1_SOURCES.find(item => item.id === source.id);
    const scope = source.scope || known?.scope || (source.id === 'lequipe' || source.id === 'rmc' ? 'Mercato' : 'Calcio');
    return `<a class="market-source-row" href="${escapeHtml(safeUrl(source.homepage) || '#')}" target="_blank" rel="noopener">
      <span class="market-source-name">${escapeHtml(source.name)}</span>
      <span class="market-source-tier">Tier-${escapeHtml(String(source.tier || 1))} · ${escapeHtml(scope)}</span>
      ${icon('i-arrow-up-right')}
    </a>`;
  }).join('');
  const reporters = document.getElementById('market-reporters-list');
  if (reporters) {
    reporters.innerHTML = TIER1_REPORTERS.map(name => `<span class="market-reporter-chip">${escapeHtml(name)}</span>`).join('');
  }
}

function renderErrors() {
  const box = document.getElementById('market-feed-errors');
  if (!box) return;
  const errors = Array.isArray(state.marketFeed?.errors) ? state.marketFeed.errors : [];
  box.innerHTML = errors.length
    ? `<span>Fonti non raggiungibili in questo aggiornamento:</span> ${errors.map(error => `<span class="market-error-chip">${escapeHtml(error.source)}</span>`).join('')}`
    : '';
}

function syncDirectionButtons() {
  const bar = document.getElementById('market-direction-bar');
  if (!bar) return;
  bar.querySelectorAll('[data-direction]').forEach(button => {
    button.classList.toggle('active', button.dataset.direction === (state.marketFilterDirection || 'all'));
  });
}

export function renderMarketTab() {
  const section = document.getElementById('mercato');
  if (!section) return;
  const selectedKey = state.marketFilterLeague || 'all';
  const selectedLeague = selectedKey !== 'all' ? LEAGUES[selectedKey] : null;
  const title = document.getElementById('market-title');
  if (title) title.innerText = selectedLeague
    ? `Mercato ${selectedLeague.name} 2026/27`
    : 'Mercato 2026/27';
  const scope = document.getElementById('market-scope');
  if (scope) scope.innerText = selectedLeague
    ? `${selectedLeague.name} · ${selectedLeague.country || 'Europa'}`
    : 'Tutte le leghe';
  renderLeagueFilter();
  renderSourceFilter();
  syncDirectionButtons();
  renderDeals();
  renderFeed();
  renderSources();
  renderErrors();
  updateMarketStatus();
}

export function renderTeamMarketPanel(team = null) {
  const panel = document.getElementById('team-market-panel');
  if (!panel) return;
  const active = team || state.database[state.activeTeam];
  if (!active) return;
  const entries = teamTransfers(active);
  const show = entries.length > 0 || state.activeLeague === 'ligue_1';
  panel.hidden = !show;
  if (!show) return;
  const count = document.getElementById('team-market-count');
  const countLabel = document.getElementById('team-market-label');
  const list = document.getElementById('team-market-list');
  if (count) count.innerText = String(entries.length);
  if (countLabel) countLabel.innerText = entries.length === 1 ? 'voce' : 'voci';
  if (!list) return;
  if (!entries.length) {
    list.innerHTML = `<div class="team-market-empty">
      <strong>Nessuna trattativa Tier-1 confermata al momento</strong>
      <p>Nessun nome, club o percentuale viene pubblicato senza verifica incrociata.</p>
    </div>`;
    return;
  }
  list.innerHTML = entries
    .sort((a, b) => b.probability - a.probability)
    .slice(0, 3)
    .map(transfer => {
      const band = probabilityBand(transfer.probability);
      const direction = transfer.direction === 'in' ? 'IN' : 'OUT';
      return `<div class="team-market-item">
        <div class="team-market-item-top">
          <span class="market-direction ${transfer.direction}">${direction}</span>
          <span class="team-market-player">${escapeHtml(transfer.player)}</span>
          <span class="team-market-prob ${band.tone}">${transfer.probability}%</span>
        </div>
        <div class="team-market-route">${escapeHtml(transfer.otherClub)} · ${escapeHtml(transfer.status)}</div>
        <div class="market-prob-track"><span class="market-prob-fill ${band.tone}" style="width:${transfer.probability}%"></span></div>
        <a class="team-market-source" href="${escapeHtml(transfer.url)}" target="_blank" rel="noopener">${escapeHtml(transfer.source)} · ${escapeHtml(formatDate(transfer.date))}</a>
      </div>`;
    }).join('');
}

export function openTeamMarket() {
  state.marketFilterLeague = state.activeLeague || 'all';
  renderMarketTab();
  if (typeof window.switchTab === 'function') {
    window.switchTab('mercato', document.getElementById('tab-btn-mercato'));
  }
}

export async function refreshMarketFeed(force = true) {
  const candidates = apiCandidates();
  if (!candidates.length) {
    state.marketFeedStatus = state.marketFeed ? 'cache' : 'offline';
    renderMarketTab();
    return false;
  }
  state.marketFeedStatus = 'loading';
  updateMarketStatus();
  // The client keeps one editorial feed and applies the league filter locally,
  // so switching league tabs is instant and the "all leagues" view stays full.
  const league = 'all';
  for (const base of candidates) {
    try {
      const url = `${base}/market?league=${encodeURIComponent(league)}${force ? '&refresh=1' : ''}`;
      const response = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(20000),
      });
      if (!response.ok) continue;
      const json = await response.json();
      if (!json?.ok) continue;
      saveFeed(json);
      state.marketFeedStatus = 'ok';
      renderMarketTab();
      return true;
    } catch (err) {
      /* try the next candidate without surfacing a console error */
    }
  }
  state.marketFeedStatus = state.marketFeed ? 'cache' : 'error';
  renderMarketTab();
  return false;
}

export function setMarketDirection(direction) {
  state.marketFilterDirection = ['all', 'in', 'out'].includes(direction) ? direction : 'all';
  renderMarketTab();
}

export function setMarketLeagueFilter(league) {
  state.marketFilterLeague = league || 'all';
  renderMarketTab();
}

export function setMarketSourceFilter(source) {
  state.marketFilterSource = source || 'all';
  renderMarketTab();
}

export function setMarketQuery(value) {
  state.marketQuery = String(value || '');
  renderMarketTab();
}

let marketInterval = null;

export function initMarket() {
  loadCachedFeed();
  renderMarketTab();
  if (marketHasApi()) {
    const fresh = state.marketFeedAt && Date.now() - state.marketFeedAt < MARKET_TTL;
    if (!fresh) refreshMarketFeed(false);
    if (!marketInterval) {
      marketInterval = setInterval(() => {
        if (document.visibilityState === 'visible') refreshMarketFeed(false);
      }, MARKET_TTL);
    }
  }
}

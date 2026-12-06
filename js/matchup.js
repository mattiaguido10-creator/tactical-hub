// 11v11 tactical matchup: two lineups on one pitch, draggable players,
// freehand arrows, reset and SVG/PNG export.

import { state, escapeHtml, normStr, LEAGUES, LEAGUE_ORDER } from './core.js';
import { FORMATIONS, SLOT_SPECS } from './formations.js';
import { assignStartersToSlots } from './mapper.js';
import { downloadSVG, downloadPNG } from './export.js';
import { themePalette } from './theme.js';

const W = 1000;
const H = 680;
const SVG_NS = 'http://www.w3.org/2000/svg';

function pitchLines(palette) {
  const line = palette.pitchLines;
  return `
  <rect x="40" y="30" width="920" height="620" fill="none" stroke="${line}" stroke-width="1.6" />
  <line x1="500" y1="30" x2="500" y2="650" stroke="${line}" stroke-width="1.6" />
  <circle cx="500" cy="340" r="85" fill="none" stroke="${line}" stroke-width="1.6" />
  <circle cx="500" cy="340" r="3" fill="${line}" />
  <rect x="40" y="165" width="165" height="350" fill="none" stroke="${line}" stroke-width="1.6" />
  <rect x="40" y="255" width="60" height="170" fill="none" stroke="${line}" stroke-width="1.6" />
  <circle cx="155" cy="340" r="3" fill="${line}" />
  <path d="M 205 285 A 85 85 0 0 1 205 395" fill="none" stroke="${line}" stroke-width="1.6" />
  <rect x="795" y="165" width="165" height="350" fill="none" stroke="${line}" stroke-width="1.6" />
  <rect x="900" y="255" width="60" height="170" fill="none" stroke="${line}" stroke-width="1.6" />
  <circle cx="845" cy="340" r="3" fill="${line}" />
  <path d="M 795 285 A 85 85 0 0 0 795 395" fill="none" stroke="${line}" stroke-width="1.6" />`;
}

function teamRef(leagueKey, team) {
  return `${leagueKey}::${team.key}`;
}

function parseRef(ref) {
  const value = String(ref || '');
  const sep = value.indexOf('::');
  if (sep === -1) return { league: state.activeLeague, key: value };
  return { league: value.slice(0, sep), key: value.slice(sep + 2) };
}

function resolveRef(ref) {
  const { league, key } = parseRef(ref);
  const pool = LEAGUES[league]?.teams || [];
  return pool.find(t => t.key === key) || state.database[key] || null;
}

function rankFor(leagueKey, teamKey) {
  const rows = LEAGUES[leagueKey]?.standings || [];
  return rows.find(row => row.key === teamKey)?.pos ?? 99;
}

function allTeams() {
  return LEAGUE_ORDER.flatMap(leagueKey => {
    const league = LEAGUES[leagueKey];
    if (!league) return [];
    return (league.teams || [])
      .slice()
      .sort((a, b) => {
        const rd = rankFor(leagueKey, a.key) - rankFor(leagueKey, b.key);
        return rd !== 0 ? rd : a.team.localeCompare(b.team);
      })
      .map(team => ({ league: leagueKey, leagueName: league.name, team, ref: teamRef(leagueKey, team) }));
  });
}

function validFormation(mod, fallback = '4-3-3') {
  return FORMATIONS[mod] ? mod : fallback;
}

function ensureMatchup(force = false) {
  const pool = allTeams();
  if (!pool.length) return null;
  const active = pool.filter(item => item.league === state.activeLeague);
  const defaults = active.length >= 2 ? active : pool;
  const hasRefs = state.matchup
    && String(state.matchup.homeTeam || '').includes('::')
    && String(state.matchup.awayTeam || '').includes('::');
  const valid = ref => Boolean(resolveRef(ref));
  if (force || !hasRefs || !valid(state.matchup.homeTeam) || !valid(state.matchup.awayTeam)) {
    const home = defaults[0];
    const away = defaults[1] || defaults[0];
    state.matchup = {
      homeTeam: home.ref,
      awayTeam: away.ref,
      homeFormation: validFormation(home.team.mod),
      awayFormation: validFormation(away.team.mod),
      positions: { home: Array(11).fill(null), away: Array(11).fill(null) },
      arrows: [],
      drawMode: false,
    };
  }
  return state.matchup;
}

function lineupFor(team, formation) {
  const cached = state.liveMatchCache[team.key] || team.lastMatch;
  let players;
  if (Array.isArray(cached?.starters) && cached.starters.length === 11) {
    const ordered = assignStartersToSlots(cached.starters, team, formation);
    players = ordered.map(p => ({ num: p.num, nome: p.nome, pos: p.pos || '' }));
  } else {
    players = (team.xi || []).slice(0, 11).map(p => ({ num: p[0], nome: p[1], pos: p[2] || '' }));
  }
  while (players.length < 11) players.push({ num: '-', nome: '—', pos: '' });
  return players.slice(0, 11);
}

function defaultPosition(side, formation, idx) {
  const coords = FORMATIONS[formation] || FORMATIONS['4-3-3'];
  const c = coords[idx] || coords[coords.length - 1];
  const x = side === 'home' ? 3 + c[0] * 0.46 : 97 - c[0] * 0.46;
  return [Number(x.toFixed(2)), Number(c[1])];
}

function pinPosition(side, formation, idx) {
  return state.matchup.positions[side][idx] || defaultPosition(side, formation, idx);
}

function arrowPath(points) {
  if (!points || points.length < 2) return '';
  const pts = points.map(([x, y]) => [x * 10, y * 6.8]);
  if (pts.length === 2) return `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)} L ${pts[1][0].toFixed(1)} ${pts[1][1].toFixed(1)}`;
  let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i][0] + pts[i + 1][0]) / 2;
    const my = (pts[i][1] + pts[i + 1][1]) / 2;
    d += ` Q ${pts[i][0].toFixed(1)} ${pts[i][1].toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
  }
  const last = pts[pts.length - 1];
  d += ` L ${last[0].toFixed(1)} ${last[1].toFixed(1)}`;
  return d;
}

function renderMatchupArrows() {
  const layer = document.getElementById('matchup-arrows-layer');
  if (!layer) return;
  const arrowhead = `<defs><marker id="matchup-arrowhead" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path class="matchup-arrow-head" d="M 0 2 L 7 5 L 0 8 z" fill="var(--pitch-arrow-active)" /></marker></defs>`;
  layer.innerHTML = arrowhead + (state.matchup?.arrows || []).map(points =>
    `<path class="matchup-arrow" d="${arrowPath(points)}" fill="none" stroke="var(--pitch-arrow-active)" stroke-width="2" stroke-linecap="round" marker-end="url(#matchup-arrowhead)" opacity="0.95" />`).join('');
}

function updateReadout(side, idx, team, player) {
  const readout = document.getElementById('matchup-readout');
  if (!readout) return;
  const color = team.color || '#38bdf8';
  readout.innerHTML = `<span class="mr-dot" style="background:${color}"></span><strong>${escapeHtml(player.nome)}</strong> <span class="mr-muted">${escapeHtml(team.team)} • ${escapeHtml(player.pos || 'XI')} • ${side === 'home' ? 'Casa' : 'Ospite'}</span> <span class="mr-hint">Trascina per riposizionare</span>`;
}

function bindPinEvents(pin, side, idx, team, player) {
  const board = document.getElementById('matchup-board');
  if (!board) return;
  let drag = null;

  pin.addEventListener('pointerdown', event => {
    if (!state.matchup || state.matchup.drawMode) return;
    event.preventDefault();
    event.stopPropagation();
    updateReadout(side, idx, team, player);
    try { pin.setPointerCapture(event.pointerId); } catch { /* synthetic / cancelled pointer */ }
    pin.classList.add('dragging');
    const rect = board.getBoundingClientRect();
    drag = { rect, startX: event.clientX, startY: event.clientY, moved: false };
  });

  pin.addEventListener('pointermove', event => {
    if (!drag) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true;
    const x = Math.max(1.5, Math.min(98.5, ((event.clientX - drag.rect.left) / drag.rect.width) * 100));
    const y = Math.max(2, Math.min(98, ((event.clientY - drag.rect.top) / drag.rect.height) * 100));
    state.matchup.positions[side][idx] = [Number(x.toFixed(2)), Number(y.toFixed(2))];
    pin.style.left = `${x}%`;
    pin.style.top = `${y}%`;
  });

  const finish = () => {
    if (!drag) return;
    drag = null;
    pin.classList.remove('dragging');
    if (state.matchup.positions[side][idx]) {
      // Persist after a real drag so the board keeps the custom shape.
      pin.dataset.custom = '1';
    }
  };
  pin.addEventListener('pointerup', finish);
  pin.addEventListener('pointercancel', finish);

  pin.addEventListener('click', event => {
    event.stopPropagation();
    updateReadout(side, idx, team, player);
  });
}

function boardPoint(event, board) {
  const rect = board.getBoundingClientRect();
  return [
    Math.max(0, Math.min(100, ((event.clientX - rect.left) / rect.width) * 100)),
    Math.max(0, Math.min(100, ((event.clientY - rect.top) / rect.height) * 100)),
  ];
}

function bindBoardEvents() {
  const board = document.getElementById('matchup-board');
  if (!board || board.dataset.bound === '1') return;
  board.dataset.bound = '1';
  let draw = null;

  board.addEventListener('pointerdown', event => {
    if (!state.matchup?.drawMode) return;
    if (event.target.closest('.matchup-pin')) return;
    event.preventDefault();
    const point = boardPoint(event, board);
    draw = { id: event.pointerId, points: [point] };
    try { board.setPointerCapture(event.pointerId); } catch { /* synthetic / cancelled pointer */ }
    const layer = document.getElementById('matchup-arrows-layer');
    if (layer) {
      const temp = document.createElementNS(SVG_NS, 'path');
      temp.setAttribute('id', 'matchup-temp-arrow');
      temp.setAttribute('class', 'matchup-arrow');
      temp.setAttribute('fill', 'none');
      temp.setAttribute('stroke', 'var(--pitch-arrow-active)');
      temp.setAttribute('stroke-width', '2');
      temp.setAttribute('stroke-linecap', 'round');
      temp.setAttribute('marker-end', 'url(#matchup-arrowhead)');
      temp.setAttribute('opacity', '0.7');
      temp.setAttribute('d', arrowPath([point, point]));
      layer.appendChild(temp);
    }
  });

  board.addEventListener('pointermove', event => {
    if (!draw || event.pointerId !== draw.id) return;
    const point = boardPoint(event, board);
    const last = draw.points[draw.points.length - 1];
    if (Math.hypot(point[0] - last[0], point[1] - last[1]) < 0.35) return;
    draw.points.push(point);
    const temp = document.getElementById('matchup-temp-arrow');
    if (temp) temp.setAttribute('d', arrowPath([...draw.points, point]));
  });

  const finishDraw = event => {
    if (!draw || (event.pointerId !== undefined && event.pointerId !== draw.id)) return;
    const points = draw.points;
    draw = null;
    document.getElementById('matchup-temp-arrow')?.remove();
    if (points.length >= 2) {
      state.matchup.arrows.push(points.filter((_, i) => i % 2 === 0 || i === points.length - 1));
      renderMatchupArrows();
    }
  };
  board.addEventListener('pointerup', finishDraw);
  board.addEventListener('pointercancel', finishDraw);
}

/* ------------------------------------------------------------------ */
/* Pre-match brief                                                     */
/* ------------------------------------------------------------------ */

function nbr(value, fallback = 0) {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function radarValue(team, type, index, fallback = 50) {
  return nbr((team?.[type] || [])[index], fallback);
}

function briefTeamStats(team) {
  return team?.teamStats || {};
}

function cleanPPDA(team) {
  const raw = String(team?.ppda || '');
  const match = raw.match(/-?\d+(?:[.,]\d+)?/);
  return match ? match[0].replace(',', '.') : '—';
}

function lineHeightLabel(team) {
  return String(team?.altezzaBlocco || '—');
}

function parseCatena(team) {
  const raw = String(team?.catena || '').trim();
  const separator = raw.indexOf(':');
  const sideText = (separator >= 0 ? raw.slice(0, separator) : raw).trim();
  const names = (separator >= 0 ? raw.slice(separator + 1) : '')
    .split(' - ')
    .map(name => name.trim())
    .filter(Boolean);
  let side = 'mista';
  if (/centrale/i.test(sideText) && /sinistra/i.test(sideText)) side = 'centrale-sinistra';
  else if (/sinistra/i.test(sideText)) side = 'sinistra';
  else if (/destra/i.test(sideText)) side = 'destra';
  return { side, sideText: sideText || 'Mista', names };
}

function playerRating(team, name) {
  const wanted = normStr(name);
  if (!wanted) return 6.35;
  const players = team?.squad || [];
  let best = null;
  for (const player of players) {
    const full = normStr(player.name || '');
    const short = normStr(player.shortName || '');
    const surname = normStr(name).split(' ').pop();
    if (full === wanted || short === wanted || (surname && (full.endsWith(surname) || short.endsWith(surname)))) {
      if (!best || nbr(player.rating, 0) > nbr(best.rating, 0)) best = player;
    }
  }
  return nbr(best?.rating, 6.35);
}

function catenaStrength(team) {
  const catena = parseCatena(team);
  const ratings = catena.names.map(name => playerRating(team, name));
  const average = ratings.length ? ratings.reduce((sum, value) => sum + value, 0) / ratings.length : 6.35;
  const width = radarValue(team, 'radarOff', 4, 55);
  const control = radarValue(team, 'radarOff', 0, 55);
  return clamp(average * 10 + (width - 50) * 0.12 + (control - 50) * 0.06 + (catena.names.length >= 3 ? 2.5 : 0), 34, 96);
}

function formationShape(team) {
  const mod = String(team?.mod || '4-3-3');
  const parts = mod.split('-').map(Number);
  return {
    mod,
    defenders: parts[0] || 4,
    midfielders: parts[1] || 3,
    forwards: parts[2] || 3,
    wingBacks: /^(3-5-2|3-4-2-1|3-4-3|5-3-2|3-5-1-1|3-1-4-2|3-4-1-2)$/.test(mod),
    wingers: /^(4-3-3|3-4-3|4-2-3-1)$/.test(mod),
    wideMid: /^(4-4-2|4-1-4-1|4-5-1)$/.test(mod),
    narrow: /^(4-3-1-2|3-1-4-2|3-5-1-1)$/.test(mod),
  };
}

function laneCoverage(team, side) {
  const shape = formationShape(team);
  let base = 56;
  if (shape.wingBacks) base += 18;
  if (shape.wingers) base += 13;
  if (shape.wideMid) base += 10;
  if (shape.narrow) base -= 9;
  if (side === 'mista' || side === 'centrale-sinistra') {
    base = 50 + shape.midfielders * 6 + (shape.wingBacks ? 4 : 0) + (shape.defenders >= 4 ? 2 : 0);
  }
  base += (radarValue(team, 'radarDef', 7, 50) - 50) * 0.18;
  base += (radarValue(team, 'radarDef', 3, 50) - 50) * 0.12;
  return clamp(base, 34, 95);
}

function mezzospaceCoverage(team) {
  const shape = formationShape(team);
  let base = 48 + shape.midfielders * 6.2 + (shape.defenders >= 4 ? 2 : 0);
  if (shape.narrow) base += 4;
  base += (radarValue(team, 'radarDef', 8, 50) - 50) * 0.14;
  return clamp(base, 34, 94);
}

function mezzospaceAttack(team, side) {
  const central = side === 'mista' || side === 'centrale-sinistra';
  const verticality = radarValue(team, 'radarOff', 2, 55);
  const width = radarValue(team, 'radarOff', 4, 55);
  const possession = radarValue(team, 'radarOff', 0, 55);
  return clamp(54 + (central ? possession * 0.13 : width * 0.16) + verticality * 0.12, 34, 95);
}

function counterLane(side) {
  if (side === 'sinistra') return 'destra';
  if (side === 'destra') return 'sinistra';
  return 'centrale';
}

function sideLabel(side) {
  if (side === 'sinistra') return 'Sinistra';
  if (side === 'destra') return 'Destra';
  if (side === 'centrale-sinistra') return 'Centrale-sinistra';
  return 'Mista';
}

function cornerIndex(team) {
  const stats = briefTeamStats(team);
  const pg = Math.max(1, nbr(stats.pg, 1));
  const cornersPg = nbr(stats.corners) / pg;
  return clamp((cornersPg / 7.2) * 100, 0, 100);
}

function aerialIndex(team) {
  const stats = briefTeamStats(team);
  return clamp((nbr(stats.aerPg) / 16) * 100, 0, 100);
}

function xgaIndex(team) {
  const stats = briefTeamStats(team);
  const pg = Math.max(1, nbr(stats.pg, 1));
  const xgaPg = nbr(stats.xga) / pg;
  return clamp(100 - (xgaPg / 2.2) * 100, 0, 100);
}

function setPieceAttack(team) {
  return clamp(
    radarValue(team, 'radarOff', 9, 50) * 0.37
      + radarValue(team, 'radarOff', 8, 50) * 0.33
      + cornerIndex(team) * 0.2
      + radarValue(team, 'radarOff', 4, 50) * 0.1,
    0,
    99,
  );
}

function setPieceDefense(team) {
  return clamp(
    radarValue(team, 'radarDef', 9, 50) * 0.4
      + aerialIndex(team) * 0.28
      + xgaIndex(team) * 0.24
      + radarValue(team, 'radarDef', 2, 50) * 0.08,
    0,
    99,
  );
}

function matchStyle(team) {
  const possession = nbr(briefTeamStats(team).poss, radarValue(team, 'radarOff', 0, 50));
  const counter = radarValue(team, 'radarOff', 2, 50) * 0.64 + radarValue(team, 'radarOff', 3, 50) * 0.36;
  if (possession - counter >= 8) return { label: 'Controllo', possession, counter };
  if (counter - possession >= 8) return { label: 'Ripartenza', possession, counter };
  return { label: 'Equilibrio', possession, counter };
}

function deltaClass(delta, threshold = 10) {
  if (Math.abs(delta) >= threshold) return Math.abs(delta) >= 20 ? 'brief-delta is-positive' : 'brief-delta is-positive';
  return 'brief-delta';
}

function briefFlag(delta, threshold = 20) {
  if (Math.abs(delta) >= threshold) return { cls: 'brief-flag is-alert', text: `Mismatch ${Math.round(Math.abs(delta))}` };
  if (Math.abs(delta) >= 10) return { cls: 'brief-flag is-edge', text: 'Vantaggio' };
  return { cls: 'brief-flag', text: 'Equilibrio' };
}

function signed(value) {
  const rounded = Math.round(value);
  if (rounded > 0) return `+${rounded}`;
  return String(rounded);
}

function row(label, aValue, bValue, options = {}) {
  const delta = Math.round(aValue - bValue);
  const deltaText = options.noDelta ? '—' : signed(delta);
  const cls = options.noDelta ? 'brief-delta' : delta > 0 ? 'brief-delta is-positive' : delta < 0 ? 'brief-delta is-negative' : 'brief-delta';
  return `<div class="brief-row">
    <span class="brief-label">${label}</span>
    <span class="brief-num">${options.aText ?? Math.round(aValue)}</span>
    <span class="brief-num">${options.bText ?? Math.round(bValue)}</span>
    <span class="${cls}">${deltaText}</span>
  </div>`;
}

function stringRow(label, aText, bText) {
  return `<div class="brief-row">
    <span class="brief-label">${label}</span>
    <span class="brief-num is-text">${aText}</span>
    <span class="brief-num is-text">${bText}</span>
    <span class="brief-delta">—</span>
  </div>`;
}

function briefTeamChip(team, leagueKey, formation) {
  const logo = team?.logo
    ? `<img src="${escapeHtml(team.logo)}" alt="" referrerpolicy="no-referrer" onerror="this.style.visibility='hidden'">`
    : '';
  return `<span class="brief-team-chip">${logo}<span>${escapeHtml(team?.team || '')}</span><small>${escapeHtml(formation || team?.mod || '')} · ${escapeHtml(LEAGUES[leagueKey]?.name || '')}</small></span>`;
}

function renderMatchupBrief(homeTeam, awayTeam, homeFormation, awayFormation) {
  const container = document.getElementById('matchup-brief');
  if (!container) return;
  const homeLeague = String(state.matchup?.homeTeam || '').split('::')[0] || state.activeLeague;
  const awayLeague = String(state.matchup?.awayTeam || '').split('::')[0] || state.activeLeague;
  const homeView = { ...homeTeam, mod: homeFormation || homeTeam.mod };
  const awayView = { ...awayTeam, mod: awayFormation || awayTeam.mod };
  const homeCatena = parseCatena(homeTeam);
  const awayCatena = parseCatena(awayTeam);
  const homeShape = formationShape(homeView);
  const awayShape = formationShape(awayView);
  const homeLane = counterLane(homeCatena.side);
  const awayLane = counterLane(awayCatena.side);
  const homeCatenaValue = catenaStrength(homeTeam);
  const awayCatenaValue = catenaStrength(awayTeam);
  const homeLaneValue = laneCoverage(awayView, homeLane);
  const awayLaneValue = laneCoverage(homeView, awayLane);
  const homeMezzValue = mezzospaceAttack(homeTeam, homeCatena.side);
  const awayMezzCoverage = mezzospaceCoverage(awayView);
  const awayMezzValue = mezzospaceAttack(awayTeam, awayCatena.side);
  const homeMezzCoverage = mezzospaceCoverage(homeView);
  const homeSetAttack = setPieceAttack(homeTeam);
  const awaySetDefense = setPieceDefense(awayTeam);
  const awaySetAttack = setPieceAttack(awayTeam);
  const homeSetDefense = setPieceDefense(homeTeam);
  const homePress = radarValue(homeTeam, 'radarDef', 0, 50);
  const awayPress = radarValue(awayTeam, 'radarDef', 0, 50);
  const homeResist = radarValue(homeTeam, 'radarOff', 1, 50);
  const awayResist = radarValue(awayTeam, 'radarOff', 1, 50);
  const pressDeltaHome = homePress - awayResist;
  const pressDeltaAway = awayPress - homeResist;
  const homeStyle = matchStyle(homeTeam);
  const awayStyle = matchStyle(awayTeam);
  const homeStats = briefTeamStats(homeTeam);
  const awayStats = briefTeamStats(awayTeam);
  const homePg = Math.max(1, nbr(homeStats.pg, 1));
  const awayPg = Math.max(1, nbr(awayStats.pg, 1));
  const homeCornersPg = (nbr(homeStats.corners) / homePg).toFixed(1);
  const awayCornersPg = (nbr(awayStats.corners) / awayPg).toFixed(1);
  const homeXgaPg = (nbr(homeStats.xga) / homePg).toFixed(2);
  const awayXgaPg = (nbr(awayStats.xga) / awayPg).toFixed(2);
  const section1Flag = Math.abs(pressDeltaHome) >= Math.abs(pressDeltaAway) ? pressDeltaHome : -pressDeltaAway;
  const section1 = briefFlag(section1Flag, 20);
  const catenaFlag = briefFlag(homeCatenaValue - homeLaneValue, 12);
  const setPieceFlag = briefFlag(homeSetAttack - awaySetDefense, 12);
  const summary = [];

  if (Math.abs(pressDeltaHome) >= 20) {
    summary.push(`${escapeHtml(homeTeam.team)} ha ${Math.round(homePress)} di pressione contro ${Math.round(awayResist)} di resistenza al pressing di ${escapeHtml(awayTeam.team)}: il primo mismatch è in costruzione avversaria.`);
  } else if (Math.abs(pressDeltaAway) >= 20) {
    summary.push(`${escapeHtml(awayTeam.team)} può alzare il pressing (${Math.round(awayPress)}) sulla resistenza di ${escapeHtml(homeTeam.team)} (${Math.round(homeResist)}); il mismatch si sposta sull’uscita dal basso dei padroni di casa.`);
  } else {
    summary.push(`Le due uscite dal pressing restano entro 20 punti: la pressione non decide il match, decidono le seconde palle.`);
  }
  if (homeStyle.label !== awayStyle.label) {
    summary.push(`${escapeHtml(homeTeam.team)} è in ${homeStyle.label.toLowerCase()}, ${escapeHtml(awayTeam.team)} in ${awayStyle.label.toLowerCase()}: il controllo del ritmo va a ${homeStyle.label === 'Controllo' ? escapeHtml(homeTeam.team) : awayStyle.label === 'Controllo' ? escapeHtml(awayTeam.team) : 'chi vince la prima costruzione'}.`);
  } else {
    summary.push(`Entrambe le squadre partono in ${homeStyle.label.toLowerCase()}: la differenza sarà nella qualità del primo passaggio sotto pressione.`);
  }
  if (Math.abs(homeCatenaValue - homeLaneValue) >= 12) {
    summary.push(`La catena ${homeCatena.sideText.toLowerCase()} di ${escapeHtml(homeTeam.team)} (${Math.round(homeCatenaValue)}) trova ${Math.round(homeLaneValue)} di copertura sulla corsia ${homeLane} di ${escapeHtml(awayTeam.team)}.`);
  } else {
    summary.push(`Corsie e mezzospazi sono coperti: la catena ${homeCatena.sideText.toLowerCase()} di ${escapeHtml(homeTeam.team)} non ha un vantaggio strutturale netto contro il ${escapeHtml(awayShape.mod)} avversario.`);
  }
  if (homeSetAttack - awaySetDefense >= 12) {
    summary.push(`Sui piazzati ${escapeHtml(homeTeam.team)} produce ${Math.round(homeSetAttack)} contro ${Math.round(awaySetDefense)} di difesa aerea avversaria: primo palo e seconda palla sono la chiave.`);
  } else if (awaySetAttack - homeSetDefense >= 12) {
    summary.push(`Sui piazzati è ${escapeHtml(awayTeam.team)} ad avere il margine (${Math.round(awaySetAttack)} contro ${Math.round(homeSetDefense)}): attenzione alle torri e ai cross arretrati.`);
  } else {
    summary.push(`Piazzati in equilibrio: ${homeCornersPg} corner a gara per ${escapeHtml(homeTeam.team)}, ${awayCornersPg} per ${escapeHtml(awayTeam.team)}.`);
  }

  container.innerHTML = `
    <div class="brief-head">
      <div>
        <div class="brief-eyebrow">Modello deterministico · dati 2026/27</div>
        <div class="brief-title">Brief Pre-Partita &amp; Scontro tra Stili</div>
        <div class="brief-sub">Quattro chiavi lette in entrambe le direzioni: pressione, controllo, catena e piazzati. Nessun dato simulato.</div>
      </div>
      <div class="brief-identity">
        ${briefTeamChip(homeTeam, homeLeague, homeShape.mod)}
        <span class="brief-vs">VS</span>
        ${briefTeamChip(awayTeam, awayLeague, awayShape.mod)}
      </div>
    </div>
    <div class="brief-grid">
      <section class="brief-block">
        <div class="brief-block-head">
          <div class="brief-block-title"><span class="brief-index">01</span><h3>Pressing vs resistenza</h3></div>
          <span class="${section1.cls}">${section1.text}</span>
        </div>
        <div class="brief-table">
          <div class="brief-row brief-row-head"><span>Parametro</span><span class="brief-num">Casa</span><span class="brief-num">Ospite</span><span class="brief-delta">Δ</span></div>
          ${row('Pressing Casa vs resistenza Ospite', homePress, awayResist)}
          ${row('Pressing Ospite vs resistenza Casa', awayPress, homeResist)}
          ${stringRow('PPDA', cleanPPDA(homeTeam), cleanPPDA(awayTeam))}
          ${stringRow('Altezza blocco', escapeHtml(lineHeightLabel(homeTeam)), escapeHtml(lineHeightLabel(awayTeam)))}
        </div>
        <div class="brief-note">Soglia mismatch: <strong>Δ ≥ 20</strong> tra pressione alta e resistenza al pressing. PPDA più basso indica pressione più intensa.</div>
      </section>

      <section class="brief-block">
        <div class="brief-block-head">
          <div class="brief-block-title"><span class="brief-index">02</span><h3>Controllo vs ripartenza</h3></div>
          <span class="brief-flag ${homeStyle.label !== awayStyle.label ? 'is-edge' : ''}">${homeStyle.label} / ${awayStyle.label}</span>
        </div>
        <div class="brief-table">
          <div class="brief-row brief-row-head"><span>Parametro</span><span class="brief-num">Casa</span><span class="brief-num">Ospite</span><span class="brief-delta">Δ</span></div>
          ${row('Possesso Casa vs verticalità Ospite', homeStyle.possession, awayStyle.counter)}
          ${row('Possesso Ospite vs verticalità Casa', awayStyle.possession, homeStyle.counter)}
          ${stringRow('Possesso %', `${Math.round(homeStyle.possession)}%`, `${Math.round(awayStyle.possession)}%`)}
          ${stringRow('Verticalità / palle lunghe', `${Math.round(radarValue(homeTeam, 'radarOff', 2, 50))} / ${Math.round(radarValue(homeTeam, 'radarOff', 3, 50))}`, `${Math.round(radarValue(awayTeam, 'radarOff', 2, 50))} / ${Math.round(radarValue(awayTeam, 'radarOff', 3, 50))}`)}
        </div>
        <div class="brief-note">Controllo = possesso; contropiede = media pesata di verticalità e palle lunghe. Il segno Δ indica chi comanda il ritmo nella direzione della riga.</div>
      </section>

      <section class="brief-block">
        <div class="brief-block-head">
          <div class="brief-block-title"><span class="brief-index">03</span><h3>Catena forte vs corsie e mezzospazi</h3></div>
          <span class="${catenaFlag.cls}">${catenaFlag.text}</span>
        </div>
        <div class="brief-table">
          <div class="brief-row brief-row-head"><span>Parametro</span><span class="brief-num">Casa</span><span class="brief-num">Ospite</span><span class="brief-delta">Δ</span></div>
          ${row(`Catena ${homeCatena.sideText} vs corsia ${homeLane}`, homeCatenaValue, homeLaneValue)}
          ${row(`Catena ${awayCatena.sideText} vs corsia ${awayLane}`, awayCatenaValue, awayLaneValue)}
          ${row('Mezzospazio Casa vs struttura Ospite', homeMezzValue, awayMezzCoverage)}
          ${row('Mezzospazio Ospite vs struttura Casa', awayMezzValue, homeMezzCoverage)}
        </div>
        <div class="brief-note"><strong>${escapeHtml(homeCatena.names.join(' – ') || 'Catena non specificata')}</strong> per ${escapeHtml(homeTeam.team)}; ${escapeHtml(awayShape.mod)} ospite con ${awayShape.wingBacks ? 'wing-back alti' : awayShape.wingers ? 'ali larghe' : 'struttura a corsie'}.</div>
      </section>

      <section class="brief-block">
        <div class="brief-block-head">
          <div class="brief-block-title"><span class="brief-index">04</span><h3>Piazzati e duelli aerei</h3></div>
          <span class="${setPieceFlag.cls}">${setPieceFlag.text}</span>
        </div>
        <div class="brief-table">
          <div class="brief-row brief-row-head"><span>Parametro</span><span class="brief-num">Casa</span><span class="brief-num">Ospite</span><span class="brief-delta">Δ</span></div>
          ${row('Piazzati + aerei + corner Casa vs difesa Ospite', homeSetAttack, awaySetDefense)}
          ${row('Piazzati + aerei + corner Ospite vs difesa Casa', awaySetAttack, homeSetDefense)}
          ${stringRow('Corner / gara', homeCornersPg, awayCornersPg)}
          ${stringRow('xGA / gara', homeXgaPg, awayXgaPg)}
        </div>
        <div class="brief-note">Piazzati = calci d’angolo, punizioni e rigori; difesa aerea = duelli vinti, xGA concesso e protezione dell’area. Soglia vantaggio: <strong>Δ ≥ 12</strong>.</div>
      </section>
    </div>
    <div class="brief-summary">
      <span class="brief-summary-label">Lettura</span>
      <div class="brief-summary-text">${summary.join(' ')}</div>
    </div>`;
}

export function initMatchup(force = false) {
  ensureMatchup(force);
  bindBoardEvents();
}

export function renderMatchup() {
  const m = ensureMatchup();
  if (!m) return;
  const pool = allTeams();
  if (!pool.length) return;

  const homeTeam = resolveRef(m.homeTeam);
  const awayTeam = resolveRef(m.awayTeam);
  if (!homeTeam || !awayTeam) return;

  const groups = LEAGUE_ORDER.map(leagueKey => {
    const rows = pool.filter(item => item.league === leagueKey);
    if (!rows.length) return '';
    return `<optgroup label="${escapeHtml(LEAGUES[leagueKey]?.name || leagueKey)}">` +
      rows.map(item => `<option value="${escapeHtml(item.ref)}">${escapeHtml(item.team.team)} — ${escapeHtml(item.team.nome)}</option>`).join('') +
      '</optgroup>';
  }).join('');
  const teamOptions = groups;
  const formationOptions = Object.keys(FORMATIONS).map(f => `<option value="${f}">${f}</option>`).join('');
  const homeSelect = document.getElementById('matchup-home-team');
  const awaySelect = document.getElementById('matchup-away-team');
  const homeForm = document.getElementById('matchup-home-formation');
  const awayForm = document.getElementById('matchup-away-formation');
  if (homeSelect) { homeSelect.innerHTML = teamOptions; homeSelect.value = m.homeTeam; }
  if (awaySelect) { awaySelect.innerHTML = teamOptions; awaySelect.value = m.awayTeam; }
  if (homeForm) { homeForm.innerHTML = formationOptions; homeForm.value = m.homeFormation; }
  if (awayForm) { awayForm.innerHTML = formationOptions; awayForm.value = m.awayFormation; }

  const layer = document.getElementById('matchup-players-layer');
  if (!layer) return;
  const board = document.getElementById('matchup-board');
  board?.classList.toggle('drawing', !!m.drawMode);
  document.getElementById('matchup-draw-btn')?.classList.toggle('active', !!m.drawMode);
  const help = document.getElementById('matchup-help');
  if (help) help.innerText = m.drawMode
    ? 'Modalità frecce attiva: trascina sul campo per disegnare una traiettoria. Clicca “Frecce Libere” per uscire.'
    : 'Trascina i 22 giocatori per costruire il matchup. Attiva “Frecce Libere” per disegnare le traiettorie, poi esporta in SVG o PNG.';

  const renderSide = (side, team, formation) => {
    const players = lineupFor(team, formation);
    return players.map((player, idx) => {
      const [x, y] = pinPosition(side, formation, idx);
      const color = team.color || '#38bdf8';
      return `<div class="matchup-pin ${side}" data-side="${side}" data-index="${idx}" style="left:${x}%; top:${y}%; --pin-color:${color};" title="${escapeHtml(player.nome)}">
        <div class="matchup-badge">${escapeHtml(String(player.num))}</div>
        <div class="matchup-name">${escapeHtml(player.nome)}</div>
      </div>`;
    }).join('');
  };

  layer.innerHTML = renderSide('home', homeTeam, m.homeFormation) + renderSide('away', awayTeam, m.awayFormation);

  layer.querySelectorAll('.matchup-pin').forEach(pin => {
    const side = pin.dataset.side;
    const idx = Number(pin.dataset.index);
    const team = side === 'home' ? homeTeam : awayTeam;
    const player = lineupFor(team, side === 'home' ? m.homeFormation : m.awayFormation)[idx];
    bindPinEvents(pin, side, idx, team, player);
  });

  renderMatchupArrows();
  const readout = document.getElementById('matchup-readout');
  if (readout) {
    readout.innerHTML = `<span class="mr-dot" style="background:${homeTeam.color || '#38bdf8'}"></span><strong>${escapeHtml(homeTeam.team)}</strong> <span class="mr-muted">${m.homeFormation}</span> <span class="mr-vs">vs</span> <strong>${escapeHtml(awayTeam.team)}</strong> <span class="mr-muted">${m.awayFormation}</span>`;
  }
  renderMatchupBrief(homeTeam, awayTeam, m.homeFormation, m.awayFormation);
}

export function matchupSetTeam(side, key) {
  const m = ensureMatchup();
  const team = resolveRef(key);
  if (!m || !team) return;
  if (side === 'home') {
    m.homeTeam = key;
    m.homeFormation = validFormation(team.mod);
    m.positions.home = Array(11).fill(null);
  } else {
    m.awayTeam = key;
    m.awayFormation = validFormation(team.mod);
    m.positions.away = Array(11).fill(null);
  }
  renderMatchup();
}

export function matchupSetFormation(side, formation) {
  const m = ensureMatchup();
  if (!m || !FORMATIONS[formation]) return;
  if (side === 'home') {
    m.homeFormation = formation;
    m.positions.home = Array(11).fill(null);
  } else {
    m.awayFormation = formation;
    m.positions.away = Array(11).fill(null);
  }
  renderMatchup();
}

export function toggleMatchupDraw() {
  const m = ensureMatchup();
  if (!m) return;
  m.drawMode = !m.drawMode;
  renderMatchup();
}

export function clearMatchupArrows() {
  const m = ensureMatchup();
  if (!m) return;
  m.arrows = [];
  renderMatchupArrows();
}

export function resetMatchup() {
  const m = ensureMatchup();
  if (!m) return;
  m.positions = { home: Array(11).fill(null), away: Array(11).fill(null) };
  m.arrows = [];
  m.drawMode = false;
  renderMatchup();
}

export function buildMatchupSVG() {
  const m = ensureMatchup();
  if (!m) return null;
  const homeTeam = resolveRef(m.homeTeam);
  const awayTeam = resolveRef(m.awayTeam);
  if (!homeTeam || !awayTeam) return null;
  const palette = themePalette();

  const labels = (side, team, formation) => lineupFor(team, formation).map((player, idx) => {
    const [x, y] = pinPosition(side, formation, idx);
    const sx = x * 10;
    const sy = y * 6.8;
    const color = team.color || '#38bdf8';
    const name = String(player.nome || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const width = Math.max(54, name.length * 5.7 + 12);
    return `<g transform="translate(${sx.toFixed(1)},${sy.toFixed(1)})">
      <circle cx="0" cy="0" r="19" fill="none" stroke="${palette.tagBorder}" stroke-width="1.2" />
      <circle cx="0" cy="0" r="17" fill="${palette.pinBg}" stroke="${color}" stroke-width="2.5" />
      <text x="0" y="4.5" text-anchor="middle" fill="${palette.pinInk}" font-size="11" font-weight="700" font-family="Arial,Helvetica,sans-serif">${escapeHtml(String(player.num))}</text>
      <rect x="${(-width / 2).toFixed(1)}" y="20" width="${width.toFixed(1)}" height="17" rx="2" fill="${palette.tagBg}" stroke="${palette.tagBorder}" />
      <text x="0" y="32" text-anchor="middle" fill="${palette.tagInk}" font-size="9" font-weight="600" font-family="Arial,Helvetica,sans-serif">${name}</text>
    </g>`;
  }).join('');

  const arrows = (m.arrows || []).map(points =>
    `<path d="${arrowPath(points)}" fill="none" stroke="${palette.pitchArrowActive}" stroke-width="2" stroke-linecap="round" marker-end="url(#matchup-export-arrowhead)" opacity="0.95" />`).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="font-family:Arial,Helvetica,sans-serif;">
    <defs><marker id="matchup-export-arrowhead" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 2 L 7 5 L 0 8 z" fill="${palette.pitchArrowActive}" /></marker></defs>
    <rect width="${W}" height="${H}" fill="${palette.pitch}" />
    ${pitchLines(palette)}
    ${arrows}
    ${labels('home', homeTeam, m.homeFormation)}
    ${labels('away', awayTeam, m.awayFormation)}
    <text x="42" y="666" fill="${palette.pitchFootnote}" font-size="11" font-family="Arial,Helvetica,sans-serif">${escapeHtml(homeTeam.team)} ${m.homeFormation} vs ${escapeHtml(awayTeam.team)} ${m.awayFormation} · Tactical Hub Pro 11v11</text>
  </svg>`;
}

function safeFile(value) {
  return String(value || 'matchup').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

export function downloadMatchupSVG() {
  const svg = buildMatchupSVG();
  if (!svg) return;
  const m = state.matchup;
  downloadSVG(svg, `matchup_${safeFile(m.homeTeam)}_vs_${safeFile(m.awayTeam)}.svg`);
}

export function downloadMatchupPNG() {
  const svg = buildMatchupSVG();
  if (!svg) return;
  const m = state.matchup;
  downloadPNG(svg, `matchup_${safeFile(m.homeTeam)}_vs_${safeFile(m.awayTeam)}.png`, W * 2, H * 2);
}

// Re-export so the shell can render an empty matchup before the tab is opened.
export { SLOT_SPECS };

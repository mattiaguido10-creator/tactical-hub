// Unified player scouting: cross-league index, DataScout role profiles,
// cosine + weighted-Euclidean similarity and the player drawer.

import {
  state, LEAGUES, LEAGUE_ORDER, normStr, escapeHtml, requestOpenTeam,
} from './core.js';
import { downloadSVG, downloadPNG } from './export.js';
import { themePalette } from './theme.js';

const ROLE_ORDER = ['ATT', 'MID', 'DEF', 'GK'];

const LEAGUE_CODE = {
  serie_a: 'SA',
  premier_league: 'PL',
  laliga: 'ESP',
  bundesliga: 'GER',
  ligue_1: 'FRA',
  resto_mondo: 'INT',
};

const ROLE_META = {
  ATT: { label: 'Attaccanti e ali', short: 'ATT' },
  MID: { label: 'Centrocampisti e trequartisti', short: 'MID' },
  DEF: { label: 'Difensori e terzini', short: 'DEF' },
  GK: { label: 'Portieri', short: 'GK' },
};

const PROFILES = {
  ATT: {
    label: 'Attaccanti e ali',
    metrics: [
      { key: 'goals90', chart: 'Gol/90', full: 'Gol / 90', desc: 'Reti segnate ogni 90 minuti, normalizzate sui minuti giocati.', weight: 1.35 },
      { key: 'xg90', chart: 'xG/90', full: 'xG / 90', desc: 'Expected goals prodotto ogni 90 minuti.', weight: 1.15 },
      { key: 'shots90', chart: 'Tiri/90', full: 'Tiri / 90', desc: 'Volume di conclusioni tentate ogni 90 minuti.', weight: 1.0 },
      { key: 'shotAcc', chart: 'Prec. Tiro', full: 'Precisione Tiro', desc: 'Percentuale di tiri nello specchio, corretta sul campione.', weight: 0.9 },
      { key: 'boxPresence', chart: 'Area', full: 'Presenza Area', desc: 'Frequenza e qualità con cui attacca l’area avversaria.', weight: 1.0 },
      { key: 'dribbling90', chart: 'Dribbling', full: 'Dribbling', desc: 'Dribbling riusciti ogni 90 minuti.', weight: 1.0 },
      { key: 'keyPasses90', chart: 'Key Passes', full: 'Key Passes', desc: 'Passaggi chiave prodotti ogni 90 minuti.', weight: 0.9 },
      { key: 'assists90', chart: 'Assist/90', full: 'Assist / 90', desc: 'Assist vincenti ogni 90 minuti.', weight: 0.85 },
      { key: 'aerial', chart: 'Gioco Aereo', full: 'Gioco Aereo', desc: 'Impatto nei duelli aerei e fisici, anche su palla inattiva.', weight: 0.75 },
      { key: 'pressing', chart: 'Pressing', full: 'Pressing', desc: 'Contributo alla pressione e alla riaggressione.', weight: 0.8 },
    ],
  },
  MID: {
    label: 'Centrocampisti e trequartisti',
    metrics: [
      { key: 'passes90', chart: 'Passaggi/90', full: 'Passaggi / 90', desc: 'Volume di passaggi ogni 90 minuti.', weight: 1.2 },
      { key: 'passAcc', chart: 'Prec. Pass.', full: 'Precisione Passaggi', desc: 'Percentuale di passaggi completati, corretta sul volume.', weight: 1.0 },
      { key: 'keyPasses90', chart: 'Key Passes', full: 'Key Passes', desc: 'Passaggi chiave prodotti ogni 90 minuti.', weight: 1.15 },
      { key: 'assists90', chart: 'Assist/90', full: 'Assist / 90', desc: 'Assist vincenti ogni 90 minuti.', weight: 0.8 },
      { key: 'xa90', chart: 'xA/90', full: 'xA / 90', desc: 'Expected assists prodotto ogni 90 minuti.', weight: 0.85 },
      { key: 'longShots', chart: 'Tiri Fuori', full: 'Tiri da Fuori', desc: 'Propensione alla conclusione dalla distanza.', weight: 0.7 },
      { key: 'dribbling90', chart: 'Dribbling', full: 'Dribbling', desc: 'Dribbling riusciti ogni 90 minuti.', weight: 0.9 },
      { key: 'duels90', chart: 'Contrasti', full: 'Contrasti / Recuperi', desc: 'Volume di contrasti e recuperi per 90 minuti.', weight: 1.0 },
      { key: 'duelsPct', chart: 'Duelli Vinti', full: 'Duelli Vinti', desc: 'Percentuale di duelli vinti sul totale.', weight: 0.9 },
      { key: 'progression', chart: 'Progressione', full: 'Progressione', desc: 'Capacità di accompagnare l’azione e portare la palla avanti.', weight: 0.95 },
    ],
  },
  DEF: {
    label: 'Difensori e terzini',
    metrics: [
      { key: 'tackles', chart: 'Contrasti', full: 'Contrasti', desc: 'Aggressività nei contrasti e nei recuperi.', weight: 1.15 },
      { key: 'interceptions', chart: 'Intercetti', full: 'Intercetti', desc: 'Lettura preventiva e intercetti sulla costruzione rivale.', weight: 1.1 },
      { key: 'aerial', chart: 'Duelli Aerei', full: 'Duelli Aerei', desc: 'Dominio nei duelli aerei e sulle palle alte.', weight: 1.0 },
      { key: 'groundDuels', chart: 'Duelli Terra', full: 'Duelli Terra', desc: 'Solidità nei duelli a terra e in campo aperto.', weight: 1.0 },
      { key: 'buildUp', chart: 'Costruzione', full: 'Costruzione / Passaggi', desc: 'Volume di passaggi nella prima costruzione.', weight: 1.0 },
      { key: 'passAcc', chart: 'Precisione', full: 'Precisione Passaggi', desc: 'Affidabilità nella trasmissione dal basso.', weight: 0.85 },
      { key: 'advance', chart: 'Spinta/Cross', full: 'Spinta / Cross', desc: 'Partecipazione alla manovra offensiva e ai traversoni.', weight: 0.9 },
      { key: 'discipline', chart: 'Disciplina', full: 'Disciplina', desc: 'Controllo di falli, gialli e rossi.', weight: 0.7 },
      { key: 'setPieces', chart: 'Piazzati', full: 'Pericolosità Piazzati', desc: 'Impatto offensivo sulle palle inattive.', weight: 0.75 },
      { key: 'coverage', chart: 'Copertura', full: 'Copertura', desc: 'Protezione dell’area, xGA concesso e continuità.', weight: 1.0 },
    ],
  },
  GK: {
    label: 'Portieri',
    metrics: [
      { key: 'savePct', chart: '% Parate', full: '% Parate', desc: 'Percentuale di parate sul totale dei tiri affrontati.', weight: 1.25 },
      { key: 'saves90', chart: 'Parate/90', full: 'Parate / 90', desc: 'Parate effettuate ogni 90 minuti.', weight: 1.1 },
      { key: 'cleanSheetPct', chart: 'Clean Sheet %', full: 'Clean Sheet %', desc: 'Percentuale di gare concluse senza subire gol.', weight: 1.0 },
      { key: 'goalsAgainst', chart: 'Rend. Gol', full: 'Rendimento Gol Subiti', desc: 'Gol subiti per 90 minuti, con correzione sul campione.', weight: 1.15 },
      { key: 'distribution', chart: 'Rilanci', full: 'Rilanci / Piedi', desc: 'Qualità nella distribuzione e nei rilanci lunghi.', weight: 0.85 },
      { key: 'minutes', chart: 'Minuti', full: 'Continuità Minuti', desc: 'Continuità di impiego rispetto ai minuti disponibili.', weight: 0.7 },
      { key: 'exits', chart: 'Uscite', full: 'Uscite', desc: 'Propensione a uscire dalla porta e a coprire lo spazio.', weight: 0.8 },
      { key: 'teamSolidity', chart: 'Solidità', full: 'Solidità Squadra', desc: 'Solidità difensiva della squadra davanti al portiere.', weight: 1.0 },
      { key: 'penalties', chart: 'Rigori', full: 'Affidabilità Rigori', desc: 'Affidabilità complessiva sui rigori e sulle situazioni da fermo.', weight: 0.85 },
      { key: 'rating', chart: 'Rating', full: 'Rating', desc: 'Rendimento medio stagionale.', weight: 0.9 },
    ],
  },
};

let INDEX = null;
let INDEX_BY_ID = null;
let INDEX_AT = 0;
let activePlayerId = null;

/* ------------------------------------------------------------------ */
/* Numeric helpers                                                    */
/* ------------------------------------------------------------------ */

function num(value, fallback = 0) {
  if (value === null || value === undefined || value === '') return fallback;
  const parsed = Number.parseFloat(String(value).replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : fallback;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function pct(part, total) {
  return total > 0 ? (part / total) * 100 : 0;
}

function per90(value, minutes) {
  return minutes > 0 ? (value * 90) / minutes : 0;
}

function tokenList(name) {
  return normStr(name).split(' ').filter(Boolean);
}

function samePerson(a, b) {
  const na = normStr(a);
  const nb = normStr(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  const ta = tokenList(a);
  const tb = tokenList(b);
  if (!ta.length || !tb.length) return false;
  const sa = ta[ta.length - 1];
  const sb = tb[tb.length - 1];
  if (sa === sb && sa.length >= 3) {
    const fa = (ta[0] || '').charAt(0);
    const fb = (tb[0] || '').charAt(0);
    if (fa === fb) return true;
    if (ta.length <= 2 && tb.length <= 2) return true;
  }
  const setB = new Set(tb.filter(t => t.length >= 3));
  const shared = ta.filter(t => t.length >= 3 && setB.has(t)).length;
  if (shared >= 2) return true;
  if (ta.length === 1 && ta[0].length >= 4 && tb.includes(ta[0])) return true;
  if (tb.length === 1 && tb[0].length >= 4 && ta.includes(tb[0])) return true;
  return false;
}

function parsePctText(value) {
  return num(String(value || '').replace('%', ''), 0);
}

function positionLabel(player) {
  const pos = String(player.pos || '').toUpperCase();
  const labels = {
    G: 'Portiere',
    GK: 'Portiere',
    POR: 'Portiere',
    D: 'Difensore',
    CB: 'Difensore centrale',
    RB: 'Terzino destro',
    LB: 'Terzino sinistro',
    DIF: 'Difensore',
    M: 'Centrocampista',
    CM: 'Centrocampista centrale',
    CEN: 'Centrocampista',
    F: 'Attaccante',
    ST: 'Centravanti',
    W: 'Ala',
    ATT: 'Attaccante',
  };
  return labels[pos] || player.xiRole || ROLE_META[player.macro]?.label || 'Giocatore';
}

function classifyMacro(player) {
  const pos = String(player.pos || '').toUpperCase();
  const role = String(player.role || '').toUpperCase();
  const xi = String(player.xiRole || '').toLowerCase();
  if (pos === 'G' || pos === 'GK' || pos === 'POR' || role === 'POR' || role === 'GK') return 'GK';
  if (['F', 'ST', 'W', 'ATT'].includes(pos) || role === 'ATT') return 'ATT';
  if (['D', 'CB', 'RB', 'LB', 'DIF'].includes(pos) || role === 'DIF') return 'DEF';
  if (['M', 'CM', 'CEN', 'MID', 'TRQ', 'TQ'].includes(pos) || ['CEN', 'MID', 'TRQ', 'TQ'].includes(role)) return 'MID';
  if (/portiere|\bgk\b/.test(xi)) return 'GK';
  if (/\b(attaccante|ala|punta|centravanti|seconda punta|esterno offensivo)\b/.test(xi)) return 'ATT';
  if (/\b(difensore|terzino|braccetto|libero)\b/.test(xi)) return 'DEF';
  return 'MID';
}

/* ------------------------------------------------------------------ */
/* Index construction                                                 */
/* ------------------------------------------------------------------ */

function emptyPlayer(name, team, leagueKey, league) {
  return {
    id: '',
    name: String(name || '').trim(),
    shortName: String(name || '').trim(),
    clubKey: team.key,
    clubName: team.team,
    league: leagueKey,
    leagueName: league?.name || leagueKey,
    leagueCode: LEAGUE_CODE[leagueKey] || 'INT',
    logo: team.logo || '',
    color: team.color || '#38bdf8',
    coach: team.nome || '',
    num: '',
    pos: '',
    role: '',
    age: '',
    country: '',
    xiRole: '',
    xiTask: '',
    xiMov: '',
    app: 0,
    min: 0,
    goals: 0,
    assists: 0,
    shots: 0,
    sot: 0,
    yellow: 0,
    reds: 0,
    saves: 0,
    ga: 0,
    cs: 0,
    rating: 0,
    xg: 0,
    xa: 0,
    keyPasses: 0,
    bigCh: 0,
    passes: 0,
    passesCompleted: 0,
    passAcc: 0,
    dribbles: 0,
    dribblesAtt: 0,
    duelsTotal: 0,
    duelsWon: 0,
    fouls: 0,
    savePct: 0,
    teamStats: team.teamStats || {},
    radarOff: team.radarOff || [],
    radarDef: team.radarDef || [],
    mod: team.mod || '',
    catena: team.catena || '',
    macro: 'MID',
    values: [],
    raw: {},
    strengths: [],
    sources: { roster: false, stats: false, xi: false },
  };
}

function findEntry(entries, name) {
  return entries.find(entry => samePerson(entry.name, name) || samePerson(entry.shortName, name)) || null;
}

function applyStatRow(entry, cat, row) {
  entry.sources.stats = true;
  switch (cat) {
    case 'goals':
      entry.app = num(row[3], entry.app);
      entry.min = num(row[4], entry.min);
      entry.goals = num(row[5], entry.goals);
      entry.xg = num(row[7], entry.xg);
      break;
    case 'assists':
      entry.app = num(row[3], entry.app);
      entry.min = num(row[4], entry.min);
      entry.assists = num(row[5], entry.assists);
      entry.keyPasses = num(row[6], entry.keyPasses);
      entry.xa = num(row[7], entry.xa);
      break;
    case 'ga':
      entry.goals = num(row[3], entry.goals);
      entry.assists = num(row[4], entry.assists);
      break;
    case 'shotsTotal':
      entry.shots = num(row[3], entry.shots);
      entry.sot = num(row[4], entry.sot);
      entry.goals = num(row[5], entry.goals);
      break;
    case 'shotsOnTarget':
      entry.sot = num(row[3], entry.sot);
      entry.shots = num(row[4], entry.shots);
      entry.goals = num(row[6], entry.goals);
      break;
    case 'keyPasses':
      entry.keyPasses = num(row[3], entry.keyPasses);
      entry.bigCh = num(row[4], entry.bigCh);
      entry.assists = num(row[5], entry.assists);
      break;
    case 'passesTotal':
      entry.passes = num(row[3], entry.passes);
      entry.passesCompleted = num(row[4], entry.passesCompleted);
      entry.passAcc = parsePctText(row[5]) || entry.passAcc;
      break;
    case 'dribbles':
      entry.dribbles = num(row[3], entry.dribbles);
      entry.dribblesAtt = num(row[4], entry.dribblesAtt);
      break;
    case 'duels':
      entry.duelsTotal = num(row[3], entry.duelsTotal);
      entry.duelsWon = num(row[4], entry.duelsWon);
      break;
    case 'yellows':
      entry.yellow = num(row[3], entry.yellow);
      entry.reds = num(row[4], entry.reds);
      entry.fouls = num(row[5], entry.fouls);
      break;
    case 'reds':
      entry.reds = num(row[3], entry.reds);
      break;
    case 'minutes':
      entry.app = num(row[3], entry.app);
      entry.min = num(row[4], entry.min);
      break;
    case 'goalkeepers':
      entry.saves = num(row[3], entry.saves);
      entry.ga = num(row[4], entry.ga);
      entry.savePct = parsePctText(row[5]) || entry.savePct;
      entry.cs = num(row[6], entry.cs);
      break;
    case 'ratings':
      entry.app = num(row[3], entry.app);
      entry.rating = num(row[5], entry.rating);
      break;
    default:
      break;
  }
}

function computeRaw(entry) {
  const macro = entry.macro;
  const minutes = Math.max(0, num(entry.min));
  const apps = Math.max(0, num(entry.app));
  const ts = entry.teamStats || {};
  const off = entry.radarOff || [];
  const def = entry.radarDef || [];
  const teamPg = Math.max(1, num(ts.pg, 1));
  const xgaPg = num(ts.xga, 0) / teamPg;
  const cornersPg = num(ts.corners, 0) / teamPg;
  const goals90 = per90(num(entry.goals), minutes);
  const assists90 = per90(num(entry.assists), minutes);
  const xg90 = per90(num(entry.xg), minutes);
  const xa90 = per90(num(entry.xa), minutes);
  const shots90 = per90(num(entry.shots), minutes);
  const keyPasses90 = per90(num(entry.keyPasses), minutes);
  const dribbling90 = per90(num(entry.dribbles), minutes);
  const duelsWon90 = per90(num(entry.duelsWon), minutes);
  const saves90 = per90(num(entry.saves), minutes);
  const goalConceded90 = per90(num(entry.ga), minutes);
  const teamPassAcc = num(ts.passAcc, 0);
  const teamPassAccPct = teamPassAcc > 0 && teamPassAcc <= 1 ? teamPassAcc * 100 : teamPassAcc;
  const passAcc = entry.passAcc || (num(entry.passes) >= 30
    ? pct(num(entry.passesCompleted), num(entry.passes))
    : (teamPassAccPct || 80));
  const shotAcc = num(entry.shots) >= 8
    ? pct(num(entry.sot), num(entry.shots))
    : 33;
  const shotAccReg = ((num(entry.sot) + 2.6) / (num(entry.shots) + 8)) * 100;
  const duelsPct = num(entry.duelsTotal) > 0
    ? pct(num(entry.duelsWon), num(entry.duelsTotal))
    : 50;
  const passAccReg = num(entry.passes) >= 30 && num(entry.passesCompleted) > 0
    ? ((num(entry.passesCompleted) + 0.8 * 82) / (num(entry.passes) + 0.8)) * 100
    : passAcc;
  const savePct = entry.savePct
    || ((num(entry.saves) + 7) / (num(entry.saves) + num(entry.ga) + 10)) * 100;
  const minutesShare = apps > 0 ? clamp((minutes / (apps * 90)) * 100, 0, 100) : (minutes > 0 ? 100 : 0);
  const goalConcededReg = (num(entry.ga) + 2.4) / (minutes / 90 + 2.4);
  const teamPress = num(off[4], num(ts.pressing, 55));
  const teamRadarPress = num(def[0], teamPress);
  const wideRole = /terzino|esterno|ala|wing|braccetto/i.test(`${entry.xiRole} ${entry.pos}`);
  const centreRole = /centrale|cb/i.test(String(entry.pos || ''));

  if (macro === 'ATT') {
    return {
      goals90,
      xg90: xg90 || shots90 * 0.11,
      shots90,
      shotAcc: num(entry.shots) >= 8 ? shotAccReg : 33 + num(off[5], 50) * 0.09,
      boxPresence: shots90 * 1.15 + goals90 * 2.4 + xg90 * 1.6 + num(off[7], 50) * 0.16,
      dribbling90: dribbling90 || num(ts.dribPg, 0) * 0.16,
      keyPasses90: keyPasses90 || assists90 * 0.28,
      assists90,
      aerial: num(ts.aerPg, 0) * 0.52 + duelsPct * 0.34 + (centreRole ? 10 : 0),
      pressing: teamRadarPress * 0.62 + duelsWon90 * 3.2 + per90(num(entry.fouls), minutes) * 1.4,
    };
  }

  if (macro === 'MID') {
    const xgPerShot = num(entry.shots) > 0 ? num(entry.xg) / num(entry.shots) : 0.12;
    return {
      passes90: per90(num(entry.passes), minutes) || num(ts.passPg, 0) * 0.48,
      passAcc: passAccReg,
      keyPasses90: keyPasses90 || assists90 * 0.3,
      assists90,
      xa90: xa90 || assists90 * 0.28,
      longShots: shots90 * (1.18 - clamp(xgPerShot * 2.6, 0, 0.62)),
      dribbling90: dribbling90 || num(ts.dribPg, 0) * 0.18,
      duels90: duelsWon90 * 3 + num(ts.tackPg, 0) * 0.22 + num(ts.intPg, 0) * 0.2,
      duelsPct: duelsPct + num(ts.intPg, 0) * 0.8,
      progression: per90(num(entry.passes), minutes) * 0.34 + dribbling90 * 2.8 + keyPasses90 * 4.2 + xa90 * 2.4,
    };
  }

  if (macro === 'DEF') {
    return {
      tackles: duelsWon90 * 4.2 + num(ts.tackPg, 0) * 0.32,
      interceptions: num(ts.intPg, 0) * 0.66 + duelsPct * 0.18 + duelsWon90 * 2.6,
      aerial: num(ts.aerPg, 0) * 0.56 + duelsPct * 0.32 + (centreRole ? 12 : 0),
      groundDuels: duelsPct + duelsWon90 * 2.2,
      buildUp: per90(num(entry.passes), minutes) || num(ts.passPg, 0) * 0.52,
      passAcc: passAccReg,
      advance: keyPasses90 * 3.2 + dribbling90 * 4.5 + (wideRole ? 14 : 0) + num(ts.crossPct, 0) * 0.18,
      discipline: 100 - clamp(num(entry.yellow) * 7 + num(entry.reds) * 32 + per90(num(entry.fouls), minutes) * 1.7, 0, 72),
      setPieces: num(off[9], 50) * 0.7 + goals90 * 9 + (centreRole ? 5 : 0),
      coverage: 100 - xgaPg * 24 + num(entry.cs) * 1.8 + num(def[2], 50) * 0.2 + minutesShare * 0.12,
    };
  }

  const cleanSheetPct = apps > 0 ? (num(entry.cs) / apps) * 100 : 0;
  return {
    savePct,
    saves90: saves90 || num(ts.savesPg, 0) * 0.32,
    cleanSheetPct,
    goalsAgainst: 100 - goalConceded90 * 26,
    distribution: (teamPassAccPct || 80) * 0.78 + num(def[4], 50) * 0.22,
    minutes: minutesShare,
    exits: saves90 * 2.1 + num(ts.savesPg, 0) * 0.6 + num(def[0], 50) * 0.18,
    teamSolidity: 100 - xgaPg * 23 + num(ts.cs, 0) * 2 + num(def[2], 50) * 0.2,
    penalties: savePct * 0.58 + (100 - goalConcededReg * 24) * 0.42,
    rating: num(entry.rating) * 10,
  };
}

function percentileScore(sorted, value) {
  if (!sorted.length || !Number.isFinite(value)) return 45;
  if (sorted.length === 1) return 60;
  if (sorted[sorted.length - 1] - sorted[0] < 1e-9) return 50;
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] < value) lo = mid + 1;
    else hi = mid;
  }
  return clamp(Math.round((lo / (sorted.length - 1)) * 99), 0, 99);
}

function finalizeEntry(entry, idSet) {
  entry.macro = classifyMacro(entry);
  entry.raw = computeRaw(entry);
  entry.roleLabel = positionLabel(entry);
  const base = `${entry.league}_${entry.clubKey}_${normStr(entry.name).replace(/\s+/g, '_') || 'player'}`;
  let id = base;
  let suffix = 2;
  while (idSet.has(id)) {
    id = `${base}_${suffix}`;
    suffix += 1;
  }
  idSet.add(id);
  entry.id = id;
}

export function buildPlayerIndex(force = false) {
  if (INDEX && !force) return INDEX;
  const players = [];
  const idSet = new Set();

  for (const leagueKey of LEAGUE_ORDER) {
    const league = LEAGUES[leagueKey];
    if (!league) continue;
    const statsByClub = {};
    for (const [cat, rows] of Object.entries(league.playerStats || {})) {
      for (const row of rows || []) {
        if (!row || !row[0] || !row[1]) continue;
        if (!statsByClub[row[1]]) statsByClub[row[1]] = [];
        statsByClub[row[1]].push({ cat, row });
      }
    }

    for (const team of league.teams || []) {
      const entries = [];
      const addEntry = (name, source) => {
        const cleanName = String(name || '').trim();
        if (!cleanName || cleanName === '—') return null;
        const existing = findEntry(entries, cleanName);
        if (existing) {
          if (source === 'xi') existing.sources.xi = true;
          return existing;
        }
        const entry = emptyPlayer(cleanName, team, leagueKey, league);
        entry.sources[source] = true;
        entries.push(entry);
        return entry;
      };

      for (const player of team.squad || []) {
        const entry = addEntry(player.name || player.shortName, 'roster');
        if (!entry) continue;
        entry.sources.roster = true;
        entry.name = player.name || entry.name;
        entry.shortName = player.shortName || entry.shortName || entry.name;
        entry.num = player.num || entry.num;
        entry.pos = player.pos || entry.pos;
        entry.role = player.pos || entry.role;
        entry.age = player.age || entry.age;
        entry.country = player.country || entry.country;
        entry.app = num(player.app, entry.app);
        entry.min = num(player.min, entry.min);
        entry.goals = num(player.goals, entry.goals);
        entry.assists = num(player.assists, entry.assists);
        entry.shots = num(player.shots, entry.shots);
        entry.sot = num(player.sot, entry.sot);
        entry.yellow = num(player.yellow, entry.yellow);
        entry.reds = num(player.red, entry.reds);
        entry.saves = num(player.saves, entry.saves);
        entry.ga = num(player.ga, entry.ga);
        entry.cs = num(player.cs, entry.cs);
        entry.rating = num(player.rating, entry.rating);
      }

      for (const row of team.xi || []) {
        const entry = addEntry(row?.[1], 'xi');
        if (!entry) continue;
        entry.sources.xi = true;
        if (row?.[0]) entry.num = row[0];
        entry.xiRole = row?.[2] || entry.xiRole;
        entry.xiTask = row?.[3] || entry.xiTask;
        entry.xiMov = row?.[4] || entry.xiMov;
      }

      for (const item of statsByClub[team.key] || []) {
        const entry = addEntry(item.row[0], 'stats');
        if (!entry) continue;
        if (!entry.role) entry.role = item.row[2] || '';
        applyStatRow(entry, item.cat, item.row);
      }

      for (const entry of entries) finalizeEntry(entry, idSet);
      players.push(...entries);
    }
  }

  for (const macro of ROLE_ORDER) {
    const group = players.filter(player => player.macro === macro);
    if (!group.length) continue;
    const profile = PROFILES[macro];
    profile.metrics.forEach((metric, index) => {
      const sorted = group.map(player => player.raw[metric.key])
        .filter(value => Number.isFinite(value))
        .sort((a, b) => a - b);
      for (const player of group) {
        if (!Array.isArray(player.values)) player.values = [];
        player.values[index] = percentileScore(sorted, Number(player.raw[metric.key]));
      }
    });
    for (const player of group) {
      player.strengths = profile.metrics
        .map((metric, index) => ({ label: metric.full, short: metric.chart, score: player.values[index] || 0 }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 2);
    }
  }

  INDEX = players;
  INDEX_BY_ID = new Map(players.map(player => [player.id, player]));
  INDEX_AT = Date.now();
  return INDEX;
}

function currentPlayer() {
  if (!INDEX_BY_ID) buildPlayerIndex();
  return activePlayerId ? INDEX_BY_ID.get(activePlayerId) || null : null;
}

function findPlayer(name, clubKey, leagueKey) {
  buildPlayerIndex();
  const wanted = normStr(name);
  if (!wanted) return null;
  const sameLeague = leagueKey ? INDEX.filter(player => player.league === leagueKey) : INDEX;
  const inClub = clubKey
    ? sameLeague.filter(player => player.clubKey === clubKey || normStr(player.clubName) === normStr(clubKey))
    : sameLeague;
  const pool = inClub.length ? inClub : sameLeague;
  return pool.find(player => normStr(player.name) === wanted || normStr(player.shortName) === wanted)
    || pool.find(player => samePerson(player.name, name) || samePerson(player.shortName, name))
    || INDEX.find(player => normStr(player.name) === wanted)
    || null;
}

function roleAccent(player, palette) {
  if (player.macro === 'ATT') return { bg: palette.redDeep, ink: palette.bannerInk };
  if (player.macro === 'MID') return { bg: palette.blueDeep, ink: palette.bannerInk };
  if (player.macro === 'GK') return { bg: palette.compareB, ink: palette.bannerInk };
  return { bg: palette.ink, ink: palette.canvas };
}

function scoreColor(value) {
  if (value >= 80) return '#3f9c72';
  if (value >= 65) return '#5b9c6c';
  if (value >= 50) return '#b39a3f';
  if (value >= 40) return '#bf7433';
  return '#c2453b';
}

/* ------------------------------------------------------------------ */
/* Similarity                                                         */
/* ------------------------------------------------------------------ */

export function similarPlayers(player, limit = 5) {
  buildPlayerIndex();
  if (!player) return [];
  const profile = PROFILES[player.macro];
  if (!profile) return [];
  const weights = profile.metrics.map(metric => metric.weight);
  const sumW = weights.reduce((a, b) => a + b, 0);
  const candidates = INDEX
    .filter(candidate => candidate.macro === player.macro && candidate.id !== player.id)
    .map(candidate => {
      let dot = 0;
      let normA = 0;
      let normB = 0;
      let weightedDist = 0;
      for (let i = 0; i < 10; i++) {
        const a = (player.values[i] || 0) / 99;
        const b = (candidate.values[i] || 0) / 99;
        const w = weights[i];
        dot += a * b;
        normA += a * a;
        normB += b * b;
        weightedDist += w * (a - b) * (a - b);
      }
      const cosine = normA > 0 && normB > 0 ? dot / Math.sqrt(normA * normB) : 0;
      const distance = Math.sqrt(weightedDist / sumW);
      const score = clamp((0.44 * cosine + 0.56 * (1 - distance)) * 100, 0, 99.9);
      return { player: candidate, similarity: score };
    })
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, limit);
  return candidates;
}

/* ------------------------------------------------------------------ */
/* SVG chart                                                          */
/* ------------------------------------------------------------------ */

function splitLabel(label) {
  if (label.length <= 12) return [label];
  const words = label.split(' ');
  if (words.length < 2) return [label];
  let best = 0;
  let bestDiff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const left = words.slice(0, i).join(' ').length;
    const right = words.slice(i).join(' ').length;
    const diff = Math.abs(left - right);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = i;
    }
  }
  return [words.slice(0, best).join(' '), words.slice(best).join(' ')];
}

function chartInner(player, cx = 230, cy = 224, R = 132, interactive = false) {
  const palette = themePalette();
  const profile = PROFILES[player.macro];
  const n = 10;
  const step = (Math.PI * 2) / n;
  let rings = '';
  let spokes = '';
  let slices = '';
  let valueTexts = '';
  let labels = '';

  [0.2, 0.4, 0.6, 0.8, 1].forEach((frac, index) => {
    const rr = R * frac;
    rings += `<circle cx="${cx}" cy="${cy}" r="${rr.toFixed(1)}" fill="none" stroke="${frac === 1 ? palette.chartGridStrong : palette.chartGrid}" stroke-width="1" ${frac < 1 ? 'stroke-dasharray="3 3"' : ''}/>`;
    if (index === 2 || index === 3) {
      rings += `<text x="${cx + 4}" y="${(cy - rr + 11).toFixed(1)}" fill="${palette.muted}" font-size="10.5" font-weight="500">${Math.round(frac * 100)}</text>`;
    }
  });

  for (let i = 0; i < n; i++) {
    const a1 = -Math.PI / 2 + i * step;
    const a2 = a1 + step;
    const am = (a1 + a2) / 2;
    const value = player.values[i] || 0;
    const rv = Math.max(9, (value / 99) * R);
    spokes += `<line x1="${cx}" y1="${cy}" x2="${(cx + R * Math.cos(a1)).toFixed(1)}" y2="${(cy + R * Math.sin(a1)).toFixed(1)}" stroke="${palette.chartSpoke}" stroke-width="1"/>`;
    const d = `M ${cx} ${cy} L ${(cx + rv * Math.cos(a1)).toFixed(2)} ${(cy + rv * Math.sin(a1)).toFixed(2)} A ${rv.toFixed(2)} ${rv.toFixed(2)} 0 0 1 ${(cx + rv * Math.cos(a2)).toFixed(2)} ${(cy + rv * Math.sin(a2)).toFixed(2)} Z`;
    slices += interactive
      ? `<path d="${d}" fill="${scoreColor(value)}" stroke="${palette.chartBg}" stroke-width="1.4" class="ps-slice" data-index="${i}" onmouseenter="updatePlayerScoutingReadout(${i})" onclick="updatePlayerScoutingReadout(${i})"/>`
      : `<path d="${d}" fill="${scoreColor(value)}" stroke="${palette.chartBg}" stroke-width="1.4"/>`;
    const valueInk = value < 40 ? palette.onAccent : palette.chartValue;
    const rText = value < 32 ? Math.max(rv * 0.72, 18) : rv * 0.64;
    valueTexts += `<text class="ps-value" x="${(cx + rText * Math.cos(am)).toFixed(1)}" y="${(cy + rText * Math.sin(am)).toFixed(1)}" fill="${valueInk}" font-size="13" font-weight="700" text-anchor="middle" dominant-baseline="central" pointer-events="none">${value}</text>`;
    const labelRadius = R + 23;
    const lx = cx + labelRadius * Math.cos(am);
    const ly = cy + labelRadius * Math.sin(am);
    const normDeg = i * 36 + 18;
    const rotation = normDeg > 90 && normDeg < 270 ? normDeg - 180 : normDeg > 270 ? normDeg - 360 : normDeg;
    const parts = splitLabel(profile.metrics[i].chart);
    if (parts.length === 2) {
      labels += `<g transform="translate(${lx.toFixed(1)},${ly.toFixed(1)}) rotate(${rotation})"><text class="ps-axis-label" x="0" y="-6" fill="${palette.ink}" font-size="12.5" font-weight="600" text-anchor="middle">${escapeHtml(parts[0])}</text><text class="ps-axis-label" x="0" y="8" fill="${palette.ink}" font-size="12.5" font-weight="600" text-anchor="middle">${escapeHtml(parts[1])}</text></g>`;
    } else {
      labels += `<text class="ps-axis-label" x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" transform="rotate(${rotation}, ${lx.toFixed(1)}, ${ly.toFixed(1)})" fill="${palette.ink}" font-size="12.5" font-weight="600" text-anchor="middle" dominant-baseline="central">${escapeHtml(parts[0])}</text>`;
    }
  }

  return `${rings}${spokes}${slices}${valueTexts}${labels}<circle cx="${cx}" cy="${cy}" r="4" fill="${palette.chartBg}" stroke="${palette.ink}" stroke-width="1.2"/>`;
}

function chartSVG(player) {
  const palette = themePalette();
  return `<svg id="ps-chart" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 460 440" role="img" aria-label="Profilo DataScout di ${escapeHtml(player.name)}"><rect width="460" height="440" fill="${palette.chartBg}"/>${chartInner(player, 230, 224, 132, true)}</svg>`;
}

/* ------------------------------------------------------------------ */
/* Drawer                                                             */
/* ------------------------------------------------------------------ */

function ensureShell() {
  if (document.getElementById('player-scouting-overlay')) return;
  const overlay = document.createElement('div');
  overlay.id = 'player-scouting-overlay';
  overlay.className = 'ps-overlay';
  overlay.setAttribute('aria-hidden', 'true');
  overlay.innerHTML = `
    <aside class="ps-drawer" role="dialog" aria-modal="true" aria-labelledby="ps-title">
      <div class="ps-topbar">
        <span class="ps-kicker">Player scouting · DataScout</span>
        <button type="button" class="ps-close" onclick="closePlayerScouting()" aria-label="Chiudi scheda giocatore">
          <svg class="icon" aria-hidden="true"><use href="#i-x"></use></svg>
        </button>
      </div>
      <div class="ps-content" id="ps-content"></div>
    </aside>`;
  document.body.appendChild(overlay);
  overlay.addEventListener('click', event => {
    if (event.target === overlay) closePlayerScouting();
  });
}

function logoMarkup(player, size = 'normal') {
  const cls = size === 'large' ? 'ps-crest ps-crest-large' : 'ps-crest';
  if (!player.logo) return `<span class="${cls} ps-crest-empty"></span>`;
  return `<span class="${cls}"><img src="${escapeHtml(player.logo)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.visibility='hidden'"></span>`;
}

function kpiMarkup(player) {
  if (player.macro === 'GK') {
    return `<div class="ps-kpi"><span>Presenze</span><strong>${num(player.app)}</strong></div>
      <div class="ps-kpi"><span>Minuti</span><strong>${num(player.min)}</strong></div>
      <div class="ps-kpi"><span>Parate</span><strong>${num(player.saves)}</strong></div>
      <div class="ps-kpi"><span>Clean sheet</span><strong>${num(player.cs)}</strong></div>`;
  }
  return `<div class="ps-kpi"><span>Presenze</span><strong>${num(player.app)}</strong></div>
    <div class="ps-kpi"><span>Minuti</span><strong>${num(player.min)}</strong></div>
    <div class="ps-kpi"><span>Gol</span><strong>${num(player.goals)}</strong></div>
    <div class="ps-kpi"><span>Assist</span><strong>${num(player.assists)}</strong></div>`;
}

function similarRowMarkup(item, index) {
  const candidate = item.player;
  const strengthText = candidate.strengths.map(strength => `${escapeHtml(strength.short)} ${strength.score}`).join(' · ');
  return `<button type="button" class="ps-similar-row" onclick="openPlayerScoutingById('${candidate.id}')">
    <span class="ps-sim-rank">${index + 1}</span>
    ${logoMarkup(candidate)}
    <span class="ps-sim-body">
      <span class="ps-sim-name">${escapeHtml(candidate.shortName || candidate.name)}</span>
      <span class="ps-sim-meta"><span class="ps-league-badge">${escapeHtml(candidate.leagueCode)}</span>${escapeHtml(candidate.clubName)} · ${escapeHtml(ROLE_META[candidate.macro].short)}</span>
      <span class="ps-sim-strengths">${strengthText}</span>
    </span>
    <span class="ps-sim-score">${item.similarity.toFixed(1)}%</span>
  </button>`;
}

function renderDrawer(player) {
  const content = document.getElementById('ps-content');
  if (!content) return;
  const profile = PROFILES[player.macro];
  const accent = roleAccent(player, themePalette());
  const sims = similarPlayers(player);
  const title = player.shortName || player.name;
  const role = `${positionLabel(player)} · ${ROLE_META[player.macro].short}`;
  content.style.setProperty('--ps-accent', accent.bg);
  content.style.setProperty('--ps-accent-ink', accent.ink);
  content.innerHTML = `
    <header class="ps-identity-bar">
      <div class="ps-identity-main">
        <div class="ps-shirt">${escapeHtml(player.num || '—')}</div>
        <div class="ps-title-block">
          <div class="ps-role-line">${escapeHtml(role)}</div>
          <h2 id="ps-title">${escapeHtml(title)}</h2>
          <button type="button" class="ps-club-link" onclick="openPlayerScoutingTeam()" title="Apri la lavagna della squadra">
            ${logoMarkup(player, 'large')}
            <span>${escapeHtml(player.clubName)}</span>
            <span class="ps-league-badge">${escapeHtml(player.leagueCode)}</span>
            <svg class="icon" aria-hidden="true"><use href="#i-arrow-up-right"></use></svg>
          </button>
        </div>
      </div>
      <div class="ps-actions">
        <button type="button" class="mini-tool-btn" onclick="downloadPlayerScoutingChart('svg')">
          <svg class="icon" aria-hidden="true"><use href="#i-download"></use></svg><span>SVG</span>
        </button>
        <button type="button" class="mini-tool-btn" onclick="downloadPlayerScoutingChart('png')">
          <svg class="icon" aria-hidden="true"><use href="#i-download"></use></svg><span>PNG</span>
        </button>
        <button type="button" class="mini-tool-btn ps-team-btn" onclick="openPlayerScoutingTeam()">
          <svg class="icon" aria-hidden="true"><use href="#i-grid"></use></svg><span>Apri squadra</span>
        </button>
      </div>
    </header>

    <div class="ps-scroll">
      <div class="ps-grid">
        <section class="ps-card ps-chart-card">
          <div class="ps-card-head">
            <div>
              <div class="ps-card-title">Profilo a 10 parametri</div>
              <div class="ps-card-sub">${escapeHtml(profile.label)} · scala 0–99</div>
            </div>
            <span class="ps-index-pill">DataScout</span>
          </div>
          <div class="ps-chart">${chartSVG(player)}</div>
          <div class="ps-readout" id="ps-readout">
            <span><strong>Seleziona uno spicchio</strong> per leggere il parametro.</span>
            <span class="ps-readout-desc">Valori calcolati su rose live, baseline statistiche e XI delle cinque leghe.</span>
          </div>
        </section>

        <section class="ps-side">
          <div class="ps-card ps-kpi-card">
            <div class="ps-card-title">Stagione 2026/27</div>
            <div class="ps-kpis">${kpiMarkup(player)}</div>
            <div class="ps-meta-line">
              <span>Rating <strong>${num(player.rating).toFixed(2)}</strong></span>
              <span>Età <strong>${player.age || '—'}</strong></span>
              <span>Paese <strong>${escapeHtml(player.country || '—')}</strong></span>
            </div>
          </div>
          <div class="ps-card ps-strength-card">
            <div class="ps-card-title">Due punti forti</div>
            <div class="ps-strength-list">
              ${player.strengths.map(strength => `<div class="ps-strength-row"><span>${escapeHtml(strength.label)}</span><strong>${strength.score}</strong></div>`).join('')}
            </div>
            <div class="ps-task-note">${escapeHtml(player.xiTask || player.xiRole || 'Profilo costruito sui parametri del macro-ruolo.')}</div>
          </div>
        </section>
      </div>

      <section class="ps-card ps-similar-card">
        <div class="ps-similar-head">
          <div>
            <div class="ps-card-title">Trova simili</div>
            <div class="ps-card-sub">Top 5 · stesso macro-ruolo · tutte le leghe · cosine similarity + distanza euclidea pesata</div>
          </div>
          <span class="ps-similar-count">${sims.length} profili</span>
        </div>
        <div class="ps-similar-list">
          ${sims.length ? sims.map(similarRowMarkup).join('') : '<div class="ps-empty">Nessun profilo simile disponibile.</div>'}
        </div>
      </section>
    </div>`;
}

export function openPlayerScoutingById(id) {
  buildPlayerIndex();
  const player = INDEX_BY_ID.get(id);
  if (!player) return;
  activePlayerId = id;
  ensureShell();
  const overlay = document.getElementById('player-scouting-overlay');
  if (!overlay) return;
  renderDrawer(player);
  overlay.classList.add('open');
  overlay.setAttribute('aria-hidden', 'false');
  document.body.classList.add('ps-open');
  const scroll = overlay.querySelector('.ps-scroll');
  if (scroll) scroll.scrollTop = 0;
}

export function openPlayerScoutingByName(name, clubKey, leagueKey = state.activeLeague) {
  const player = findPlayer(name, clubKey, leagueKey);
  if (player) openPlayerScoutingById(player.id);
}

export function openPlayerFromHud() {
  const team = state.database[state.activeTeam];
  if (!team) return;
  const displayXI = window.activeDisplayXI || [];
  const selected = displayXI.find(player => player.id === window.__selectedPitchSlot) || displayXI[0];
  if (!selected || !selected.nome || selected.nome === '—') return;
  openPlayerScoutingByName(selected.nome, team.key, state.activeLeague);
}

export function closePlayerScouting() {
  const overlay = document.getElementById('player-scouting-overlay');
  if (overlay) {
    overlay.classList.remove('open');
    overlay.setAttribute('aria-hidden', 'true');
  }
  document.body.classList.remove('ps-open');
  activePlayerId = null;
}

export function refreshPlayerScouting() {
  const overlay = document.getElementById('player-scouting-overlay');
  if (!overlay?.classList.contains('open')) return;
  const player = currentPlayer();
  if (player) renderDrawer(player);
}

export function updatePlayerScoutingReadout(index) {
  const player = currentPlayer();
  if (!player) return;
  const metric = PROFILES[player.macro]?.metrics[index];
  if (!metric) return;
  const value = player.values[index] || 0;
  const readout = document.getElementById('ps-readout');
  if (readout) {
    readout.innerHTML = `<span><strong>${escapeHtml(metric.full)}</strong> <span class="ps-readout-score">${value}/99</span></span><span class="ps-readout-desc">${escapeHtml(metric.desc)}</span>`;
  }
  document.querySelectorAll('#ps-chart .ps-slice').forEach(slice => {
    slice.classList.toggle('is-active', Number(slice.dataset.index) === index);
  });
}

export function openPlayerScoutingTeam() {
  const player = currentPlayer();
  if (!player) return;
  closePlayerScouting();
  requestOpenTeam(player.league, player.clubKey, 'campo');
}

/* ------------------------------------------------------------------ */
/* Export                                                             */
/* ------------------------------------------------------------------ */

function buildPlayerScoutingSVG(player) {
  const palette = themePalette();
  const accent = roleAccent(player, palette);
  const profile = PROFILES[player.macro];
  const name = escapeHtml(player.name);
  const club = escapeHtml(player.clubName);
  const role = escapeHtml(`${positionLabel(player)} · ${ROLE_META[player.macro].short}`);
  const league = escapeHtml(`${player.leagueName} 2026/27`);
  const rows = profile.metrics.map((metric, index) => {
    const value = player.values[index] || 0;
    const y = 168 + index * 43;
    return `<text x="552" y="${y}" fill="${palette.ink}" font-size="13" font-weight="600">${escapeHtml(metric.full)}</text>
      <text x="930" y="${y}" fill="${palette.ink}" font-size="14" font-weight="700" text-anchor="end">${value}</text>
      <rect x="552" y="${y + 9}" width="378" height="4" fill="${palette.chartGrid}"/>
      <rect x="552" y="${y + 9}" width="${((value / 99) * 378).toFixed(1)}" height="4" fill="${scoreColor(value)}"/>
      <line x1="552" y1="${y + 24}" x2="930" y2="${y + 24}" stroke="${palette.chartGrid}" stroke-width="1"/>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="980" height="720" viewBox="0 0 980 720" style="font-family:Arial,Helvetica,sans-serif;">
    <rect width="980" height="720" fill="${palette.canvas}"/>
    <rect width="980" height="104" fill="${accent.bg}"/>
    <text x="30" y="28" fill="${accent.ink}" fill-opacity="0.82" font-size="11" font-weight="700" letter-spacing="1.4">SCHEDA GIOCATORE · DATASCOUT</text>
    <text x="30" y="64" fill="${accent.ink}" font-size="32" font-weight="700">${name}</text>
    <text x="30" y="88" fill="${accent.ink}" fill-opacity="0.86" font-size="12" font-weight="500">${club} · ${role} · ${league}</text>
    <text x="950" y="30" fill="${accent.ink}" fill-opacity="0.75" font-size="10" font-weight="700" text-anchor="end">TACTICAL HUB PRO</text>
    <g transform="translate(30,118)">${chartInner(player)}</g>
    <text x="552" y="132" fill="${palette.ink}" font-size="11" font-weight="700" letter-spacing="1.2">PARAMETRI DEL MACRO-RUOLO</text>
    ${rows}
    <text x="30" y="682" fill="${palette.muted}" font-size="10" font-style="italic">Indice 0–99 calcolato su rose, baseline statistiche e XI delle cinque leghe · Tactical Hub Pro 2026/27</text>
    <text x="950" y="682" fill="${palette.muted}" font-size="10" font-weight="600" text-anchor="end">tacticalhub.pro</text>
  </svg>`;
}

export function downloadPlayerScoutingChart(format = 'svg') {
  const player = currentPlayer();
  if (!player) return;
  const svg = buildPlayerScoutingSVG(player);
  const base = `${normStr(player.name).replace(/\s+/g, '_') || 'player'}_${player.macro.toLowerCase()}_datascout`;
  if (format === 'png') downloadPNG(svg, `${base}.png`, 1960, 1440);
  else downloadSVG(svg, `${base}.svg`);
}

// Small diagnostic hook used by the local verification scripts.
export function playerIndexStats() {
  const players = buildPlayerIndex();
  const byRole = {};
  for (const player of players) byRole[player.macro] = (byRole[player.macro] || 0) + 1;
  return {
    total: players.length,
    byRole,
    builtAt: INDEX_AT,
    invalidScores: players.filter(player => player.values.length !== 10
      || player.values.some(value => !Number.isFinite(value) || value < 0 || value > 99)).length,
  };
}

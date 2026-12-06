// DataScout-style dual radar cards, tooltips and SVG/PNG downloads.

import { state, persistUi, LEAGUES, LEAGUE_ORDER, escapeHtml, normStr } from './core.js';
import { RADAR_LABELS, LEAGUE_LABELS } from './formations.js';
import { downloadSVG, downloadPNG } from './export.js';
import { themePalette } from './theme.js';

function sliceColor(val) {
  return val < 40 ? '#c2453b' : val < 51 ? '#bf7433' : val < 65 ? '#b39a3f' : val < 80 ? '#5b9c6c' : '#3f9c72';
}

export function buildPizzaSVG(type, values) {
  const cx = 215;
  const cy = 205;
  const R = 132;
  const labels = RADAR_LABELS[type][state.radarLang];
  const palette = themePalette();
  const n = 10;
  const step = (Math.PI * 2) / n;
  let rings = '';
  let spokes = '';
  let slices = '';
  let valTexts = '';
  let outerLabels = '';

  [0.2, 0.4, 0.6, 0.8, 1.0].forEach((frac, idx) => {
    const rr = R * frac;
    rings += `<circle cx="${cx}" cy="${cy}" r="${rr}" fill="none" stroke="${frac === 1.0 ? palette.chartGridStrong : palette.chartGrid}" stroke-width="1" ${frac < 1.0 ? 'stroke-dasharray="3 3"' : ''}/>`;
    if (idx === 2 || idx === 3) rings += `<text x="${cx + 4}" y="${cy - rr + 11}" fill="${palette.muted}" font-size="11" font-weight="500">${Math.round(frac * 100)}</text>`;
  });

  for (let i = 0; i < n; i++) {
    const a1 = -Math.PI / 2 + i * step;
    const a2 = a1 + step;
    const am = (a1 + a2) / 2;
    spokes += `<line x1="${cx}" y1="${cy}" x2="${(cx + R * Math.cos(a1)).toFixed(1)}" y2="${(cy + R * Math.sin(a1)).toFixed(1)}" stroke="${palette.chartSpoke}" stroke-width="1"/>`;
    const v = values[i] || 50;
    const rv = Math.max(14, (v / 100) * R);
    const d = `M ${cx} ${cy} L ${(cx + rv * Math.cos(a1)).toFixed(2)} ${(cy + rv * Math.sin(a1)).toFixed(2)} A ${rv.toFixed(2)} ${rv.toFixed(2)} 0 0 1 ${(cx + rv * Math.cos(a2)).toFixed(2)} ${(cy + rv * Math.sin(a2)).toFixed(2)} Z`;
    slices += `<path d="${d}" fill="${sliceColor(v)}" stroke="${palette.chartBg}" stroke-width="1.4" class="ds-slice" onmouseenter="updateRadarReadout('${type}',${i},${v})" onclick="updateRadarReadout('${type}',${i},${v})" />`;
    const rText = v < 36 ? Math.max(rv * 0.68, 22) : rv * 0.62;
    const valInk = v < 40 ? palette.onAccent : palette.chartValue;
    valTexts += `<text x="${(cx + rText * Math.cos(am)).toFixed(1)}" y="${(cy + rText * Math.sin(am)).toFixed(1)}" fill="${valInk}" font-size="13" font-weight="700" text-anchor="middle" dominant-baseline="central" pointer-events="none">${v}</text>`;
    const rLbl = R + 22;
    const lx = cx + rLbl * Math.cos(am);
    const ly = cy + rLbl * Math.sin(am);
    const normDeg = i * 36 + 18;
    const rot = (normDeg > 90 && normDeg < 270) ? (normDeg - 180) : (normDeg > 270 ? normDeg - 360 : normDeg);
    const parts = labels[i].split(' ');
    if (labels[i].length > 12 && parts.length === 2) {
      outerLabels += `<g transform="translate(${lx.toFixed(1)},${ly.toFixed(1)}) rotate(${rot})"><text x="0" y="-5" fill="${palette.ink}" font-size="11.5" font-weight="600" text-anchor="middle">${parts[0]}</text><text x="0" y="8" fill="${palette.ink}" font-size="11.5" font-weight="600" text-anchor="middle">${parts[1]}</text></g>`;
    } else {
      outerLabels += `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" transform="rotate(${rot}, ${lx.toFixed(1)}, ${ly.toFixed(1)})" fill="${palette.ink}" font-size="11.5" font-weight="600" text-anchor="middle" dominant-baseline="central">${labels[i]}</text>`;
    }
  }

  return `<svg id="svg-chart-${type}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 430 410"><rect width="430" height="410" fill="${palette.chartBg}"/>${rings}${spokes}${slices}${valTexts}${outerLabels}<circle cx="${cx}" cy="${cy}" r="4" fill="${palette.chartBg}" stroke="${palette.ink}" stroke-width="1.2"/></svg>`;
}

export function updateRadarReadout(type, idx, val) {
  const el = document.getElementById(`ds-readout-${type}`);
  if (el) el.innerHTML = `<span><strong>${RADAR_LABELS[type][state.radarLang][idx]}</strong> (${val}/100): ${RADAR_LABELS[type].desc[idx]}</span>`;
}

export function setRadarLang(lang) {
  state.radarLang = lang === 'it' ? 'it' : 'en';
  persistUi();
  document.getElementById('radar-lang-en')?.classList.toggle('active', state.radarLang === 'en');
  document.getElementById('radar-lang-it')?.classList.toggle('active', state.radarLang === 'it');
  const team = state.database[state.activeTeam];
  if (team) {
    renderDualRadarCharts(team);
    renderCoachComparison(team);
  }
}

function shortCoachName(name) {
  const parts = String(name || '').split(' ');
  return parts.length > 1 ? `${parts[0][0]}. ${parts.slice(1).join(' ')}` : name;
}

function leagueBadge() {
  return LEAGUE_LABELS[state.activeLeague] || state.league?.name || 'Tactical Hub';
}

export function downloadStyleChart(type, format = 'svg') {
  const team = state.database[state.activeTeam];
  const svgEl = document.getElementById(`svg-chart-${type}`);
  if (!team || !svgEl) return;
  const shortName = shortCoachName(team.nome);
  const palette = themePalette();
  const accent = type === 'off' ? palette.redDeep : palette.blueDeep;
  const title = type === 'off' ? 'Offensive style' : 'Defensive style';
  const fullSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="460" height="560" viewBox="0 0 460 560" style="font-family:Arial,Helvetica,sans-serif;"><rect width="460" height="560" fill="${palette.canvas}"/><rect width="460" height="112" fill="${accent}"/><text x="20" y="28" fill="${palette.bannerInk}" font-size="10" font-weight="700" letter-spacing="1.5">${title.toUpperCase()}</text><text x="20" y="68" fill="${palette.bannerInk}" font-size="28" font-weight="700">${shortName}</text><text x="20" y="92" fill="${palette.bannerInk}" fill-opacity="0.82" font-size="11" font-weight="500">${leagueBadge()} · 2026/27</text><text x="440" y="28" fill="${palette.bannerInk}" fill-opacity="0.72" font-size="10" font-weight="600" text-anchor="end">TACTICAL HUB PRO</text><g transform="translate(15,120)">${svgEl.innerHTML}</g><text x="20" y="544" fill="${palette.muted}" font-size="10" font-style="italic">Indice stile di gioco ${state.league?.name || ''} 2026/27 · Tactical Hub Pro</text></svg>`;
  const base = `${String(team.nome).toLowerCase().replace(/[^a-z0-9]/g, '_')}_${type}_style`;
  if (format === 'png') downloadPNG(fullSvg, `${base}.png`, 920, 1120);
  else downloadSVG(fullSvg, `${base}.svg`);
}

export function renderDualRadarCharts(team) {
  if (!team) return;
  const container = document.getElementById('radar-cards-container');
  if (!container) return;
  const shortName = shortCoachName(team.nome);
  const badge = leagueBadge();
  const card = (type, title, fallback) => `
    <div class="ds-card">
      <div class="ds-banner ${type}">
        <div class="ds-banner-top"><span class="ds-style-pill">${title}</span><span class="ds-dl-group"><button class="ds-dl-btn" onclick="downloadStyleChart('${type}','svg')" title="Scarica SVG">SVG</button><button class="ds-dl-btn" onclick="downloadStyleChart('${type}','png')" title="Scarica PNG">PNG</button></span></div>
        <div class="ds-coach-title">${shortName}</div>
        <div class="ds-banner-bottom"><span class="ds-white-pill">${badge}</span><span class="ds-white-pill">tacticalhub.pro</span></div>
      </div>
      <div class="ds-body">
        <div class="ds-svg-wrap">${buildPizzaSVG(type, team[fallback] || [60,60,60,50,60,60,60,60,60,60])}</div>
        <div class="ds-hover-readout" id="ds-readout-${type}"><span>Passa il cursore su uno spicchio per ispezionare il parametro ${type === 'off' ? 'offensivo' : 'difensivo'}.</span></div>
        <div class="ds-footer-note">Indice calcolato sullo stile ${type === 'off' ? 'offensivo' : 'difensivo'}, pressing e solidità (2023–2027).</div>
      </div>
    </div>`;
  container.innerHTML = card('off', 'Offensive Style', 'radarOff') + card('def', 'Defensive Style', 'radarDef');
}

/* ------------------------------------------------------------------ */
/* Coach comparison                                                   */
/* ------------------------------------------------------------------ */

function compareClamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function compareNum(value, fallback = 50) {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function compareRef(leagueKey, teamKey) {
  return `${leagueKey}::${teamKey}`;
}

function parseCompareRef(ref) {
  const raw = String(ref || '');
  const separator = raw.indexOf('::');
  if (separator < 0) return { league: state.activeLeague, team: raw };
  return { league: raw.slice(0, separator), team: raw.slice(separator + 2) };
}

function resolveCompareTeam(ref) {
  const parsed = parseCompareRef(ref);
  const team = (LEAGUES[parsed.league]?.teams || []).find(item => item.key === parsed.team) || null;
  return team ? { team, league: parsed.league } : null;
}

function compareValues(team, type) {
  const source = team?.[type === 'off' ? 'radarOff' : 'radarDef'] || [];
  return Array.from({ length: 10 }, (_, index) => compareClamp(compareNum(source[index], 50), 0, 100));
}

function splitAxisLabel(label) {
  if (label.length <= 13) return [label];
  const words = label.split(' ');
  if (words.length < 2) return [label];
  let best = 0;
  let diff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const left = words.slice(0, i).join(' ').length;
    const right = words.slice(i).join(' ').length;
    const candidate = Math.abs(left - right);
    if (candidate < diff) {
      diff = candidate;
      best = i;
    }
  }
  return [words.slice(0, best).join(' '), words.slice(best).join(' ')];
}

function polygonPoints(values, cx, cy, radius) {
  return values.map((value, index) => {
    const angle = -Math.PI / 2 + (index * Math.PI * 2) / 10;
    const pointRadius = Math.max(5, (value / 100) * radius);
    return `${(cx + pointRadius * Math.cos(angle)).toFixed(2)},${(cy + pointRadius * Math.sin(angle)).toFixed(2)}`;
  }).join(' ');
}

function spiderInner(type, teamA, teamB, cx = 280, cy = 235, radius = 150) {
  const palette = themePalette();
  const labels = RADAR_LABELS[type][state.radarLang] || RADAR_LABELS[type].en;
  const valuesA = compareValues(teamA, type);
  const valuesB = compareValues(teamB, type);
  const n = 10;
  const step = (Math.PI * 2) / n;
  let rings = '';
  let spokes = '';
  let labelMarkup = '';

  [0.2, 0.4, 0.6, 0.8, 1].forEach((fraction, index) => {
    const ringRadius = radius * fraction;
    rings += `<circle cx="${cx}" cy="${cy}" r="${ringRadius.toFixed(1)}" fill="none" stroke="${fraction === 1 ? palette.chartGridStrong : palette.chartGrid}" stroke-width="1" ${fraction < 1 ? 'stroke-dasharray="3 3"' : ''}/>`;
    if (index === 2 || index === 3) {
      rings += `<text class="cc-ring-num" x="${cx + 4}" y="${(cy - ringRadius + 11).toFixed(1)}" fill="${palette.muted}" font-size="11" font-weight="500">${Math.round(fraction * 100)}</text>`;
    }
  });

  for (let i = 0; i < n; i++) {
    const angle = -Math.PI / 2 + i * step;
    const mid = angle + step / 2;
    spokes += `<line x1="${cx}" y1="${cy}" x2="${(cx + radius * Math.cos(angle)).toFixed(1)}" y2="${(cy + radius * Math.sin(angle)).toFixed(1)}" stroke="${palette.chartSpoke}" stroke-width="1"/>`;
    const labelRadius = radius + 26;
    const lx = cx + labelRadius * Math.cos(mid);
    const ly = cy + labelRadius * Math.sin(mid);
    const normDeg = i * 36 + 18;
    const rotation = normDeg > 90 && normDeg < 270 ? normDeg - 180 : normDeg > 270 ? normDeg - 360 : normDeg;
    const parts = splitAxisLabel(labels[i] || '');
    if (parts.length === 2) {
      labelMarkup += `<g transform="translate(${lx.toFixed(1)},${ly.toFixed(1)}) rotate(${rotation})"><text class="cc-axis-label" x="0" y="-6" fill="${palette.ink}" font-size="13" font-weight="600" text-anchor="middle">${escapeHtml(parts[0])}</text><text class="cc-axis-label" x="0" y="8" fill="${palette.ink}" font-size="13" font-weight="600" text-anchor="middle">${escapeHtml(parts[1])}</text></g>`;
    } else {
      labelMarkup += `<text class="cc-axis-label" x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" transform="rotate(${rotation}, ${lx.toFixed(1)}, ${ly.toFixed(1)})" fill="${palette.ink}" font-size="13" font-weight="600" text-anchor="middle" dominant-baseline="central">${escapeHtml(parts[0])}</text>`;
    }
    labelMarkup += `<text class="cc-axis-num" x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" fill="${palette.ink}" font-size="14" font-weight="700" text-anchor="middle" dominant-baseline="central">${i + 1}</text>`;
  }

  const dotsA = valuesA.map((value, index) => {
    const angle = -Math.PI / 2 + (index * Math.PI * 2) / 10;
    const pointRadius = Math.max(5, (value / 100) * radius);
    return `<circle cx="${(cx + pointRadius * Math.cos(angle)).toFixed(2)}" cy="${(cy + pointRadius * Math.sin(angle)).toFixed(2)}" r="2.6" fill="${palette.compareA}"/>`;
  }).join('');
  const dotsB = valuesB.map((value, index) => {
    const angle = -Math.PI / 2 + (index * Math.PI * 2) / 10;
    const pointRadius = Math.max(5, (value / 100) * radius);
    return `<circle cx="${(cx + pointRadius * Math.cos(angle)).toFixed(2)}" cy="${(cy + pointRadius * Math.sin(angle)).toFixed(2)}" r="2.4" fill="${palette.compareB}"/>`;
  }).join('');

  return `${rings}${spokes}
    <polygon points="${polygonPoints(valuesA, cx, cy, radius)}" fill="${palette.compareASoft}" stroke="${palette.compareA}" stroke-width="2.2" stroke-linejoin="round"/>
    <polygon points="${polygonPoints(valuesB, cx, cy, radius)}" fill="${palette.compareBSoft}" stroke="${palette.compareB}" stroke-width="2" stroke-dasharray="6 4" stroke-linejoin="round"/>
    ${dotsA}${dotsB}${labelMarkup}
    <circle cx="${cx}" cy="${cy}" r="3.5" fill="${palette.chartBg}" stroke="${palette.ink}" stroke-width="1.2"/>`;
}

function buildCompareSpiderSVG(type, teamA, teamB) {
  const palette = themePalette();
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 470" role="img" aria-label="Confronto ${type === 'off' ? 'offensivo' : 'difensivo'}"><rect width="560" height="470" fill="${palette.chartBg}"/>${spiderInner(type, teamA, teamB)}</svg>`;
}

function teamLogoMark(team) {
  if (!team?.logo) return '<span class="cc-logo-fallback"></span>';
  return `<img src="${escapeHtml(team.logo)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.visibility='hidden'">`;
}

function currentComparison() {
  const teamA = state.database[state.activeTeam] || null;
  const teamB = state.coachCompareKey ? resolveCompareTeam(state.coachCompareKey) : null;
  if (!teamA || !teamB || teamA.key === teamB.team.key) return null;
  return { teamA, leagueA: state.activeLeague, teamB: teamB.team, leagueB: teamB.league };
}

function compareTable(type, teamA, teamB) {
  const labels = RADAR_LABELS[type][state.radarLang] || RADAR_LABELS[type].en;
  const valuesA = compareValues(teamA, type);
  const valuesB = compareValues(teamB, type);
  const rows = labels.map((label, index) => {
    const delta = Math.round(valuesB[index] - valuesA[index]);
    const gapClass = Math.abs(delta) >= 15 ? ' is-gap' : '';
    return `<tr>
      <td>${escapeHtml(label)}</td>
      <td>${Math.round(valuesA[index])}</td>
      <td>${Math.round(valuesB[index])}</td>
      <td class="cc-delta${gapClass}">${delta > 0 ? '+' : ''}${delta}</td>
    </tr>`;
  }).join('');
  return `<table class="cc-table">
    <thead><tr><th>Parametro</th><th>Mister A</th><th>Mister B</th><th>Delta</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>`;
}

function compareCard(type, title, teamA, teamB) {
  const labels = RADAR_LABELS[type][state.radarLang] || RADAR_LABELS[type].en;
  return `<div class="cc-chart-card">
    <div class="cc-chart-title">${title}<span>${type === 'off' ? '10 parametri offensivi' : '10 parametri difensivi'}</span></div>
    <div class="cc-chart-wrap">${buildCompareSpiderSVG(type, teamA, teamB)}</div>
    <div class="cc-mobile-legend">${labels.map((label, index) => `<span><b>${index + 1}</b>${escapeHtml(label)}</span>`).join('')}</div>
  </div>`;
}

export function renderCoachCompareOptions(query = '') {
  const container = document.getElementById('coach-compare-options');
  if (!container) return;
  const q = normStr(query);
  let markup = '';
  for (const leagueKey of LEAGUE_ORDER) {
    const league = LEAGUES[leagueKey];
    if (!league) continue;
    const rows = (league.teams || [])
      .filter(team => team.key !== state.activeTeam)
      .filter(team => !q || normStr(`${team.nome} ${team.team}`).includes(q))
      .sort((a, b) => {
        const pa = (league.standings || []).find(row => row.key === a.key)?.pos ?? 99;
        const pb = (league.standings || []).find(row => row.key === b.key)?.pos ?? 99;
        return pa !== pb ? pa - pb : a.team.localeCompare(b.team);
      });
    if (!rows.length) continue;
    markup += `<div class="coach-compare-group">${escapeHtml(league.name)}</div>`;
    markup += rows.map(team => {
      const ref = compareRef(leagueKey, team.key);
      const rank = (league.standings || []).find(row => row.key === team.key)?.pos;
      return `<button type="button" class="coach-compare-option${state.coachCompareKey === ref ? ' is-selected' : ''}" data-league="${leagueKey}" data-team="${team.key}" onclick="selectCoachCompare(this.dataset.league,this.dataset.team)">
        ${team.logo ? `<img src="${escapeHtml(team.logo)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.visibility='hidden'">` : '<span class="cc-option-logo-empty"></span>'}
        <span class="cc-option-body"><strong>${escapeHtml(team.nome)}</strong><small>${escapeHtml(team.team)} · ${escapeHtml(team.mod)}</small></span>
        <span class="cc-option-rank">${rank ? `${rank}°` : '—'}</span>
      </button>`;
    }).join('');
  }
  container.innerHTML = markup || '<div class="coach-compare-empty">Nessun allenatore trovato.</div>';
}

export function toggleCoachComparePicker(event) {
  event?.stopPropagation();
  const menu = document.getElementById('coach-compare-menu');
  const trigger = document.getElementById('coach-compare-trigger');
  if (!menu) return;
  const open = !menu.classList.contains('open');
  menu.classList.toggle('open', open);
  trigger?.setAttribute('aria-expanded', open ? 'true' : 'false');
  if (open) {
    const search = document.getElementById('coach-compare-search');
    if (search) search.value = '';
    renderCoachCompareOptions('');
    search?.focus();
  }
}

export function closeCoachCompareMenu() {
  document.getElementById('coach-compare-menu')?.classList.remove('open');
  document.getElementById('coach-compare-trigger')?.setAttribute('aria-expanded', 'false');
}

export function selectCoachCompare(leagueKey, teamKey) {
  if (!LEAGUES[leagueKey] || !teamKey || teamKey === state.activeTeam) return;
  state.coachCompareKey = compareRef(leagueKey, teamKey);
  closeCoachCompareMenu();
  renderCoachComparison(state.database[state.activeTeam]);
}

export function closeCoachCompare() {
  state.coachCompareKey = null;
  closeCoachCompareMenu();
  renderCoachComparison(state.database[state.activeTeam]);
}

export function renderCoachComparison(team = state.database[state.activeTeam]) {
  const panel = document.getElementById('coach-compare-panel');
  const trigger = document.getElementById('coach-compare-trigger');
  if (!panel) return;
  const comparison = currentComparison();
  if (!comparison || !team || team.key !== comparison.teamA.key) {
    panel.hidden = true;
    panel.innerHTML = '';
    trigger?.classList.remove('has-compare');
    return;
  }

  const { teamA, teamB, leagueA, leagueB } = comparison;
  const leagueNameA = LEAGUES[leagueA]?.name || leagueA;
  const leagueNameB = LEAGUES[leagueB]?.name || leagueB;
  panel.hidden = false;
  trigger?.classList.add('has-compare');
  panel.innerHTML = `
    <div class="cc-head">
      <div>
        <div class="cc-eyebrow">Confronto allenatori · cross-league</div>
        <h2 class="cc-title">${escapeHtml(teamA.nome)} vs ${escapeHtml(teamB.nome)}</h2>
        <p class="cc-sub">${escapeHtml(teamA.team)} (${escapeHtml(teamA.mod)}) vs ${escapeHtml(teamB.team)} (${escapeHtml(teamB.mod)}) · ${escapeHtml(leagueNameA)} / ${escapeHtml(leagueNameB)}</p>
      </div>
      <div class="cc-actions">
        <button type="button" class="mini-tool-btn" onclick="downloadCoachComparison('svg')">
          <svg class="icon" aria-hidden="true"><use href="#i-download"></use></svg><span>SVG</span>
        </button>
        <button type="button" class="mini-tool-btn" onclick="downloadCoachComparison('png')">
          <svg class="icon" aria-hidden="true"><use href="#i-download"></use></svg><span>PNG</span>
        </button>
        <button type="button" class="mini-tool-btn" onclick="closeCoachCompare()">
          <svg class="icon" aria-hidden="true"><use href="#i-x"></use></svg><span>Chiudi confronto</span>
        </button>
      </div>
    </div>
    <div class="cc-legend">
      <div class="cc-legend-team">${teamLogoMark(teamA)}<span><strong>A · ${escapeHtml(teamA.nome)}</strong><small>${escapeHtml(teamA.team)} · ${escapeHtml(leagueNameA)}</small></span></div>
      <div class="cc-legend-team">${teamLogoMark(teamB)}<span><strong>B · ${escapeHtml(teamB.nome)}</strong><small>${escapeHtml(teamB.team)} · ${escapeHtml(leagueNameB)}</small></span></div>
      <div class="cc-legend-lines"><span class="cc-line-key"><span class="cc-line-sample"></span>Mister A</span><span class="cc-line-key"><span class="cc-line-sample b"></span>Mister B</span></div>
    </div>
    <div class="cc-charts">
      ${compareCard('off', 'Offensive Style', teamA, teamB)}
      ${compareCard('def', 'Defensive Style', teamA, teamB)}
    </div>
    <div class="cc-tables">
      <div class="cc-table-card"><div class="cc-table-title">Delta offensivo · Mister B − Mister A</div>${compareTable('off', teamA, teamB)}</div>
      <div class="cc-table-card"><div class="cc-table-title">Delta difensivo · Mister B − Mister A</div>${compareTable('def', teamA, teamB)}</div>
    </div>
    <div class="cc-foot">Delta = Mister B − Mister A. I gap pari o superiori a 15 punti sono evidenziati con fondo tenue. Valori 0–100.</div>`;
}

function safeCompareFile(value) {
  return normStr(value).replace(/\s+/g, '_') || 'coach';
}

function buildCoachComparisonSVG(comparison) {
  const palette = themePalette();
  const { teamA, teamB, leagueA, leagueB } = comparison;
  const labelsOff = RADAR_LABELS.off[state.radarLang] || RADAR_LABELS.off.en;
  const labelsDef = RADAR_LABELS.def[state.radarLang] || RADAR_LABELS.def.en;
  const offA = compareValues(teamA, 'off');
  const offB = compareValues(teamB, 'off');
  const defA = compareValues(teamA, 'def');
  const defB = compareValues(teamB, 'def');
  const table = (labels, aValues, bValues, x) => {
    let rows = `<text x="${x}" y="716" fill="${palette.muted}" font-size="10" font-weight="700" letter-spacing="0.8">PARAMETRO</text>
      <text x="${x + 385}" y="716" fill="${palette.muted}" font-size="10" font-weight="700" text-anchor="end">MISTER A</text>
      <text x="${x + 445}" y="716" fill="${palette.muted}" font-size="10" font-weight="700" text-anchor="end">MISTER B</text>
      <text x="${x + 525}" y="716" fill="${palette.muted}" font-size="10" font-weight="700" text-anchor="end">DELTA</text>`;
    labels.forEach((label, index) => {
      const y = 740 + index * 27;
      const delta = Math.round(bValues[index] - aValues[index]);
      if (Math.abs(delta) >= 15) {
        rows += `<rect x="${x - 6}" y="${y - 16}" width="540" height="24" fill="${palette.compareASoft}"/>`;
      }
      rows += `<text x="${x}" y="${y}" fill="${palette.ink2}" font-size="10.5">${escapeHtml(label)}</text>
        <text x="${x + 385}" y="${y}" fill="${palette.ink}" font-size="10.5" font-weight="600" text-anchor="end">${Math.round(aValues[index])}</text>
        <text x="${x + 445}" y="${y}" fill="${palette.ink}" font-size="10.5" font-weight="600" text-anchor="end">${Math.round(bValues[index])}</text>
        <text x="${x + 525}" y="${y}" fill="${Math.abs(delta) >= 15 ? palette.ink : palette.muted}" font-size="10.5" font-weight="${Math.abs(delta) >= 15 ? '700' : '500'}" text-anchor="end">${delta > 0 ? '+' : ''}${delta}</text>`;
    });
    return rows;
  };

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1240" height="1080" viewBox="0 0 1240 1080" style="font-family:Arial,Helvetica,sans-serif;">
    <style>.cc-axis-num{display:none}</style>
    <rect width="1240" height="1080" fill="${palette.canvas}"/>
    <rect width="1240" height="96" fill="${palette.compareA}"/>
    <text x="30" y="27" fill="${palette.bannerInk}" fill-opacity="0.82" font-size="10.5" font-weight="700" letter-spacing="1.4">CONFRONTO ALLENATORI · CROSS-LEAGUE</text>
    <text x="30" y="61" fill="${palette.bannerInk}" font-size="30" font-weight="700">${escapeHtml(teamA.nome)} vs ${escapeHtml(teamB.nome)}</text>
    <text x="30" y="84" fill="${palette.bannerInk}" fill-opacity="0.86" font-size="11.5">${escapeHtml(teamA.team)} (${escapeHtml(teamA.mod)}) · ${escapeHtml(LEAGUES[leagueA]?.name || leagueA)} / ${escapeHtml(teamB.team)} (${escapeHtml(teamB.mod)}) · ${escapeHtml(LEAGUES[leagueB]?.name || leagueB)}</text>
    <text x="1210" y="27" fill="${palette.bannerInk}" fill-opacity="0.75" font-size="10" font-weight="700" text-anchor="end">TACTICAL HUB PRO</text>
    <g transform="translate(30,112)">
      <rect x="0" y="0" width="540" height="24" fill="${palette.compareASoft}"/>
      <rect x="0" y="0" width="18" height="24" fill="${palette.compareA}"/>
      <text x="28" y="16" fill="${palette.ink}" font-size="10.5" font-weight="700">A · ${escapeHtml(teamA.nome)}</text>
      <rect x="570" y="0" width="540" height="24" fill="${palette.compareBSoft}"/>
      <rect x="570" y="0" width="18" height="24" fill="${palette.compareB}"/>
      <text x="598" y="16" fill="${palette.ink}" font-size="10.5" font-weight="700">B · ${escapeHtml(teamB.nome)}</text>
    </g>
    <text x="30" y="164" fill="${palette.ink}" font-size="11" font-weight="700" letter-spacing="0.8">OFFENSIVE STYLE</text>
    <text x="630" y="164" fill="${palette.ink}" font-size="11" font-weight="700" letter-spacing="0.8">DEFENSIVE STYLE</text>
    <rect x="30" y="174" width="560" height="470" fill="${palette.chartBg}" stroke="${palette.chartGrid}"/>
    <rect x="630" y="174" width="560" height="470" fill="${palette.chartBg}" stroke="${palette.chartGrid}"/>
    <g transform="translate(30,174)">${spiderInner('off', teamA, teamB)}</g>
    <g transform="translate(630,174)">${spiderInner('def', teamA, teamB)}</g>
    <text x="30" y="682" fill="${palette.ink}" font-size="11" font-weight="700" letter-spacing="0.8">DELTA TABLE · OFFENSIVE</text>
    <text x="630" y="682" fill="${palette.ink}" font-size="11" font-weight="700" letter-spacing="0.8">DELTA TABLE · DEFENSIVE</text>
    ${table(labelsOff, offA, offB, 30)}
    ${table(labelsDef, defA, defB, 630)}
    <text x="30" y="1038" fill="${palette.muted}" font-size="10" font-style="italic">Delta = Mister B − Mister A · gap ≥ 15 evidenziato · valori 0–100 · Tactical Hub Pro 2026/27</text>
    <text x="1210" y="1038" fill="${palette.muted}" font-size="10" font-weight="600" text-anchor="end">tacticalhub.pro</text>
  </svg>`;
}

export function downloadCoachComparison(format = 'svg') {
  const comparison = currentComparison();
  if (!comparison) return;
  const svg = buildCoachComparisonSVG(comparison);
  const base = `confronto_${safeCompareFile(comparison.teamA.nome)}_vs_${safeCompareFile(comparison.teamB.nome)}`;
  if (format === 'png') downloadPNG(svg, `${base}.png`, 2480, 2160);
  else downloadSVG(svg, `${base}.svg`);
}

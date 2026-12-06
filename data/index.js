// League registry for Tactical Hub Pro.
import serieA from './serie_a.js';
import premierLeague from './premier_league.js';
import laliga from './laliga.js';
import bundesliga from './bundesliga.js';
import ligue1 from './ligue_1.js';
import restoMondo from './resto_mondo.js';

export const LEAGUES = {
  serie_a: serieA,
  premier_league: premierLeague,
  laliga,
  bundesliga,
  ligue_1: ligue1,
  resto_mondo: restoMondo,
};

export const LEAGUE_ORDER = ['serie_a', 'premier_league', 'laliga', 'bundesliga', 'ligue_1', 'resto_mondo'];

// Official league marks used by the header and the league dropdown.
// Resto del Mondo intentionally has no image: it uses the monochrome globe SVG.
export const LEAGUE_LOGOS = {
  serie_a: 'https://media.api-sports.io/football/leagues/135.png',
  premier_league: 'https://media.api-sports.io/football/leagues/39.png',
  laliga: 'https://media.api-sports.io/football/leagues/140.png',
  bundesliga: 'https://media.api-sports.io/football/leagues/78.png',
  ligue_1: 'https://media.api-sports.io/football/leagues/61.png',
};

export function getLeague(key) {
  return LEAGUES[key] || LEAGUES.serie_a;
}

export default LEAGUES;

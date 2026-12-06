// Tier-1 transfer-market feed helpers for the local sync server.
// Only public RSS feeds from verified outlets are queried. No item is turned
// into a transfer probability: the feed is editorial context, not a deal.

export const MARKET_SOURCES = [
  {
    id: 'lequipe',
    name: "L'Équipe Mercato",
    homepage: 'https://www.lequipe.fr/Football/Mercato/',
    url: 'https://dwh.lequipe.fr/api/edito/rss?path=/Mercato/',
    tier: 1,
    marketOnly: true,
  },
  {
    id: 'rmc',
    name: 'RMC Sport Transferts',
    homepage: 'https://rmcsport.bfmtv.com/football/transferts/',
    url: 'https://rmcsport.bfmtv.com/rss/football/transferts/',
    tier: 1,
    marketOnly: true,
  },
  {
    id: 'rmc_ligue1',
    name: 'RMC Sport Ligue 1',
    homepage: 'https://rmcsport.bfmtv.com/football/ligue-1/',
    url: 'https://rmcsport.bfmtv.com/rss/football/ligue-1/',
    tier: 1,
    marketOnly: false,
  },
  {
    id: 'lequipe_football',
    name: "L'Équipe Football",
    homepage: 'https://www.lequipe.fr/Football/',
    url: 'https://dwh.lequipe.fr/api/edito/rss?path=/Football/',
    tier: 1,
    marketOnly: false,
  },
  {
    id: 'bbc',
    name: 'BBC Sport',
    homepage: 'https://www.bbc.com/sport/football',
    url: 'https://feeds.bbci.co.uk/sport/football/rss.xml',
    tier: 1,
    marketOnly: false,
  },
  {
    id: 'espn',
    name: 'ESPN FC',
    homepage: 'https://www.espn.com/soccer/',
    url: 'https://www.espn.com/espn/rss/soccer/news',
    tier: 1,
    marketOnly: false,
  },
];

// Club-name hints used only to tag a feed item with the leagues it mentions.
// They never create a transfer or a probability.
const LEAGUE_HINTS = {
  ligue_1: [
    'paris saint germain', 'paris sg', 'psg', 'paris fc', 'marseille', 'om',
    'brest', 'lille', 'ogc nice', 'nice', 'lyon', 'ol', 'monaco', 'lens',
    'toulouse', 'rennes', 'lorient', 'le mans', 'strasbourg', 'troyes',
    'auxerre', 'angers', 'le havre', 'ligue 1',
  ],
  serie_a: [
    'serie a', 'inter', 'milan', 'juventus', 'napoli', 'roma', 'lazio',
    'atalanta', 'fiorentina', 'bologna', 'torino', 'genoa', 'udinese',
    'cagliari', 'como', 'lecce', 'parma', 'verona', 'sassuolo', 'pisa',
    'cremonese',
  ],
  premier_league: [
    'premier league', 'arsenal', 'aston villa', 'bournemouth', 'brentford',
    'brighton', 'chelsea', 'coventry', 'crystal palace', 'everton', 'fulham',
    'hull', 'ipswich', 'leeds', 'liverpool', 'man city', 'manchester city',
    'man united', 'manchester united', 'newcastle', 'nottingham forest',
    'sunderland', 'tottenham',
  ],
  laliga: [
    'laliga', 'la liga', 'barcelona', 'real madrid', 'atletico madrid',
    'real betis', 'real sociedad', 'sevilla', 'racing santander',
    'athletic club', 'alaves', 'villarreal', 'espanyol', 'deportivo',
    'osasuna', 'celta vigo', 'levante', 'rayo vallecano', 'valencia',
    'getafe', 'elche', 'malaga',
  ],
  bundesliga: [
    'bundesliga', 'borussia dortmund', 'dortmund', 'bayern', 'freiburg',
    'leipzig', 'leverkusen', 'werder bremen', 'eintracht frankfurt',
    'frankfurt', 'stuttgart', 'elversberg', 'augsburg', 'hoffenheim',
    'hamburger sv', 'hamburg', 'mainz', 'koln', 'paderborn', 'schalke',
    'union berlin', 'gladbach',
  ],
};

const TIER1_REPORTERS = [
  'fabrizio romano', 'gianluca di marzio', 'matteo moretto', 'david ornstein',
  'florian plettenberg', 'fabrice hawkins', 'loic tanzi', 'santi aouna',
  'romain collet gaudelli', 'abdel houari', 'ismael ghemmour',
];

const ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  eacute: 'é', egrave: 'è', agrave: 'à', ccedil: 'ç', ocirc: 'ô',
  icirc: 'î', ucirc: 'û', acirc: 'â', ecirc: 'ê', ugrave: 'ù',
  igrave: 'ì', ograve: 'ò', auml: 'ä', ouml: 'ö', uuml: 'ü',
  szlig: 'ß', eur: '€', pound: '£', hellip: '…', rsquo: '’',
  lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—',
};

export function decodeEntities(input) {
  return String(input || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      try { return String.fromCodePoint(parseInt(hex, 16)); } catch { return ''; }
    })
    .replace(/&#(\d+);/g, (_, num) => {
      try { return String.fromCodePoint(parseInt(num, 10)); } catch { return ''; }
    })
    .replace(/&([a-z]+);/gi, (match, name) => ENTITIES[String(name).toLowerCase()] ?? match);
}

function stripEmoji(input) {
  return String(input || '')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function cleanText(input) {
  let text = decodeEntities(input);
  text = text.replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');
  text = decodeEntities(text);
  return stripEmoji(text.replace(/\s+/g, ' ').trim());
}

export function normalizeText(input) {
  return cleanText(input)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const MARKET_RE = /\b(mercato|transfert|transfer|signe|sign|signed|signing|signs|deal|move|bid|offer|loan|pret|prete|achat|achete|achet|recrue|recrute|recrut|piste|cible|negotiat|negoci|contract|prolong|release|target|interest|interesse|approche|approch|contact|discussion|accord|officialis|official|annonce|announce|joins|join|rejoint|quitte|sell|sold|buy|bought|swap|free agent|arriv|depart|rumeur|track|here we go)\b/;

function extractTag(block, name) {
  const escaped = String(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, 'i');
  const match = String(block).match(re);
  return match ? match[1] : '';
}

function parseDate(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString();
}

function safeUrl(value) {
  const url = cleanText(value);
  return /^https?:\/\//i.test(url) ? url : '';
}

export function parseRssFeed(xml, source) {
  const items = [];
  const re = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
  let match;
  while ((match = re.exec(String(xml || '')))) {
    const block = match[1];
    const title = cleanText(extractTag(block, 'title'));
    if (!title) continue;
    const link = safeUrl(extractTag(block, 'link')) || safeUrl(extractTag(block, 'guid'));
    const author = cleanText(extractTag(block, 'dc:creator'));
    const published = parseDate(cleanText(extractTag(block, 'pubDate')));
    const summary = cleanText(extractTag(block, 'description')).slice(0, 320);
    const categories = [...block.matchAll(/<category(?:\s[^>]*)?>([\s\S]*?)<\/category>/gi)]
      .map(m => cleanText(m[1]))
      .filter(Boolean);
    if (!link) continue;
    items.push({
      title, link, author, published, summary, categories,
      source: source.name,
      sourceId: source.id,
      sourceUrl: source.homepage,
      tier: source.tier,
    });
  }
  return items;
}

export function classifyLeagues(text) {
  const normalized = ` ${normalizeText(text)} `;
  const found = [];
  for (const [league, hints] of Object.entries(LEAGUE_HINTS)) {
    if (hints.some(hint => normalized.includes(` ${normalizeText(hint)} `))) found.push(league);
  }
  return found;
}

const MAX_ITEM_AGE_DAYS = 45;

export function collectMarketItems(feeds, limit = 80) {
  const items = [];
  const cutoff = Date.now() - MAX_ITEM_AGE_DAYS * 24 * 60 * 60 * 1000;
  for (const feed of feeds || []) {
    if (!feed?.xml || !feed?.source) continue;
    const parsed = parseRssFeed(feed.xml, feed.source);
    for (const item of parsed) {
      if (item.published) {
        const stamp = new Date(item.published).getTime();
        if (Number.isFinite(stamp) && stamp < cutoff) continue;
      }
      const titleHaystack = normalizeText(item.title);
      const haystack = normalizeText(`${item.title} ${item.summary} ${(item.categories || []).join(' ')}`);
      if (!feed.source.marketOnly && !MARKET_RE.test(titleHaystack)) continue;
      if (feed.source.marketOnly && !MARKET_RE.test(haystack)) {
        // L'Équipe and RMC market feeds are already scoped, but keep a guard
        // for evergreen or non-transfer pages returned by mistake.
        if (!/\b(mercato|transfert|signe|sign|engage|pret|recrue|accord|officialis|rejoint|quitte|prolonge|achete|vend|deal|loan)\b/.test(haystack)) continue;
      }
      const leagues = classifyLeagues(`${item.title} ${item.summary}`);
      const reporterHit = TIER1_REPORTERS.some(name => haystack.includes(normalizeText(name)));
      items.push({
        ...item,
        leagues,
        tier1: item.tier === 1,
        reporterTier1: reporterHit,
        id: `${item.sourceId}:${normalizeText(item.link).slice(0, 140)}`,
      });
    }
  }

  const seen = new Set();
  const deduped = [];
  for (const item of items) {
    const key = normalizeText(item.title);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    deduped.push(item);
  }
  deduped.sort((a, b) => {
    const ta = a.published ? new Date(a.published).getTime() : 0;
    const tb = b.published ? new Date(b.published).getTime() : 0;
    return tb - ta;
  });
  return deduped.slice(0, limit);
}

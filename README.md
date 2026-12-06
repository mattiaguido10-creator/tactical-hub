# Tactical Hub Pro 2026/27

A dependency-free match-analyst dashboard for **Serie A**, **Premier League**, **LaLiga**, **Bundesliga** and **Ligue 1 2026/27**, with live ESPN sync (direct HTTPS on static hosts, optional local proxy), a formation-aware live-XI mapper, dual radar cards, advanced stats, an 11v11 tactical matchup board with an automatic pre-match style brief, cross-league player scouting with similar-profile search, coach comparison radars and a verified Tier-1 **Mercato** section with an automatic market feed.

The app runs entirely with native ES Modules: no build step, no bundler and no runtime dependencies.

---

## Quick start

Requirements: **Node.js 18+**.

```bash
npm start
```

Equivalent direct command:

```bash
node server/server.js
```

Then open:

```text
http://127.0.0.1:8787/
```

Windows: double-click `start.bat`.
macOS/Linux: `./start.sh` (make it executable once with `chmod +x start.sh`).

`npm install` is **not** required — the project has zero dependencies.

Optional port override:

```bash
PORT=8788 node server/server.js
```

PowerShell:

```powershell
$env:PORT=8788; node server/server.js
```

---

## What is included

### Leagues and data

- **Serie A 2026/27** — 20 teams, current coaches, real last-match XIs, standings, team stats, player stats, radar profiles, set pieces, ballots and dossiers.
- **Premier League 2026/27** — 20 teams with the same complete data model (Arteta, Maresca, Iraola, Alonso, Jaissle, De Zerbi, etc.).
- **LaLiga 2026/27** — all 20 teams, including Barcelona, Real Madrid, Atlético, Villarreal, Deportivo and the newly promoted sides, with real November 2026 squads.
- **Bundesliga 2026/27** — all 18 teams, including Bayern, Dortmund, Leverkusen, Schalke, Hamburg and the promoted clubs, with real November 2026 squads.
- **Ligue 1 2026/27** — all 18 teams from the ESPN `fra.1` snapshot, including PSG, Marseille, Lyon, Monaco, Lille, Lens, Rennes and the promoted sides, with 18-team standings, current managers, live XIs and the verified Robin Risser–Bayern dossier.
- **Mercato 2026/27** — a separate tab with a manually verified Tier-1 transfer dossier and a live editorial feed when the local proxy is available. Every dossier entry must carry player, role, direction, other club, probability, status, source, date, URL and note. Teams without verified reporting stay empty and show “Nessuna trattativa Tier-1 confermata al momento”.
- **Resto del Mondo** — additional league slot with Al-Hilal and the same rendering pipeline, ready to extend.
- Every club crest and the five official league marks (Serie A, Premier League, LaLiga, Bundesliga, Ligue 1) are verified against their live CDNs with `npm run verify:logos`; Resto del Mondo uses a monochrome globe SVG.
- Per-league isolated storage: every league keeps its own UI state, rosters, last-match cache and compact match cache under `th:<league>:*`.
- Hybrid sync:
  1. local server (`/api/espn/...`) when the app is served by `server/server.js` on port 8787;
  2. direct ESPN HTTPS on GitHub Pages and any other static host;
  3. per-league `localStorage` snapshot;
  4. bundled 2026/27 baseline.
- On GitHub Pages the app syncs live from ESPN over HTTPS and caches the result in `localStorage`; if ESPN is unreachable it falls back to the bundled 2026/27 baseline. The local Node proxy is optional and is never called from a static host.

### Tabs

1. **Lavagna Tattica 11** — pitch with Base / Possesso / Non Possesso phases, animated arrows, tactical zones, Zone 14, `XI Ultima Gara`, HUD, real boxscore and next match, set pieces and clickable ballots.
2. **Matchup 11v11** — 22 draggable players, freehand arrows, clear/reset, SVG and PNG export, plus the deterministic **Brief Pre-Partita & Scontro tra Stili** built from the selected formations: press vs resistance, possession vs verticality, catene vs corsie/mezzospazi, set pieces vs aerial defense.
3. **DNA, Radar & Come Gioca** — dual DataScout-style SVG radars, EN/IT labels, tooltips, downloads, metrics, strengths/weaknesses and dossier. The **Confronta con altro Allenatore** selector overlays two cross-league coaches with offensive/defensive spiders and 10+10 Delta tables, with SVG/PNG export.
4. **Classifica Live** — league-sized live standings (18–20 teams) with form, zone colouring, W/D/L badges and top-3 medals.
5. **Statistiche Squadre** — 5 KPI cards, 4 sortable views (Generale, Attacco, Possesso, Difesa), team search.
6. **Giocatori, Marcatori & Assist** — top scorers, top assists and 14 filterable player categories with team filter and search. Player names open the **Scheda & Simili** drawer: a 10-slice DataScout pizza, role-specific metrics and Top 5 cross-league similar profiles.
7. **Mercato** — verified transfer dossier, team market panel, Tier-1 live feed when the local proxy is available, league/source/direction filters and a 5-minute automatic refresh. The probability scale is 85–99 agreement close, 65–80 advanced talks, 40–60 contacts, 15–35 enquiry.

### Global tools

- **Ctrl+K** search across players, coaches and teams in every league; player results open the scouting drawer.
- **Scheda & Simili** HUD button and player-name links in the player tables.
- Player scouting export: **SVG** and **PNG**.
- Coach comparison export: **SVG** and **PNG**.
- Radar card export: **SVG** and **PNG**.
- Full pitch export: **SVG** and **PNG**.
- Matchup export: **SVG** and **PNG**.
- Desktop/mobile toggle in the header, plus the first-run device modal.

---

## Live-XI mapper

`assignStartersToSlots(starters, team, targetMod)` in `js/mapper.js`:

- derives the **source formation** from `team.lastMatch.matchFormation`;
- uses ESPN `formationPlace` (`fp`) ordering when source and target shapes match, then validates every assignment with `slotAcceptsFp`;
- otherwise runs a Hungarian assignment with strict family constraints;
- never places a centre-back or full-back in midfield/attack;
- never places a midfielder at striker;
- interprets ambiguous ESPN tags (`LM/RM`, `AM-R/AM-L`, `CF-R/CF-L`) using the **source/live formation**;
- adapts automatically when the last-match formation differs from the team’s base formation.

The UI calls it with `renderCampo(team, cached.starters, cached.matchFormation)` and falls back to the bundled XI when live data is unavailable.

Verified against all 96 teams across Serie A, Premier League, LaLiga, Bundesliga and Ligue 1.

---

## Project structure

```text
.
├── index.html                  # App shell, tabs, modals, inline device bootstrap
├── css/
│   ├── style.css               # Tokens, header, overview, tabs, modals, shared controls
│   ├── workspace.css           # Pitch, scouting sidebar, ballots, news, matchup
│   ├── data.css                # Radar cards, dossier, KPIs, tables, badges
│   ├── market.css              # Mercato dossier, live feed, filters, team panel
│   ├── scouting.css            # Brief, player drawer, coach comparison, responsive rules
│   └── responsive.css          # Breakpoints and manual mobile preview
├── js/
│   ├── app.js                  # Boot, league/team selection, tabs, Ctrl+K, window bindings
│   ├── core.js                 # State, league runtime, localStorage, search index
│   ├── sync.js                 # Hybrid server/ESPN sync and caches
│   ├── mapper.js               # Formation-aware XI mapper (Hungarian + fp validation)
│   ├── formations.js           # SLOT_SPECS, FP_SLOT_MAP, FORMATIONS, radar labels
│   ├── pitch.js                # Pitch, phases, arrows, ballots, pitch export
│   ├── radar.js                # Dual radars, tooltips, coach comparison, downloads
│   ├── player_scouting.js      # Cross-league player index, similarity, drawer, exports
│   ├── stats.js                # Standings, KPIs, team/player tables
│   ├── matchup.js              # 11v11 board, drag/drop, freehand, Brief, exports
│   ├── market.js               # Verified dossier, live feed, filters, cache
│   └── export.js               # Dependency-free SVG/PNG download helpers
├── data/
│   ├── index.js                # League registry
│   ├── serie_a.js              # Serie A 2026/27 dataset
│   ├── premier_league.js       # Premier League 2026/27 dataset
│   ├── laliga.js               # LaLiga 2026/27 dataset
│   ├── bundesliga.js           # Bundesliga 2026/27 dataset
│   ├── ligue_1.js              # Ligue 1 2026/27 dataset
│   └── resto_mondo.js          # Resto del Mondo dataset
├── server/
│   ├── server.js               # Static server + CORS ESPN proxy + market API + disk cache
│   ├── market.js               # Tier-1 allow-list, RSS parser and market filters
│   └── cache/                  # Generated JSON cache (safe to delete)
├── scripts/
│   └── verify-logos.js         # HTTP 200 + image-byte checks for club crests and league marks
├── tests/
│   ├── mapper.test.js          # 11v11 role/formation constraints
│   └── live_xi.test.js         # Live-XI validation for all 96 teams
├── package.json
├── start.bat
└── start.sh
```

Development-only helpers are prefixed with `_` (`_build_data.py`, `_build_shell.py`, raw ESPN snapshots, legacy extraction files) and are **not needed at runtime**.

---

## Tests

Run both suites:

```bash
npm test
```

Or individually:

```bash
node tests/mapper.test.js
node tests/live_xi.test.js
```

Current results:

```text
Tactical mapper — 11v11 role constraints
  15 passed, 0 failed

Live XI mapper — 46 passed, 0 failed
  (including all 20 Serie A, 20 Premier League, 20 LaLiga, 18 Bundesliga and 18 Ligue 1 teams)
```

The live-XI suite validates every team’s 11 starters against the target formation, checks unique players and catches role leaks (defenders in attack, midfielders at striker, etc.).

---

## Deploy on GitHub Pages

The app is a static site: no build step, no `gh` CLI and no terminal push are required. `.nojekyll` keeps `css/`, `js/` and `data/` served as-is.

1. Open the project folder in VS Code.
2. Open **Source Control** (`Ctrl+Shift+G`), stage the changes, write a commit message and click **Commit**.
3. Click **Sync Changes** (or **Publish Branch** on a fresh clone). The local repository is already configured with `origin` = `https://github.com/mattiaguido10-creator/tactical-hub.git` and branch `main`.
4. If this is the first publish, open the repository on GitHub → **Settings → Pages → Build and deployment** → **Deploy from a branch** → `main` / `/ (root)` → **Save**. This repository already has Pages enabled, so a commit to `main` rebuilds it automatically.
5. Wait 1–2 minutes, then open `https://mattiaguido10-creator.github.io/tactical-hub/` and hard-refresh with `Ctrl+F5`.

On Pages the header syncs directly from ESPN over HTTPS and stores data in `localStorage`; if ESPN is unreachable it shows the bundled 2026/27 baseline. Run `npm start` only when you want the local proxy and disk cache.

---

## Server API

The local server listens on `127.0.0.1:8787` by default.

| Endpoint | Purpose |
| --- | --- |
| `GET /api/health` | Service status, Node version and cache directory |
| `GET /api/espn/<league>/<espn-path>` | CORS-enabled ESPN proxy; `<league>` is `ita.1`, `eng.1`, `fra.1`, etc. |
| `GET /api/market` | Verified-market live feed for all leagues (`refresh=1` forces a fetch) |
| `GET /api/market/<league>` | Market live feed filtered by league key, e.g. `ligue_1` |
| `GET /api/metrics/<league>?season=2026` | Derived standings metrics |
| `GET /api/advanced-metrics/<league>?season=2026` | Alias for the metrics endpoint |
| `GET /api/sync/<league>?season=2026` | Standings + news bundle for a league |

Cache behaviour:

- standings: 15 minutes
- news: 10 minutes
- scoreboard: 1 minute
- roster: 6 hours
- schedule: 30 minutes
- match summary: 30 seconds live, 7 days final, 1 hour otherwise
- market feed: 5 minutes
- default: 10 minutes

Responses are cached as JSON files in `server/cache/`, de-duplicated in flight, and served stale if ESPN is temporarily unreachable. `X-ESPN-Cache` reports `HIT`, `MISS` or `STALE`.

---

## Controls

| Action | Control |
| --- | --- |
| Switch league | Header: league dropdown with official league marks (Serie A / Premier League / LaLiga / Bundesliga / Ligue 1 / Resto del Mondo) |
| Switch team | Coach dropdown |
| Open Mercato | Tab `Mercato` or key `7` |
| Global search | `Ctrl+K` |
| Open player scouting | HUD `Scheda & Simili`, a player name, or a player in `Ctrl+K` |
| Open coach comparison | DNA tab: `Confronta con altro Allenatore` |
| Close coach comparison | `Chiudi confronto` |
| Change pitch phase | Base / Possesso / Non Possesso |
| Show live XI | `XI Ultima Gara` |
| Toggle all arrows | `Tutte le Frecce` |
| Toggle zones | `Zone Tattiche` |
| Swap ballot | Click a ballot row |
| Move matchup player | Drag a pin |
| Draw freehand arrow | Enable `Frecce Libere`, then drag on the board |
| Clear matchup arrows | `Cancella Frecce` |
| Reset matchup | `Reset` |
| Export | SVG / PNG buttons on pitch, radar cards and matchup |
| Mobile layout | Header `Mobile` / `PC` toggle |

---

## Notes

- The first full auto-sync can fetch around 100 match summaries. The server disk cache and the per-league `localStorage` caches make later loads fast.
- Use **Forza Sync Completo** to force a refresh.
- The Mercato dossier is intentionally conservative: only reports checked against Tier-1 outlets are bundled, and teams without evidence stay empty. The RSS feed is editorial context and never generates players, clubs or probabilities.
- Live data comes from ESPN’s public endpoints; the bundled 2026/27 baseline keeps the app usable when the network or server is unavailable.
- The app is intentionally dependency-free. Only Node.js is required for the local server and tests.

const { getJson } = require('./http');

// Team schedules from ESPN's public JSON (the same feed espn.com's pages use).
// It's free and needs no key, but it isn't an official, documented API, so it
// could change without notice; the digest just shows no games if it does.
// The family picks which teams to follow on the Digest page (DigestPrefs).

const ESPN = 'https://site.api.espn.com/apis/site/v2/sports';

const LEAGUES = {
  nfl:   { label: 'NFL', path: 'football/nfl' },
  nba:   { label: 'NBA', path: 'basketball/nba' },
  mlb:   { label: 'MLB', path: 'baseball/mlb' },
  nhl:   { label: 'NHL', path: 'hockey/nhl' },
  wnba:  { label: 'WNBA', path: 'basketball/wnba' },
  mls:   { label: 'MLS', path: 'soccer/usa.1' },
  epl:   { label: 'Premier League', path: 'soccer/eng.1' },
  ncaaf: { label: 'College football', path: 'football/college-football' },
  ncaam: { label: "Men's college basketball", path: 'basketball/mens-college-basketball' },
  ncaaw: { label: "Women's college basketball", path: 'basketball/womens-college-basketball' },
};

// Followed until the family changes it
const DEFAULT_TEAMS = [
  { league: 'nfl', espnId: '27', abbr: 'TB',  name: 'Tampa Bay Buccaneers', shortName: 'Buccaneers', logo: 'https://a.espncdn.com/i/teamlogos/nfl/500/tb.png' },
  { league: 'nhl', espnId: '20', abbr: 'TB',  name: 'Tampa Bay Lightning',  shortName: 'Lightning',  logo: 'https://a.espncdn.com/i/teamlogos/nhl/500/tb.png' },
  { league: 'nba', espnId: '19', abbr: 'ORL', name: 'Orlando Magic',        shortName: 'Magic',      logo: 'https://a.espncdn.com/i/teamlogos/nba/500/orl.png' },
  { league: 'mlb', espnId: '30', abbr: 'TB',  name: 'Tampa Bay Rays',       shortName: 'Rays',       logo: 'https://a.espncdn.com/i/teamlogos/mlb/500/tb.png' },
];

const DAY = 24 * 3600 * 1000;
const scoreOf = (c) => (c?.score && typeof c.score === 'object' ? c.score.displayValue : c?.score);

function toGame(team, event) {
  const comp = event.competitions?.[0];
  if (!comp) return null;
  const us = comp.competitors?.find((c) => String(c.team?.id) === String(team.espnId))
    || comp.competitors?.find((c) => c.team?.abbreviation && c.team.abbreviation.toUpperCase() === (team.abbr || '').toUpperCase());
  const them = comp.competitors?.find((c) => c !== us);
  if (!us || !them) return null;
  const state = comp.status?.type?.state || 'pre';
  let result = null;
  if (state === 'post') {
    const a = scoreOf(us);
    const b = scoreOf(them);
    const outcome = us.winner ? 'W' : them.winner ? 'L' : 'T';
    result = a != null && b != null ? `${outcome} ${a}–${b}` : comp.status?.type?.shortDetail || 'Final';
  }
  return {
    team: team.shortName || team.name,
    teamId: `${team.league}:${team.espnId}`,
    eventId: String(event.id || ''),
    leagueKey: team.league,
    logo: team.logo || null,
    league: LEAGUES[team.league]?.label || team.league,
    opponent: them.team?.displayName || them.team?.shortDisplayName || 'TBD',
    home: us.homeAway === 'home',
    date: new Date(comp.date || event.date),
    state,
    result,
    broadcast: comp.broadcasts?.[0]?.media?.shortName || null,
    link: event.links?.find((l) => l.href)?.href || null,
  };
}

// Games played in the last 3 days and games in the next 7, across the teams
async function fetchGamesUncached(teams, now = new Date()) {
  const results = await Promise.allSettled(teams.map(async (t) => {
    const league = LEAGUES[t.league];
    if (!league) throw new Error('unknown league');
    const data = await getJson(`${ESPN}/${league.path}/teams/${encodeURIComponent(t.espnId)}/schedule`);
    return (data.events || []).map((e) => toGame(t, e)).filter(Boolean);
  }));
  const recent = [];
  const upcoming = [];
  const errors = [];
  results.forEach((r, i) => {
    if (r.status !== 'fulfilled') {
      errors.push(`${teams[i].shortName || teams[i].name} schedule: ${r.reason.message}`);
      return;
    }
    for (const g of r.value) {
      const t = g.date.getTime();
      if (g.state === 'post' && t > now - 3 * DAY) recent.push(g);
      else if (g.state !== 'post' && t > now - DAY / 4 && t < now.getTime() + 7 * DAY) upcoming.push(g);
    }
  });
  recent.sort((a, b) => b.date - a.date);
  upcoming.sort((a, b) => a.date - b.date);
  return { recent, upcoming, errors };
}

// Looked up live when the page opens, cached 15 minutes per set of teams
const CACHE_MS = 15 * 60 * 1000;
const cache = new Map();
async function fetchGames(teams = DEFAULT_TEAMS) {
  const key = teams.map((t) => `${t.league}:${t.espnId}`).sort().join(',');
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;
  const value = await fetchGamesUncached(teams);
  if (!teams.length || value.errors.length < teams.length) {
    cache.clear(); // only the current set matters
    cache.set(key, { at: Date.now(), value });
  }
  return value;
}

// ── Team search, for adding a team ──────────────────────────────────────────
// Each league's team list, cached a day
const TEAM_LIST_MS = 24 * 3600 * 1000;
const teamLists = new Map();

async function leagueTeams(league) {
  const hit = teamLists.get(league);
  if (hit && Date.now() - hit.at < TEAM_LIST_MS) return hit.teams;
  const data = await getJson(`${ESPN}/${LEAGUES[league].path}/teams?limit=1000`);
  const teams = (data.sports?.[0]?.leagues?.[0]?.teams || []).map(({ team: t }) => ({
    league,
    espnId: String(t.id),
    abbr: t.abbreviation || '',
    name: t.displayName || t.name || '',
    shortName: t.shortDisplayName || t.name || t.displayName || '',
    location: t.location || '',
    logo: t.logos?.[0]?.href || null,
  })).filter((t) => t.espnId && t.name);
  teamLists.set(league, { at: Date.now(), teams });
  return teams;
}

const norm = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

// Best matches for what the person typed, pro leagues first
async function searchTeams(query, limit = 8) {
  const q = norm(query);
  if (q.length < 2) return [];
  const keys = Object.keys(LEAGUES);
  const lists = await Promise.allSettled(keys.map(leagueTeams));
  const scored = [];
  lists.forEach((r, li) => {
    if (r.status !== 'fulfilled') return;
    for (const t of r.value) {
      const name = norm(t.name);
      const short = norm(t.shortName);
      const abbr = norm(t.abbr);
      let score = 0;
      if (short === q || name === q || abbr === q) score = 100;
      else if (name.startsWith(q) || short.startsWith(q)) score = 70;
      else if (name.split(' ').some((w) => w.startsWith(q))) score = 50;
      else if (name.includes(q)) score = 30;
      if (score) scored.push({ ...t, league: t.league, leagueLabel: LEAGUES[t.league].label, score: score - li });
    }
  });
  return scored.sort((a, b) => b.score - a.score).slice(0, limit).map(({ score, location, ...t }) => t);
}

// ── Box score for one game ─────────────────────────────────────────────────
// ESPN's game summary: line score by period, team stats and game leaders.
// Parsed defensively (shapes differ a little by sport); missing parts are left out.
const BOX_MS_FINAL = 6 * 3600 * 1000;
const BOX_MS_LIVE = 60 * 1000;
const boxCache = new Map();
const num = (v) => (v && typeof v === 'object' ? v.displayValue ?? v.value : v);

function parseBoxScore(data, league) {
  const comp = data.header?.competitions?.[0] || {};
  const state = comp.status?.type?.state || 'pre';
  const teams = (comp.competitors || []).map((c) => ({
    id: String(c.team?.id || c.id || ''),
    abbr: c.team?.abbreviation || '',
    name: c.team?.displayName || c.team?.name || '',
    logo: c.team?.logos?.[0]?.href || c.team?.logo || null,
    homeAway: c.homeAway,
    score: num(c.score) ?? null,
    winner: c.winner === true,
    periods: (c.linescores || []).map((l) => String(num(l) ?? '')),
  }));
  // Away team first, like a scoreboard
  teams.sort((a, b) => (a.homeAway === 'away' ? -1 : 1) - (b.homeAway === 'away' ? -1 : 1));

  const statTeams = data.boxscore?.teams || [];
  const statNames = [];
  const statsByTeam = {};
  for (const t of statTeams) {
    const id = String(t.team?.id || '');
    statsByTeam[id] = {};
    for (const st of t.statistics || []) {
      const label = st.label || (st.name ? st.name.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()) : '');
      if (!label || st.displayValue == null) continue;
      if (!statNames.includes(label)) statNames.push(label);
      statsByTeam[id][label] = String(st.displayValue);
    }
  }
  const stats = statNames.slice(0, 8).map((label) => ({ label, values: teams.map((t) => statsByTeam[t.id]?.[label] ?? '–') }));

  const leaders = [];
  for (const tl of data.leaders || []) {
    const abbr = tl.team?.abbreviation || '';
    for (const cat of (tl.leaders || []).slice(0, 3)) {
      const top = cat.leaders?.[0];
      if (!top?.athlete?.displayName) continue;
      leaders.push({ team: abbr, category: cat.displayName || cat.name || '', athlete: top.athlete.displayName, line: top.displayValue || '' });
    }
  }

  const periodLabel = { nhl: 'P', mlb: '', mls: 'H', epl: 'H' }[league] ?? 'Q';
  return {
    state,
    status: comp.status?.type?.shortDetail || comp.status?.type?.detail || '',
    periodLabel,
    teams,
    stats,
    leaders,
    link: (data.header?.links || []).find((l) => l.href)?.href || null,
  };
}

async function fetchBoxScore(league, eventId) {
  if (!LEAGUES[league] || !/^\d{1,15}$/.test(String(eventId))) throw new Error('bad game');
  const key = `${league}:${eventId}`;
  const hit = boxCache.get(key);
  if (hit && Date.now() - hit.at < (hit.value.state === 'post' ? BOX_MS_FINAL : BOX_MS_LIVE)) return hit.value;
  const data = await getJson(`${ESPN}/${LEAGUES[league].path}/summary?event=${eventId}`);
  const value = parseBoxScore(data, league);
  if (boxCache.size > 200) boxCache.clear();
  boxCache.set(key, { at: Date.now(), value });
  return value;
}

module.exports = { LEAGUES, fetchBoxScore, parseBoxScore, DEFAULT_TEAMS, fetchGames, toGame, searchTeams, leagueTeams };

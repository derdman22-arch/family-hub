const { getJson } = require('./http');

// Team schedules from ESPN's public JSON (the same feed espn.com's pages use).
// It's free and needs no key, but it isn't an official, documented API, so it
// could change without notice; the digest just shows no games if it does.
const TEAMS = [
  { team: 'Buccaneers', league: 'NFL', path: 'football/nfl', id: 'tb' },
  { team: 'Lightning',  league: 'NHL', path: 'hockey/nhl',   id: 'tb' },
  { team: 'Magic',      league: 'NBA', path: 'basketball/nba', id: 'orl' },
  { team: 'Rays',       league: 'MLB', path: 'baseball/mlb', id: 'tb' },
];

const DAY = 24 * 3600 * 1000;
const scoreOf = (c) => (c?.score && typeof c.score === 'object' ? c.score.displayValue : c?.score);

function toGame(team, event) {
  const comp = event.competitions?.[0];
  if (!comp) return null;
  const us = comp.competitors?.find((c) => c.team?.abbreviation?.toLowerCase() === team.id
    || c.team?.displayName?.endsWith(team.team));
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
    team: team.team,
    league: team.league,
    opponent: them.team?.displayName || them.team?.shortDisplayName || 'TBD',
    home: us.homeAway === 'home',
    date: new Date(comp.date || event.date),
    state,
    result,
    broadcast: comp.broadcasts?.[0]?.media?.shortName || null,
    link: event.links?.find((l) => l.href)?.href || null,
  };
}

// Games played in the last 3 days and games in the next 7, across all teams
async function fetchGamesUncached(now = new Date()) {
  const results = await Promise.allSettled(TEAMS.map(async (t) => {
    const data = await getJson(`https://site.api.espn.com/apis/site/v2/sports/${t.path}/teams/${t.id}/schedule`);
    return (data.events || []).map((e) => toGame(t, e)).filter(Boolean);
  }));
  const recent = [];
  const upcoming = [];
  const errors = [];
  results.forEach((r, i) => {
    if (r.status !== 'fulfilled') {
      errors.push(`${TEAMS[i].team} schedule: ${r.reason.message}`);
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

// Looked up live when the page opens, cached 15 minutes
const CACHE_MS = 15 * 60 * 1000;
let cache = null;
async function fetchGames() {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.value;
  const value = await fetchGamesUncached();
  if (value.errors.length < TEAMS.length) cache = { at: Date.now(), value };
  return value;
}

module.exports = { TEAMS, fetchGames, toGame };

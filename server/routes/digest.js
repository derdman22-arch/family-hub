const crypto = require('crypto');
const express = require('express');
const Digest = require('../models/Digest');
const DigestItem = require('../models/DigestItem');
const WatchItem = require('../models/WatchItem');
const { notifyOthers } = require('../lib/push');
const User = require('../models/User');
const { calendarFetch } = require('../lib/google');
const requireAuth = require('../middleware/auth');
const { getForecast } = require('../lib/digest/weather');
const { fetchGames, fetchBoxScore, searchTeams, leagueTeams, LEAGUES, DEFAULT_TEAMS } = require('../lib/digest/sports');
const DigestPrefs = require('../models/DigestPrefs');

const router = express.Router();
const { CATEGORIES } = DigestItem;

// ── Posting (the scheduled digest agent) ─────────────────────────────────────

// The agent sends `Authorization: Bearer <DIGEST_INGEST_TOKEN>`. Without the
// variable set, posting is off.
function requireIngestToken(req, res, next) {
  const expected = process.env.DIGEST_INGEST_TOKEN;
  if (!expected) return res.status(503).json({ error: 'Digest posting is not set up' });
  const given = String(req.headers.authorization || '').replace(/^Bearer /, '');
  const a = crypto.createHash('sha256').update(given).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  if (!given || !crypto.timingSafeEqual(a, b)) return res.status(401).json({ error: 'Invalid digest token' });
  next();
}

const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const isDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

// Checks the posted digest and returns { digest, items } or { error }
function validate(body) {
  if (!body || typeof body !== 'object') return { error: 'Expected a JSON object' };
  const date = str(body.date, 10);
  if (!isDay(date)) return { error: 'date must be YYYY-MM-DD' };
  if (!Array.isArray(body.items) || body.items.length === 0) return { error: 'items must be a non-empty array' };
  if (body.items.length > 40) return { error: 'At most 40 items' };

  const items = [];
  const seen = new Set();
  const usedUrls = new Set();
  const skipped = [];
  for (const [i, raw] of body.items.entries()) {
    const url = str(raw?.url, 1000);
    let parsed;
    try { parsed = new URL(url); } catch { return { error: `items[${i}].url is not a valid URL` }; }
    if (!['http:', 'https:'].includes(parsed.protocol)) return { error: `items[${i}].url must be http(s)` };
    const title = str(raw.title, 200);
    if (!title) return { error: `items[${i}].title is required` };
    const category = CATEGORIES.includes(raw.category) ? raw.category : 'news';
    const publishedAt = raw.publishedAt && !Number.isNaN(Date.parse(raw.publishedAt)) ? new Date(raw.publishedAt) : null;
    if (raw.eventDate != null && !isDay(raw.eventDate)) return { error: `items[${i}].eventDate must be YYYY-MM-DD` };
    if (raw.eventEndDate != null && !isDay(raw.eventEndDate)) return { error: `items[${i}].eventEndDate must be YYYY-MM-DD` };
    // Two stories can share a page (a city news page listing several road
    // closures). Keep both: give the second its own #fragment so each saves.
    // Only an exact repeat (same link and title) is skipped, and reported.
    const key = `${parsed.href}\n${title.toLowerCase()}`;
    if (seen.has(key)) { skipped.push(title); continue; }
    seen.add(key);
    while (usedUrls.has(parsed.href)) {
      const base = parsed.hash ? `${parsed.hash.slice(1)}-` : '';
      parsed.hash = `${base}item-${i + 1}`;
    }
    usedUrls.add(parsed.href);
    items.push({
      date, url: parsed.href, title, category, publishedAt, order: items.length,
      source: str(raw.source, 80) || parsed.hostname.replace(/^www\./, ''),
      summary: str(raw.summary, 400),
      eventDate: raw.eventDate || null,
      eventEndDate: raw.eventDate && raw.eventEndDate > raw.eventDate ? raw.eventEndDate : null,
      eventTime: raw.eventDate ? str(raw.eventTime, 40) : '',
      venue: raw.eventDate ? str(raw.venue, 120) : '',
      nearHome: raw.nearHome === true,
      weekendPick: raw.weekendPick === true,
      watchId: typeof raw.watchId === 'string' && /^[a-f0-9]{24}$/.test(raw.watchId) ? raw.watchId : null,
    });
  }
  const quoteText = str(body.quote?.text, 300);
  return {
    digest: {
      date,
      intro: str(body.intro, 600),
      postedBy: str(body.postedBy, 60) || 'digest agent',
      quote: quoteText ? { text: quoteText, author: str(body.quote.author, 80) } : null,
      joke: str(body.joke, 300),
    },
    items,
    skipped,
  };
}

// One push for any watch-list matches not announced before
async function alertWatchMatches(matches, watched) {
  const fresh = matches.filter((i) => !watched.get(i.watchId).alertedUrls.includes(i.url));
  if (!fresh.length) return;
  for (const [id, w] of watched) {
    const urls = fresh.filter((i) => i.watchId === id).map((i) => i.url);
    if (urls.length) {
      await WatchItem.updateOne({ _id: id }, {
        $set: { lastMatchAt: new Date(), alertedUrls: [...w.alertedUrls, ...urls].slice(-100) },
      });
    }
  }
  const first = fresh[0];
  const topic = watched.get(first.watchId).text;
  notifyOthers(null, {
    title: `Watch list: ${topic}`,
    body: fresh.length === 1 ? first.title : `${first.title} (+${fresh.length - 1} more)`,
    url: '/digest',
  });
}

// GET /api/digest/watch/agent — the watch list, for the digest agent
// GET /api/digest/agent/instructions — the scheduled task reads its full
// instructions (server/digest-agent.md) here at the start of every run, so
// changing that file and deploying changes the next run without touching the task.
const AGENT_DOC = require('path').join(__dirname, '..', 'digest-agent.md');
router.get('/agent/instructions', requireIngestToken, (req, res) => {
  require('fs').readFile(AGENT_DOC, 'utf8', (err, text) => {
    if (err) return res.status(500).json({ error: 'Instructions are missing on the server' });
    res.type('text/markdown').send(text);
  });
});

router.get('/watch/agent', requireIngestToken, async (req, res) => {
  const list = await WatchItem.find({}, 'text').sort({ createdAt: 1 }).lean();
  res.json(list.map((w) => ({ id: w._id, text: w.text })));
});

// St. Pete's UTC offset on a given day, e.g. "-05:00" (handles daylight saving)
function easternOffset(day) {
  const name = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', timeZoneName: 'longOffset' })
    .formatToParts(new Date(`${day}T12:00:00Z`)).find((p) => p.type === 'timeZoneName').value; // "GMT-05:00"
  return name.replace('GMT', '') || '+00:00';
}

// GET /api/digest/agent/busy?from=YYYY-MM-DD&to=YYYY-MM-DD — when the family
// calendar is busy (start and end only, no titles), so the agent can fit
// weekend picks into free time. Read with a family member's Google access.
router.get('/agent/busy', requireIngestToken, async (req, res) => {
  const { from, to } = req.query;
  if (!isDay(from) || !isDay(to) || to < from) return res.status(400).json({ error: 'from and to must be YYYY-MM-DD' });
  try {
    const user = await User.findOne({ googleRefreshToken: { $exists: true } }, '_id');
    if (!user) return res.status(503).json({ error: 'No family member has calendar access' });
    const calendarId = encodeURIComponent((process.env.GOOGLE_CALENDAR_ID || 'primary').trim().replace(/^["']|["']$/g, ''));
    const params = new URLSearchParams({
      timeMin: `${from}T00:00:00${easternOffset(from)}`,
      timeMax: `${to}T23:59:59${easternOffset(to)}`,
      singleEvents: 'true',
      orderBy: 'startTime',
      maxResults: '100',
    });
    const resp = await calendarFetch(user._id.toString(), `/calendars/${calendarId}/events?${params}`);
    if (!resp.ok) return res.status(502).json({ error: `Calendar answered ${resp.status}` });
    const data = await resp.json();
    res.json((data.items || [])
      .filter((ev) => ev.transparency !== 'transparent')
      .map((ev) => ({
        allDay: !!ev.start.date,
        start: ev.start.dateTime || ev.start.date,
        end: ev.end.dateTime || ev.end.date,
      })));
  } catch (err) {
    console.error('Digest busy lookup failed:', err.message);
    res.status(502).json({ error: 'Could not read the calendar' });
  }
});

// POST /api/digest/ingest — save (or replace) one day's digest
router.post('/ingest', requireIngestToken, async (req, res) => {
  const { digest, items, skipped, error } = validate(req.body);
  if (error) return res.status(400).json({ error });
  try {
    const watched = new Map((await WatchItem.find({}, 'text alertedUrls')).map((w) => [w._id.toString(), w]));
    for (const item of items) if (item.watchId && !watched.has(item.watchId)) item.watchId = null;
    await Digest.findOneAndUpdate({ date: digest.date }, digest, { upsert: true });
    await DigestItem.deleteMany({ date: digest.date });
    await DigestItem.insertMany(items);
    await alertWatchMatches(items.filter((i) => i.watchId), watched);
    res.status(201).json({
      date: digest.date,
      received: req.body.items.length,
      saved: items.length,
      skippedDuplicates: skipped,
      watchMatches: items.filter((i) => i.watchId).length,
    });
  } catch (err) {
    console.error('Digest ingest failed:', err);
    res.status(500).json({ error: 'Failed to save the digest' });
  }
});

// ── Reading (signed-in family members) ───────────────────────────────────────

// GET /api/digest — the newest digest with its stories
router.get('/', requireAuth, async (req, res) => {
  try {
    const digest = await Digest.findOne().sort({ date: -1 }).lean();
    if (!digest) return res.json(null);
    const fields = 'url source title summary category publishedAt eventDate eventEndDate eventTime venue nearHome watchId weekendPick';
    let items = await DigestItem.find({ date: digest.date }, fields).sort({ order: 1 }).lean();
    // Thursday's weekend picks stay on the page through Sunday
    if (!items.some((i) => i.weekendPick)) {
      const since = new Date(`${digest.date}T12:00:00Z`);
      since.setUTCDate(since.getUTCDate() - 3);
      const latest = await DigestItem.findOne({ weekendPick: true, date: { $gte: since.toISOString().slice(0, 10) } }, 'date').sort({ date: -1 });
      if (latest) {
        const picks = await DigestItem.find({ weekendPick: true, date: latest.date }, fields).sort({ order: 1 }).lean();
        const seen = new Set(items.map((i) => i.url));
        items = items.concat(picks.filter((p) => !seen.has(p.url)));
      }
    }
    res.json({ ...digest, items });
  } catch {
    res.status(500).json({ error: 'Failed to load the digest' });
  }
});

// ── Run now (signed-in family members) ───────────────────────────────────────
// The morning task can also be started from the app. The task has an API
// trigger in Claude Code; its fire URL and token live in DIGEST_RUN_URL and
// DIGEST_RUN_TOKEN on the server and never reach the browser. One run per
// 20 minutes: a run takes several minutes and each one uses Claude usage.

const RUN_COOLDOWN_MS = 20 * 60 * 1000;
let lastRun = null; // { at: Date, by: name }

function runConfig() {
  // Pasted values often carry spaces, quotes or a "Bearer " prefix; tidy them.
  const clean = (v) => (v || '').trim().replace(/^["']|["']$/g, '').trim();
  let url = clean(process.env.DIGEST_RUN_URL);
  const token = clean(process.env.DIGEST_RUN_TOKEN).replace(/^Bearer\s+/i, '');
  if (!url || !token) return null;
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' || u.hostname !== 'api.anthropic.com') return null;
    // The fire endpoint is .../routines/<trig_id>/fire; add /fire if it was left off.
    u.pathname = u.pathname.replace(/\/+$/, '');
    if (/\/routines\/trig_[A-Za-z0-9]+$/.test(u.pathname)) u.pathname += '/fire';
    url = u.toString();
  } catch {
    return null;
  }
  return { url, token };
}

const runStatus = () => ({
  available: Boolean(runConfig()),
  lastRunAt: lastRun?.at || null,
  lastRunBy: lastRun?.by || null,
  nextRunAllowedAt: lastRun ? new Date(lastRun.at.getTime() + RUN_COOLDOWN_MS) : null,
});

router.get('/run', requireAuth, (req, res) => res.json(runStatus()));

router.post('/run', requireAuth, async (req, res) => {
  const cfg = runConfig();
  if (!cfg) return res.status(503).json({ error: 'Running the digest from the app isn\'t set up yet' });
  if (lastRun && Date.now() - lastRun.at.getTime() < RUN_COOLDOWN_MS) {
    return res.status(429).json({ error: 'The digest was just started. Give it a few minutes.', ...runStatus() });
  }
  const startedAt = new Date();
  try {
    const resp = await fetch(cfg.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        'anthropic-version': '2026-10-21',
        'anthropic-beta': 'experimental-cc-routine-2026-04-01',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ text: 'Run requested from the Family Hub app. Do the normal morning digest for today.' }),
      signal: AbortSignal.timeout(20000),
    });
    if (!resp.ok) {
      const data = await resp.json().catch(() => ({}));
      const detail = String(data?.error?.message || '').slice(0, 200);
      console.error('digest run failed', resp.status, data?.error?.type, detail, cfg.url.replace(/trig_\w+/, 'trig_…'));
      const msg = resp.status === 429
        ? 'Too many runs this hour. Try again later.'
        : `Couldn't start the digest (${resp.status}${detail ? `: ${detail}` : ''})`;
      return res.status(502).json({ error: msg });
    }
    const who = await User.findById(req.user.userId, 'name').lean().catch(() => null);
    lastRun = { at: startedAt, by: who?.name || null };
    res.status(202).json(runStatus());
  } catch (err) {
    console.error('digest run failed', err.message);
    res.status(502).json({ error: 'Couldn\'t reach Claude to start the digest' });
  }
});

// ── Watch list (signed-in family members) ────────────────────────────────────

const watchJson = (w) => ({ id: w._id, text: w.text, addedBy: w.createdBy?.username || null, lastMatchAt: w.lastMatchAt });

// GET /api/digest/watch
router.get('/watch', requireAuth, async (req, res) => {
  try {
    res.json((await WatchItem.find().sort({ createdAt: 1 })).map(watchJson));
  } catch {
    res.status(500).json({ error: 'Failed to load the watch list' });
  }
});

// POST /api/digest/watch { text }
router.post('/watch', requireAuth, async (req, res) => {
  const text = str(req.body?.text, 120);
  if (!text) return res.status(400).json({ error: 'Type something to watch for' });
  try {
    if (await WatchItem.countDocuments() >= 25) return res.status(400).json({ error: 'The watch list holds up to 25 entries' });
    const w = await WatchItem.create({ text, createdBy: { userId: req.user.userId, username: req.user.name || req.user.email } });
    res.status(201).json(watchJson(w));
  } catch {
    res.status(500).json({ error: 'Failed to add to the watch list' });
  }
});

// DELETE /api/digest/watch/:id
router.delete('/watch/:id', requireAuth, async (req, res) => {
  try {
    await WatchItem.deleteOne({ _id: req.params.id });
    res.status(204).end();
  } catch {
    res.status(400).json({ error: 'Failed to remove it' });
  }
});

// GET /api/digest/weather — live St. Pete forecast
router.get('/weather', requireAuth, async (req, res) => {
  try {
    res.json(await getForecast());
  } catch (err) {
    res.status(502).json({ error: `Weather is unavailable: ${err.message}` });
  }
});

// GET /api/digest/sports — recent results and upcoming games, live
// The family's followed teams (created with the Tampa Bay defaults)
async function familyPrefs() {
  return DigestPrefs.findOneAndUpdate(
    { key: 'family' },
    { $setOnInsert: { key: 'family', teams: DEFAULT_TEAMS } },
    { upsert: true, new: true }
  );
}

const teamJson = (t) => ({
  id: `${t.league}:${t.espnId}`, league: t.league, leagueLabel: LEAGUES[t.league]?.label || t.league,
  espnId: t.espnId, abbr: t.abbr, name: t.name, shortName: t.shortName, logo: t.logo,
});

router.get('/sports', requireAuth, async (req, res) => {
  try {
    const prefs = await familyPrefs();
    const { recent, upcoming } = await fetchGames(prefs.teams.map((t) => t.toObject()));
    res.json({ teams: prefs.teams.map(teamJson), recent, upcoming });
  } catch (err) {
    res.status(502).json({ error: `Scores are unavailable: ${err.message}` });
  }
});

// GET /api/digest/sports/boxscore?league=nfl&event=401873098
router.get('/sports/boxscore', requireAuth, async (req, res) => {
  try {
    res.json(await fetchBoxScore(String(req.query.league || ''), String(req.query.event || '')));
  } catch (err) {
    res.status(err.message === 'bad game' ? 400 : 502).json({ error: 'The box score is unavailable right now' });
  }
});

// GET /api/digest/teams/search?q=patriots — teams to add, from ESPN's lists
router.get('/teams/search', requireAuth, async (req, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 60) : '';
    res.json((await searchTeams(q)).map(teamJson));
  } catch {
    res.status(502).json({ error: 'Team search is unavailable right now' });
  }
});

const MAX_TEAMS = 12;

// POST /api/digest/teams { league, espnId } — follow a team. The name and
// logo come from ESPN's own list, not from the request.
router.post('/teams', requireAuth, async (req, res) => {
  const { league, espnId } = req.body || {};
  if (typeof league !== 'string' || !LEAGUES[league] || typeof espnId !== 'string' || !/^[A-Za-z0-9]{1,12}$/.test(espnId)) {
    return res.status(400).json({ error: 'Pick a team from the list' });
  }
  try {
    const prefs = await familyPrefs();
    if (prefs.teams.some((t) => t.league === league && t.espnId === espnId)) return res.json(prefs.teams.map(teamJson));
    if (prefs.teams.length >= MAX_TEAMS) return res.status(400).json({ error: `You can follow up to ${MAX_TEAMS} teams` });
    let team;
    try {
      team = (await leagueTeams(league)).find((t) => t.espnId === espnId);
    } catch {
      return res.status(502).json({ error: 'Couldn\'t reach ESPN to add the team. Try again shortly.' });
    }
    if (!team) return res.status(404).json({ error: 'Team not found' });
    const { location, ...fields } = team;
    prefs.teams.push(fields);
    await prefs.save();
    res.status(201).json(prefs.teams.map(teamJson));
  } catch {
    res.status(500).json({ error: 'Failed to add the team' });
  }
});

// DELETE /api/digest/teams/:id — id is "league:espnId"
router.delete('/teams/:id', requireAuth, async (req, res) => {
  const [league, espnId] = String(req.params.id).split(':');
  try {
    const prefs = await familyPrefs();
    prefs.teams = prefs.teams.filter((t) => !(t.league === league && t.espnId === espnId));
    await prefs.save();
    res.json(prefs.teams.map(teamJson));
  } catch {
    res.status(500).json({ error: 'Failed to remove the team' });
  }
});

module.exports = router;
module.exports.validate = validate;

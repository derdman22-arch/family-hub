const crypto = require('crypto');
const express = require('express');
const Digest = require('../models/Digest');
const DigestItem = require('../models/DigestItem');
const WatchItem = require('../models/WatchItem');
const { notifyOthers } = require('../lib/push');
const requireAuth = require('../middleware/auth');
const { getForecast } = require('../lib/digest/weather');
const { fetchGames } = require('../lib/digest/sports');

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
  if (body.items.length > 30) return { error: 'At most 30 items' };

  const items = [];
  const seen = new Set();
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
    if (seen.has(parsed.href)) continue;
    seen.add(parsed.href);
    items.push({
      date, url: parsed.href, title, category, publishedAt, order: items.length,
      source: str(raw.source, 80) || parsed.hostname.replace(/^www\./, ''),
      summary: str(raw.summary, 400),
      eventDate: raw.eventDate || null,
      eventEndDate: raw.eventDate && raw.eventEndDate > raw.eventDate ? raw.eventEndDate : null,
      eventTime: raw.eventDate ? str(raw.eventTime, 40) : '',
      venue: raw.eventDate ? str(raw.venue, 120) : '',
      nearHome: raw.nearHome === true,
      watchId: typeof raw.watchId === 'string' && /^[a-f0-9]{24}$/.test(raw.watchId) ? raw.watchId : null,
    });
  }
  return { digest: { date, intro: str(body.intro, 600), postedBy: str(body.postedBy, 60) || 'digest agent' }, items };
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
router.get('/watch/agent', requireIngestToken, async (req, res) => {
  const list = await WatchItem.find({}, 'text').sort({ createdAt: 1 }).lean();
  res.json(list.map((w) => ({ id: w._id, text: w.text })));
});

// POST /api/digest/ingest — save (or replace) one day's digest
router.post('/ingest', requireIngestToken, async (req, res) => {
  const { digest, items, error } = validate(req.body);
  if (error) return res.status(400).json({ error });
  try {
    const watched = new Map((await WatchItem.find({}, 'text alertedUrls')).map((w) => [w._id.toString(), w]));
    for (const item of items) if (item.watchId && !watched.has(item.watchId)) item.watchId = null;
    await Digest.findOneAndUpdate({ date: digest.date }, digest, { upsert: true });
    await DigestItem.deleteMany({ date: digest.date });
    await DigestItem.insertMany(items);
    await alertWatchMatches(items.filter((i) => i.watchId), watched);
    res.status(201).json({ date: digest.date, saved: items.length, watchMatches: items.filter((i) => i.watchId).length });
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
    const items = await DigestItem.find({ date: digest.date }, 'url source title summary category publishedAt eventDate eventEndDate eventTime venue nearHome watchId')
      .sort({ order: 1 }).lean();
    res.json({ ...digest, items });
  } catch {
    res.status(500).json({ error: 'Failed to load the digest' });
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
router.get('/sports', requireAuth, async (req, res) => {
  try {
    const { recent, upcoming } = await fetchGames();
    res.json({ recent, upcoming });
  } catch (err) {
    res.status(502).json({ error: `Scores are unavailable: ${err.message}` });
  }
});

module.exports = router;
module.exports.validate = validate;

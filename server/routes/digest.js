const crypto = require('crypto');
const express = require('express');
const Digest = require('../models/Digest');
const DigestItem = require('../models/DigestItem');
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
    });
  }
  return { digest: { date, intro: str(body.intro, 600), postedBy: str(body.postedBy, 60) || 'digest agent' }, items };
}

// POST /api/digest/ingest — save (or replace) one day's digest
router.post('/ingest', requireIngestToken, async (req, res) => {
  const { digest, items, error } = validate(req.body);
  if (error) return res.status(400).json({ error });
  try {
    await Digest.findOneAndUpdate({ date: digest.date }, digest, { upsert: true });
    await DigestItem.deleteMany({ date: digest.date });
    await DigestItem.insertMany(items);
    res.status(201).json({ date: digest.date, saved: items.length });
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
    const items = await DigestItem.find({ date: digest.date }, 'url source title summary category publishedAt eventDate eventEndDate eventTime venue nearHome')
      .sort({ order: 1 }).lean();
    res.json({ ...digest, items });
  } catch {
    res.status(500).json({ error: 'Failed to load the digest' });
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

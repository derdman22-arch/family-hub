const express = require('express');
const Digest = require('../models/Digest');
const DigestItem = require('../models/DigestItem');
const requireAuth = require('../middleware/auth');
const { collectDigest } = require('../lib/digest/collect');
const { getForecast } = require('../lib/digest/weather');

const router = express.Router();
router.use(requireAuth);

const ITEM_FIELDS = 'url source title teaser summary category imageUrl publishedAt';

// GET /api/digest — the newest digest with its stories
router.get('/', async (req, res) => {
  try {
    const digest = await Digest.findOne().sort({ date: -1 }).lean();
    if (!digest) return res.json(null);
    const items = await DigestItem.find({ featuredOn: digest.date }, ITEM_FIELDS).sort({ publishedAt: -1 }).lean();
    res.json({ ...digest, items });
  } catch {
    res.status(500).json({ error: 'Failed to load the digest' });
  }
});

// GET /api/digest/weather — live St. Pete forecast
router.get('/weather', async (req, res) => {
  try {
    res.json(await getForecast());
  } catch (err) {
    res.status(502).json({ error: `Weather is unavailable: ${err.message}` });
  }
});

// POST /api/digest/refresh — run today's collection now. At most every 10 minutes.
let lastManualRun = 0;
router.post('/refresh', async (req, res) => {
  if (Date.now() - lastManualRun < 10 * 60 * 1000) {
    return res.status(429).json({ error: 'The digest was refreshed a few minutes ago. Try again later.' });
  }
  lastManualRun = Date.now();
  try {
    await collectDigest();
    res.status(204).end();
  } catch (err) {
    console.error('Digest refresh failed:', err);
    res.status(500).json({ error: 'Failed to refresh the digest' });
  }
});

module.exports = router;

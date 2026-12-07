// Runs the Daily Digest collection once, by hand or from a cron job:
//   node server/scripts/collectDigest.js
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const { collectDigest } = require('../lib/digest/collect');

connectDB()
  .then(collectDigest)
  .then((d) => console.log(`Wrote digest for ${d.date}${d.sourceErrors.length ? `; problems: ${d.sourceErrors.join(' | ')}` : ''}`))
  .catch((err) => { console.error(err); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());

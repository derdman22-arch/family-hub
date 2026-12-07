const Digest = require('../../models/Digest');
const DigestPrefs = require('../../models/DigestPrefs');
const { notifyOthers } = require('../push');
const { DEFAULT_TEAMS } = require('./sports');

// The morning digest task runs at 5:41 AM Eastern and usually posts by 6:15.
// If today's digest still isn't saved by 7:40, push one alert so the family
// knows (and can tap "Run digest now"). Checked every 10 minutes; the date of
// the last alert is stored so a server restart doesn't alert twice.
// 7:40, so the 7:30 morning heads-up (lib/morning.js) normally carries this
// news and claims the alert first; this check is the fallback.
const ALERT_AFTER = 7 * 60 + 40; // minutes after midnight, Eastern
const CHECK_EVERY_MS = 10 * 60 * 1000;

function easternNow(now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now).map((p) => [p.type, p.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

async function checkDigestArrived(now = new Date()) {
  const { date, minutes } = easternNow(now);
  if (minutes < ALERT_AFTER) return 'too early';
  if (await Digest.exists({ date })) return 'arrived';
  const prefs = await DigestPrefs.findOne({ key: 'family' });
  if (prefs?.missedAlertFor === date) return 'already alerted';
  // Claim today's alert first, so two checks can't both send it
  try {
    await DigestPrefs.findOneAndUpdate(
      { key: 'family', missedAlertFor: { $ne: date } },
      { $set: { missedAlertFor: date }, $setOnInsert: { teams: DEFAULT_TEAMS } },
      { upsert: true, new: true }
    );
  } catch (err) {
    if (err.code === 11000) return 'already alerted'; // the document already says today
    throw err;
  }
  await notifyOthers(null, {
    title: "Today's digest didn't arrive",
    body: "The morning St. Pete digest hasn't posted. Open the Digest and tap Run digest now.",
    url: '/digest',
  });
  return 'alerted';
}

function startDigestWatchdog() {
  const tick = () => checkDigestArrived().catch((err) => console.error('digest watchdog:', err.message));
  setTimeout(tick, 60 * 1000);
  return setInterval(tick, CHECK_EVERY_MS);
}

module.exports = { startDigestWatchdog, checkDigestArrived, easternNow };

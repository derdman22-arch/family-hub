const Digest = require('../../models/Digest');
const { collectDigest, easternDate } = require('./collect');

// Runs the digest once a day, at or after DIGEST_HOUR (0–23, St. Pete time).
// Off unless DIGEST_HOUR is set. It checks every 10 minutes whether today's
// digest exists yet, so a restart or a missed check catches up on its own.
function easternHour(d = new Date()) {
  return Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }).format(d));
}

function startDigestSchedule() {
  const raw = process.env.DIGEST_HOUR;
  if (raw === undefined || raw === '') return;
  const hour = Number(raw);
  if (!Number.isInteger(hour) || hour < 0 || hour > 23) {
    console.error(`DIGEST_HOUR must be 0–23, got "${raw}"; daily digest is off`);
    return;
  }
  const check = async () => {
    try {
      if (easternHour() < hour) return;
      if (await Digest.exists({ date: easternDate() })) return;
      await collectDigest();
    } catch (err) {
      console.error('Daily digest failed:', err.message);
    }
  };
  setTimeout(check, 30 * 1000);
  setInterval(check, 10 * 60 * 1000).unref();
  console.log(`Daily digest scheduled for ${hour}:00 Eastern`);
}

module.exports = { startDigestSchedule };

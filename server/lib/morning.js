const Note = require('../models/Note');
const User = require('../models/User');
const PushSubscription = require('../models/PushSubscription');
const DailyPush = require('../models/DailyPush');
const { calendarFetch } = require('./google');
const { notifyUser } = require('./push');
const Digest = require('../models/Digest');
const DigestPrefs = require('../models/DigestPrefs');
const { easternNow } = require('./digest/watchdog');
const { DEFAULT_TEAMS } = require('./digest/sports');

// The morning heads-up: at 7:30 AM Eastern, each family member with
// notifications on gets one push with today's calendar and what's due, so the
// day is clear without opening the app. Checked every 5 minutes until 10 AM
// (in case the server restarted at 7:30); DailyPush makes sure it's sent once.
// If today's digest hasn't arrived, the heads-up says so and claims the
// digest watchdog's alert (digestprefs.missedAlertFor), so that's one push, not two.

const SEND_AT = 7 * 60 + 30; // minutes after midnight, Eastern
const SEND_UNTIL = 10 * 60;
const CHECK_EVERY_MS = 5 * 60 * 1000;
const TZ = 'America/New_York';
const CALENDAR_ID = (process.env.GOOGLE_CALENDAR_ID || 'primary').trim().replace(/^["']|["']$/g, '');

// Midnight at the start of an Eastern date, as a Date
function easternMidnight(date) {
  const offset = new Intl.DateTimeFormat('en-US', { timeZone: TZ, timeZoneName: 'longOffset' })
    .formatToParts(new Date(`${date}T12:00:00Z`)).find((p) => p.type === 'timeZoneName').value; // "GMT-05:00"
  return new Date(`${date}T00:00:00${offset.replace('GMT', '') || 'Z'}`);
}

const timeOf = (iso) => new Date(iso)
  .toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: TZ })
  .replace(':00', '');

// Today's shared-calendar events, read as the first family member whose
// Google access works. [] if nobody's does.
async function todaysEvents(date, users) {
  const start = easternMidnight(date);
  const params = new URLSearchParams({
    timeMin: start.toISOString(),
    timeMax: new Date(start.getTime() + 24 * 3600 * 1000).toISOString(),
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '50',
  });
  for (const user of users) {
    try {
      const resp = await calendarFetch(user._id.toString(), `/calendars/${encodeURIComponent(CALENDAR_ID)}/events?${params}`);
      if (resp.ok) return (await resp.json()).items || [];
    } catch { /* try the next person */ }
  }
  return [];
}

const DIGEST_MISSING = "Today's digest hasn't arrived: open the Digest and tap Run digest now";

// Claims today's missing-digest alert; true if this call got it
async function claimMissingDigestAlert(date) {
  if (await Digest.exists({ date })) return false;
  try {
    const before = await DigestPrefs.findOneAndUpdate(
      { key: 'family', missedAlertFor: { $ne: date } },
      { $set: { missedAlertFor: date }, $setOnInsert: { teams: DEFAULT_TEAMS } },
      { upsert: true, new: false }
    );
    return before?.missedAlertFor !== date;
  } catch (err) {
    if (err.code === 11000) return false; // the document already says today
    throw err;
  }
}

function summary(events, due, digestMissing = false) {
  const parts = [];
  if (events.length) {
    parts.push(events.slice(0, 4).map((ev) => (ev.start.dateTime
      ? `${timeOf(ev.start.dateTime)} ${ev.summary || 'Event'}`
      : ev.summary || 'All-day event')).join(' · ') + (events.length > 4 ? ` · +${events.length - 4} more` : ''));
  }
  if (due.length) {
    parts.push(`Due: ${due.slice(0, 3).map((n) => n.text).join(', ')}${due.length > 3 ? `, +${due.length - 3} more` : ''}`);
  }
  if (digestMissing) parts.push(DIGEST_MISSING);
  const counts = [
    events.length && `${events.length} event${events.length === 1 ? '' : 's'}`,
    due.length && `${due.length} to-do${due.length === 1 ? '' : 's'} due`,
  ].filter(Boolean).join(', ');
  return { title: counts ? `Your day: ${counts}` : 'Good morning', body: parts.join('. ') };
}

async function sendMorningHeadsUp(now = new Date()) {
  const { date, minutes } = easternNow(now);
  if (minutes < SEND_AT || minutes >= SEND_UNTIL) return 'outside window';

  const subscribed = new Set((await PushSubscription.distinct('userId')).map(String));
  const users = (await User.find({}, '_id name')).filter((u) => subscribed.has(u._id.toString()));
  if (!users.length) return 'nobody subscribed';

  const pending = [];
  for (const u of users) {
    if (!(await DailyPush.exists({ kind: 'morning', date, userId: u._id.toString() }))) pending.push(u);
  }
  if (!pending.length) return 'already sent';

  const events = await todaysEvents(date, pending);
  const digestMissing = await claimMissingDigestAlert(date);
  const endOfToday = new Date(`${date}T12:00:00Z`); // due dates are stored at noon UTC

  let sent = 0;
  for (const u of pending) {
    const userId = u._id.toString();
    // Claim first, so two checks can't both send it
    try {
      await DailyPush.create({ kind: 'morning', date, userId });
    } catch (err) {
      if (err.code === 11000) continue;
      throw err;
    }
    const due = await Note.find({
      completedAt: null,
      dueDate: { $ne: null, $lte: endOfToday },
      $or: [{ assignedTo: userId }, { assignedTo: Note.UNASSIGNED }, { assignedTo: null, 'createdBy.userId': userId }],
    }, 'text dueDate').sort({ dueDate: 1 }).lean();
    if (!events.length && !due.length && !digestMissing) continue; // a clear day needs no notification
    await notifyUser(userId, { ...summary(events, due, digestMissing), url: '/' });
    sent += 1;
  }
  return `sent ${sent}`;
}

function startMorningHeadsUp() {
  const tick = () => sendMorningHeadsUp().catch((err) => console.error('morning heads-up:', err.message));
  setTimeout(tick, 90 * 1000);
  return setInterval(tick, CHECK_EVERY_MS);
}

module.exports = { startMorningHeadsUp, sendMorningHeadsUp, summary, easternMidnight };

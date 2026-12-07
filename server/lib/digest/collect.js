const Digest = require('../../models/Digest');
const DigestItem = require('../../models/DigestItem');
const { fetchFeeds } = require('./feeds');
const { fetchGames } = require('./sports');
const { editDigest } = require('./editor');

const DAY = 24 * 3600 * 1000;

// The digest's day is St. Pete's day, not the server's (Render runs in UTC)
function easternDate(d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(d);
}

let running = null;

// The daily run: collect stories and games, save new stories, have the editor
// pick and summarize the day's best, and write today's Digest. Running it
// again the same day re-does today's picks with anything new.
async function collectDigest() {
  if (running) return running; // one run at a time
  running = (async () => {
    const date = easternDate();
    const [{ items, errors }, games] = await Promise.all([fetchFeeds(), fetchGames()]);
    errors.push(...games.errors);

    // Save stories from the last week we haven't seen (keyed on their link)
    const fresh = items.filter((i) => i.publishedAt > Date.now() - 7 * DAY);
    if (fresh.length) {
      await DigestItem.bulkWrite(fresh.map((i) => ({
        updateOne: {
          filter: { url: i.url },
          update: { $setOnInsert: {
            url: i.url, source: i.source, title: i.title, teaser: i.teaser,
            imageUrl: i.imageUrl, publishedAt: i.publishedAt, category: i.hint,
          } },
          upsert: true,
        },
      })), { ordered: false });
    }

    // Candidates: the last 3 days' stories not featured on an earlier day
    const feedInfo = new Map(items.map((i) => [i.url, i]));
    const saved = await DigestItem.find({
      publishedAt: { $gt: new Date(Date.now() - 3 * DAY) },
      $or: [{ featuredOn: null }, { featuredOn: date }],
    }).sort({ publishedAt: -1 }).limit(60).lean();
    const candidates = saved.map((s) => ({
      ...s,
      hint: feedInfo.get(s.url)?.hint || s.category,
      categories: feedInfo.get(s.url)?.categories || [],
    }));

    const edited = await editDigest(candidates, errors);

    await DigestItem.updateMany({ featuredOn: date }, { featuredOn: null });
    if (edited.picks.length) {
      await DigestItem.bulkWrite(edited.picks.map((p) => ({
        updateOne: {
          filter: { url: p.url },
          update: { featuredOn: date, category: p.category, ...(p.summary && { summary: p.summary }) },
        },
      })));
    }

    const digest = await Digest.findOneAndUpdate(
      { date },
      {
        date,
        intro: edited.intro,
        writtenBy: edited.writtenBy,
        recentGames: games.recent,
        upcomingGames: games.upcoming,
        sourceErrors: errors,
      },
      { upsert: true, new: true }
    );
    console.log(`Digest ${date}: ${fresh.length} stories seen, ${edited.picks.length} picked by ${edited.writtenBy}, ${errors.length} source errors`);
    return digest;
  })();
  try {
    return await running;
  } finally {
    running = null;
  }
}

module.exports = { collectDigest, easternDate };

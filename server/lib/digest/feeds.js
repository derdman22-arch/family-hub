const { XMLParser } = require('fast-xml-parser');
const { getText } = require('./http');

// Local news feeds. Each is a public RSS feed the site publishes for readers
// and apps; we keep the headline, a short teaser and the link, never the full
// article. `hint` is the category to fall back on when nothing else fits.
const FEEDS = [
  { source: 'St. Pete Rising',   url: 'https://feeds.feedburner.com/StPeteRising', hint: 'development' },
  { source: 'St. Pete Catalyst', url: 'https://stpetecatalyst.com/feed/',          hint: 'news' },
  { source: 'I Love the Burg',   url: 'https://ilovetheburg.com/feed/',            hint: 'fun' },
];

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@', textNodeName: '#text' });

const text = (v) => (v == null ? '' : typeof v === 'object' ? String(v['#text'] ?? '') : String(v));
const asArray = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);

// Feed teasers are HTML or long plain text: strip tags and cut to ~300 chars
function teaser(html) {
  const plain = text(html)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&amp;/g, '&').replace(/&#8217;|&rsquo;/g, '’').replace(/&#8216;|&lsquo;/g, '‘')
    .replace(/&#8220;|&ldquo;/g, '“').replace(/&#8221;|&rdquo;/g, '”').replace(/&#8211;|&ndash;/g, '–')
    .replace(/&#8212;|&mdash;/g, '—').replace(/&#8230;|&hellip;/g, '…').replace(/&quot;/g, '"').replace(/&#039;|&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
  if (plain.length <= 300) return plain;
  return `${plain.slice(0, 300).replace(/\s+\S*$/, '')}…`;
}

function imageOf(item) {
  const media = asArray(item['media:content'])[0];
  if (media?.['@url'] && (!media['@medium'] || media['@medium'] === 'image')) return media['@url'];
  const enclosure = asArray(item.enclosure)[0];
  if (enclosure?.['@url'] && String(enclosure['@type'] || '').startsWith('image/')) return enclosure['@url'];
  return null;
}

function parseFeed(xml, feed) {
  const doc = parser.parse(xml);
  const items = asArray(doc?.rss?.channel?.item);
  return items
    .map((item) => ({
      source: feed.source,
      hint: feed.hint,
      url: text(item.link).trim(),
      title: teaser(item.title),
      teaser: teaser(item.description || item['content:encoded']),
      categories: asArray(item.category).map(text),
      imageUrl: imageOf(item),
      publishedAt: new Date(text(item.pubDate)),
    }))
    .filter((i) => i.url.startsWith('http') && i.title && !Number.isNaN(i.publishedAt.getTime()));
}

// Returns { items, errors }: one failing feed doesn't stop the others
async function fetchFeeds() {
  const results = await Promise.allSettled(FEEDS.map(async (f) => parseFeed(await getText(f.url), f)));
  const items = [];
  const errors = [];
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') items.push(...r.value);
    else errors.push(`${FEEDS[i].source}: ${r.reason.message}`);
  });
  return { items, errors };
}

module.exports = { FEEDS, fetchFeeds, parseFeed };

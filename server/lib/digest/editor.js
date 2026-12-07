const Anthropic = require('@anthropic-ai/sdk');

// Picks the day's stories, sorts them into sections and writes the summaries.
// With ANTHROPIC_API_KEY set, Claude does the editing; without it (or if the
// call fails) simple keyword rules do, so the digest always gets written.

const CATEGORIES = ['government', 'food', 'fun', 'development', 'news'];
const MAX_PICKS = 12;

const KEYWORDS = {
  government: /\b(council|mayor|city of|county|commission(er)?s?|vote[sd]?|budget|ordinance|election|school board|zoning|referendum|ballot|legislat\w*|police|fire rescue|permit|tax(es)?|public works|stormwater)\b/i,
  food: /\b(restaurant|caf[eé]|coffee|brewery|brewing|bar|eatery|bakery|taco|pizza|burger|sushi|food|dining|menu|chef|ice cream|bagel|donut|kitchen|grill|tavern|wine|cocktail|scoop shop)\b/i,
  fun: /\b(festival|concert|weekend|things to do|art|theater|theatre|museum|show|parade|market|holiday|party|parties|live music|exhibit|gallery|comedy|film)\b/i,
  development: /\b(tower|condo|development|apartments?|construction|redevelop\w*|gas plant|housing|hotel|groundbreaking|rezon\w*|ferry|transit)\b/i,
};

function ruleCategory(item) {
  const hay = `${item.title} ${(item.categories || []).join(' ')}`;
  for (const cat of ['government', 'food', 'fun', 'development']) {
    if (KEYWORDS[cat].test(hay)) return cat;
  }
  return item.hint || 'news';
}

const isSponsored = (item) => (item.categories || []).some((c) => /sponsor/i.test(c));

// Newest first, then take round-robin across categories so one busy source
// doesn't fill the whole digest
function editWithRules(candidates) {
  const byCat = new Map();
  for (const item of [...candidates].sort((a, b) => b.publishedAt - a.publishedAt)) {
    if (isSponsored(item)) continue;
    const cat = ruleCategory(item);
    if (!byCat.has(cat)) byCat.set(cat, []);
    byCat.get(cat).push(item);
  }
  const picks = [];
  while (picks.length < MAX_PICKS && [...byCat.values()].some((l) => l.length)) {
    for (const cat of CATEGORIES) {
      const next = byCat.get(cat)?.shift();
      if (next && picks.length < MAX_PICKS) picks.push({ url: next.url, category: cat, summary: null });
    }
  }
  return { intro: '', picks, writtenBy: 'rules' };
}

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['intro', 'picks'],
  properties: {
    intro: { type: 'string' },
    picks: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'category', 'summary'],
        properties: {
          id: { type: 'integer' },
          category: { type: 'string', enum: CATEGORIES },
          summary: { type: 'string' },
        },
      },
    },
  },
};

const SYSTEM = `You edit a short daily digest of local news for a household in St. Petersburg, Florida. They read it on a phone over coffee.

From the numbered stories, choose up to ${MAX_PICKS} that matter most to people living in St. Pete. In order of priority:
- local government decisions that affect residents (city council, county, schools, taxes, zoning, roads, storms)
- new restaurants, bars, cafes and shops opening or closing nearby
- fun things to do in the next week or so (events, festivals, shows, markets)
- big development and real estate news
Skip sponsored posts, stories about places far outside Pinellas and Hillsborough counties, and repeats of a story another source already covers (keep the better one).

For each pick, give its id, a category (government, food, fun, development, or news for anything else) and a one-sentence summary of at most 25 words that says what is happening, where and when, in plain words. Don't start summaries with the source name.

Write "intro": two sentences that tell them the day's most useful news. No greeting.`;

async function editWithClaude(candidates) {
  const client = new Anthropic();
  const list = candidates.map((c, i) => `[${i}] ${c.source}, ${c.publishedAt.toISOString().slice(0, 10)}: ${c.title}\n${c.teaser}`).join('\n\n');
  const model = process.env.DIGEST_MODEL || 'claude-opus-5-5';
  const response = await client.messages.create({
    model,
    max_tokens: 16000,
    output_config: { effort: 'low', format: { type: 'json_schema', schema: SCHEMA } },
    system: SYSTEM,
    messages: [{ role: 'user', content: `Today is ${new Date().toDateString()}.\n\n${list}` }],
  });
  if (response.stop_reason !== 'end_turn') throw new Error(`Claude stopped early (${response.stop_reason})`);
  const textBlock = response.content.find((b) => b.type === 'text');
  const out = JSON.parse(textBlock.text);
  const seen = new Set();
  const picks = out.picks
    .filter((p) => candidates[p.id] && !seen.has(p.id) && seen.add(p.id))
    .slice(0, MAX_PICKS)
    .map((p) => ({ url: candidates[p.id].url, category: p.category, summary: p.summary.trim() }));
  return { intro: out.intro.trim(), picks, writtenBy: model };
}

async function editDigest(candidates, errors = []) {
  if (candidates.length === 0) return { intro: '', picks: [], writtenBy: 'rules' };
  if (process.env.ANTHROPIC_API_KEY) {
    try {
      return await editWithClaude(candidates.slice(0, 40));
    } catch (err) {
      errors.push(`Claude editor: ${err.message}; used keyword rules instead`);
    }
  }
  return editWithRules(candidates);
}

module.exports = { editDigest, editWithRules, ruleCategory, CATEGORIES };

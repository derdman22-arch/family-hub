// "You're probably due for…" grocery suggestions, worked out from purchase
// history: every checked-off item counts as one purchase.

const DAY = 24 * 60 * 60 * 1000;
const MIN_PURCHASES = 3; // need at least two gaps to guess a rhythm
const MIN_GAP_DAYS = 2;
const DUE_AT = 0.85;     // suggest once 85% of the usual gap has passed
const MAX_SUGGESTIONS = 12;

// One key per product, so "Milk", "milk " and "Bananas!" match "milk" and
// "banana": lowercase, letters/digits only, and each word made singular.
function singular(word) {
  if (word.length <= 3 || /(ss|us|is)$/.test(word)) return word;
  if (/ies$/.test(word)) return `${word.slice(0, -3)}y`;
  if (/(ches|shes|xes|zes|oes)$/.test(word)) return word.slice(0, -2);
  if (/s$/.test(word)) return word.slice(0, -1);
  return word;
}

function normalize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9%]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map(singular)
    .join(' ');
}

function median(nums) {
  const s = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

// purchases: [{ text, group, checkedAt }] (checked items, any list)
// onList: normalized keys already on the current list (not bought yet)
// skipped: { key: Date } — suggestions someone skipped, hidden until then
function suggest(purchases, { onList = new Set(), skipped = {}, now = new Date() } = {}) {
  const byKey = new Map();
  for (const p of purchases) {
    if (!p.checkedAt) continue;
    const key = normalize(p.text);
    if (!key) continue;
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push({ ...p, at: new Date(p.checkedAt).getTime() });
  }

  const out = [];
  for (const [key, list] of byKey) {
    if (onList.has(key)) continue;
    if (skipped[key] && new Date(skipped[key]) > now) continue;
    list.sort((a, b) => a.at - b.at);
    // Checks within a day of each other are the same shopping trip
    const trips = [];
    for (const p of list) {
      if (!trips.length || p.at - trips[trips.length - 1] >= DAY) trips.push(p.at);
    }
    if (trips.length < MIN_PURCHASES) continue;
    const gaps = trips.slice(1).map((t, i) => (t - trips[i]) / DAY);
    const everyDays = Math.max(MIN_GAP_DAYS, median(gaps));
    const daysSince = (now.getTime() - list[list.length - 1].at) / DAY;
    if (daysSince < everyDays * DUE_AT) continue;
    const latest = list[list.length - 1];
    out.push({
      key,
      text: latest.text.trim(),
      group: latest.group,
      everyDays: Math.round(everyDays),
      daysSince: Math.floor(daysSince),
      lastBought: new Date(latest.at),
      timesBought: trips.length,
      score: daysSince / everyDays,
    });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, MAX_SUGGESTIONS);
}

module.exports = { normalize, suggest };

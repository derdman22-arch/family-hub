// Repeating to-dos: { every: 2, unit: 'month' }. Mirrors server/lib/repeat.js.

export const REPEAT_PRESETS = [
  { label: 'Daily', every: 1, unit: 'day' },
  { label: 'Weekly', every: 1, unit: 'week' },
  { label: 'Every 2 weeks', every: 2, unit: 'week' },
  { label: 'Monthly', every: 1, unit: 'month' },
  { label: 'Every 3 months', every: 3, unit: 'month' },
  { label: 'Yearly', every: 1, unit: 'year' },
];

export const REPEAT_UNITS = ['day', 'week', 'month', 'year'];

export const sameRepeat = (a, b) => !!a && !!b && a.every === b.every && a.unit === b.unit;

// "Weekly", "Every 2 months"
export function repeatLabel(repeat) {
  if (!repeat?.unit) return '';
  const preset = REPEAT_PRESETS.find((p) => sameRepeat(p, repeat));
  if (preset) return preset.label;
  return repeat.every === 1 ? `Every ${repeat.unit}` : `Every ${repeat.every} ${repeat.unit}s`;
}

// "YYYY-MM-DD" plus k repeats, keeping the day of the month where it exists
// (Jan 31 -> Feb 28 -> Mar 31), like the server's next-due-date rule
function stepKey(startKey, repeat, k) {
  const [y, m, d] = startKey.split('-').map(Number);
  const pad = (n) => String(n).padStart(2, '0');
  if (repeat.unit === 'day' || repeat.unit === 'week') {
    const days = repeat.every * k * (repeat.unit === 'week' ? 7 : 1);
    const date = new Date(Date.UTC(y, m - 1, d + days));
    return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
  }
  const months = repeat.every * k * (repeat.unit === 'year' ? 12 : 1);
  const first = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return `${first.getUTCFullYear()}-${pad(first.getUTCMonth() + 1)}-${pad(Math.min(d, last))}`;
}

// Upcoming repeats of a to-do due on `dueKey`: the dates after `afterKey`, up
// to and including `untilKey`. Only the current copy exists on the server; the
// next one is made when it's checked off, so these are a preview.
export function repeatDatesBetween(dueKey, repeat, afterKey, untilKey) {
  if (!dueKey || !repeat?.unit || !(repeat.every >= 1)) return [];
  const out = [];
  for (let k = 1; k < 400; k += 1) {
    const key = stepKey(dueKey, repeat, k);
    if (key > untilKey) break;
    if (key > afterKey) out.push(key);
  }
  return out;
}

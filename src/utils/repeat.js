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

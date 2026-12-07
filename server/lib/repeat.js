// Repeating to-dos. A to-do repeats every N days, weeks, months or years
// (stored as { every, unit }). When one is checked off, the next copy is
// created with the next due date after today.

const UNITS = ['day', 'week', 'month', 'year'];
const MAX_EVERY = 99;

// { every: 2, unit: 'month' } from the request body. undefined = not given,
// null = no repeat, false = invalid.
function parseRepeat(value) {
  if (value === undefined) return undefined;
  if (value === null || value === '') return null;
  if (typeof value !== 'object') return false;
  const every = Number(value.every);
  if (!Number.isInteger(every) || every < 1 || every > MAX_EVERY || !UNITS.includes(value.unit)) return false;
  return { every, unit: value.unit };
}

// "every week", "every 2 months"
function repeatLabel(repeat) {
  if (!repeat) return '';
  return repeat.every === 1 ? `every ${repeat.unit}` : `every ${repeat.every} ${repeat.unit}s`;
}

// Today's date in the family's time zone, at noon UTC (how due dates are stored)
function todayNoonUtc(now = new Date()) {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(now); // YYYY-MM-DD
  return new Date(`${day}T12:00:00Z`);
}

// `start` plus k months, keeping its day of the month where it exists
// (Jan 31 -> Feb 28 -> Mar 31)
function addMonths(start, k) {
  const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + k, 1, 12));
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(start.getUTCDate(), last));
  return d;
}

// The first repeat of `dueDate` (or today, if it had none) that falls after
// today, so checking one off late doesn't create a copy that's already overdue.
function nextDue(dueDate, { every, unit }, now = new Date()) {
  const today = todayNoonUtc(now);
  const start = dueDate ? new Date(dueDate) : today;
  for (let k = every; ; k += every) {
    const next = unit === 'month' ? addMonths(start, k)
      : unit === 'year' ? addMonths(start, 12 * k)
      : new Date(start.getTime() + k * (unit === 'week' ? 7 : 1) * 86400000);
    if (next > today) return next;
  }
}

module.exports = { UNITS, parseRepeat, repeatLabel, nextDue, todayNoonUtc };

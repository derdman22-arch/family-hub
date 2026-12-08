import { useState } from 'react';
import { Section, Panel, SectionLink } from './ui';
import { toDateStr, addDays, dueKey } from '../utils/dates';
import { repeatDatesBetween, repeatLabel } from '../utils/repeat';

// Pieces shared by the Digest page and the Home page

export const dayFromKey = (key) => new Date(`${key}T12:00:00`);
export const fmt = (d, opts) => d.toLocaleDateString('en-US', opts);
export const timeOf = (iso) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(':00', '');

export function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

export function weatherIcon(short = '', isDaytime = true) {
  const s = short.toLowerCase();
  if (/thunder/.test(s)) return '⛈️';
  if (/rain|showers|drizzle/.test(s)) return '🌧️';
  if (/fog|haze/.test(s)) return '🌫️';
  if (/mostly cloudy|cloudy|overcast/.test(s)) return '☁️';
  if (/partly/.test(s)) return isDaytime ? '⛅' : '☁️';
  return isDaytime ? '☀️' : '🌙';
}

export function ago(iso) {
  const hours = (Date.now() - new Date(iso)) / 3600000;
  if (hours < 1) return 'just now';
  if (hours < 24) return `${Math.round(hours)}h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'yesterday' : `${days} days ago`;
}

// "Today", "Tomorrow", or "Sat, Dec 12"
export function relativeDay(key, todayKey) {
  if (key === todayKey) return 'Today';
  if (key === toDateStr(addDays(dayFromKey(todayKey), 1))) return 'Tomorrow';
  return fmt(dayFromKey(key), { weekday: 'short', month: 'short', day: 'numeric' });
}

// Calendar events: first and last day touched (all-day end dates are exclusive)
export const calStart = (ev) => ev.start.date || toDateStr(new Date(ev.start.dateTime));
export const calEnd = (ev) => (ev.start.date
  ? toDateStr(addDays(dayFromKey(ev.end.date), -1))
  : toDateStr(new Date(new Date(ev.end.dateTime).getTime() - 1)));

// ── Building blocks (shared with every page; see components/ui.js) ─────────────

export { Section, Panel } from './ui';

// ── Week at a glance (the family calendar) ───────────────────────────────────

const eventsOn = (events, key) => events
  .filter((ev) => calStart(ev) <= key && key <= calEnd(ev))
  .sort((a, b) => (!!b.start.date - !!a.start.date) || String(a.start.dateTime).localeCompare(String(b.start.dateTime)));

// Open to-dos by the day they're due over the week shown. Overdue ones sit on
// today. A repeating to-do also shows its later repeats in the week as a
// preview (only the current copy exists until it's checked off).
function todosByDay(todos, days) {
  const byDay = Object.fromEntries(days.map((k) => [k, []]));
  const [first, last] = [days[0], days[days.length - 1]];
  for (const t of todos || []) {
    const key = dueKey(t.dueDate);
    if (t.completedAt || !key || key > last) continue;
    const day = key < first ? first : key;
    byDay[day].push({ todo: t, overdue: key < first });
    for (const k of repeatDatesBetween(key, t.repeat, day, last)) byDay[k].push({ todo: t, preview: true });
  }
  for (const k of days) byDay[k].sort((a, b) => (!!a.preview - !!b.preview) || (!!b.overdue - !!a.overdue));
  return byDay;
}

const PERSON_COLORS = ['#3B82F6', '#D97706']; // same as Home and Overview
const OTHER_COLOR = '#6B7280';

function TodoLine({ entry, people, meId, onComplete }) {
  const { todo, overdue, preview } = entry;
  const idx = people.findIndex((p) => p.id === todo.assignedTo);
  const owner = todo.assignedTo == null ? 'Anyone' : todo.assignedTo === meId ? null : (people[idx]?.name || '').split(' ')[0];
  return (
    <li className={`flex items-center gap-2 text-sm ${preview ? 'opacity-60' : ''}`}>
      <span className="w-14 shrink-0 flex items-center gap-1.5">
        {preview || !onComplete ? (
          <span className={`w-5 h-5 rounded-md border-2 ${preview ? 'border-dashed border-gray-600' : 'border-amber-500/70'}`} aria-hidden="true" />
        ) : (
          <button type="button" onClick={() => onComplete(todo)} aria-label={`Mark "${todo.text}" done`}
            className="group -m-2.5 p-2.5">
            <span className="block w-5 h-5 rounded-md border-2 border-amber-500/70 group-hover:border-green-500 group-active:bg-green-600/40" />
          </button>
        )}
        <span className="text-[10px] uppercase tracking-wide text-amber-400/80">Due</span>
      </span>
      <span className="min-w-0 flex-1 flex items-center gap-1.5">
        <span className={`truncate ${preview ? 'text-gray-300' : 'text-amber-100'}`}>{todo.text}</span>
        <span className="inline-block w-2 h-2 shrink-0 rounded-full" style={{ background: PERSON_COLORS[idx] || OTHER_COLOR }} aria-hidden="true" />
        {owner && <span className="shrink-0 text-xs text-gray-400">{owner}</span>}
        {overdue && <span className="shrink-0 text-xs text-red-400">overdue</span>}
        {preview && <span className="shrink-0 text-xs text-violet-300" title={`Repeats ${repeatLabel(todo.repeat).toLowerCase()}`}>↻ repeat</span>}
      </span>
    </li>
  );
}

const whenOn = (ev, key) => (ev.start.date ? 'All day' : calStart(ev) < key ? 'cont.' : timeOf(ev.start.dateTime));

// One line for the collapsed view: what's left today, and the week's count
function WeekSummary({ events, todayKey, days, todoDays }) {
  const now = Date.now();
  const today = eventsOn(events, todayKey).filter((ev) => ev.start.date || new Date(ev.end.dateTime) > now);
  const total = new Set(days.flatMap((key) => eventsOn(events, key).map((ev) => ev.id))).size;
  return (
    <div className="px-4 py-3">
      <p className="text-sm text-gray-100 truncate">
        <span className="text-blue-300 font-medium">Today: </span>
        {today.length === 0
          ? <span className="text-gray-400">nothing else planned</span>
          : today.map((ev) => `${ev.summary || '(No title)'}${ev.start.date ? '' : ` ${timeOf(ev.start.dateTime)}`}`).join(' · ')}
      </p>
      <p className="text-xs text-gray-400 mt-0.5">
        {total} event{total === 1 ? '' : 's'}
        {todoDays && (() => {
          const n = days.reduce((sum, k) => sum + todoDays[k].filter((e) => !e.preview).length, 0);
          const today = todoDays[todayKey].filter((e) => !e.preview).length;
          return <> and {n} to-do{n === 1 ? '' : 's'} due{today > 0 && <span className="text-amber-300"> ({today} today)</span>}</>;
        })()}
        {' '}in the next 7 days
      </p>
    </div>
  );
}

// collapsible: show a Hide/Show toggle; the choice is remembered on this device
// todos (optional): open to-dos to show on the day they're due, styled apart
// from events; people/meId name whose they are; onCompleteTodo checks one off.
export function WeekAtAGlance({
  events, error, todayKey, id = 'week', title = 'Your week', collapsible = false, storageKey = 'fh_week_open',
  todos = null, people = [], meId = null, onCompleteTodo = null,
}) {
  const [open, setOpen] = useState(() => !collapsible || localStorage.getItem(storageKey) !== '0');
  const days = Array.from({ length: 7 }, (_, i) => toDateStr(addDays(dayFromKey(todayKey), i)));
  const todoDays = todos ? todosByDay(todos, days) : null;

  function toggle() {
    setOpen((o) => {
      localStorage.setItem(storageKey, o ? '0' : '1');
      return !o;
    });
  }

  const action = (
    <div className="flex items-center gap-1">
      {collapsible && (
        <button type="button" onClick={toggle} aria-expanded={open} aria-controls={`${id}-body`}
          className="-my-2 px-2 py-2.5 text-xs font-medium text-gray-400 active:text-gray-200 inline-flex items-center gap-1">
          {open ? 'Hide' : 'Show'}
          <svg viewBox="0 0 20 20" className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M5 7.5l5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      )}
      <SectionLink to="/calendar">Open calendar</SectionLink>
    </div>
  );

  return (
    <Section id={id} title={title} icon="🗓️" action={action}>
      <Panel className="divide-y divide-gray-800 overflow-hidden">
        <div id={`${id}-body`}>
          {error && <p className="p-4 text-sm text-gray-400">Couldn't load the calendar: {error}</p>}
          {!error && !events && <div className={open ? 'h-56 animate-pulse' : 'h-16 animate-pulse'} />}
          {!error && events && !open && <WeekSummary events={events} todayKey={todayKey} days={days} todoDays={todoDays} />}
          {!error && events && open && (
            <div className="divide-y divide-gray-800">
              {days.map((key) => {
                const list = eventsOn(events, key);
                const dueList = todoDays ? todoDays[key] : [];
                const isToday = key === todayKey;
                const d = dayFromKey(key);
                return (
                  <div key={key} className={`flex gap-3 px-4 py-2.5 ${isToday ? 'bg-blue-950/40' : ''}`}>
                    <div className="w-11 shrink-0 text-center">
                      <div className={`text-[11px] uppercase tracking-wide ${isToday ? 'text-blue-300' : 'text-gray-400'}`}>
                        {isToday ? 'Today' : fmt(d, { weekday: 'short' })}
                      </div>
                      <div className={`text-lg font-semibold leading-tight ${isToday ? 'text-white' : 'text-gray-300'}`}>{d.getDate()}</div>
                    </div>
                    <ul className="flex-1 min-w-0 self-center space-y-1">
                      {list.length === 0 && dueList.length === 0 && <li className="text-sm text-gray-500">Nothing planned</li>}
                      {list.map((ev) => (
                        <li key={ev.id} className="flex gap-2 text-sm">
                          <span className="w-14 shrink-0 text-gray-400 tabular-nums">{whenOn(ev, key)}</span>
                          <span className="text-gray-100 truncate">{ev.summary || '(No title)'}</span>
                        </li>
                      ))}
                      {dueList.map((entry) => (
                        <TodoLine key={`${entry.todo._id}${entry.preview ? '-r' : ''}`} entry={entry}
                          people={people} meId={meId} onComplete={onCompleteTodo} />
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Panel>
    </Section>
  );
}

// ── Around town (dated events from the digest) ───────────────────────────────

// "Road closure: …" and "City Council: …" titles show the prefix as a badge.
const TAGS = [
  { re: /^road closure:\s*/i, label: 'Road closure', cls: 'bg-amber-500/15 text-amber-300 ring-amber-500/30' },
  { re: /^city council:\s*/i, label: 'City Council', cls: 'bg-sky-500/15 text-sky-300 ring-sky-500/30' },
];

export function ItemTitle({ title }) {
  const tag = TAGS.find((t) => t.re.test(title || ''));
  return (
    <div className="text-[15px] font-medium text-white leading-snug">
      {tag && (
        <span className={`inline-block align-[2px] mr-1.5 px-1.5 py-px rounded-md text-[10px] font-semibold uppercase tracking-wide ring-1 ${tag.cls}`}>{tag.label}</span>
      )}
      {tag ? title.replace(tag.re, '') : title}
    </div>
  );
}

export function EventRow({ item, todayKey }) {
  const d = dayFromKey(item.eventDate);
  const ongoing = item.eventDate < todayKey;
  const when = [
    ongoing ? `Through ${fmt(dayFromKey(item.eventEndDate), { month: 'short', day: 'numeric' })}` : relativeDay(item.eventDate, todayKey),
    item.eventTime,
    item.venue,
  ].filter(Boolean).join(' · ');
  return (
    <li>
      <a href={item.url} target="_blank" rel="noopener noreferrer" className="flex gap-3 px-4 py-3 active:bg-gray-800/60">
        <div className="w-12 h-14 shrink-0 rounded-xl bg-gray-800 flex flex-col items-center justify-center">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-rose-400">{ongoing ? 'Now' : fmt(d, { month: 'short' })}</div>
          <div className="text-xl font-bold text-white leading-none mt-0.5">{ongoing ? '•' : d.getDate()}</div>
        </div>
        <div className="min-w-0">
          <ItemTitle title={item.title} />
          <div className="text-xs text-rose-300/80 mt-0.5">{when}</div>
          {item.summary && <p className="text-sm text-gray-400 mt-1">{item.summary}</p>}
        </div>
      </a>
    </li>
  );
}

// ── News ─────────────────────────────────────────────────────────────────────

export function Story({ item }) {
  return (
    <li>
      <a href={item.url} target="_blank" rel="noopener noreferrer" className="block px-4 py-3 active:bg-gray-800/60">
        <ItemTitle title={item.title} />
        {item.summary && <p className="text-sm text-gray-400 mt-1">{item.summary}</p>}
        <div className="text-xs text-gray-500 mt-1">{item.source}{item.publishedAt ? ` · ${ago(item.publishedAt)}` : ''}</div>
      </a>
    </li>
  );
}


// ── Weather heads-up (rain against outdoor plans) ────────────────────────────
// Calendar events that look outdoors (by words in the title or place) and fall
// in hours the Weather Service gives a 40%+ chance of rain, or storms.

const OUTDOOR = /\b(park|beach|pool|pier|game|games|practice|soccer|baseball|softball|football|tennis|pickleball|golf|run|5k|10k|walk|hike|bike|ride|picnic|bbq|cookout|market|festival|fair|parade|concert|outdoors?|outside|yard|garden|playground|zoo|field|stadium|boat|boating|fishing|kayak|paddle|camping|tailgate|splash|swim|swimming|car wash|lawn|mow|mowing|fireworks|farmers)\b/i;
const RAIN_CHANCE = 40;
const HOUR = 3600 * 1000;

export const looksOutdoor = (ev) => OUTDOOR.test(`${ev.summary || ''} ${ev.location || ''}`);

export function weatherHeadsUp(events, weather, now = new Date()) {
  const hours = (weather?.hours || []).map((h) => ({ ...h, t: new Date(h.start).getTime() }));
  if (!events || !hours.length) return [];
  const lastHour = hours[hours.length - 1].t + HOUR;
  const out = [];
  for (const ev of events) {
    if (!looksOutdoor(ev)) continue;
    let from;
    let to;
    if (ev.start.dateTime) {
      from = new Date(ev.start.dateTime).getTime();
      to = Math.min(new Date(ev.end?.dateTime || ev.start.dateTime).getTime(), from + 4 * HOUR);
      if (to <= from) to = from + HOUR;
    } else {
      // All-day: look at the daytime hours of its first day
      from = dayFromKey(ev.start.date).setHours(8, 0, 0, 0);
      to = from + 12 * HOUR;
    }
    if (to <= now.getTime() || from >= lastHour) continue;
    const span = hours.filter((h) => h.t + HOUR > from && h.t < to);
    if (!span.length) continue;
    const chance = Math.max(...span.map((h) => h.rainChance || 0));
    const storm = span.some((h) => /thunder/i.test(h.short || ''));
    if (chance >= RAIN_CHANCE || storm) out.push({ ev, chance, storm, from });
  }
  return out.sort((a, b) => a.from - b.from);
}

export function WeatherHeadsUp({ events, weather, className = 'mb-7' }) {
  const flagged = weatherHeadsUp(events, weather);
  if (!flagged.length) return null;
  return (
    <div className={`${className} rounded-2xl bg-amber-950/30 border border-amber-900/60 overflow-hidden`}>
      <div className="px-4 pt-3 text-[11px] uppercase tracking-wide text-amber-300">☔ Weather heads-up</div>
      <ul className="divide-y divide-amber-900/40">
        {flagged.slice(0, 4).map(({ ev, chance, storm, from }) => (
          <li key={ev.id || `${ev.summary}${from}`} className="px-4 py-2.5">
            <div className="text-sm text-white">{ev.summary}</div>
            <div className="text-xs text-amber-200/80">
              {fmt(new Date(from), { weekday: 'short' })}{ev.start.dateTime ? ` ${timeOf(ev.start.dateTime)}` : ''}
              {' · '}
              {storm ? `Storms possible${chance ? `, ${chance}% chance of rain` : ''}` : `${chance}% chance of rain`}
            </div>
          </li>
        ))}
      </ul>
      <p className="px-4 pb-3 pt-1 text-[11px] text-amber-200/60">Outdoor plans on your calendar, checked against the National Weather Service hourly forecast.</p>
    </div>
  );
}

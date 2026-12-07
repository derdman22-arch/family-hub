import { Link } from 'react-router-dom';
import { toDateStr, addDays } from '../utils/dates';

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

// ── Building blocks ──────────────────────────────────────────────────────────

export function Section({ id, title, icon, action, children }) {
  return (
    <section id={id} className="scroll-mt-32 mb-7">
      <div className="flex items-baseline justify-between mb-2.5 px-1">
        <h2 className="text-sm font-semibold text-gray-300">
          {icon && <span className="mr-1.5" aria-hidden="true">{icon}</span>}{title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export const Panel = ({ className = '', children }) => (
  <div className={`bg-gray-900 border border-gray-800 rounded-2xl ${className}`}>{children}</div>
);

// ── Week at a glance (the family calendar) ───────────────────────────────────

export function WeekAtAGlance({ events, error, todayKey, id = 'week', title = 'Your week' }) {
  const days = Array.from({ length: 7 }, (_, i) => toDateStr(addDays(dayFromKey(todayKey), i)));
  return (
    <Section id={id} title={title} icon="🗓️"
      action={<Link to="/calendar" className="text-xs text-blue-400">Open calendar</Link>}>
      <Panel className="divide-y divide-gray-800 overflow-hidden">
        {error && <p className="p-4 text-sm text-gray-500">Couldn't load the calendar: {error}</p>}
        {!error && !events && <div className="h-56 animate-pulse" />}
        {!error && events && days.map((key) => {
          const list = events
            .filter((ev) => calStart(ev) <= key && key <= calEnd(ev))
            .sort((a, b) => (!!b.start.date - !!a.start.date) || String(a.start.dateTime).localeCompare(String(b.start.dateTime)));
          const isToday = key === todayKey;
          const d = dayFromKey(key);
          return (
            <div key={key} className={`flex gap-3 px-4 py-2.5 ${isToday ? 'bg-blue-950/40' : ''}`}>
              <div className="w-11 shrink-0 text-center">
                <div className={`text-[11px] uppercase tracking-wide ${isToday ? 'text-blue-300' : 'text-gray-500'}`}>
                  {isToday ? 'Today' : fmt(d, { weekday: 'short' })}
                </div>
                <div className={`text-lg font-semibold leading-tight ${isToday ? 'text-white' : 'text-gray-300'}`}>{d.getDate()}</div>
              </div>
              <ul className="flex-1 min-w-0 self-center space-y-1">
                {list.length === 0 && <li className="text-sm text-gray-600">Nothing planned</li>}
                {list.map((ev) => (
                  <li key={ev.id} className="flex gap-2 text-sm">
                    <span className="w-14 shrink-0 text-gray-500 tabular-nums">
                      {ev.start.date ? 'All day' : calStart(ev) < key ? 'cont.' : timeOf(ev.start.dateTime)}
                    </span>
                    <span className="text-gray-100 truncate">{ev.summary || '(No title)'}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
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

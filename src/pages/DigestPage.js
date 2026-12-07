import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { fetchDigest, fetchWeather, fetchSports } from '../services/digestService';
import { fetchEvents } from '../services/calendarService';
import { useLiveRefresh } from '../hooks/useLiveRefresh';
import { toDateStr, addDays } from '../utils/dates';

// The Digest reads top to bottom like a morning paper: weather, the day's
// rundown, your own week, what's on around town, local teams, then the news.

const NEWS_SECTIONS = [
  { key: 'government',  title: 'City & county',     icon: '🏛️' },
  { key: 'food',        title: 'Food & drink',      icon: '🍽️' },
  { key: 'fun',         title: 'More to do',        icon: '🎉' },
  { key: 'development', title: 'Building & growth', icon: '🏗️' },
  { key: 'news',        title: 'Around town',       icon: '📰' },
];

const TEAM_ICON = { Buccaneers: '🏴‍☠️', Lightning: '⚡', Magic: '🪄', Rays: '⚾' };

// ── Small helpers ────────────────────────────────────────────────────────────

const dayFromKey = (key) => new Date(`${key}T12:00:00`);
const fmt = (d, opts) => d.toLocaleDateString('en-US', opts);
const timeOf = (iso) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(':00', '');

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

function weatherIcon(short = '', isDaytime = true) {
  const s = short.toLowerCase();
  if (/thunder/.test(s)) return '⛈️';
  if (/rain|showers|drizzle/.test(s)) return '🌧️';
  if (/fog|haze/.test(s)) return '🌫️';
  if (/mostly cloudy|cloudy|overcast/.test(s)) return '☁️';
  if (/partly/.test(s)) return isDaytime ? '⛅' : '☁️';
  return isDaytime ? '☀️' : '🌙';
}

function ago(iso) {
  const hours = (Date.now() - new Date(iso)) / 3600000;
  if (hours < 1) return 'just now';
  if (hours < 24) return `${Math.round(hours)}h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'yesterday' : `${days} days ago`;
}

// "Today", "Tomorrow", or "Sat, Dec 12"
function relativeDay(key, todayKey) {
  if (key === todayKey) return 'Today';
  if (key === toDateStr(addDays(dayFromKey(todayKey), 1))) return 'Tomorrow';
  return fmt(dayFromKey(key), { weekday: 'short', month: 'short', day: 'numeric' });
}

// Calendar events: first and last day touched (all-day end dates are exclusive)
const calStart = (ev) => ev.start.date || toDateStr(new Date(ev.start.dateTime));
const calEnd = (ev) => (ev.start.date
  ? toDateStr(addDays(dayFromKey(ev.end.date), -1))
  : toDateStr(new Date(new Date(ev.end.dateTime).getTime() - 1)));

// ── Building blocks ──────────────────────────────────────────────────────────

function Section({ id, title, icon, action, children }) {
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

const Panel = ({ className = '', children }) => (
  <div className={`bg-gray-900 border border-gray-800 rounded-2xl ${className}`}>{children}</div>
);

function JumpBar({ links }) {
  return (
    <nav
      aria-label="Digest sections"
      className="sticky top-[calc(3.5rem_+_env(safe-area-inset-top))] z-30 -mx-4 px-4 py-2 mb-4 bg-gray-950/90 backdrop-blur border-b border-gray-900"
    >
      <div className="flex gap-2 overflow-x-auto no-scrollbar">
        {links.map((l) => (
          <a key={l.id} href={`#${l.id}`} className="shrink-0 px-3 py-1.5 rounded-full bg-gray-900 border border-gray-800 text-xs font-medium text-gray-300 active:bg-gray-800">
            {l.label}
          </a>
        ))}
      </div>
    </nav>
  );
}

// ── Weather ──────────────────────────────────────────────────────────────────

function dailyHighsLows(periods) {
  const days = [];
  periods.forEach((p, i) => {
    if (!p.isDaytime) return;
    const night = periods[i + 1] && !periods[i + 1].isDaytime ? periods[i + 1] : null;
    days.push({ ...p, low: night?.temperature });
  });
  return days.slice(0, 5);
}

function Weather({ weather, error }) {
  if (error) return <Panel className="p-4 mb-5"><p className="text-sm text-gray-500">{error}</p></Panel>;
  if (!weather) return <div className="h-44 mb-5 rounded-2xl bg-gray-900 animate-pulse" />;
  const [now, next] = weather.periods;
  return (
    <section id="weather" className="scroll-mt-32 mb-5 rounded-2xl p-4 bg-gradient-to-br from-sky-900/70 via-gray-900 to-gray-900 border border-sky-900/50">
      {weather.alerts.map((a) => (
        <div key={a.headline} className="mb-3 rounded-xl bg-amber-900/50 border border-amber-700/60 px-3 py-2 text-sm text-amber-200">
          ⚠️ {a.event}
        </div>
      ))}
      <div className="flex items-center gap-4">
        <span className="text-6xl leading-none" aria-hidden="true">{weatherIcon(now.short, now.isDaytime)}</span>
        <div className="min-w-0">
          <div className="text-4xl font-bold text-white leading-none">{now.temperature}°</div>
          <div className="text-sm text-sky-100 mt-1">{now.short}</div>
          <div className="text-xs text-sky-200/60">
            {now.rainChance != null && `${now.rainChance}% rain · `}Wind {now.wind}
          </div>
        </div>
      </div>
      {next && (
        <p className="text-sm text-gray-300 mt-3">
          {next.name}: {next.short.toLowerCase()}, {next.isDaytime ? 'high' : 'low'} {next.temperature}°{next.rainChance ? `, ${next.rainChance}% rain` : ''}.
        </p>
      )}
      <div className="grid grid-cols-5 gap-1 mt-4 pt-3 border-t border-white/10">
        {dailyHighsLows(weather.periods).map((d) => (
          <div key={d.start} className="text-center">
            <div className="text-xs text-gray-400">{fmt(new Date(d.start), { weekday: 'short' })}</div>
            <div className="text-xl my-1" aria-hidden="true">{weatherIcon(d.short)}</div>
            <div className="text-sm text-white font-medium">{d.temperature}°</div>
            {d.low != null && <div className="text-xs text-gray-500">{d.low}°</div>}
          </div>
        ))}
      </div>
    </section>
  );
}

// ── Week at a glance (the family calendar) ───────────────────────────────────

function WeekAtAGlance({ events, error, todayKey }) {
  const days = Array.from({ length: 7 }, (_, i) => toDateStr(addDays(dayFromKey(todayKey), i)));
  return (
    <Section id="week" title="Your week" icon="🗓️"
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

function EventRow({ item, todayKey }) {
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
          <div className="text-[15px] font-medium text-white leading-snug">{item.title}</div>
          <div className="text-xs text-rose-300/80 mt-0.5">{when}</div>
          {item.summary && <p className="text-sm text-gray-400 mt-1">{item.summary}</p>}
        </div>
      </a>
    </li>
  );
}

// ── Teams ────────────────────────────────────────────────────────────────────

function Game({ g }) {
  const when = g.state === 'in' ? 'Live now'
    : `${fmt(new Date(g.date), { weekday: 'short', month: 'short', day: 'numeric' })} · ${timeOf(g.date)}`;
  return (
    <li className="flex items-center gap-3 px-4 py-2.5">
      <span className="text-xl w-7 text-center" aria-hidden="true">{TEAM_ICON[g.team] || '🏟️'}</span>
      <div className="min-w-0 flex-1">
        <div className="text-sm text-white truncate"><span className="font-medium">{g.team}</span> {g.home ? 'vs' : '@'} {g.opponent}</div>
        <div className="text-xs text-gray-500">{when}{g.broadcast ? ` · ${g.broadcast}` : ''}</div>
      </div>
      {g.result && (
        <span className={`text-sm font-semibold tabular-nums ${g.result.startsWith('W') ? 'text-green-400' : g.result.startsWith('L') ? 'text-red-400' : 'text-gray-300'}`}>
          {g.result}
        </span>
      )}
    </li>
  );
}

function Teams({ recent, upcoming }) {
  return (
    <Section id="teams" title="Local teams" icon="🏈">
      <Panel className="overflow-hidden">
        {recent.length > 0 && (
          <>
            <h3 className="px-4 pt-3 text-[11px] uppercase tracking-wide text-gray-500">Results</h3>
            <ul className="divide-y divide-gray-800">{recent.map((g) => <Game key={`${g.team}${g.date}`} g={g} />)}</ul>
          </>
        )}
        {upcoming.length > 0 && (
          <>
            <h3 className={`px-4 pt-3 text-[11px] uppercase tracking-wide text-gray-500 ${recent.length ? 'border-t border-gray-800' : ''}`}>Coming up</h3>
            <ul className="divide-y divide-gray-800">{upcoming.slice(0, 6).map((g) => <Game key={`${g.team}${g.date}`} g={g} />)}</ul>
          </>
        )}
      </Panel>
    </Section>
  );
}

// ── News ─────────────────────────────────────────────────────────────────────

function Story({ item }) {
  return (
    <li>
      <a href={item.url} target="_blank" rel="noopener noreferrer" className="block px-4 py-3 active:bg-gray-800/60">
        <div className="text-[15px] font-medium text-white leading-snug">{item.title}</div>
        {item.summary && <p className="text-sm text-gray-400 mt-1">{item.summary}</p>}
        <div className="text-xs text-gray-500 mt-1">{item.source}{item.publishedAt ? ` · ${ago(item.publishedAt)}` : ''}</div>
      </a>
    </li>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function DigestPage() {
  const [digest, setDigest] = useState(undefined);
  const [weather, setWeather] = useState(null);
  const [sports, setSports] = useState(null);
  const [calendar, setCalendar] = useState(null);
  const [error, setError] = useState(null);
  const [weatherError, setWeatherError] = useState(null);
  const [calendarError, setCalendarError] = useState(null);
  const todayKey = toDateStr(new Date());

  const load = useCallback(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    fetchDigest().then((d) => { setDigest(d); setError(null); }).catch((err) => setError(err.message));
    fetchWeather().then((w) => { setWeather(w); setWeatherError(null); }).catch((err) => setWeatherError(err.message));
    fetchSports().then(setSports).catch(() => {}); // the card just stays hidden
    fetchEvents(start, addDays(start, 7))
      .then((evs) => { setCalendar(evs); setCalendarError(null); })
      .catch((err) => setCalendarError(err.message));
  }, []);
  useEffect(() => { load(); }, [load]);
  useLiveRefresh(load);

  const items = digest?.items || [];
  // Dated events still to come (or still running) go in "Around town"
  const near = items.filter((i) => i.nearHome && (!i.eventDate || (i.eventEndDate || i.eventDate) >= todayKey));
  const rest = items.filter((i) => !i.nearHome);
  const events = rest
    .filter((i) => i.eventDate && (i.eventEndDate || i.eventDate) >= todayKey)
    .sort((a, b) => a.eventDate.localeCompare(b.eventDate));
  const news = rest.filter((i) => !i.eventDate);
  const hasTeams = sports && (sports.recent.length || sports.upcoming.length);

  const links = [
    { id: 'weather', label: 'Weather' },
    near.length && { id: 'near', label: 'Near home' },
    { id: 'week', label: 'Your week' },
    events.length && { id: 'events', label: 'Around town' },
    hasTeams && { id: 'teams', label: 'Teams' },
    news.length && { id: 'news', label: 'News' },
  ].filter(Boolean);

  return (
    <div className="max-w-3xl mx-auto px-4 pt-5 pb-8">
      <header className="mb-3 px-1">
        <p className="text-sm text-gray-400">{greeting()}</p>
        <h1 className="text-2xl font-bold text-white">{fmt(new Date(), { weekday: 'long', month: 'long', day: 'numeric' })}</h1>
        <p className="text-xs text-gray-500 mt-0.5">St. Petersburg Daily Digest</p>
      </header>

      <JumpBar links={links} />

      {error && <p className="mb-4 text-sm text-red-400">{error}</p>}

      <Weather weather={weather} error={weatherError} />

      {digest === undefined && !error && <div className="h-24 mb-7 rounded-2xl bg-gray-900 animate-pulse" />}
      {digest === null && (
        <Panel className="p-4 mb-7"><p className="text-sm text-gray-400">No digest yet. The first one arrives tomorrow morning.</p></Panel>
      )}
      {digest?.intro && (
        <div className="mb-7 rounded-2xl bg-gray-900 border border-gray-800 border-l-4 border-l-blue-500 p-4">
          <div className="text-[11px] uppercase tracking-wide text-blue-300 mb-1">
            Today's rundown{digest.date !== todayKey ? ` · from ${relativeDay(digest.date, todayKey).toLowerCase()}` : ''}
          </div>
          <p className="text-[15px] text-gray-100 leading-relaxed">{digest.intro}</p>
        </div>
      )}

      {near.length > 0 && (
        <Section id="near" title="Near home" icon="🏡">
          <Panel className="overflow-hidden border-emerald-800/60">
            <ul className="divide-y divide-gray-800">
              {near.map((i) => (i.eventDate ? <EventRow key={i.url} item={i} todayKey={todayKey} /> : <Story key={i.url} item={i} />))}
            </ul>
          </Panel>
        </Section>
      )}

      <WeekAtAGlance events={calendar} error={calendarError} todayKey={todayKey} />

      {events.length > 0 && (
        <Section id="events" title="Happening around town" icon="📍">
          <Panel className="overflow-hidden">
            <ul className="divide-y divide-gray-800">{events.map((i) => <EventRow key={i.url} item={i} todayKey={todayKey} />)}</ul>
          </Panel>
        </Section>
      )}

      {hasTeams ? <Teams recent={sports.recent} upcoming={sports.upcoming} /> : null}

      {news.length > 0 && (
        <div id="news" className="scroll-mt-32">
          {NEWS_SECTIONS.map((s) => {
            const list = news.filter((i) => i.category === s.key);
            if (!list.length) return null;
            return (
              <Section key={s.key} title={s.title} icon={s.icon}>
                <Panel className="overflow-hidden">
                  <ul className="divide-y divide-gray-800">{list.map((i) => <Story key={i.url} item={i} />)}</ul>
                </Panel>
              </Section>
            );
          })}
        </div>
      )}

      <p className="text-xs text-gray-600 text-center mt-2 px-4">
        Stories picked and summarized by Claude each morning from local news and event calendars · weather from the National Weather Service · scores from ESPN
      </p>
    </div>
  );
}

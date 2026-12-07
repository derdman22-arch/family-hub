import { useState, useEffect, useCallback } from 'react';
import { fetchDigest, fetchWeather, fetchSports, fetchWatchList, addWatch, removeWatch, fetchRunStatus, runDigestNow } from '../services/digestService';
import { fetchEvents } from '../services/calendarService';
import { useLiveRefresh } from '../hooks/useLiveRefresh';
import { toDateStr, addDays } from '../utils/dates';
import {
  fmt, timeOf, greeting, weatherIcon, relativeDay,
  Section, Panel, WeekAtAGlance, EventRow, Story,
} from '../components/DigestParts';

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

// ── Watch list ───────────────────────────────────────────────────────────────

function WatchList({ watch, setWatch, matches, todayKey }) {
  const [text, setText] = useState('');
  const [error, setError] = useState(null);
  const byId = new Map((watch || []).map((w) => [w.id, w]));

  async function handleAdd(e) {
    e.preventDefault();
    const value = text.trim();
    if (!value) return;
    setError(null);
    try {
      const w = await addWatch(value);
      setWatch((list) => [...(list || []), w]);
      setText('');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleRemove(id) {
    setWatch((list) => list.filter((w) => w.id !== id));
    try { await removeWatch(id); } catch (err) { setError(err.message); }
  }

  const count = (watch || []).length;

  return (
    <Section id="watch" title="Watch list" icon="👀">
      <Panel className="overflow-hidden border-violet-900/60">
        {matches.length > 0 && (
          <ul className="divide-y divide-gray-800 border-b border-gray-800">
            {matches.map((i) => (
              <li key={i.url}>
                <div className="px-4 pt-3 -mb-2">
                  <span className="inline-block text-[11px] font-medium px-2 py-0.5 rounded-full bg-violet-900/50 text-violet-200">
                    Found: {byId.get(i.watchId)?.text || 'Watch list'}
                  </span>
                </div>
                <ul>{i.eventDate ? <EventRow item={i} todayKey={todayKey} /> : <Story item={i} />}</ul>
              </li>
            ))}
          </ul>
        )}

        <div className="px-4 py-3">
          {count === 0 ? (
            <p className="text-sm text-gray-300 leading-relaxed">
              Type what you'd like to hear about, the way you'd say it to a friend. Each morning the digest looks for it around St. Pete and shows what it finds right here.
            </p>
          ) : (
            <>
              {matches.length === 0 && (
                <p className="text-sm text-gray-400 mb-2.5">Nothing new today. Still watching for:</p>
              )}
              {matches.length > 0 && (
                <p className="text-[11px] uppercase tracking-wide text-gray-500 mb-2">Watching</p>
              )}
              <div className="flex flex-wrap gap-1.5">
                {watch.map((w) => (
                  <span key={w.id} className="inline-flex items-center gap-1 text-xs pl-2.5 pr-1 py-1 rounded-full bg-gray-800 text-gray-200">
                    {w.text}
                    <button onClick={() => handleRemove(w.id)} aria-label={`Stop watching ${w.text}`} title="Stop watching"
                      className="w-5 h-5 rounded-full text-gray-500 hover:text-white hover:bg-gray-700 leading-none">×</button>
                  </span>
                ))}
              </div>
            </>
          )}

          <form onSubmit={handleAdd} className="flex gap-2 mt-3">
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={120}
              aria-label="Add to watch list"
              placeholder="e.g. events at the beach"
              className="flex-1 min-w-0 bg-gray-800 border border-gray-700 rounded-xl px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-blue-500"
            />
            <button type="submit" disabled={!text.trim()} className="px-3 py-2 rounded-xl bg-blue-600 text-sm font-medium text-white disabled:bg-gray-800 disabled:text-gray-500">
              Watch
            </button>
          </form>
          {error && <p className="text-xs text-red-400 mt-2">{error}</p>}
          <p className="text-[11px] text-gray-500 mt-2 leading-relaxed">
            Plain phrases work best, like “events at St. Pete Beach”, “Santa visits for kids” or a band's name. New entries are checked starting tomorrow morning, and you'll get a notification when something turns up. Tap × to stop watching.
          </p>
        </div>
      </Panel>
    </Section>
  );
}

// ── Run now ──────────────────────────────────────────────────────────────────

const RUN_WAIT_MS = 30 * 60 * 1000; // stop showing "in progress" after this

function RunNow({ digest, onRefresh }) {
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => { fetchRunStatus().then(setStatus).catch(() => setStatus(null)); }, []);

  const startedAt = status?.lastRunAt ? new Date(status.lastRunAt) : null;
  const updatedAt = digest?.updatedAt ? new Date(digest.updatedAt) : null;
  const running = startedAt && Date.now() - startedAt < RUN_WAIT_MS && !(updatedAt && updatedAt > startedAt);

  // While a run is going, check for the new digest every minute
  useEffect(() => {
    if (!running) return undefined;
    const t = setInterval(onRefresh, 60 * 1000);
    return () => clearInterval(t);
  }, [running, onRefresh]);

  if (!status?.available) return null;

  async function handleRun() {
    setBusy(true);
    setError(null);
    try {
      setStatus(await runDigestNow());
    } catch (err) {
      setError(err.message);
      fetchRunStatus().then(setStatus).catch(() => {});
    } finally {
      setBusy(false);
    }
  }

  if (running) {
    return (
      <div className="mb-5 flex items-center gap-3 rounded-2xl bg-blue-950/40 border border-blue-900/60 px-4 py-3">
        <span className="w-4 h-4 shrink-0 rounded-full border-2 border-blue-400 border-t-transparent animate-spin" />
        <p className="text-sm text-blue-100">
          Gathering the latest St. Pete news{status.lastRunBy ? ` (started by ${status.lastRunBy})` : ''}. It usually takes about 10 minutes, and this page updates on its own.
        </p>
      </div>
    );
  }

  return (
    <div className="mb-5 flex items-center justify-between gap-3 px-1">
      <p className="text-xs text-gray-500">
        {updatedAt ? `Updated ${fmt(updatedAt, { weekday: 'short' })} ${timeOf(updatedAt)}` : 'No digest yet'}
        {error && <span className="block text-red-400 mt-0.5">{error}</span>}
      </p>
      <button onClick={handleRun} disabled={busy}
        className="shrink-0 inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-full bg-gray-800 text-gray-200 active:bg-gray-700 disabled:opacity-50">
        <span aria-hidden>↻</span>{busy ? 'Starting…' : 'Run digest now'}
      </button>
    </div>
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
  const [watch, setWatch] = useState(null);
  const todayKey = toDateStr(new Date());

  const load = useCallback(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    fetchDigest().then((d) => { setDigest(d); setError(null); }).catch((err) => setError(err.message));
    fetchWeather().then((w) => { setWeather(w); setWeatherError(null); }).catch((err) => setWeatherError(err.message));
    fetchSports().then(setSports).catch(() => {}); // the card just stays hidden
    fetchWatchList().then(setWatch).catch(() => setWatch([]));
    fetchEvents(start, addDays(start, 7))
      .then((evs) => { setCalendar(evs); setCalendarError(null); })
      .catch((err) => setCalendarError(err.message));
  }, []);
  useEffect(() => { load(); }, [load]);
  useLiveRefresh(load);

  const items = digest?.items || [];
  // Dated events still to come (or still running) go in "Around town"
  const upcoming = (i) => !i.eventDate || (i.eventEndDate || i.eventDate) >= todayKey;
  const watchMatches = items.filter((i) => i.watchId && upcoming(i));
  const picks = items.filter((i) => !i.watchId && i.weekendPick && upcoming(i));
  const near = items.filter((i) => !i.watchId && !i.weekendPick && i.nearHome && upcoming(i));
  const rest = items.filter((i) => !i.watchId && !i.weekendPick && !i.nearHome);
  const events = rest
    .filter((i) => i.eventDate && (i.eventEndDate || i.eventDate) >= todayKey)
    .sort((a, b) => a.eventDate.localeCompare(b.eventDate));
  const news = rest.filter((i) => !i.eventDate);
  const hasTeams = sports && (sports.recent.length || sports.upcoming.length);

  const links = [
    { id: 'weather', label: 'Weather' },
    picks.length && { id: 'weekend', label: 'Weekend picks' },
    { id: 'watch', label: 'Watch list' },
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

      <RunNow digest={digest} onRefresh={load} />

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

      {picks.length > 0 && (
        <Section id="weekend" title="Weekend picks" icon="🧺">
          <p className="px-1 -mt-1.5 mb-2.5 text-xs text-gray-500">Family-friendly ideas that fit the free time on your calendar.</p>
          <Panel className="overflow-hidden border-amber-800/50">
            <ul className="divide-y divide-gray-800">
              {picks.map((i) => (i.eventDate ? <EventRow key={i.url} item={i} todayKey={todayKey} /> : <Story key={i.url} item={i} />))}
            </ul>
          </Panel>
        </Section>
      )}

      <WatchList watch={watch} setWatch={setWatch} matches={watchMatches} todayKey={todayKey} />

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

      {(digest?.quote?.text || digest?.joke) && (
        <Section id="finally" title="And finally" icon="☕">
          <div className="grid gap-3">
            {digest.quote?.text && (
              <Panel className="p-4">
                <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-1.5">Thought for the day</div>
                <blockquote className="text-[17px] leading-snug text-gray-100 font-serif italic">“{digest.quote.text}”</blockquote>
                {digest.quote.author && <div className="text-sm text-gray-400 mt-2">— {digest.quote.author}</div>}
              </Panel>
            )}
            {digest.joke && (
              <Panel className="p-4">
                <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-1.5">Dad joke of the day</div>
                <p className="text-[15px] text-gray-100 leading-relaxed">{digest.joke}</p>
              </Panel>
            )}
          </div>
        </Section>
      )}

      <p className="text-xs text-gray-600 text-center mt-2 px-4">
        Stories picked and summarized by Claude each morning from local news and event calendars · weather from the National Weather Service · scores from ESPN
      </p>
    </div>
  );
}

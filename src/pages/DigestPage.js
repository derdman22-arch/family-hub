import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { fetchDigest, fetchWeather, fetchSports, fetchWatchList, addWatch, removeWatch, fetchRunStatus, runDigestNow, searchTeams, followTeam, unfollowTeam, fetchBoxScore } from '../services/digestService';
import { fetchEvents } from '../services/calendarService';
import { useLiveRefresh } from '../hooks/useLiveRefresh';
import { toDateStr, addDays } from '../utils/dates';
import {
  fmt, timeOf, weatherIcon, relativeDay,
  Section, Panel, WeekAtAGlance, EventRow, Story, WeatherHeadsUp,
} from '../components/DigestParts';
import { PageHeader } from '../components/ui';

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

function BoxScore({ g }) {
  const [box, setBox] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    fetchBoxScore(g.leagueKey, g.eventId).then(setBox).catch((err) => setError(err.message));
  }, [g.leagueKey, g.eventId]);
  if (error) return <p className="px-4 pb-3 text-xs text-gray-400">{error}</p>;
  if (!box) return <div className="mx-4 mb-3 h-16 rounded-xl bg-gray-800/60 animate-pulse" />;
  const periods = Math.max(0, ...box.teams.map((t) => t.periods.length));
  const head = (i) => (box.periodLabel === '' ? i + 1 : periods > 4 && i >= 4 && box.periodLabel === 'Q' ? 'OT' : `${box.periodLabel}${i + 1}`);
  return (
    <div className="px-4 pb-3 space-y-3">
      {periods > 0 && (
        <div className="overflow-x-auto no-scrollbar rounded-xl bg-gray-950/60 border border-gray-800">
          <table className="w-full text-xs tabular-nums">
            <thead>
              <tr className="text-gray-400">
                <th className="text-left font-medium px-2.5 py-1.5">{box.status}</th>
                {Array.from({ length: periods }, (_, i) => <th key={i} className="font-medium px-1.5 py-1.5 text-center">{head(i)}</th>)}
                <th className="font-semibold px-2.5 py-1.5 text-center text-gray-300">T</th>
              </tr>
            </thead>
            <tbody>
              {box.teams.map((t) => (
                <tr key={t.id} className={`border-t border-gray-800 ${t.winner ? 'text-white' : 'text-gray-300'}`}>
                  <td className="px-2.5 py-1.5"><span className="inline-flex items-center gap-1.5"><TeamLogo logo={t.logo} name={t.abbr} size="w-4 h-4" />{t.abbr}</span></td>
                  {Array.from({ length: periods }, (_, i) => <td key={i} className="px-1.5 py-1.5 text-center">{t.periods[i] ?? ''}</td>)}
                  <td className={`px-2.5 py-1.5 text-center ${t.winner ? 'font-bold' : 'font-semibold'}`}>{t.score ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {box.leaders.length > 0 && (
        <div>
          <div className="text-[11px] uppercase tracking-wide text-gray-400 mb-1">Leaders</div>
          <ul className="space-y-1">
            {box.leaders.map((l, i) => (
              <li key={i} className="text-xs text-gray-300">
                <span className="text-gray-500">{l.team} · {l.category}:</span> <span className="text-white">{l.athlete}</span> {l.line}
              </li>
            ))}
          </ul>
        </div>
      )}
      {box.stats.length > 0 && (
        <table className="w-full text-xs tabular-nums">
          <thead>
            <tr className="text-gray-400">
              <th className="text-left font-medium py-1">Team stats</th>
              {box.teams.map((t) => <th key={t.id} className="font-medium py-1 text-right w-16">{t.abbr}</th>)}
            </tr>
          </thead>
          <tbody>
            {box.stats.map((st) => (
              <tr key={st.label} className="border-t border-gray-800/70 text-gray-300">
                <td className="py-1">{st.label}</td>
                {st.values.map((v, i) => <td key={i} className="py-1 text-right">{v}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {(g.link || box.link) && (
        <a href={g.link || box.link} target="_blank" rel="noopener noreferrer" className="inline-block text-xs text-blue-400">Full box score on ESPN ›</a>
      )}
    </div>
  );
}

function Game({ g }) {
  const [open, setOpen] = useState(false);
  const when = g.state === 'in' ? 'Live now'
    : `${fmt(new Date(g.date), { weekday: 'short', month: 'short', day: 'numeric' })} · ${timeOf(g.date)}`;
  const hasBox = (g.state === 'post' || g.state === 'in') && g.eventId && g.leagueKey;
  const row = (
    <>
      <TeamLogo logo={g.logo} name={g.team} />
      <div className="min-w-0 flex-1 text-left">
        <div className="text-sm text-white truncate"><span className="font-medium">{g.team}</span> {g.home ? 'vs' : '@'} {g.opponent}</div>
        <div className="text-xs text-gray-400">{g.league ? `${g.league} · ` : ''}{when}{g.broadcast ? ` · ${g.broadcast}` : ''}</div>
      </div>
      {g.result && (
        <span className={`text-sm font-semibold tabular-nums ${g.result.startsWith('W') ? 'text-green-400' : g.result.startsWith('L') ? 'text-red-400' : 'text-gray-300'}`}>
          {g.result}
        </span>
      )}
      {hasBox && <span className={`text-gray-500 text-xs transition-transform ${open ? 'rotate-90' : ''}`} aria-hidden="true">›</span>}
    </>
  );
  if (!hasBox) return <li className="flex items-center gap-3 px-4 py-2.5 min-h-[52px]">{row}</li>;
  return (
    <li>
      <button onClick={() => setOpen((v) => !v)} aria-expanded={open}
        className="w-full flex items-center gap-3 px-4 py-2.5 min-h-[52px] active:bg-gray-800/60">
        {row}
      </button>
      {open && <BoxScore g={g} />}
    </li>
  );
}

function TeamLogo({ logo, name, size = 'w-7 h-7' }) {
  const [broken, setBroken] = useState(false);
  if (!logo || broken) {
    const text = size.includes('w-4') ? 'text-[11px]' : size.includes('w-6') ? 'text-base' : 'text-xl';
    return <span className={`${size} ${text} shrink-0 inline-flex items-center justify-center leading-none`} aria-hidden="true">{TEAM_ICON[name] || '🏟️'}</span>;
  }
  return <img src={logo} alt="" loading="lazy" onError={() => setBroken(true)} className={`${size} shrink-0 object-contain`} />;
}

function TeamPicker({ teams, onChange }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState(null);
  const followed = new Set(teams.map((t) => t.id));

  // Search as they type, after a short pause
  useEffect(() => {
    const query = q.trim();
    if (query.length < 2) { setResults([]); return undefined; }
    let live = true;
    setSearching(true);
    const t = setTimeout(() => {
      searchTeams(query)
        .then((r) => { if (live) { setResults(r); setError(null); } })
        .catch((err) => { if (live) setError(err.message); })
        .finally(() => { if (live) setSearching(false); });
    }, 300);
    return () => { live = false; clearTimeout(t); };
  }, [q]);

  async function add(team) {
    setError(null);
    try {
      await followTeam(team.league, team.espnId);
      setQ('');
      setResults([]);
      onChange();
    } catch (err) { setError(err.message); }
  }

  async function remove(team) {
    setError(null);
    try { await unfollowTeam(team.id); onChange(); } catch (err) { setError(err.message); }
  }

  return (
    <div className="px-4 py-3 border-t border-gray-800">
      <p className="text-[11px] uppercase tracking-wide text-gray-500 mb-2">Following</p>
      <div className="flex flex-wrap gap-1.5">
        {teams.map((t) => (
          <span key={t.id} className="inline-flex items-center gap-1.5 text-xs pl-1.5 pr-1 py-1 rounded-full bg-gray-800 text-gray-200">
            <TeamLogo logo={t.logo} name={t.shortName} size="w-4 h-4" />
            {t.shortName}
            <button onClick={() => remove(t)} aria-label={`Stop following ${t.name}`} title="Stop following"
              className="w-5 h-5 rounded-full text-gray-500 hover:text-white hover:bg-gray-700 leading-none">×</button>
          </span>
        ))}
        {teams.length === 0 && <span className="text-sm text-gray-500">No teams yet.</span>}
      </div>
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-label="Find a team to follow"
        placeholder="Find a team, e.g. Patriots"
        className="mt-3 w-full bg-gray-800 border border-gray-700 rounded-xl px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-blue-500"
      />
      {q.trim().length >= 2 && (
        <ul className="mt-2 rounded-xl border border-gray-800 divide-y divide-gray-800 overflow-hidden">
          {results.map((t) => (
            <li key={t.id}>
              <button onClick={() => add(t)} disabled={followed.has(t.id)}
                className="w-full flex items-center gap-3 px-3 py-2 text-left active:bg-gray-800 disabled:opacity-50">
                <TeamLogo logo={t.logo} name={t.shortName} size="w-6 h-6" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm text-white truncate">{t.name}</span>
                  <span className="block text-xs text-gray-500">{t.leagueLabel}</span>
                </span>
                <span className="text-xs font-medium text-blue-400">{followed.has(t.id) ? 'Following' : 'Follow'}</span>
              </button>
            </li>
          ))}
          {!searching && results.length === 0 && !error && (
            <li className="px-3 py-2 text-sm text-gray-500">No teams match that. Try the team's name or city.</li>
          )}
          {searching && results.length === 0 && <li className="px-3 py-2 text-sm text-gray-500">Searching…</li>}
        </ul>
      )}
      {error && <p className="text-xs text-red-400 mt-2">{error}</p>}
      <p className="text-[11px] text-gray-500 mt-2">Pro and college teams: NFL, NBA, WNBA, MLB, NHL, MLS, Premier League, college football and basketball.</p>
    </div>
  );
}

function Teams({ sports, onChange }) {
  const [editing, setEditing] = useState(false);
  const { recent = [], upcoming = [], teams = [] } = sports;
  const none = !recent.length && !upcoming.length;
  return (
    <Section id="teams" title="Your teams" icon="🏈"
      action={<button onClick={() => setEditing((v) => !v)} className="-my-2 -mr-2 px-2 py-2.5 text-xs font-medium text-blue-400">{editing ? 'Done' : 'Edit teams'}</button>}>
      <Panel className="overflow-hidden">
        {recent.length > 0 && (
          <>
            <h3 className="px-4 pt-3 text-[11px] uppercase tracking-wide text-gray-500">Results</h3>
            <ul className="divide-y divide-gray-800">{recent.map((g) => <Game key={`${g.teamId || g.team}${g.date}`} g={g} />)}</ul>
          </>
        )}
        {upcoming.length > 0 && (
          <>
            <h3 className={`px-4 pt-3 text-[11px] uppercase tracking-wide text-gray-500 ${recent.length ? 'border-t border-gray-800' : ''}`}>Coming up</h3>
            <ul className="divide-y divide-gray-800">{upcoming.slice(0, 8).map((g) => <Game key={`${g.teamId || g.team}${g.date}`} g={g} />)}</ul>
          </>
        )}
        {none && <p className="px-4 py-3 text-sm text-gray-500">No games in the last few days or the week ahead.</p>}
        {editing && <TeamPicker teams={teams} onChange={onChange} />}
      </Panel>
    </Section>
  );
}

// ── Watch list ───────────────────────────────────────────────────────────────

const WATCH_EXAMPLES = [
  'Keep me posted on anything around Flock cameras near me',
  'Let me know when Stick Figure is playing in my area',
];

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
              Ask the digest to keep an eye out for something, and each morning it shows what it finds right here.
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

          <p className="text-sm text-gray-300 mt-3">Ask the way you'd ask a friend, for example:</p>
          <div className="mt-1.5 flex flex-col items-start gap-1.5">
            {WATCH_EXAMPLES.map((ex) => (
              <button key={ex} type="button" onClick={() => setText(ex)}
                className="text-left text-sm italic text-violet-200 bg-violet-950/40 border border-violet-900/60 rounded-xl px-3 py-1.5 active:bg-violet-900/40">
                “{ex}”
              </button>
            ))}
          </div>
          <form onSubmit={handleAdd} className="flex gap-2 mt-3">
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={120}
              aria-label="Add to watch list"
              placeholder="What should we watch for?"
              className="flex-1 min-w-0 bg-gray-800 border border-gray-700 rounded-xl px-3 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-blue-500"
            />
            <button type="submit" disabled={!text.trim()} className="px-3 py-2 rounded-xl bg-blue-600 text-sm font-medium text-white disabled:bg-gray-800 disabled:text-gray-500">
              Watch
            </button>
          </form>
          {error && <p className="text-xs text-red-400 mt-2">{error}</p>}
          <p className="text-[11px] text-gray-500 mt-2 leading-relaxed">
            Tap an example to start with it. Requests are checked every morning starting tomorrow, and you'll get a notification when something turns up. Tap × to stop watching.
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

// ── Tabs ─────────────────────────────────────────────────────────────────────
// St. Pete is the everyday digest; the interest sections get their own tabs
// so the main page stays short.

const TABS = [
  { key: 'local', label: 'St. Pete', icon: '🌴' },
  { key: 'sports', label: 'Sports', icon: '🏈' },
  { key: 'tech', label: 'Tech', icon: '🤖' },
  { key: 'reality', label: 'Reality', icon: '🍸' },
];

function TabBar({ tab, setTab, counts }) {
  return (
    <div role="tablist" aria-label="Digest" className="mb-4 grid grid-cols-4 gap-1 p-1 rounded-2xl bg-gray-900 border border-gray-800">
      {TABS.map((t) => (
        <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
          className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[52px] py-1.5 rounded-xl text-xs font-medium ${tab === t.key ? 'bg-gray-700 text-white' : 'text-gray-400 active:bg-gray-800'}`}>
          <span className="text-lg leading-none" aria-hidden="true">{t.icon}</span>{t.label}
          {counts[t.key] > 0 && (
            <span className={`absolute top-1 right-1.5 text-[10px] leading-4 px-1.5 rounded-full ${tab === t.key ? 'bg-gray-500 text-white' : 'bg-gray-800 text-gray-300'}`}>{counts[t.key]}</span>
          )}
        </button>
      ))}
    </div>
  );
}

function AlsoToday({ tech, reality, sports, setTab }) {
  const games = (sports?.recent || []).map((g) => ({ title: `${g.team} ${g.result} ${g.home ? 'vs' : '@'} ${g.opponent}` }));
  if (!tech.length && !reality.length && !games.length) return null;
  const Row = ({ k, icon, label, list }) => list.length > 0 && (
    <button onClick={() => setTab(k)} className="w-full flex items-center gap-3 px-4 py-3 text-left active:bg-gray-800/60">
      <span className="text-xl" aria-hidden="true">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-white">{label} <span className="text-gray-500 font-normal">· {list.length}</span></span>
        <span className="block text-xs text-gray-400 truncate">{list[0].title}</span>
      </span>
      <span className="text-gray-600" aria-hidden="true">›</span>
    </button>
  );
  return (
    <Section id="also" title="Also in today's digest" icon="📌">
      <Panel className="overflow-hidden divide-y divide-gray-800">
        <Row k="sports" icon="🏈" label="Scores" list={games} />
        <Row k="tech" icon="🤖" label="Tech & AI" list={tech} />
        <Row k="reality" icon="🍸" label="Bravo & reality TV" list={reality} />
      </Panel>
    </Section>
  );
}

function InterestTab({ title, blurb, list: items, todayKey, border }) {
  // Dated items (shows airing) first, soonest first; then news in posted order
  const list = [
    ...items.filter((i) => i.eventDate && (i.eventEndDate || i.eventDate) >= todayKey).sort((a, b) => a.eventDate.localeCompare(b.eventDate)),
    ...items.filter((i) => !i.eventDate),
  ];
  return (
    <>
      <p className="text-sm text-gray-400 mb-3 px-1">{blurb}</p>
      {list.length ? (
        <Panel className={`overflow-hidden ${border}`}>
          <ul className="divide-y divide-gray-800">
            {list.map((i) => (i.eventDate ? <EventRow key={i.url} item={i} todayKey={todayKey} /> : <Story key={i.url} item={i} />))}
          </ul>
        </Panel>
      ) : (
        <Panel className="p-4"><p className="text-sm text-gray-400">Nothing in {title} yet. The morning digest fills this in.</p></Panel>
      )}
    </>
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
  const [params, setParams] = useSearchParams();
  const tab = TABS.some((t) => t.key === params.get('tab')) ? params.get('tab') : 'local';
  const setTab = (key) => {
    setParams(key === 'local' ? {} : { tab: key }, { replace: true });
    window.scrollTo(0, 0);
  };
  const todayKey = toDateStr(new Date());

  const reloadSports = useCallback(() => {
    fetchSports().then(setSports).catch(() => {}); // the card just stays hidden
  }, []);

  const load = useCallback(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    fetchDigest().then((d) => { setDigest(d); setError(null); }).catch((err) => setError(err.message));
    fetchWeather().then((w) => { setWeather(w); setWeatherError(null); }).catch((err) => setWeatherError(err.message));
    reloadSports();
    fetchWatchList().then(setWatch).catch(() => setWatch([]));
    fetchEvents(start, addDays(start, 7))
      .then((evs) => { setCalendar(evs); setCalendarError(null); })
      .catch((err) => setCalendarError(err.message));
  }, [reloadSports]);
  useEffect(() => { load(); }, [load]);
  useLiveRefresh(load);

  const items = digest?.items || [];
  // Dated events still to come (or still running) go in "Around town"
  const upcoming = (i) => !i.eventDate || (i.eventEndDate || i.eventDate) >= todayKey;
  const watchMatches = items.filter((i) => i.watchId && upcoming(i));
  const picks = items.filter((i) => !i.watchId && i.weekendPick && upcoming(i));
  const near = items.filter((i) => !i.watchId && !i.weekendPick && i.nearHome && upcoming(i));
  const tech = items.filter((i) => !i.watchId && i.category === 'tech');
  const reality = items.filter((i) => !i.watchId && i.category === 'reality');
  const rest = items.filter((i) => !i.watchId && !i.weekendPick && !i.nearHome && !['tech', 'reality'].includes(i.category));
  const events = rest
    .filter((i) => i.eventDate && (i.eventEndDate || i.eventDate) >= todayKey)
    .sort((a, b) => a.eventDate.localeCompare(b.eventDate));
  const news = rest.filter((i) => !i.eventDate);

  const links = [
    { id: 'weather', label: 'Weather' },
    picks.length && { id: 'weekend', label: 'Weekend picks' },
    { id: 'watch', label: 'Watch list' },
    near.length && { id: 'near', label: 'Near home' },
    { id: 'week', label: 'Your week' },
    events.length && { id: 'events', label: 'Around town' },
    news.length && { id: 'news', label: 'News' },
  ].filter(Boolean);

  return (
    <div className="max-w-3xl mx-auto px-4 pt-5 pb-8">
      <PageHeader eyebrow={fmt(new Date(), { weekday: 'long', month: 'long', day: 'numeric' })} title="St. Pete Daily Digest" />

      <TabBar tab={tab} setTab={setTab} counts={{ sports: sports?.recent?.length || 0, tech: tech.length, reality: reality.length }} />

      {tab === 'sports' && (
        sports ? <Teams sports={sports} onChange={reloadSports} />
          : <div className="h-40 rounded-2xl bg-gray-900 animate-pulse" />
      )}

      {tab === 'tech' && (
        <InterestTab title="Tech & AI" todayKey={todayKey} list={tech} border=""
          blurb="AI and tech from the All-In podcast and other shows and newsletters, with the latest on what they're discussing." />
      )}
      {tab === 'reality' && (
        <InterestTab title="Reality TV" todayKey={todayKey} list={reality} border="border-pink-900/50"
          blurb="New episodes, reunions and cast news: Vanderpump, Summer House, the Housewives, Mormon Wives, Made in Chelsea and more." />
      )}

      {tab === 'local' && (
      <>
      <JumpBar links={links} />

      <RunNow digest={digest} onRefresh={load} />

      {error && <p className="mb-4 text-sm text-red-400">{error}</p>}

      <Weather weather={weather} error={weatherError} />
      <WeatherHeadsUp events={calendar} weather={weather} />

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

      <AlsoToday tech={tech} reality={reality} sports={sports} setTab={setTab} />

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

      <WeekAtAGlance collapsible storageKey="fh_digest_week_open" events={calendar} error={calendarError} todayKey={todayKey} />

      {events.length > 0 && (
        <Section id="events" title="Happening around town" icon="📍">
          <Panel className="overflow-hidden">
            <ul className="divide-y divide-gray-800">{events.map((i) => <EventRow key={i.url} item={i} todayKey={todayKey} />)}</ul>
          </Panel>
        </Section>
      )}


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

      </>
      )}

      <p className="text-xs text-gray-500 text-center mt-2 px-4">
        Stories picked and summarized by Claude each morning from local news and event calendars · weather from the National Weather Service · scores from ESPN
      </p>
    </div>
  );
}

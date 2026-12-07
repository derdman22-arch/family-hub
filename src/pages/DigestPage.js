import { useState, useEffect, useCallback } from 'react';
import { fetchDigest, fetchWeather, refreshDigest } from '../services/digestService';
import { useLiveRefresh } from '../hooks/useLiveRefresh';

const SECTIONS = [
  { key: 'government',  title: 'City & county',  icon: '🏛️' },
  { key: 'food',        title: 'Food & drink',   icon: '🍽️' },
  { key: 'fun',         title: 'Things to do',   icon: '🎉' },
  { key: 'development', title: 'Building & growth', icon: '🏗️' },
  { key: 'news',        title: 'Around town',    icon: '📰' },
];

const TEAM_ICON = { Buccaneers: '🏴‍☠️', Lightning: '⚡', Magic: '🪄', Rays: '⚾' };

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

function gameTime(iso) {
  return new Date(iso).toLocaleString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York',
  });
}

function Card({ title, icon, action, children }) {
  return (
    <section className="bg-gray-900 border border-gray-800 rounded-2xl p-4 mb-4">
      {title && (
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xs font-semibold text-gray-400 uppercase tracking-widest">
            {icon && <span className="mr-1.5" aria-hidden="true">{icon}</span>}{title}
          </h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

// Pairs each day with the night after it, for the 5-day strip
function dailyHighsLows(periods) {
  const days = [];
  periods.forEach((p, i) => {
    if (!p.isDaytime) return;
    const night = periods[i + 1] && !periods[i + 1].isDaytime ? periods[i + 1] : null;
    days.push({ ...p, low: night?.temperature });
  });
  return days.slice(0, 5);
}

function WeatherCard({ weather, error }) {
  if (error) return <Card title="Weather" icon="🌤️"><p className="text-sm text-gray-500">{error}</p></Card>;
  if (!weather) return <Card title="Weather" icon="🌤️"><div className="h-24 animate-pulse bg-gray-800/60 rounded-xl" /></Card>;
  const [now, next] = weather.periods;
  return (
    <Card title="St. Pete weather" icon="🌤️">
      {weather.alerts.map((a) => (
        <div key={a.headline} className="mb-3 rounded-xl bg-amber-900/40 border border-amber-700/60 px-3 py-2 text-sm text-amber-200">
          ⚠️ {a.event}
        </div>
      ))}
      <div className="flex items-center gap-4">
        <span className="text-5xl leading-none" aria-hidden="true">{weatherIcon(now.short, now.isDaytime)}</span>
        <div className="min-w-0">
          <div className="text-3xl font-bold text-white">{now.temperature}°</div>
          <div className="text-sm text-gray-300">{now.name}: {now.short}</div>
          <div className="text-xs text-gray-500">
            {now.rainChance != null && `${now.rainChance}% rain · `}Wind {now.wind}
          </div>
        </div>
      </div>
      {next && (
        <p className="text-sm text-gray-400 mt-3">
          <span className="text-gray-300 font-medium">{next.name}:</span> {next.short.toLowerCase()}, {next.isDaytime ? 'high' : 'low'} {next.temperature}°
          {next.rainChance ? `, ${next.rainChance}% rain` : ''}.
        </p>
      )}
      <div className="grid grid-cols-5 gap-1 mt-4 pt-3 border-t border-gray-800">
        {dailyHighsLows(weather.periods).map((d) => (
          <div key={d.start} className="text-center">
            <div className="text-xs text-gray-500">{new Date(d.start).toLocaleDateString('en-US', { weekday: 'short' })}</div>
            <div className="text-xl my-1" aria-hidden="true">{weatherIcon(d.short)}</div>
            <div className="text-sm text-white font-medium">{d.temperature}°</div>
            {d.low != null && <div className="text-xs text-gray-500">{d.low}°</div>}
          </div>
        ))}
      </div>
    </Card>
  );
}

function Game({ g }) {
  const vs = `${g.home ? 'vs' : '@'} ${g.opponent}`;
  return (
    <li className="flex items-center gap-3 py-2">
      <span className="text-xl w-7 text-center" aria-hidden="true">{TEAM_ICON[g.team] || '🏟️'}</span>
      <div className="min-w-0 flex-1">
        <div className="text-sm text-white truncate"><span className="font-medium">{g.team}</span> {vs}</div>
        <div className="text-xs text-gray-500">
          {g.state === 'in' ? 'Live now' : gameTime(g.date)}{g.broadcast ? ` · ${g.broadcast}` : ''}
        </div>
      </div>
      {g.result && (
        <span className={`text-sm font-semibold ${g.result.startsWith('W') ? 'text-green-400' : g.result.startsWith('L') ? 'text-red-400' : 'text-gray-300'}`}>
          {g.result}
        </span>
      )}
    </li>
  );
}

function SportsCard({ recent, upcoming }) {
  if (!recent.length && !upcoming.length) return null;
  return (
    <Card title="Local teams" icon="🏈">
      {recent.length > 0 && (
        <>
          <h3 className="text-xs text-gray-500 mb-1">Results</h3>
          <ul className="divide-y divide-gray-800 mb-2">{recent.map((g) => <Game key={`${g.team}${g.date}`} g={g} />)}</ul>
        </>
      )}
      {upcoming.length > 0 && (
        <>
          <h3 className="text-xs text-gray-500 mb-1">Coming up</h3>
          <ul className="divide-y divide-gray-800">{upcoming.slice(0, 6).map((g) => <Game key={`${g.team}${g.date}`} g={g} />)}</ul>
        </>
      )}
    </Card>
  );
}

function Story({ item }) {
  return (
    <li className="py-3">
      <a href={item.url} target="_blank" rel="noopener noreferrer" className="block group">
        <div className="text-[15px] font-medium text-white leading-snug group-active:text-blue-300">{item.title}</div>
        {(item.summary || item.teaser) && (
          <p className={`text-sm text-gray-400 mt-1 ${item.summary ? '' : 'line-clamp-2'}`}>{item.summary || item.teaser}</p>
        )}
        <div className="text-xs text-gray-500 mt-1">{item.source} · {ago(item.publishedAt)}</div>
      </a>
    </li>
  );
}

export default function DigestPage() {
  const [digest, setDigest] = useState(undefined);
  const [weather, setWeather] = useState(null);
  const [error, setError] = useState(null);
  const [weatherError, setWeatherError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(() => {
    fetchDigest().then(setDigest).catch((err) => setError(err.message));
    fetchWeather().then((w) => { setWeather(w); setWeatherError(null); }).catch((err) => setWeatherError(err.message));
  }, []);
  useEffect(() => { load(); }, [load]);
  useLiveRefresh(load);

  async function handleRefresh() {
    setRefreshing(true);
    setError(null);
    try {
      await refreshDigest();
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setRefreshing(false);
    }
  }

  const items = digest?.items || [];
  const dateLabel = digest
    ? new Date(`${digest.date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
    : null;

  return (
    <div className="max-w-3xl mx-auto px-4 py-6">
      <div className="flex items-end justify-between mb-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Daily Digest</h1>
          <p className="text-sm text-gray-400">{dateLabel ? `St. Pete · ${dateLabel}` : 'St. Pete'}</p>
        </div>
        <button
          onClick={handleRefresh}
          disabled={refreshing}
          className="text-sm text-blue-400 disabled:text-gray-600 px-2 py-1"
        >
          {refreshing ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      {error && <p className="mb-4 text-sm text-red-400">{error}</p>}

      <WeatherCard weather={weather} error={weatherError} />

      {digest === undefined && <div className="h-40 animate-pulse bg-gray-900 rounded-2xl" />}
      {digest === null && (
        <Card>
          <p className="text-sm text-gray-400">No digest yet. Tap Refresh to collect today's St. Pete news.</p>
        </Card>
      )}

      {digest?.intro && (
        <Card>
          <p className="text-[15px] text-gray-200 leading-relaxed">{digest.intro}</p>
        </Card>
      )}

      {digest && <SportsCard recent={digest.recentGames || []} upcoming={digest.upcomingGames || []} />}

      {SECTIONS.map((s) => {
        const list = items.filter((i) => i.category === s.key);
        if (!list.length) return null;
        return (
          <Card key={s.key} title={s.title} icon={s.icon}>
            <ul className="divide-y divide-gray-800 -my-3">{list.map((i) => <Story key={i.url} item={i} />)}</ul>
          </Card>
        );
      })}

      {digest && (
        <p className="text-xs text-gray-600 text-center mt-2">
          From St. Pete Rising, St. Pete Catalyst and I Love the Burg · weather from the National Weather Service
          {digest.writtenBy !== 'rules' && ' · picked and summarized by Claude'}
        </p>
      )}
    </div>
  );
}

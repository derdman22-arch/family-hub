import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useTodos } from '../hooks/useTodos';
import { useLiveRefresh } from '../hooks/useLiveRefresh';
import { fetchDigest, fetchWeather, fetchSports } from '../services/digestService';
import { fetchEvents } from '../services/calendarService';
import { fetchTodoStats } from '../services/todosService';
import { fetchGrocerySuggestions } from '../services/groceryService';
import NotificationsBanner from '../components/NotificationsBanner';
import { PageHeader, SectionLink, CheckCircle } from '../components/ui';
import {
  fmt, timeOf, greeting, weatherIcon, relativeDay, calStart, calEnd,
  Section, Panel, WeekAtAGlance, EventRow, Story, WeatherHeadsUp,
} from '../components/DigestParts';
import { repeatLabel } from '../utils/repeat';
import { toDateStr, addDays, daysUntil, dueInfo, DUE_TONE_CLASS, sortOpenTodos } from '../utils/dates';

// Home answers "what does our family need to know right now?" in one scroll:
// today at a glance, the week ahead, the morning digest in brief, then the
// to-dos that are due. Each section links to its full tab.

const PERSON_COLORS = ['#3B82F6', '#D97706']; // same as Overview
const OTHER_COLOR = '#6B7280';
const MAX_TODOS = 6;

const firstName = (user) => (user?.name || user?.email || '?').split(' ')[0];

function useHomeData() {
  const [calendar, setCalendar] = useState(null);
  const [calendarError, setCalendarError] = useState(null);
  const [digest, setDigest] = useState(undefined);
  const [weather, setWeather] = useState(null);
  const [sports, setSports] = useState(null);
  const [stats, setStats] = useState(null);
  const [groceryDue, setGroceryDue] = useState(null);

  const load = useCallback(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    fetchEvents(start, addDays(start, 7))
      .then((evs) => { setCalendar(evs); setCalendarError(null); })
      .catch((err) => setCalendarError(err.message));
    fetchDigest().then(setDigest).catch(() => setDigest(null));
    fetchWeather().then(setWeather).catch(() => {});
    fetchSports().then(setSports).catch(() => {});
    fetchTodoStats().then(setStats).catch(() => {});
    fetchGrocerySuggestions().then(setGroceryDue).catch(() => {});
  }, []);
  useEffect(() => { load(); }, [load]);
  useLiveRefresh(load);

  return { calendar, calendarError, digest, weather, sports, stats, groceryDue };
}

// ── Today strip ──────────────────────────────────────────────────────────────

function Chip({ href, tone, children }) {
  return (
    <a href={href} className={`shrink-0 inline-flex items-center min-h-[36px] px-3 rounded-full border text-xs font-medium ${tone}`}>
      {children}
    </a>
  );
}

function TodayStrip({ eventsToday, overdue, dueToday, groceryDue }) {
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  return (
    <div className="flex gap-2 overflow-x-auto no-scrollbar -mt-1 mb-5 px-1">
      <Chip href="#week" tone="bg-blue-950/50 border-blue-900 text-blue-200">
        🗓️ {eventsToday ? `${plural(eventsToday, 'event')} today` : 'Free today'}
      </Chip>
      {overdue > 0 && (
        <Chip href="#todos" tone="bg-red-950/50 border-red-900 text-red-300">⚠️ {overdue} overdue</Chip>
      )}
      <Chip href="#todos" tone={dueToday ? 'bg-amber-950/50 border-amber-900 text-amber-200' : 'bg-gray-900 border-gray-800 text-gray-400'}>
        ✅ {dueToday ? `${dueToday} due today` : 'Nothing due today'}
      </Chip>
      {groceryDue?.length > 0 && (
        <Link to="/grocery" className="shrink-0 px-3 py-1.5 rounded-full border text-xs font-medium bg-emerald-950/50 border-emerald-900 text-emerald-200">
          🛒 {groceryDue.length} grocer{groceryDue.length === 1 ? 'y' : 'ies'} due
        </Link>
      )}
    </div>
  );
}

// ── Digest in brief ──────────────────────────────────────────────────────────

function DigestBrief({ digest, weather, sports, todayKey }) {
  const weekEnd = toDateStr(addDays(new Date(), 6));
  const items = digest?.items || [];
  const upcoming = (i) => i.eventDate && (i.eventEndDate || i.eventDate) >= todayKey;
  const near = items.filter((i) => i.nearHome && (!i.eventDate || upcoming(i))).slice(0, 2);
  const events = items
    .filter((i) => !i.nearHome && upcoming(i) && i.eventDate <= weekEnd)
    .sort((a, b) => a.eventDate.localeCompare(b.eventDate))
    .slice(0, 3);
  const gamesToday = (sports?.upcoming || []).filter((g) => toDateStr(new Date(g.date)) === todayKey);
  const [now, next] = weather?.periods || [];

  return (
    <Section id="digest" title="Today's digest" icon="📰"
      action={<SectionLink to="/digest">Read it all</SectionLink>}>
      <Panel className="overflow-hidden">
        {now && (
          <Link to="/digest" className="flex items-center gap-3 px-4 py-3 bg-gradient-to-r from-sky-900/50 to-transparent border-b border-gray-800">
            <span className="text-3xl leading-none" aria-hidden="true">{weatherIcon(now.short, now.isDaytime)}</span>
            <div className="min-w-0">
              <div className="text-white"><span className="text-xl font-bold">{now.temperature}°</span> <span className="text-sm text-sky-100">{now.short}</span></div>
              {next && (
                <div className="text-xs text-gray-400 truncate">
                  {next.name}: {next.isDaytime ? 'high' : 'low'} {next.temperature}°{next.rainChance ? `, ${next.rainChance}% rain` : ''}
                </div>
              )}
            </div>
            {weather.alerts.length > 0 && (
              <span className="ml-auto shrink-0 text-xs text-amber-300">⚠️ {weather.alerts[0].event}</span>
            )}
          </Link>
        )}

        {digest === undefined && <div className="h-20 animate-pulse" />}
        {digest === null && <p className="px-4 py-3 text-sm text-gray-400">No digest yet today. It arrives each morning around 6.</p>}
        {digest?.intro && (
          <Link to="/digest" className="block px-4 py-3 border-b border-gray-800">
            <p className="text-[15px] text-gray-100 leading-relaxed line-clamp-4">{digest.intro}</p>
            {digest.date !== todayKey && (
              <p className="text-xs text-gray-500 mt-1">From {relativeDay(digest.date, todayKey).toLowerCase()}'s digest</p>
            )}
          </Link>
        )}

        {near.length > 0 && (
          <>
            <h3 className="px-4 pt-3 text-[11px] uppercase tracking-wide text-emerald-400">🏡 Near home</h3>
            <ul className="divide-y divide-gray-800">
              {near.map((i) => (i.eventDate ? <EventRow key={i.url} item={i} todayKey={todayKey} /> : <Story key={i.url} item={i} />))}
            </ul>
          </>
        )}

        {events.length > 0 && (
          <>
            <h3 className={`px-4 pt-3 text-[11px] uppercase tracking-wide text-rose-300 ${near.length ? 'border-t border-gray-800' : ''}`}>📍 This week around town</h3>
            <ul className="divide-y divide-gray-800">
              {events.map((i) => <EventRow key={i.url} item={{ ...i, summary: null }} todayKey={todayKey} />)}
            </ul>
          </>
        )}

        {gamesToday.length > 0 && (
          <div className="px-4 py-2.5 border-t border-gray-800 text-sm text-gray-300">
            {gamesToday.map((g) => (
              <div key={`${g.team}${g.date}`}>
                <span className="font-medium text-white">{g.team}</span> {g.home ? 'vs' : '@'} {g.opponent} · {g.state === 'in' ? 'Live now' : `Today ${timeOf(g.date)}`}
                {g.broadcast ? ` · ${g.broadcast}` : ''}
              </div>
            ))}
          </div>
        )}
      </Panel>
    </Section>
  );
}

// ── To-dos due ───────────────────────────────────────────────────────────────

function TodosDue({ todos, loading, onComplete, people, stats }) {
  const colorOf = (id) => PERSON_COLORS[people.findIndex((p) => p.id === id)] || OTHER_COLOR;
  const nameOf = (id) => (id == null ? 'Anyone' : firstName(people.find((p) => p.id === id)));
  const open = todos.filter((t) => !t.completedAt);
  // Overdue, today and the next 7 days first; undated ones fill in if there's room
  const dated = sortOpenTodos(open.filter((t) => { const d = daysUntil(t.dueDate); return d !== null && d < 7; }));
  const undated = sortOpenTodos(open.filter((t) => daysUntil(t.dueDate) === null));
  const shown = [...dated, ...undated].slice(0, MAX_TODOS);
  const hidden = open.length - shown.length;

  const weekStart = toDateStr(addDays(new Date(), -new Date().getDay()));
  const doneThisWeek = (stats?.completions || []).filter((c) => toDateStr(new Date(c.completedAt)) >= weekStart).length;

  return (
    <Section id="todos" title="To-dos" icon="✅"
      action={<SectionLink to="/todos">All to-dos</SectionLink>}>
      <Panel className="overflow-hidden">
        {loading ? (
          <div className="h-24 animate-pulse" />
        ) : shown.length === 0 ? (
          <p className="px-4 py-3 text-sm text-gray-400">🎉 All caught up. Nothing open.</p>
        ) : (
          <ul className="divide-y divide-gray-800">
            {shown.map((t) => {
              const due = dueInfo(t.dueDate);
              return (
                <li key={t._id} className="flex items-center gap-3 px-4 py-2.5">
                  <CheckCircle onClick={() => onComplete(t)} label={`Mark "${t.text}" done`} />
                  <div className="flex-1 min-w-0">
                    <div className="text-gray-100 truncate">{t.text}</div>
                    <div className="text-xs text-gray-400 flex items-center gap-1.5">
                      <span className="inline-block w-2 h-2 rounded-full" style={{ background: colorOf(t.assignedTo) }} />
                      {nameOf(t.assignedTo)}
                      {due && <> · <span className={DUE_TONE_CLASS[due.tone]}>{due.label}</span></>}
                      {t.repeat && <> · <span className="text-violet-300">↻ {repeatLabel(t.repeat)}</span></>}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <div className="flex items-center justify-between px-2 border-t border-gray-800 text-xs">
          <Link to="/todos" className="px-2 py-3 text-gray-300 active:text-white">
            {hidden > 0 ? `${hidden} more open →` : 'Add a to-do →'}
          </Link>
          {stats && (
            <Link to="/overview" className="px-2 py-3 text-gray-400 active:text-gray-200">{doneThisWeek} done together this week ›</Link>
          )}
        </div>
      </Panel>
    </Section>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function HomePage({ me, users }) {
  const { calendar, calendarError, digest, weather, sports, stats, groceryDue } = useHomeData();
  const { todos, loading, update } = useTodos(me.id);
  const todayKey = toDateStr(new Date());
  const people = users.length ? users : [me];

  const open = todos.filter((t) => !t.completedAt);
  const overdue = open.filter((t) => daysUntil(t.dueDate) < 0).length;
  const dueToday = open.filter((t) => daysUntil(t.dueDate) === 0).length;
  const eventsToday = (calendar || []).filter((ev) => calStart(ev) <= todayKey && todayKey <= calEnd(ev)).length;

  return (
    <div className="max-w-3xl mx-auto px-4 pt-5 pb-8">
      <PageHeader eyebrow={`${greeting()}, ${firstName(me)}`} title={fmt(new Date(), { weekday: 'long', month: 'long', day: 'numeric' })} />

      <TodayStrip eventsToday={calendar ? eventsToday : 0} overdue={overdue} dueToday={dueToday} groceryDue={groceryDue} />

      <NotificationsBanner />

      <WeatherHeadsUp events={calendar} weather={weather} />
      <WeekAtAGlance id="week" title="Week at a glance" collapsible storageKey="fh_home_week_open" events={calendar} error={calendarError} todayKey={todayKey}
        todos={loading ? null : todos} people={people} meId={me.id} onCompleteTodo={(t) => update(t._id, { completed: true })} />
      <DigestBrief digest={digest} weather={weather} sports={sports} todayKey={todayKey} />
      <TodosDue todos={todos} loading={loading} people={people} stats={stats}
        onComplete={(t) => update(t._id, { completed: true })} />
    </div>
  );
}

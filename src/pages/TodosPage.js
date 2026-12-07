import { useState } from 'react';
import { useTodos } from '../hooks/useTodos';
import NotificationsBanner from '../components/NotificationsBanner';
import {
  PageHeader, Button, inputClass, EmptyState, ErrorNote, SkeletonRows, CheckCircle,
} from '../components/ui';
import { REPEAT_PRESETS, REPEAT_UNITS, sameRepeat, repeatLabel } from '../utils/repeat';
import {
  toDateStr, addDays, todayStr, dueKey, dueInfo, DUE_TONE_CLASS, sortOpenTodos,
} from '../utils/dates';

function firstName(user) {
  return (user?.name || user?.email || '?').split(' ')[0];
}

function timeAgo(isoString) {
  const mins = Math.floor((Date.now() - new Date(isoString).getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 14) return `${days}d ago`;
  return new Date(isoString).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

const chipClass = (active) => `inline-flex items-center min-h-[34px] px-3 rounded-full text-xs font-medium border transition-colors ${
  active ? 'bg-blue-600 border-blue-500 text-white' : 'border-gray-700 text-gray-400 hover:text-white'
}`;

// value is a user id, or null for unassigned ("Anyone")
export function PersonChips({ people, value, onChange, me }) {
  return (
    <div className="flex gap-1.5">
      {people.map((p) => (
        <button key={p.id} type="button" onClick={() => onChange(p.id)} className={chipClass(value === p.id)}>
          {p.id === me.id ? 'Me' : firstName(p)}
        </button>
      ))}
      <button type="button" onClick={() => onChange(null)} className={chipClass(value === null)}>
        Anyone
      </button>
    </div>
  );
}

// Quick picks for a due date, plus a full date picker
export function DueDatePicker({ value, onChange }) {
  const today = todayStr();
  const tomorrow = toDateStr(addDays(new Date(), 1));
  const custom = value && value !== today && value !== tomorrow;
  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      <button type="button" onClick={() => onChange(today)} className={chipClass(value === today)}>Today</button>
      <button type="button" onClick={() => onChange(tomorrow)} className={chipClass(value === tomorrow)}>Tomorrow</button>
      {/* The native date input sits invisibly on top so a tap opens the iOS picker */}
      <label className={`${chipClass(custom)} relative cursor-pointer`}>
        {custom ? new Date(`${value}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) : 'Pick date'}
        <input
          type="date"
          aria-label="Pick a due date"
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          value={value || ''}
          min={today}
          onChange={(e) => onChange(e.target.value || null)}
        />
      </label>
      {value && (
        <button type="button" onClick={() => onChange(null)} className="text-xs text-gray-500 hover:text-gray-300 px-1">
          No date
        </button>
      )}
    </div>
  );
}

// How often a to-do repeats: quick picks, or "Every N days/weeks/months/years"
export function RepeatPicker({ value, onChange }) {
  const isPreset = !value || REPEAT_PRESETS.some((p) => sameRepeat(p, value));
  const [custom, setCustom] = useState(!isPreset);
  const every = value?.every || 2;
  const unit = value?.unit || 'month';
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1.5 flex-wrap">
        {REPEAT_PRESETS.map((p) => (
          <button key={p.label} type="button" className={chipClass(!custom && sameRepeat(p, value))}
            onClick={() => { setCustom(false); onChange({ every: p.every, unit: p.unit }); }}>
            {p.label}
          </button>
        ))}
        <button type="button" className={chipClass(custom)}
          onClick={() => { setCustom(true); onChange(isPreset ? { every: 2, unit: 'month' } : { every, unit }); }}>
          Custom
        </button>
        {value && (
          <button type="button" onClick={() => { setCustom(false); onChange(null); }} className="text-xs text-gray-400 hover:text-gray-200 px-1 py-2">
            Don't repeat
          </button>
        )}
      </div>
      {custom && (
        <div className="flex items-center gap-2 text-sm text-gray-300">
          Every
          <input
            type="number" inputMode="numeric" min="1" max="99" aria-label="Repeat every"
            className="w-16 bg-gray-900 border border-gray-700 rounded-lg px-2 py-1.5 text-white text-center focus:outline-none focus:border-blue-500"
            value={every}
            onChange={(e) => {
              const n = Math.max(1, Math.min(99, parseInt(e.target.value, 10) || 1));
              onChange({ every: n, unit });
            }}
          />
          <select
            aria-label="Repeat unit"
            className="bg-gray-900 border border-gray-700 rounded-lg px-2 py-1.5 text-white focus:outline-none focus:border-blue-500"
            value={unit}
            onChange={(e) => onChange({ every, unit: e.target.value })}
          >
            {REPEAT_UNITS.map((u) => <option key={u} value={u}>{every === 1 ? u : `${u}s`}</option>)}
          </select>
        </div>
      )}
    </div>
  );
}

const RepeatIcon = () => (
  <svg viewBox="0 0 20 20" className="inline w-3.5 h-3.5 -mt-0.5 mr-0.5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d="M4 9a6 6 0 0 1 10.5-3.5L16 7M16 3v4h-4M16 11a6 6 0 0 1-10.5 3.5L4 13M4 17v-4h4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

function TodoItem({ todo, me, people, showOwner, onUpdate, onRemove }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(todo.text);
  const done = !!todo.completedAt;
  const owner = people.find((p) => p.id === todo.assignedTo);
  const unassigned = todo.assignedTo === null;
  const fromSomeoneElse = !unassigned && todo.createdBy?.userId && todo.createdBy.userId !== todo.assignedTo;
  const due = !done && dueInfo(todo.dueDate);

  function save(e) {
    e.preventDefault();
    if (text.trim() && text.trim() !== todo.text) onUpdate(todo._id, { text: text.trim() });
    setEditing(false);
  }

  const meta = done
    ? `Done${todo.completedBy?.name ? ` by ${firstName(todo.completedBy)}` : ''} · ${timeAgo(todo.completedAt)}`
    : [
        unassigned ? 'Anyone' : showOwner && owner && (owner.id === me.id ? 'Mine' : `${firstName(owner)}'s`),
        fromSomeoneElse && `from ${firstName(todo.createdBy)}`,
        timeAgo(todo.createdAt),
      ].filter(Boolean).join(' · ');

  if (editing) {
    return (
      <form onSubmit={save} className="bg-gray-900 border border-blue-700/50 rounded-xl p-3 space-y-3">
        <input
          className="w-full bg-gray-800 border border-gray-700 text-white rounded-lg px-3 py-2 focus:outline-none focus:border-blue-500"
          value={text}
          onChange={(e) => setText(e.target.value)}
          autoFocus
        />
        <div className="flex items-center gap-2 text-xs text-gray-500">
          <span className="w-14">Due</span>
          <DueDatePicker value={dueKey(todo.dueDate)} onChange={(d) => onUpdate(todo._id, { dueDate: d })} />
        </div>
        <div className="flex items-start gap-2 text-xs text-gray-500">
          <span className="w-14 py-2">Repeats</span>
          <RepeatPicker value={todo.repeat} onChange={(r) => onUpdate(todo._id, {
            repeat: r,
            // A repeat needs a date to count from
            ...(r && !todo.dueDate && { dueDate: todayStr() }),
          })} />
        </div>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          {people.length > 1 ? (
            <PersonChips
              people={people}
              me={me}
              value={todo.assignedTo}
              onChange={(id) => onUpdate(todo._id, { assignedTo: id })}
            />
          ) : <span />}
          <div className="flex gap-2">
            <Button variant="danger" size="sm" onClick={() => { if (window.confirm('Delete this to-do?')) onRemove(todo._id); }}>
              Delete
            </Button>
            <Button type="submit" size="sm">Done</Button>
          </div>
        </div>
      </form>
    );
  }

  return (
    <div className={`flex items-start gap-3 bg-gray-900 border rounded-xl px-3 py-3 ${
      due?.tone === 'overdue' ? 'border-red-900/70' : 'border-gray-800'
    }`}>
      <CheckCircle done={done} onClick={() => onUpdate(todo._id, { completed: !done })}
        label={done ? `Mark "${todo.text}" not done` : `Mark "${todo.text}" done`} />
      <button onClick={() => { setText(todo.text); setEditing(true); }} className="flex-1 min-w-0 text-left">
        <div className={`break-words ${done ? 'text-gray-500 line-through' : 'text-gray-100'}`}>{todo.text}</div>
        <div className="text-xs text-gray-400 mt-0.5">
          {due && <span className={`font-medium ${DUE_TONE_CLASS[due.tone]}`}>{due.label}{meta && ' · '}</span>}
          {!done && todo.repeat && <span className="text-violet-300"><RepeatIcon />{repeatLabel(todo.repeat)} · </span>}
          {meta}
        </div>
      </button>
    </div>
  );
}

export default function TodosPage({ me, users }) {
  const { todos, loading, error, add, update, remove } = useTodos(me.id);
  // Me first, then everyone else
  const people = [users.find((u) => u.id === me.id) || me, ...users.filter((u) => u.id !== me.id)];
  const [view, setView] = useState(me.id); // a user id, or 'all'
  const [text, setText] = useState('');
  const [assignee, setAssignee] = useState(me.id);
  const [dueDate, setDueDate] = useState(null);
  const [showDate, setShowDate] = useState(false);
  const [repeat, setRepeat] = useState(null);
  const [showRepeat, setShowRepeat] = useState(false);
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState(null);
  const [showDone, setShowDone] = useState(false);

  function changeView(v) {
    setView(v);
    setAssignee(v === 'all' ? me.id : v);
  }

  async function handleAdd(e) {
    e.preventDefault();
    if (!text.trim()) return;
    setAdding(true);
    setAddError(null);
    try {
      await add(text.trim(), assignee, repeat && !dueDate ? todayStr() : dueDate, repeat);
      setText('');
      // Back to a quick, undated add for the next one
      setDueDate(null);
      setShowDate(false);
      setRepeat(null);
      setShowRepeat(false);
    } catch (err) {
      setAddError(err.message);
    } finally {
      setAdding(false);
    }
  }

  // Unassigned to-dos show on everyone's tab
  const inView = todos.filter((t) => view === 'all' || t.assignedTo === view || t.assignedTo === null);
  const open = sortOpenTodos(inView.filter((t) => !t.completedAt));
  const done = inView
    .filter((t) => t.completedAt)
    .sort((a, b) => b.completedAt.localeCompare(a.completedAt));
  const openCount = (id) => todos.filter((t) => !t.completedAt && (t.assignedTo === id || t.assignedTo === null)).length;

  const tabs = [
    ...people.map((p) => ({ id: p.id, label: p.id === me.id ? 'Mine' : firstName(p), count: openCount(p.id) })),
    ...(people.length > 1 ? [{ id: 'all', label: 'All', count: todos.filter((t) => !t.completedAt).length }] : []),
  ];

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      <div className="max-w-3xl mx-auto px-4 py-5">
        <PageHeader
          title="To-dos"
          subtitle={loading ? null : `${todos.filter((t) => !t.completedAt).length} open for the family`}
        />

        <NotificationsBanner />

        <form onSubmit={handleAdd} className="mb-4">
          <div className="flex gap-2">
            <input
              className={inputClass}
              aria-label="New to-do"
              placeholder="Add a to-do…"
              value={text}
              onChange={(e) => setText(e.target.value)}
              enterKeyHint="done"
            />
            <Button type="submit" disabled={adding || !text.trim()} className="shrink-0">Add</Button>
          </div>
          <div className="flex items-center gap-2 mt-2 text-xs text-gray-500 flex-wrap">
            {people.length > 1 && (
              <>
                For
                <PersonChips people={people} me={me} value={assignee} onChange={setAssignee} />
              </>
            )}
            <span className="flex gap-1.5">
              {!showDate && (
                <button type="button" onClick={() => setShowDate(true)} className={chipClass(false)}>
                  + Due date
                </button>
              )}
              {!showRepeat && (
                <button type="button" onClick={() => { setShowRepeat(true); setRepeat({ every: 1, unit: 'week' }); }} className={chipClass(false)}>
                  <RepeatIcon /> Repeat
                </button>
              )}
            </span>
          </div>
          {showDate && (
            <div className="flex items-center gap-2 mt-2 text-xs text-gray-500">
              <span className="w-14">Due</span>
              <DueDatePicker
                value={dueDate}
                onChange={(d) => { setDueDate(d); if (!d) setShowDate(false); }}
              />
            </div>
          )}
          {showRepeat && (
            <div className="flex items-start gap-2 mt-2 text-xs text-gray-500">
              <span className="w-14 py-2">Repeats</span>
              <RepeatPicker value={repeat} onChange={(r) => { setRepeat(r); if (!r) setShowRepeat(false); }} />
            </div>
          )}
          {showRepeat && repeat && !dueDate && (
            <p className="text-xs text-gray-500 mt-1 ml-16">Starts today. Pick a due date to start on another day.</p>
          )}
          <ErrorNote className="mt-2">{addError}</ErrorNote>
        </form>

        <div className="flex gap-1 bg-gray-900 border border-gray-800 rounded-xl p-1 mb-4">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => changeView(t.id)}
              aria-pressed={view === t.id}
              className={`flex-1 min-h-[40px] rounded-lg text-sm font-medium transition-colors ${
                view === t.id ? 'bg-gray-700 text-white' : 'text-gray-400 hover:text-white'
              }`}
            >
              {t.label}{t.count > 0 && <span className="ml-1 text-gray-400">{t.count}</span>}
            </button>
          ))}
        </div>

        <ErrorNote>{error}</ErrorNote>

        {loading ? (
          <SkeletonRows rows={3} />
        ) : (
          <>
            {open.length === 0 && (
              <EmptyState icon="🎉" title="All caught up">Add something above and it'll show up here.</EmptyState>
            )}
            <div className="space-y-2">
              {open.map((t) => (
                <TodoItem
                  key={t._id}
                  todo={t}
                  me={me}
                  people={people}
                  showOwner={view === 'all'}
                  onUpdate={update}
                  onRemove={remove}
                />
              ))}
            </div>

            {done.length > 0 && (
              <div className="mt-6">
                <button
                  onClick={() => setShowDone((s) => !s)}
                  aria-expanded={showDone}
                  className="-ml-1 px-1 py-2 text-sm text-gray-400 hover:text-gray-200 mb-1"
                >
                  {showDone ? '▾' : '▸'} Completed ({done.length})
                </button>
                {showDone && (
                  <div className="space-y-2">
                    {done.map((t) => (
                      <TodoItem
                        key={t._id}
                        todo={t}
                        me={me}
                        people={people}
                        showOwner={view === 'all'}
                        onUpdate={update}
                        onRemove={remove}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

import { useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { createTodo } from '../services/todosService';
import { addGroceryItem } from '../services/groceryService';
import { createEvent } from '../services/calendarService';
import { PersonChips, DueDatePicker, RepeatPicker } from '../pages/TodosPage';
import { EventFormModal } from '../pages/CalendarPage';
import { Button, inputClass, ErrorNote } from './ui';
import { todayStr } from '../utils/dates';

// One + button that adds a to-do, a grocery item or an event from any page,
// so nothing is lost while you remember it. Hidden on To-dos and Grocery,
// which have their own add box at the top.

const KINDS = [
  { id: 'todo', label: 'To-do', icon: '✅' },
  { id: 'grocery', label: 'Grocery', icon: '🛒' },
  { id: 'event', label: 'Event', icon: '🗓️' },
];
const KIND_KEY = 'fh_quickadd_kind';
// The + opens on the last of these used. Events aren't remembered, so the
// button never reopens straight into the calendar form.
const REMEMBERED = ['todo', 'grocery'];
const startKind = () => (REMEMBERED.includes(localStorage.getItem(KIND_KEY)) ? localStorage.getItem(KIND_KEY) : 'todo');

const changed = () => window.dispatchEvent(new Event('fh:changed'));

function KindTabs({ kind, onPick, className = '' }) {
  return (
    <div className={`grid grid-cols-3 gap-1 bg-gray-950 border border-gray-800 rounded-xl p-1 ${className}`} role="tablist" aria-label="What to add">
      {KINDS.map((k) => (
        <button key={k.id} type="button" role="tab" aria-selected={kind === k.id} onClick={() => onPick(k.id)}
          className={`min-h-[40px] rounded-lg text-sm font-medium transition-colors ${kind === k.id ? 'bg-gray-700 text-white' : 'text-gray-400 hover:text-white'}`}>
          <span aria-hidden="true" className="mr-1">{k.icon}</span>{k.label}
        </button>
      ))}
    </div>
  );
}

function TodoForm({ me, users, onDone }) {
  const people = [users.find((u) => u.id === me.id) || me, ...users.filter((u) => u.id !== me.id)];
  const [text, setText] = useState('');
  const [assignee, setAssignee] = useState(me.id);
  const [dueDate, setDueDate] = useState(null);
  const [repeat, setRepeat] = useState(null);
  const [showRepeat, setShowRepeat] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function submit(e) {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await createTodo({ text: text.trim(), assignedTo: assignee, dueDate: repeat && !dueDate ? todayStr() : dueDate, repeat });
      changed();
      onDone(`Added "${text.trim()}"`);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <input autoFocus className={`${inputClass} w-full`} placeholder="What needs doing?" aria-label="To-do"
        value={text} onChange={(e) => setText(e.target.value)} enterKeyHint="done" />
      {people.length > 1 && (
        <div className="flex items-center gap-2 text-xs text-gray-400">
          <span className="w-14">For</span>
          <PersonChips people={people} me={me} value={assignee} onChange={setAssignee} />
        </div>
      )}
      <div className="flex items-center gap-2 text-xs text-gray-400">
        <span className="w-14">Due</span>
        <DueDatePicker value={dueDate} onChange={setDueDate} />
      </div>
      <div className="flex items-start gap-2 text-xs text-gray-400">
        <span className="w-14 py-2">Repeats</span>
        {showRepeat
          ? <RepeatPicker value={repeat} onChange={(r) => { setRepeat(r); if (!r) setShowRepeat(false); }} />
          : (
            <button type="button" onClick={() => { setShowRepeat(true); setRepeat({ every: 1, unit: 'week' }); }}
              className="inline-flex items-center min-h-[34px] px-3 rounded-full text-xs font-medium border border-gray-700 text-gray-400 hover:text-white">
              No · set a repeat
            </button>
          )}
      </div>
      <ErrorNote className="">{error}</ErrorNote>
      <Button type="submit" disabled={busy || !text.trim()} className="w-full">{busy ? 'Adding…' : 'Add to-do'}</Button>
    </form>
  );
}

// Stays open so several items can go in one after another
function GroceryForm() {
  const [text, setText] = useState('');
  const [added, setAdded] = useState([]);
  const [error, setError] = useState(null);
  const input = useRef(null);

  async function submit(e) {
    e.preventDefault();
    const value = text.trim();
    if (!value) return;
    setText('');
    setError(null);
    try {
      await addGroceryItem(value);
      setAdded((a) => [value, ...a]);
      changed();
    } catch (err) {
      setText(value);
      setError(err.message);
    }
    input.current?.focus();
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="flex gap-2">
        <input ref={input} autoFocus className={inputClass} placeholder="Milk, eggs, paper towels…" aria-label="Grocery item"
          value={text} onChange={(e) => setText(e.target.value)} enterKeyHint="enter" />
        <Button type="submit" disabled={!text.trim()} className="shrink-0">Add</Button>
      </div>
      <ErrorNote className="">{error}</ErrorNote>
      {added.length > 0 ? (
        <p className="text-sm text-green-400" aria-live="polite">✓ Added {added.join(', ')}</p>
      ) : (
        <p className="text-xs text-gray-500">Add as many as you like. They're sorted into store sections on their own.</p>
      )}
    </form>
  );
}

export default function QuickAdd({ me, users }) {
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState(startKind);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 2500);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  if (pathname.startsWith('/todos') || pathname.startsWith('/grocery')) return null;

  function pick(id) {
    setKind(id);
    if (REMEMBERED.includes(id)) localStorage.setItem(KIND_KEY, id);
  }

  function done(message) {
    setOpen(false);
    setToast(message);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => { setKind(startKind()); setOpen(true); }}
        aria-label="Quick add"
        className="fixed z-30 right-4 bottom-[calc(4rem_+_env(safe-area-inset-bottom)_+_1rem)] md:bottom-6 md:right-6 w-14 h-14 rounded-full bg-blue-600 text-white shadow-lg shadow-black/40 flex items-center justify-center hover:bg-blue-500 active:bg-blue-700"
      >
        <svg viewBox="0 0 24 24" className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
          <path d="M12 5v14M5 12h14" strokeLinecap="round" />
        </svg>
      </button>

      {toast && (
        <div role="status" className="fixed z-50 left-1/2 -translate-x-1/2 bottom-[calc(4rem_+_env(safe-area-inset-bottom)_+_5.5rem)] md:bottom-24 px-4 py-2.5 rounded-full bg-gray-800 border border-gray-700 text-sm text-white shadow-lg">
          ✓ {toast}
        </div>
      )}

      {open && kind === 'event' && (
        <EventFormModal
          header={<KindTabs kind={kind} onPick={pick} />}
          onClose={() => setOpen(false)}
          onSave={async (body) => { await createEvent(body); changed(); setToast(`Added "${body.summary}" to the calendar`); }}
        />
      )}

      {open && kind !== 'event' && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-end md:items-center justify-center" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Quick add"
            onClick={(e) => e.stopPropagation()}
            className="w-full md:max-w-md bg-gray-900 border border-gray-700 rounded-t-3xl md:rounded-2xl p-4 pb-[calc(1rem_+_env(safe-area-inset-bottom))] md:pb-4 shadow-2xl"
          >
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-lg font-semibold text-white">Quick add</h2>
              <button type="button" onClick={() => setOpen(false)} className="-mr-2 px-3 py-2 text-sm text-gray-400 hover:text-white">Close</button>
            </div>
            <KindTabs kind={kind} onPick={pick} className="mb-4" />
            {kind === 'todo' && <TodoForm me={me} users={users} onDone={done} />}
            {kind === 'grocery' && <GroceryForm />}
          </div>
        </div>
      )}
    </>
  );
}

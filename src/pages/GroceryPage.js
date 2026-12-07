import { useState } from 'react';
import { useGrocery } from '../hooks/useGrocery';
import { fetchGroceryListItems } from '../services/groceryService';
import { GROCERY_GROUPS, byGroup } from '../utils/groceryGroups';

function firstName(name) {
  return (name || 'Someone').split(' ')[0];
}

function formatDay(iso) {
  return new Date(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

// "by Dan · 2:15 PM" (or the day, if it wasn't today)
function checkedLabel(item) {
  const who = item.checkedBy ? `by ${firstName(item.checkedBy.name)}` : null;
  let when = null;
  if (item.checkedAt) {
    const d = new Date(item.checkedAt);
    when = d.toDateString() === new Date().toDateString()
      ? d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
      : formatDay(item.checkedAt);
  }
  return [who, when].filter(Boolean).join(' · ');
}

export default function GroceryPage({ me }) {
  const {
    items, lists, suggestions, loading, error,
    add, addSuggestion, skipSuggestion, toggle, setGroup, remove, clearChecked, newList,
  } = useGrocery(me);
  const [starting, setStarting] = useState(false);
  const current = lists.find((l) => l.current);
  const past = lists.filter((l) => !l.current);
  const [text, setText] = useState('');
  const [addError, setAddError] = useState(null);

  async function handleAdd(e) {
    e.preventDefault();
    if (!text.trim()) return;
    const value = text.trim();
    setText(''); // clear right away so several items can be typed in a row
    setAddError(null);
    try {
      await add(value);
    } catch (err) {
      setText(value);
      setAddError(err.message);
    }
  }

  async function handleNewList() {
    const left = items.filter((i) => !i.checked).length;
    const msg = left
      ? `Start a new list? The ${left} item${left === 1 ? '' : 's'} not bought yet will move to it.`
      : 'Start a new list?';
    if (!window.confirm(msg)) return;
    setStarting(true);
    setAddError(null);
    try {
      await newList();
    } catch (err) {
      setAddError(err.message);
    } finally {
      setStarting(false);
    }
  }

  const toBuy = items.filter((i) => !i.checked);
  const checked = items.filter((i) => i.checked);

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      <div className="max-w-3xl mx-auto px-4 py-5">
        <div className="flex items-center justify-between gap-3 mb-3">
          <div className="min-w-0">
            <h1 className="text-xl font-bold">Grocery list</h1>
            {current && (
              <p className="text-xs text-gray-500">
                Started {formatDay(current.createdAt)} by {firstName(current.createdBy.name)}
              </p>
            )}
          </div>
          <button
            onClick={handleNewList}
            disabled={starting || loading}
            className="shrink-0 px-3 py-1.5 rounded-lg text-sm border border-gray-700 text-gray-300 hover:text-white hover:bg-gray-800 disabled:opacity-40"
          >
            + New list
          </button>
        </div>

        <form onSubmit={handleAdd} className="flex gap-2 mb-4">
          <input
            className="flex-1 min-w-0 bg-gray-900 border border-gray-700 text-white rounded-xl px-4 py-3 focus:outline-none focus:border-blue-500 placeholder-gray-500"
            placeholder="Add an item…"
            value={text}
            onChange={(e) => setText(e.target.value)}
            enterKeyHint="enter"
          />
          <button
            type="submit"
            disabled={!text.trim()}
            className="shrink-0 bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white font-medium px-4 rounded-xl"
          >
            Add
          </button>
        </form>
        {(addError || error) && <p className="text-red-400 text-sm mb-3">{addError || error}</p>}

        {!loading && suggestions.length > 0 && (
          <Suggestions suggestions={suggestions} onAdd={addSuggestion} onSkip={skipSuggestion} />
        )}

        {loading ? (
          <div className="space-y-2">
            {[...Array(4)].map((_, i) => <div key={i} className="h-12 bg-gray-900 rounded-xl animate-pulse" />)}
          </div>
        ) : (
          <>
            {toBuy.length === 0 && (
              <p className="text-gray-500 text-sm text-center py-8">The list is empty 🛒</p>
            )}
            {toBuy.length > 0 && (
              <div className="space-y-4">
                {byGroup(toBuy).map(({ group, items: groupItems }) => (
                  <section key={group.key}>
                    <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-gray-400 mb-1.5 px-1">
                      <span aria-hidden="true">{group.icon}</span>
                      {group.label}
                      <span className="text-gray-600 font-normal">{groupItems.length}</span>
                    </h2>
                    <ul className="bg-gray-900 border border-gray-800 rounded-xl divide-y divide-gray-800 overflow-hidden">
                      {groupItems.map((item) => (
                        <GroceryRow key={item._id} item={item} onToggle={toggle} onRemove={remove} onGroup={setGroup} />
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            )}

            {checked.length > 0 && (
              <div className="mt-6">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm text-gray-500">In the cart ({checked.length})</span>
                  <button onClick={clearChecked} className="text-sm text-blue-400 hover:text-blue-300">
                    Clear
                  </button>
                </div>
                <ul className="bg-gray-900/50 border border-gray-800 rounded-xl divide-y divide-gray-800 overflow-hidden">
                  {checked.map((item) => (
                    <GroceryRow key={item._id} item={item} onToggle={toggle} onRemove={remove} onGroup={setGroup} />
                  ))}
                </ul>
              </div>
            )}
          </>
        )}

        {past.length > 0 && <PastLists lists={past} />}
      </div>
    </div>
  );
}

// "Probably due": items bought regularly whose usual gap has about passed.
// Tap to add one (or all); ✕ hides it for a few days.
function Suggestions({ suggestions, onAdd, onSkip }) {
  const icon = (key) => (GROCERY_GROUPS.find((g) => g.key === key) || GROCERY_GROUPS[GROCERY_GROUPS.length - 1]).icon;
  return (
    <section className="mb-5">
      <div className="flex items-center justify-between mb-1.5 px-1">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-gray-400">✨ Probably due</h2>
        {suggestions.length > 1 && (
          <button onClick={() => suggestions.forEach(onAdd)} className="text-xs text-blue-400 hover:text-blue-300">
            Add all
          </button>
        )}
      </div>
      <ul className="flex flex-wrap gap-2">
        {suggestions.map((s) => (
          <li key={s.key} className="flex items-stretch bg-gray-900 border border-gray-700 rounded-full overflow-hidden">
            <button
              onClick={() => onAdd(s)}
              className="flex items-center gap-1.5 pl-3 pr-2 py-1.5 text-sm text-gray-100 hover:bg-gray-800 active:bg-gray-800"
              title={`Usually every ${s.everyDays} days · last bought ${s.daysSince} days ago`}
            >
              <span aria-hidden="true">{icon(s.group)}</span>
              <span>+ {s.text}</span>
              <span className="text-xs text-gray-500">{s.daysSince}d</span>
            </button>
            <button
              onClick={() => onSkip(s)}
              className="px-2.5 text-gray-600 hover:text-red-400 border-l border-gray-800"
              aria-label={`Skip ${s.text} for now`}
            >
              ✕
            </button>
          </li>
        ))}
      </ul>
      <p className="text-xs text-gray-600 mt-1.5 px-1">Based on how often you buy them. The number is days since last bought.</p>
    </section>
  );
}

// Earlier lists, newest first; tap one to see what was bought
function PastLists({ lists }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-8">
      <button onClick={() => setOpen((o) => !o)} className="text-sm text-gray-500 hover:text-gray-300 mb-2">
        {open ? '▾' : '▸'} Past lists ({lists.length})
      </button>
      {open && (
        <ul className="bg-gray-900/50 border border-gray-800 rounded-xl divide-y divide-gray-800 overflow-hidden">
          {lists.map((l) => <PastList key={l._id} list={l} />)}
        </ul>
      )}
    </div>
  );
}

function PastList({ list }) {
  const [items, setItems] = useState(null);
  const [expanded, setExpanded] = useState(false);
  const [error, setError] = useState(null);

  function toggle() {
    setExpanded((e) => !e);
    if (!items) fetchGroceryListItems(list._id).then(setItems).catch((err) => setError(err.message));
  }

  const bought = (items || []).filter((i) => i.checked);
  const notBought = (items || []).filter((i) => !i.checked);

  return (
    <li>
      <button onClick={toggle} className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left">
        <span className="min-w-0">
          <span className="block text-gray-100">{formatDay(list.createdAt)}</span>
          <span className="block text-xs text-gray-500">Started by {firstName(list.createdBy.name)}</span>
        </span>
        <span className="text-xs text-gray-400 shrink-0">{list.bought} bought {expanded ? '▾' : '▸'}</span>
      </button>
      {expanded && (
        <div className="px-4 pb-3 text-sm">
          {error ? (
            <p className="text-red-400">{error}</p>
          ) : !items ? (
            <div className="h-6 bg-gray-800/50 rounded animate-pulse" />
          ) : items.length === 0 ? (
            <p className="text-gray-500">Nothing on this list.</p>
          ) : (
            <ul className="space-y-1">
              {bought.map((i) => (
                <li key={i._id} className="flex justify-between gap-3 text-gray-300">
                  <span className="break-words min-w-0">✓ {i.text}</span>
                  <span className="text-xs text-gray-500 shrink-0 text-right">{checkedLabel(i)}</span>
                </li>
              ))}
              {notBought.map((i) => (
                <li key={i._id} className="text-gray-500 break-words">○ {i.text}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </li>
  );
}

function GroceryRow({ item, onToggle, onRemove, onGroup }) {
  const group = GROCERY_GROUPS.find((g) => g.key === item.group) || GROCERY_GROUPS[GROCERY_GROUPS.length - 1];
  return (
    <li className="flex items-center">
      <button onClick={() => onToggle(item)} className="flex-1 min-w-0 flex items-center gap-3 pl-4 pr-2 py-3.5 text-left">
        <span
          className={`w-6 h-6 shrink-0 rounded-md border-2 flex items-center justify-center ${
            item.checked ? 'bg-green-600 border-green-600 text-white' : 'border-gray-600'
          }`}
        >
          {item.checked && <span className="text-xs leading-none">✓</span>}
        </span>
        <span className="min-w-0">
          <span className={`block break-words ${item.checked ? 'text-gray-500 line-through' : 'text-gray-100'}`}>
            {item.text}
          </span>
          {item.checked && checkedLabel(item) && (
            <span className="block text-xs text-green-500/80">✓ {checkedLabel(item)}</span>
          )}
        </span>
      </button>
      {/* Native picker: opens the iOS wheel. The icon shows the current group. */}
      <label className="relative shrink-0 px-2 py-3.5 text-base opacity-60 hover:opacity-100" title={`Group: ${group.label}`}>
        <span aria-hidden="true">{group.icon}</span>
        <select
          value={group.key}
          onChange={(e) => onGroup(item, e.target.value)}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          aria-label={`Group for ${item.text}`}
        >
          {GROCERY_GROUPS.map((g) => <option key={g.key} value={g.key}>{g.icon} {g.label}</option>)}
        </select>
      </label>
      <button
        onClick={() => onRemove(item._id)}
        className="px-4 py-3.5 text-gray-600 hover:text-red-400"
        aria-label={`Remove ${item.text}`}
      >
        ✕
      </button>
    </li>
  );
}

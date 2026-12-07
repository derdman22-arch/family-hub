import { useState, useEffect, useCallback } from 'react';
import {
  fetchGrocery, addGroceryItem, patchGroceryItem, deleteGroceryItem, clearCheckedGrocery,
  fetchGroceryLists, createGroceryList, fetchGrocerySuggestions, skipGrocerySuggestion,
} from '../services/groceryService';
import { useLiveRefresh } from './useLiveRefresh';

// me: the signed-in user, shown as the checker until the server answers
export function useGrocery(me) {
  const [items, setItems] = useState([]);
  const [lists, setLists] = useState([]); // newest (current) first
  const [suggestions, setSuggestions] = useState([]); // "probably due" items
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      // In order: the first-ever items request sets up the initial list
      const nextItems = await fetchGrocery();
      const nextLists = await fetchGroceryLists();
      setItems(nextItems);
      setLists(nextLists);
      // Suggestions are extra: a failure there shouldn't break the list
      fetchGrocerySuggestions().then(setSuggestions).catch(() => {});
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);
  useLiveRefresh(load);

  // Each change is applied locally first so the list feels instant in the store
  // If the request returns the updated item, it replaces the local copy.
  async function run(optimistic, request) {
    setItems(optimistic);
    try {
      const updated = await request();
      if (updated?._id) setItems((prev) => prev.map((i) => (i._id === updated._id ? updated : i)));
    } catch (err) {
      setError(err.message);
      load();
    }
  }

  async function add(text, group) {
    const item = await addGroceryItem(text, group);
    setItems((prev) => [...prev, item]);
    const typed = text.trim().toLowerCase();
    setSuggestions((prev) => prev.filter((s) => s.text.toLowerCase() !== typed));
  }

  // Tap a suggestion: it goes on the list in its usual group
  async function addSuggestion(s) {
    setSuggestions((prev) => prev.filter((x) => x.key !== s.key));
    try {
      await add(s.text, s.group);
    } catch (err) {
      setError(err.message);
      load();
    }
  }

  // Not needed this time: hidden for the family for a few days
  async function skipSuggestion(s) {
    setSuggestions((prev) => prev.filter((x) => x.key !== s.key));
    try {
      await skipGrocerySuggestion(s.key, s.everyDays);
    } catch (err) {
      setError(err.message);
      load();
    }
  }

  const toggle = (item) => run(
    (prev) => prev.map((i) => (i._id === item._id ? {
      ...i,
      checked: !item.checked,
      checkedAt: item.checked ? null : new Date().toISOString(),
      checkedBy: item.checked ? null : { userId: me?.id, name: me?.name },
    } : i)),
    () => patchGroceryItem(item._id, { checked: !item.checked })
  );

  const setGroup = (item, group) => run(
    (prev) => prev.map((i) => (i._id === item._id ? { ...i, group } : i)),
    () => patchGroceryItem(item._id, { group })
  );

  const remove = (id) => run(
    (prev) => prev.filter((i) => i._id !== id),
    () => deleteGroceryItem(id)
  );

  const clearChecked = () => run(
    (prev) => prev.filter((i) => !i.checked),
    () => clearCheckedGrocery()
  );

  // Starts a new current list; the server moves unbought items onto it
  async function newList() {
    await createGroceryList();
    await load();
  }

  return {
    items, lists, suggestions, loading, error,
    add, addSuggestion, skipSuggestion, toggle, setGroup, remove, clearChecked, newList,
  };
}

import { useState, useEffect, useCallback } from 'react';
import {
  fetchGrocery, addGroceryItem, patchGroceryItem, deleteGroceryItem, clearCheckedGrocery,
  fetchGroceryLists, createGroceryList,
} from '../services/groceryService';
import { useLiveRefresh } from './useLiveRefresh';

// me: the signed-in user, shown as the checker until the server answers
export function useGrocery(me) {
  const [items, setItems] = useState([]);
  const [lists, setLists] = useState([]); // newest (current) first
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

  async function add(text) {
    const item = await addGroceryItem(text);
    setItems((prev) => [...prev, item]);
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

  return { items, lists, loading, error, add, toggle, setGroup, remove, clearChecked, newList };
}

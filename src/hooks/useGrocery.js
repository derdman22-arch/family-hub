import { useState, useEffect, useCallback } from 'react';
import {
  fetchGrocery, addGroceryItem, patchGroceryItem, deleteGroceryItem, clearCheckedGrocery,
  fetchGroceryLists, createGroceryList,
} from '../services/groceryService';
import { useLiveRefresh } from './useLiveRefresh';

export function useGrocery() {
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
  async function run(optimistic, request) {
    setItems(optimistic);
    try {
      await request();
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
    (prev) => prev.map((i) => (i._id === item._id ? { ...i, checked: !i.checked } : i)),
    () => patchGroceryItem(item._id, { checked: !item.checked })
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

  return { items, lists, loading, error, add, toggle, remove, clearChecked, newList };
}

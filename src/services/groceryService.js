import { api } from './api';

export const fetchGrocery = () => api('/grocery');
export const addGroceryItem = (text, group) => api('/grocery', { method: 'POST', body: group ? { text, group } : { text } });
export const patchGroceryItem = (id, patch) => api(`/grocery/${id}`, { method: 'PATCH', body: patch });
export const deleteGroceryItem = (id) => api(`/grocery/${id}`, { method: 'DELETE' });
export const clearCheckedGrocery = () => api('/grocery/checked', { method: 'DELETE' });
export const fetchGroceryLists = () => api('/grocery/lists');
export const fetchGroceryListItems = (id) => api(`/grocery/lists/${id}/items`);
export const createGroceryList = () => api('/grocery/lists', { method: 'POST', body: {} });
export const fetchGrocerySuggestions = () => api('/grocery/suggestions');
export const skipGrocerySuggestion = (key, everyDays) =>
  api('/grocery/suggestions/skip', { method: 'POST', body: { key, everyDays } });

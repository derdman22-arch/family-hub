import { api } from './api';

export const fetchDigest = () => api('/digest');
export const fetchWeather = () => api('/digest/weather');
export const fetchSports = () => api('/digest/sports');
export const fetchWatchList = () => api('/digest/watch');
export const addWatch = (text) => api('/digest/watch', { method: 'POST', body: { text } });
export const removeWatch = (id) => api(`/digest/watch/${id}`, { method: 'DELETE' });
export const fetchRunStatus = () => api('/digest/run');
export const runDigestNow = () => api('/digest/run', { method: 'POST' });

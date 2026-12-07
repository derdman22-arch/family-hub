import { api } from './api';

export const fetchDigest = () => api('/digest');
export const fetchWeather = () => api('/digest/weather');
export const fetchSports = () => api('/digest/sports');
export const fetchWatchList = () => api('/digest/watch');
export const addWatch = (text) => api('/digest/watch', { method: 'POST', body: { text } });
export const removeWatch = (id) => api(`/digest/watch/${id}`, { method: 'DELETE' });
export const fetchRunStatus = () => api('/digest/run');
export const runDigestNow = () => api('/digest/run', { method: 'POST' });
export const searchTeams = (q) => api(`/digest/teams/search?q=${encodeURIComponent(q)}`);
export const followTeam = (league, espnId) => api('/digest/teams', { method: 'POST', body: { league, espnId } });
export const unfollowTeam = (id) => api(`/digest/teams/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const fetchBoxScore = (league, event) => api(`/digest/sports/boxscore?league=${encodeURIComponent(league)}&event=${encodeURIComponent(event)}`);

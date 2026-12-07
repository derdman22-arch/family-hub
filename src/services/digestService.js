import { api } from './api';

export const fetchDigest = () => api('/digest');
export const fetchWeather = () => api('/digest/weather');
export const refreshDigest = () => api('/digest/refresh', { method: 'POST' });

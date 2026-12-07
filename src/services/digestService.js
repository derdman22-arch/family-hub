import { api } from './api';

export const fetchDigest = () => api('/digest');
export const fetchWeather = () => api('/digest/weather');
export const fetchSports = () => api('/digest/sports');

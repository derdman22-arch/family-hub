const { getJson } = require('./http');

// Forecast from the National Weather Service (api.weather.gov): free, no key.
// Looked up live (cached 30 minutes) rather than saved, since forecasts change
// through the day. Point is downtown St. Petersburg.
const LAT = 27.7709;
const LON = -82.6793;
const CACHE_MS = 30 * 60 * 1000;

let gridUrls = null; // the /points lookup never changes for a fixed point
let cache = null;

async function lookupGrid() {
  if (!gridUrls) {
    const p = await getJson(`https://api.weather.gov/points/${LAT},${LON}`);
    gridUrls = { daily: p.properties.forecast, hourly: p.properties.forecastHourly };
  }
  return gridUrls;
}

async function fetchAlerts() {
  const data = await getJson(`https://api.weather.gov/alerts/active?point=${LAT},${LON}`);
  return (data.features || []).map((f) => ({
    event: f.properties.event,
    headline: f.properties.headline,
    severity: f.properties.severity,
    ends: f.properties.ends || f.properties.expires,
  }));
}

async function getForecast() {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.value;
  const { daily, hourly } = await lookupGrid();
  const [forecast, alerts, hourlyData] = await Promise.all([
    getJson(daily),
    fetchAlerts().catch(() => []),
    getJson(hourly).catch(() => null), // only used for the rain heads-up
  ]);
  // Hour by hour for the next week, trimmed to what the rain heads-up needs
  const hours = (hourlyData?.properties?.periods || []).slice(0, 168).map((p) => ({
    start: p.startTime,
    rainChance: p.probabilityOfPrecipitation?.value ?? null,
    short: p.shortForecast,
  }));
  const periods = (forecast.properties.periods || []).slice(0, 14).map((p) => ({
    name: p.name,
    start: p.startTime,
    isDaytime: p.isDaytime,
    temperature: p.temperature,
    unit: p.temperatureUnit,
    rainChance: p.probabilityOfPrecipitation?.value ?? null,
    wind: `${p.windSpeed} ${p.windDirection}`.trim(),
    short: p.shortForecast,
    detail: p.detailedForecast,
  }));
  const value = { updated: forecast.properties.updated || forecast.properties.generatedAt, periods, hours, alerts };
  cache = { at: Date.now(), value };
  return value;
}

module.exports = { getForecast };

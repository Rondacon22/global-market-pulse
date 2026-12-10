/**
 * Real weather for the Weather map, from Open-Meteo (free, no key, open CORS).
 *
 * Each visitor's browser fetches it directly, only when the Weather map opens,
 * and keeps it for two hours. Two sets of points:
 *   - a coarse world grid (10° × 15°) for the coloured layers, today's values only;
 *   - the dashboard's weather regions, with a 7-day forecast for the forecast points.
 * About 400 locations per refresh, well inside Open-Meteo's free daily allowance
 * for a single visitor.
 */
import { WEATHER_ZONES } from '../data/weather';

const API = 'https://api.open-meteo.com/v1/forecast';
const CACHE_KEY = 'gmp:wxReal:v1';
const MAX_AGE = 2 * 3600 * 1000;
const DAILY = [
  'temperature_2m_max', 'temperature_2m_min', 'precipitation_sum', 'snowfall_sum',
  'wind_speed_10m_max', 'wind_direction_10m_dominant', 'cloud_cover_mean', 'weather_code',
];

export const GRID = { lat0: -60, lat1: 80, dLat: 10, lng0: -180, dLng: 15 };
GRID.rows = (GRID.lat1 - GRID.lat0) / GRID.dLat + 1; // 15
GRID.cols = 360 / GRID.dLng; // 24

function gridPoints() {
  const pts = [];
  for (let r = 0; r < GRID.rows; r += 1) {
    for (let c = 0; c < GRID.cols; c += 1) pts.push([GRID.lat0 + r * GRID.dLat, GRID.lng0 + c * GRID.dLng]);
  }
  return pts;
}

async function fetchBatch(points, days) {
  const params = new URLSearchParams({
    latitude: points.map((p) => p[0].toFixed(2)).join(','),
    longitude: points.map((p) => p[1].toFixed(2)).join(','),
    daily: DAILY.join(','),
    forecast_days: String(days),
    timezone: 'auto',
    wind_speed_unit: 'kmh',
  });
  const res = await fetch(`${API}?${params}`, { signal: AbortSignal.timeout(20000) });
  const json = await res.json().catch(() => null);
  if (!res.ok || !json || json.error) throw new Error(json?.reason || `Open-Meteo HTTP ${res.status}`);
  const list = Array.isArray(json) ? json : [json];
  if (list.length !== points.length) throw new Error('Open-Meteo returned an unexpected number of places');
  return list.map((loc) => loc.daily);
}

async function fetchAll(points, days, size = 100) {
  const out = [];
  for (let i = 0; i < points.length; i += size) {
    // One batch at a time: kinder to the free service, and a failure stops early.
    // eslint-disable-next-line no-await-in-loop
    out.push(...(await fetchBatch(points.slice(i, i + size), days)));
  }
  return out;
}

const num = (v, d = 0) => (Number.isFinite(v) ? v : d);
const dayValues = (d, i) => ({
  date: d.time?.[i],
  tMax: num(d.temperature_2m_max?.[i]),
  tMin: num(d.temperature_2m_min?.[i]),
  rain: num(d.precipitation_sum?.[i]),
  snow: num(d.snowfall_sum?.[i]),
  wind: num(d.wind_speed_10m_max?.[i]),
  windFrom: num(d.wind_direction_10m_dominant?.[i]),
  cloud: num(d.cloud_cover_mean?.[i]),
  code: num(d.weather_code?.[i]),
});

function readCache() {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE_KEY));
    if (c && Date.now() - c.at < MAX_AGE && c.grid?.length === GRID.rows * GRID.cols) return c;
  } catch { /* private mode */ }
  return null;
}

let inflight = null;

/**
 * Today's grid plus a 7-day forecast per weather region:
 * { at, grid: [{tMax, rain, wind, windFrom, cloud}], zones: {zoneId: [day…]} }.
 */
export function loadRealWeather({ force = false } = {}) {
  if (!force) {
    const c = readCache();
    if (c) return Promise.resolve(c);
  }
  if (inflight) return inflight;
  inflight = (async () => {
    const zonePts = WEATHER_ZONES.map((z) => [z.lat, z.lng]);
    const zoneDaily = await fetchAll(zonePts, 7);
    const gridDaily = await fetchAll(gridPoints(), 1);
    const data = {
      at: Date.now(),
      grid: gridDaily.map((d) => {
        const v = dayValues(d, 0);
        return { tMax: v.tMax, rain: v.rain, wind: v.wind, windFrom: v.windFrom, cloud: v.cloud };
      }),
      zones: Object.fromEntries(WEATHER_ZONES.map((z, k) => [z.id, (zoneDaily[k].time || []).map((_, i) => dayValues(zoneDaily[k], i))])),
    };
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(data)); } catch { /* storage full or private */ }
    return data;
  })().finally(() => { inflight = null; });
  return inflight;
}

/* ------------------------------ point values ------------------------------ */

const toRad = Math.PI / 180;

/**
 * Weather at any point, smoothly interpolated from the grid. Same shape as the
 * simulated weatherAt(): { temp, rain, wind, windDir (radians the wind blows towards, 0 = east), cloud }.
 */
export function realWeatherAt(data, lat, lng) {
  const { lat0, dLat, lng0, dLng, rows, cols } = GRID;
  const y = Math.min(rows - 1, Math.max(0, (lat - lat0) / dLat));
  const x = ((((lng - lng0) / dLng) % cols) + cols) % cols;
  const r0 = Math.min(rows - 2, Math.floor(y));
  const c0 = Math.floor(x);
  const c1 = (c0 + 1) % cols;
  const fy = y - r0;
  const fx = x - c0;
  const g = data.grid;
  const at = (r, c) => g[r * cols + c];
  const p00 = at(r0, c0); const p01 = at(r0, c1); const p10 = at(r0 + 1, c0); const p11 = at(r0 + 1, c1);
  const w00 = (1 - fx) * (1 - fy); const w01 = fx * (1 - fy); const w10 = (1 - fx) * fy; const w11 = fx * fy;
  const mix = (k) => p00[k] * w00 + p01[k] * w01 + p10[k] * w10 + p11[k] * w11;
  // Wind direction: average as vectors so 350° and 10° don't average to 180°.
  let u = 0;
  let v = 0;
  [[p00, w00], [p01, w01], [p10, w10], [p11, w11]].forEach(([p, w]) => {
    const to = (p.windFrom + 180) * toRad; // compass degrees, clockwise from north
    u += Math.sin(to) * p.wind * w;
    v += Math.cos(to) * p.wind * w;
  });
  return { temp: mix('tMax'), rain: mix('rain'), wind: mix('wind'), windDir: Math.atan2(v, u), cloud: mix('cloud') };
}

/* --------------------------- conditions & warnings -------------------------- */

/** WMO weather code → short label and icon. */
export function describeCode(code) {
  if (code >= 95) return { condition: 'Thunderstorms', icon: '⛈️' };
  if (code >= 85) return { condition: 'Snow showers', icon: '🌨️' };
  if (code >= 80) return { condition: 'Rain showers', icon: '🌦️' };
  if (code >= 71) return { condition: 'Snow', icon: '❄️' };
  if (code >= 61) return { condition: 'Rain', icon: '🌧️' };
  if (code >= 51) return { condition: 'Drizzle', icon: '🌦️' };
  if (code >= 45) return { condition: 'Fog', icon: '🌫️' };
  if (code >= 3) return { condition: 'Overcast', icon: '☁️' };
  if (code >= 1) return { condition: 'Partly cloudy', icon: '⛅' };
  return { condition: 'Clear', icon: '☀️' };
}

/** Thresholds for real forecast warnings (per day). */
export const WARNINGS = [
  { id: 'heat', icon: '🌡️', label: 'Extreme heat', test: (d) => d.tMax >= 40, detail: (d) => `${Math.round(d.tMax)}°C` },
  { id: 'cold', icon: '🥶', label: 'Severe cold', test: (d) => d.tMax <= -15, detail: (d) => `high of ${Math.round(d.tMax)}°C` },
  { id: 'rain', icon: '🌧️', label: 'Heavy rain', test: (d) => d.rain >= 50, detail: (d) => `${Math.round(d.rain)} mm` },
  { id: 'snow', icon: '❄️', label: 'Heavy snow', test: (d) => d.snow >= 10, detail: (d) => `${Math.round(d.snow)} cm` },
  { id: 'wind', icon: '💨', label: 'Damaging wind', test: (d) => d.wind >= 62, detail: (d) => `${Math.round(d.wind)} km/h` },
  { id: 'storm', icon: '⛈️', label: 'Thunderstorms', test: (d) => d.code >= 96, detail: () => 'with hail' },
];

/** Warnings for one region's 7-day forecast: [{ warning, day, index }]. Earliest first, one per type. */
export function zoneWarnings(days = []) {
  const out = [];
  WARNINGS.forEach((w) => {
    const i = days.findIndex((d) => w.test(d));
    if (i >= 0) out.push({ ...w, day: days[i], index: i });
  });
  return out.sort((a, b) => a.index - b.index);
}

export const realWeatherAge = (data) => Math.round((Date.now() - data.at) / 60000);

/**
 * Continuous weather field for the Weather map: temperature, precipitation, wind and
 * cloud cover at any point, for a given simulated day.
 *
 * It is a simulation, like the rest of the dashboard: a smooth climate background
 * (latitude, season, prevailing winds, rain belts) plus day-to-day noise, pulled toward
 * the 7-day zone forecasts (so the map agrees with the forecast chips and impact cards),
 * with cyclones adding their own wind and rain around the storm's current position.
 *
 * Only the Weather map imports this file, so it is downloaded and computed only when
 * someone opens that map.
 */
import { WEATHER_ZONES } from '../data/weather';
import { zoneWeather, eventStatus, cyclonePosition, tickMonth } from './weather';

/* ------------------------------ smooth noise ------------------------------ */

function hash(x, y, s) {
  let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const smooth = (t) => t * t * (3 - 2 * t);
/** Value noise in 0..1, wrapping east–west every 360°. */
function noise(lat, lng, cell, seed) {
  const gx = (lng + 180) / cell;
  const gy = (lat + 90) / cell;
  const wrap = Math.round(360 / cell);
  const x0 = Math.floor(gx);
  const y0 = Math.floor(gy);
  const fx = smooth(gx - x0);
  const fy = smooth(gy - y0);
  const X0 = ((x0 % wrap) + wrap) % wrap;
  const X1 = (X0 + 1) % wrap;
  const a = hash(X0, y0, seed);
  const b = hash(X1, y0, seed);
  const c = hash(X0, y0 + 1, seed);
  const d = hash(X1, y0 + 1, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
const fbm = (lat, lng, seed) => 0.65 * noise(lat, lng, 18, seed) + 0.35 * noise(lat, lng, 7, seed + 17);

const toRad = Math.PI / 180;
/** Great-circle distance in km. */
function distKm(lat1, lng1, lat2, lng2) {
  const dLat = (lat2 - lat1) * toRad;
  const dLng = (lng2 - lng1) * toRad;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(s)));
}

/* ------------------------------ per-day context ------------------------------ */

const cache = new Map();

/**
 * Everything that doesn't depend on the point: zone conditions for the day (with the
 * events known by then), cyclone positions and the season. Cached per day.
 */
export function fieldContext(sim, tick) {
  const key = `${tick}:${sim.weatherLog.length}:${sim.weatherLog[sim.weatherLog.length - 1]?.id || ''}`;
  if (cache.has(key)) return cache.get(key);
  const known = sim.weatherLog.filter((e) => e.tAnn <= tick);
  const zones = WEATHER_ZONES.map((z) => ({ z, w: zoneWeather(z, tick, known) }));
  const cyclones = known
    .filter((e) => e.type === 'cyclone' && eventStatus(e, tick) === 'active')
    .map((e) => { const [lat, lng] = cyclonePosition(e, tick); return { lat, lng, I: e.intensity }; });
  const month = tickMonth(tick);
  // Seasonal shift of the tropical rain belt: ~+8° in July, ~−8° in January.
  const itcz = 8 * Math.cos((2 * Math.PI * (month - 7)) / 12);
  const ctx = { tick, month, itcz, zones, cyclones, day: tick % 100000 };
  cache.set(key, ctx);
  if (cache.size > 40) cache.delete(cache.keys().next().value);
  return ctx;
}

/* ------------------------------ point values ------------------------------ */

/**
 * Weather at a point. Returns { temp (°C, daytime high), rain (mm/day), wind (km/h),
 * windDir (radians, the direction the wind blows towards; 0 = east), cloud (0–100 %) }.
 */
export function weatherAt(ctx, lat, lng) {
  const { month, itcz, day } = ctx;
  const aLat = Math.abs(lat);
  const north = lat >= 0;

  // Temperature: warm tropics, cold poles, bigger seasonal swing at high latitudes.
  const season = Math.cos((2 * Math.PI * (month - (north ? 7 : 1))) / 12);
  let temp = 33 - 48 * (aLat / 90) ** 1.6 + 15 * (aLat / 90) ** 0.9 * season + (fbm(lat, lng, day) - 0.5) * 7;

  // Rain belts: the tropical belt (follows the season), mid-latitude storm tracks; dry subtropics.
  const tropical = Math.exp(-(((lat - itcz) / 9) ** 2));
  const stormTrack = Math.exp(-(((aLat - 50) / 11) ** 2)) * (0.6 + 0.4 * (north ? -season : season) + 0.4);
  const wetness = 0.12 + 0.95 * tropical + 0.55 * stormTrack;
  const cells = fbm(lat, lng, day * 3 + 101);
  let rain = Math.max(0, cells - (0.62 - 0.22 * wetness)) * 60 * wetness;

  // Prevailing winds: easterly trades, westerlies in mid-latitudes, polar easterlies.
  const band = aLat < 30 ? -1 : aLat < 60 ? 1 : -1;
  let u = band * (aLat < 30 ? 14 : aLat < 60 ? 22 : 10) * (0.6 + fbm(lat, lng, day + 503) * 0.8);
  let v = (fbm(lat, lng, day + 907) - 0.5) * 22 + (aLat < 30 ? (north ? -5 : 5) : 0);

  let cloud = Math.min(100, 15 + wetness * 30 + cells * 40 + rain * 2.2);

  // Pull toward the zone forecasts so the map matches the forecast points.
  let wSum = 0;
  let tAdj = 0;
  let rAdj = 0;
  let windAdj = 0;
  for (let k = 0; k < ctx.zones.length; k += 1) {
    const { z, w } = ctx.zones[k];
    if (Math.abs(z.lat - lat) > 25) continue;
    const d = distKm(lat, lng, z.lat, z.lng);
    const reach = z.radiusKm * 1.8;
    if (d > reach * 2.2) continue;
    const wt = Math.exp(-((d / reach) ** 2));
    wSum += wt;
    tAdj += wt * (w.tMax - temp);
    rAdj += wt * (w.rain - rain);
    windAdj += wt * (w.wind - Math.hypot(u, v));
  }
  if (wSum > 0) {
    const k = Math.min(1, wSum);
    temp += (tAdj / wSum) * k;
    rain = Math.max(0, rain + (rAdj / wSum) * k);
    const sp = Math.hypot(u, v) || 1;
    const target = Math.max(2, sp + (windAdj / wSum) * k);
    u *= target / sp;
    v *= target / sp;
    cloud = Math.min(100, Math.max(cloud, 20 + rain * 2.5));
  }

  // Cyclones: a spinning wind field with heavy rain near the eye.
  for (let k = 0; k < ctx.cyclones.length; k += 1) {
    const c = ctx.cyclones[k];
    const d = distKm(lat, lng, c.lat, c.lng);
    if (d > 1600) continue;
    const core = Math.exp(-((d / 450) ** 2));
    const ring = Math.exp(-(((d - 120) / 380) ** 2));
    const speed = (80 + 140 * c.I) * ring;
    // Counter-clockwise in the north, clockwise in the south (tangential direction).
    const ang = Math.atan2(lat - c.lat, (lng - c.lng) * Math.cos(lat * toRad)) + (c.lat >= 0 ? Math.PI / 2 : -Math.PI / 2);
    u = u * (1 - ring) + Math.cos(ang) * speed;
    v = v * (1 - ring) + Math.sin(ang) * speed;
    rain = Math.max(rain, (120 + 180 * c.I) * core);
    cloud = Math.max(cloud, 100 * Math.exp(-((d / 900) ** 2)));
  }

  return { temp, rain, wind: Math.hypot(u, v), windDir: Math.atan2(v, u), cloud };
}

/* ------------------------------ colour scales ------------------------------ */
/*
 * Deliberately different from the main map: no green, red, amber or the main map's
 * blues, so weather colours can't be mistaken for market or alert colours.
 */
export const SCALES = {
  temp: {
    label: 'Temperature', unit: '°C', min: -20, max: 45,
    ticks: [-20, 0, 15, 30, 45],
    stops: ['#2a1b5c', '#5b3fa8', '#9b86d9', '#e6ddf3', '#f3b6d6', '#db5fa0', '#9c1c66'],
  },
  rain: {
    label: 'Precipitation', unit: 'mm/day', min: 0, max: 60,
    ticks: [0, 5, 20, 60], curve: 0.5,
    stops: ['#ccf7fb', '#67e0ee', '#14b3c9', '#3f62c9', '#5b2bb5'],
  },
  wind: {
    label: 'Wind', unit: 'km/h', min: 0, max: 120,
    ticks: [0, 20, 60, 120], curve: 0.6,
    stops: ['#e2e8f0', '#b4bfcf', '#8391a6', '#55627a', '#2b3446'],
  },
  cloud: {
    label: 'Cloud cover', unit: '%', min: 0, max: 100,
    ticks: [0, 50, 100],
    stops: ['#94a3b8', '#cbd5e1', '#f8fafc'],
  },
};

const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const STOP_RGB = Object.fromEntries(Object.entries(SCALES).map(([k, s]) => [k, s.stops.map(hexRgb)]));

/** Position of a value along a scale, 0..1 (rain and wind use a curve so light values show). */
export function scalePos(kind, value) {
  const s = SCALES[kind];
  const t = Math.min(1, Math.max(0, (value - s.min) / (s.max - s.min)));
  return s.curve ? t ** s.curve : t;
}

/** [r, g, b, alpha 0..1] for a value. Light rain, calm air and clear sky fade out. */
export function colorFor(kind, value) {
  const t = scalePos(kind, value);
  const stops = STOP_RGB[kind];
  const x = t * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  const f = x - i;
  const rgb = stops[i].map((c, j) => c + (stops[i + 1][j] - c) * f);
  let a = 0.72;
  if (kind === 'rain') a = value < 0.5 ? 0 : Math.min(0.8, 0.25 + t * 0.7);
  if (kind === 'wind') a = 0.2 + t * 0.6;
  if (kind === 'cloud') a = Math.max(0, (value - 15) / 85) * 0.85;
  return [rgb[0], rgb[1], rgb[2], a];
}

export const gradientCss = (kind) => `linear-gradient(90deg, ${SCALES[kind].stops.join(',')})`;

/**
 * Weather data adapters — plug-in points for real forecasts.
 *
 * Today the app uses simulated forecasts (src/engine/weather.js) so the browser and the
 * alert server agree on every storm. To use real data, call these adapters on the alert
 * server (keys stay secret there), convert results with the `to*` helpers into the
 * shared shapes below, and feed them to the simulator in place of `maybeSpawnWeather`.
 *
 * Shared shapes
 *   DailyForecast  { date: 'YYYY-MM-DD', tMax, tMin, rain (mm), snow (cm), wind (km/h), condition }
 *   WeatherHazard  { type: heatwave|drought|flood|storm|cyclone|snow, start: ISO, end: ISO,
 *                    severity: 0–1, confidence: 0–1, source, headline }
 *
 * Keys (server-side env vars): OPENWEATHER_KEY, TOMORROW_KEY. NOAA needs no key but
 * requires a descriptive User-Agent.
 */
import { getJson } from './http';

const kmh = (ms) => Math.round(ms * 3.6);

/* ---------------- OpenWeatherMap — One Call API 3.0 ---------------- */
// https://openweathermap.org/api/one-call-3
export async function openWeatherForecast(lat, lng, key) {
  const j = await getJson(`https://api.openweathermap.org/data/3.0/onecall?lat=${lat}&lon=${lng}&exclude=minutely,hourly&units=metric&appid=${key}`);
  const daily = (j.daily || []).slice(0, 8).map((d) => ({
    date: new Date(d.dt * 1000).toISOString().slice(0, 10),
    tMax: Math.round(d.temp.max),
    tMin: Math.round(d.temp.min),
    rain: Math.round(d.rain || 0),
    snow: Math.round((d.snow || 0) / 10),
    wind: kmh(d.wind_speed),
    condition: d.weather?.[0]?.main || '',
  }));
  const hazards = (j.alerts || []).map((a) => toHazard(a.event, a.start * 1000, a.end * 1000, a.description, 'OpenWeatherMap'));
  return { daily, hazards: hazards.filter(Boolean) };
}

/* ---------------- Tomorrow.io — Timelines + Events ---------------- */
// https://docs.tomorrow.io/reference/get-timelines
export async function tomorrowForecast(lat, lng, key) {
  const fields = 'temperatureMax,temperatureMin,precipitationIntensityAvg,snowAccumulationSum,windSpeedMax,weatherCodeMax';
  const j = await getJson(`https://api.tomorrow.io/v4/timelines?location=${lat},${lng}&fields=${fields}&timesteps=1d&units=metric&apikey=${key}`);
  const intervals = j.data?.timelines?.[0]?.intervals || [];
  const daily = intervals.slice(0, 8).map((i) => ({
    date: i.startTime.slice(0, 10),
    tMax: Math.round(i.values.temperatureMax),
    tMin: Math.round(i.values.temperatureMin),
    rain: Math.round((i.values.precipitationIntensityAvg || 0) * 24),
    snow: Math.round(i.values.snowAccumulationSum || 0),
    wind: kmh(i.values.windSpeedMax || 0),
    condition: String(i.values.weatherCodeMax || ''),
  }));
  return { daily, hazards: hazardsFromDaily(daily, 'Tomorrow.io') };
}

/* ---------------- NOAA / National Weather Service (US only) ---------------- */
// https://www.weather.gov/documentation/services-web-api  ·  hurricanes: https://www.nhc.noaa.gov/gis/
export async function noaaAlerts(lat, lng) {
  const j = await getJson(`https://api.weather.gov/alerts/active?point=${lat},${lng}`);
  return (j.features || [])
    .map((f) => toHazard(f.properties.event, Date.parse(f.properties.onset || f.properties.effective), Date.parse(f.properties.ends || f.properties.expires), f.properties.headline, 'NOAA', f.properties.severity, f.properties.certainty))
    .filter(Boolean);
}

/* ---------------- mapping helpers ---------------- */

const TYPE_PATTERNS = [
  ['cyclone', /hurricane|typhoon|cyclone|tropical storm/i],
  ['heatwave', /heat/i],
  ['drought', /drought|red flag|fire weather/i],
  ['flood', /flood|monsoon|heavy rain/i],
  ['snow', /snow|blizzard|winter|freeze|frost|ice|cold/i],
  ['storm', /storm|wind|thunder|tornado|hail|sand|dust/i],
];
const SEVERITY = { Extreme: 1, Severe: 0.8, Moderate: 0.55, Minor: 0.35 };
const CERTAINTY = { Observed: 0.97, Likely: 0.8, Possible: 0.55, Unlikely: 0.3 };

export function toHazard(eventName, startMs, endMs, headline, source, severity, certainty) {
  const type = TYPE_PATTERNS.find(([, re]) => re.test(eventName || ''))?.[0];
  if (!type) return null;
  return {
    type,
    start: new Date(startMs).toISOString(),
    end: new Date(endMs || startMs + 86_400_000).toISOString(),
    severity: SEVERITY[severity] ?? 0.6,
    confidence: CERTAINTY[certainty] ?? 0.7,
    source,
    headline: headline || eventName,
  };
}

/** Derive hazards from a daily forecast when the provider has no alert feed. */
export function hazardsFromDaily(daily, source) {
  const out = [];
  daily.forEach((d) => {
    const at = (type, severity) => out.push({ type, start: `${d.date}T00:00:00Z`, end: `${d.date}T23:59:59Z`, severity, confidence: 0.7, source, headline: `${type} on ${d.date}` });
    if (d.tMax >= 40) at('heatwave', Math.min(1, (d.tMax - 36) / 10));
    if (d.rain >= 80) at('flood', Math.min(1, d.rain / 200));
    if (d.wind >= 118) at('cyclone', Math.min(1, d.wind / 220));
    else if (d.wind >= 70) at('storm', Math.min(1, d.wind / 120));
    if (d.snow >= 10) at('snow', Math.min(1, d.snow / 40));
  });
  return out;
}

/**
 * Convert a provider hazard into a simulator weather event for a zone.
 * `tickOf(ms)` maps a timestamp to a simulation tick.
 */
export function hazardToEvent(hazard, zoneId, tickOf, nowTick) {
  return {
    type: hazard.type,
    zone: zoneId,
    tAnn: nowTick,
    tStart: Math.max(nowTick, tickOf(Date.parse(hazard.start))),
    tEnd: Math.max(nowTick, tickOf(Date.parse(hazard.end))),
    intensity: hazard.severity,
    conf0: hazard.confidence,
    bend: 0,
  };
}

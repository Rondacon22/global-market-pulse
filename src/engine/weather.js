/**
 * Weather engine + Market Impact Engine.
 *
 * Weather events are part of the deterministic market simulation: each tick (= one
 * simulated day) may announce a new event with a few days' forecast lead time. While an
 * event is forecast or active it nudges commodity prices, sector growth, inflation and
 * supply-chain stress in the affected markets, so the "Weather vs Market" chart shows a
 * real link. `assessImpact()` explains each event: which sectors and commodities move,
 * in which direction, by roughly how much, and why.
 */
import { WEATHER_TYPES, WEATHER_ZONES, ZONE_BY_ID, COMMODITY_BY_ID, COMMODITY_MARKETS } from '../data/weather';
import { COUNTRY_BY_ISO3 } from '../data/countries';
import { SECTOR_BY_ID } from '../data/sectors';
import { hashString } from './rng';

const TICK_MS_LOCAL = 60_000;
const EPOCH_LOCAL = Date.UTC(2026, 0, 1);
/** Calendar month (1–12) of a tick on the shared clock — deterministic for server and browser. */
export const tickMonth = (tick) => new Date(EPOCH_LOCAL + tick * TICK_MS_LOCAL).getUTCMonth() + 1;

export const SCORE_LEVELS = [
  { id: 'Low', min: 0, color: '#22c55e', severity: null },
  { id: 'Medium', min: 3.5, color: '#eab308', severity: 'watch' },
  { id: 'High', min: 6.5, color: '#f97316', severity: 'warning' },
  { id: 'Severe', min: 8.5, color: '#ef4444', severity: 'critical' },
];

export function eventLabel(ev) {
  const zone = ZONE_BY_ID[ev.zone];
  const custom = zone?.hazards?.[ev.type]?.label;
  if (custom) return custom;
  if (ev.type === 'cyclone') return zone?.cycloneName || 'Cyclone';
  return WEATHER_TYPES[ev.type].label;
}

export function intensityWord(i) {
  return i >= 0.85 ? 'Extreme' : i >= 0.65 ? 'Severe' : i >= 0.45 ? 'Strong' : 'Moderate';
}

/* ----------------------------- impact engine ----------------------------- */

const r = (lo, hi) => [lo, hi];
const cropName = (ids) => {
  const names = ids.map((c) => COMMODITY_BY_ID[c].name.toLowerCase());
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0];
};

/**
 * Impact templates per event type. Each item:
 *  kind: commodity | sector | price | logistics
 *  id: commodity/sector id (or 'food' / 'imports' / 'ports' / 'power')
 *  dir: +1 (price/value up) or −1
 *  pct: [lo, hi] at full intensity (percentage points for 'price')
 *  label, phrase (for alerts: "Expect …"), why (one plain sentence)
 */
function templates(ev, zone) {
  const a = zone.assets;
  const crops = a.crops || [];
  const items = [];
  const add = (it) => items.push(it);
  const cropItems = (lo, hi, why) => crops.forEach((c, i) => add({
    kind: 'commodity', id: c, dir: 1, pct: r(lo * (1 - i * 0.15), hi * (1 - i * 0.15)),
    phrase: `higher ${COMMODITY_BY_ID[c].name.toLowerCase()} prices`, why,
  }));

  switch (ev.type) {
    case 'heatwave':
      if (crops.length) {
        cropItems(2, 7, `Extreme heat cuts ${cropName(crops)} yields, tightening supply.`);
        add({ kind: 'sector', id: 'agriculture', dir: -1, pct: r(3, 8), phrase: 'crop losses', why: 'Heat stress lowers farm output and incomes.' });
        add({ kind: 'price', id: 'food', dir: 1, pct: r(0.2, 0.6), label: 'Food prices', phrase: 'rising food prices', why: 'Smaller harvests push up local food prices.' });
      }
      add({ kind: 'sector', id: 'energy', dir: 1, pct: r(2, 5), label: 'Electricity demand', phrase: 'an electricity demand surge', why: 'Air-conditioning use drives a spike in power demand.' });
      if (a.gasPower || a.gasDemand) add({ kind: 'commodity', id: 'gas', dir: 1, pct: r(1, 4), phrase: 'higher gas prices', why: 'More gas is burned to generate electricity.' });
      if (ev.intensity > 0.7) add({ kind: 'sector', id: 'healthcare', dir: 1, pct: r(1, 2), label: 'Healthcare demand', phrase: 'pressure on hospitals', why: 'Heat-related illness raises demand for care.' });
      if (a.oilgas) add({ kind: 'logistics', id: 'power', dir: 1, pct: r(1, 3), label: 'Grid strain', phrase: 'grid strain', why: 'Peak cooling load strains the power grid and outdoor work slows.' });
      break;
    case 'drought':
      if (crops.length) {
        cropItems(4, 12, `A lasting dry spell threatens ${cropName(crops)} harvests.`);
        add({ kind: 'sector', id: 'agriculture', dir: -1, pct: r(5, 12), phrase: 'major crop losses', why: 'Failed or reduced harvests cut farm revenue.' });
        add({ kind: 'price', id: 'food', dir: 1, pct: r(0.3, 0.9), label: 'Food prices', phrase: 'food inflation', why: 'Food costs climb as local supply shrinks.' });
        add({ kind: 'sector', id: 'fmcg', dir: -1, pct: r(1, 3), label: 'FMCG margins', phrase: 'squeezed FMCG margins', why: 'Packaged-food makers pay more for raw ingredients.' });
      }
      if (a.river) add({ kind: 'commodity', id: 'freight', dir: 1, pct: r(2, 6), label: 'Shipping costs', phrase: 'higher barge and shipping costs', why: 'Low river levels limit how much cargo barges can carry.' });
      break;
    case 'flood':
      if (crops.length) {
        cropItems(2, 6, `Flooded fields damage ${cropName(crops)} crops.`);
        add({ kind: 'sector', id: 'agriculture', dir: -1, pct: r(4, 10), phrase: 'agriculture losses', why: 'Standing water destroys crops and livestock.' });
      }
      add({ kind: 'sector', id: 'fmcg', dir: -1, pct: r(1, 4), label: 'FMCG margins', phrase: 'rising FMCG prices', why: 'Disrupted supply pushes up prices of everyday goods and squeezes FMCG margins.' });
      add({ kind: 'logistics', id: 'roads', dir: 1, pct: r(2, 6), label: 'Logistics delays', phrase: 'logistics delays', why: 'Cut roads and rail lines delay deliveries.' });
      add({ kind: 'sector', id: 'realestate', dir: -1, pct: r(1, 3), label: 'Property damage', phrase: 'property damage', why: 'Homes and warehouses face repair costs.' });
      add({ kind: 'sector', id: 'finance', dir: -1, pct: r(1, 2), label: 'Insurance claims', phrase: 'insurance claims', why: 'Insurers and lenders absorb flood losses.' });
      if (a.port) add({ kind: 'logistics', id: 'ports', dir: 1, pct: r(1, 4), label: 'Port delays', phrase: 'port delays', why: 'Waterlogged terminals slow loading and unloading.' });
      break;
    case 'cyclone':
      if (a.port) {
        add({ kind: 'logistics', id: 'ports', dir: 1, pct: r(4, 10), label: 'Port delays', phrase: 'shipping delays', why: 'Ports close and ships wait offshore until the storm passes.' });
        add({ kind: 'commodity', id: 'freight', dir: 1, pct: r(3, 9), label: 'Shipping costs', phrase: 'higher shipping costs', why: 'Port closures and rerouting push up container freight rates.' });
      }
      if (a.importer) add({ kind: 'price', id: 'imports', dir: 1, pct: r(0.2, 0.7), label: 'Import costs', phrase: 'an import cost spike', why: 'Delayed cargo and higher freight raise the cost of imported goods.' });
      if (a.electronics) add({ kind: 'sector', id: 'technology', dir: -1, pct: r(2, 6), label: 'Electronics supply chain', phrase: 'electronics supply chain disruption', why: 'Factory shutdowns and port delays hold up chips and components.' });
      if (a.oilgas) {
        add({ kind: 'commodity', id: 'oil', dir: 1, pct: r(2, 6), phrase: 'higher oil prices', why: 'Offshore platforms and refineries shut in production.' });
        add({ kind: 'commodity', id: 'gas', dir: 1, pct: r(3, 10), phrase: 'higher gas prices', why: 'Gas output and export terminals are disrupted.' });
        add({ kind: 'sector', id: 'energy', dir: 1, pct: r(1, 4), label: 'Energy stocks', phrase: 'energy price gains', why: 'Tighter supply lifts prices for producers outside the storm.' });
      }
      if (crops.length) cropItems(1, 4, `Wind and flooding damage ${cropName(crops)} crops.`);
      add({ kind: 'sector', id: 'realestate', dir: -1, pct: r(2, 5), label: 'Property damage', phrase: 'property damage', why: 'Wind and storm surge damage buildings near the coast.' });
      add({ kind: 'sector', id: 'finance', dir: -1, pct: r(1, 4), label: 'Insurance claims', phrase: 'insurance losses', why: 'Insurers face large claims after landfall.' });
      break;
    case 'storm':
      add({ kind: 'sector', id: 'retail', dir: -1, pct: r(1, 3), label: 'Retail footfall', phrase: 'store closures', why: 'Shoppers stay home and some stores lose power.' });
      add({ kind: 'sector', id: 'finance', dir: -1, pct: r(1, 2), label: 'Insurance claims', phrase: 'insurance claims', why: 'Wind and hail damage lead to insurance claims.' });
      if (a.port) add({ kind: 'logistics', id: 'ports', dir: 1, pct: r(1, 4), label: 'Port delays', phrase: 'port delays', why: 'High winds suspend crane and ferry operations.' });
      if (a.oilgas) add({ kind: 'commodity', id: 'gas', dir: 1, pct: r(1, 3), phrase: 'brief gas price spikes', why: 'Offshore operations pause during the storm.' });
      if (crops.length) cropItems(0.5, 2, `Hail and wind can damage ${cropName(crops)} crops.`);
      break;
    case 'snow': {
      const frost = zone.hazards.snow?.label === 'Frost';
      if (frost && crops.includes('coffee')) {
        add({ kind: 'commodity', id: 'coffee', dir: 1, pct: r(5, 15), phrase: 'a coffee price spike', why: 'Frost kills coffee buds, cutting next season’s crop.' });
        add({ kind: 'sector', id: 'agriculture', dir: -1, pct: r(3, 8), phrase: 'crop damage', why: 'Frost damages coffee and sugarcane fields.' });
        break;
      }
      if (a.gasDemand || zone.lat > 35) add({ kind: 'commodity', id: 'gas', dir: 1, pct: r(4, 12), phrase: 'higher natural gas prices', why: 'Heating demand jumps as temperatures drop early.' });
      add({ kind: 'sector', id: 'energy', dir: 1, pct: r(2, 6), label: 'Energy stocks', phrase: 'energy stock gains', why: 'Utilities and gas producers benefit from higher demand.' });
      add({ kind: 'sector', id: 'retail', dir: 1, pct: r(1, 3), label: 'Heating & winter goods', phrase: 'higher heating demand', why: 'Sales of heaters, fuel and winter clothing rise.' });
      add({ kind: 'logistics', id: 'roads', dir: 1, pct: r(1, 4), label: 'Transport disruption', phrase: 'transport disruption', why: 'Snow and ice slow road, rail and air freight.' });
      if (crops.includes('wheat')) add({ kind: 'commodity', id: 'wheat', dir: 1, pct: r(0.5, 2), phrase: 'firmer wheat prices', why: 'Early cold can damage winter wheat before snow cover forms.' });
      break;
    }
    default:
  }
  return items;
}

const impactCache = new Map();

/** Assess one event: scaled impact items, score and plain-language explanation. */
export function assessImpact(ev) {
  const key = `${ev.id}:${ev.type}:${ev.zone}:${ev.intensity.toFixed(3)}`;
  if (impactCache.has(key)) return impactCache.get(key);
  const zone = ZONE_BY_ID[ev.zone];
  const scale = 0.55 + 0.6 * ev.intensity;
  const round = (x) => Math.round(x * 2) / 2;
  const items = templates(ev, zone).map((it) => {
    const lo = it.kind === 'price' ? +(it.pct[0] * scale).toFixed(1) : round(it.pct[0] * scale);
    const hi = it.kind === 'price' ? +(it.pct[1] * scale).toFixed(1) : round(it.pct[1] * scale);
    const label = it.label || (it.kind === 'commodity' ? COMMODITY_BY_ID[it.id].name : SECTOR_BY_ID[it.id]?.name || it.id);
    return { ...it, pct: [lo, Math.max(lo, hi)], mid: (lo + hi) / 2, label };
  });
  const magnitude = items.filter((i) => i.kind !== 'price').reduce((m, i) => Math.max(m, i.mid), 0);
  const breadth = Math.min(1.5, items.length * 0.15);
  const value = magnitude * (0.35 + 0.75 * ev.intensity) + breadth * ev.intensity;
  const level = SCORE_LEVELS.slice().reverse().find((l) => value >= l.min);

  const markets = [ev.iso3];
  items.filter((i) => i.kind === 'commodity').forEach((i) => (COMMODITY_MARKETS[i.id] || []).forEach((m) => { if (!markets.includes(m)) markets.push(m); }));

  const sorted = items.slice().sort((x, y) => y.mid - x.mid);
  const result = { items: sorted, score: level.id, scoreValue: value, color: level.color, severity: level.severity, markets: markets.slice(0, 6) };
  impactCache.set(key, result);
  if (impactCache.size > 2000) impactCache.delete(impactCache.keys().next().value);
  return result;
}

/* ------------------------------ event timing ------------------------------ */

export function eventStatus(ev, tick) {
  if (tick < ev.tAnn) return 'unknown';
  if (tick < ev.tStart) return 'forecast';
  if (tick <= ev.tEnd) return 'active';
  return 'ended';
}

export function eventConfidence(ev, tick) {
  if (tick >= ev.tStart) return 0.97;
  const span = Math.max(1, ev.tStart - ev.tAnn);
  const progress = Math.min(1, Math.max(0, (tick - ev.tAnn) / span));
  return Math.min(0.95, ev.conf0 + (0.95 - ev.conf0) * progress);
}

export const hoursUntil = (ev, tick) => Math.max(0, (ev.tStart - tick) * 24);

/** Cyclone position at a tick: forms offshore, makes landfall a day after start, decays inland. */
export function cyclonePosition(ev, tick) {
  const zone = ZONE_BY_ID[ev.zone];
  const from = zone.cycloneFrom || [zone.lat - 4, zone.lng + 4];
  const to = [zone.lat, zone.lng];
  const landfall = ev.tStart + 1;
  const dLat = to[0] - from[0];
  const dLng = to[1] - from[1];
  const len = Math.hypot(dLat, dLng) || 1;
  const perp = [-dLng / len, dLat / len];
  if (tick <= landfall) {
    const u = Math.min(1, Math.max(0, (tick - ev.tAnn) / Math.max(1, landfall - ev.tAnn)));
    const bend = Math.sin(Math.PI * u) * ev.bend * len * 0.25;
    return [from[0] + dLat * u + perp[0] * bend, from[1] + dLng * u + perp[1] * bend];
  }
  const k = (tick - landfall) * 0.18;
  return [to[0] + (dLat / len) * k * 2 + perp[0] * ev.bend * k, to[1] + (dLng / len) * k * 2 + perp[1] * ev.bend * k];
}

export function cycloneTrack(ev) {
  const pts = [];
  for (let t = ev.tAnn; t <= ev.tEnd; t += 0.25) pts.push(cyclonePosition(ev, t));
  return pts;
}

/* -------------------------- simulation integration ------------------------- */

const zoneList = WEATHER_ZONES;

/** Maybe announce a new event this tick (called from the simulator with its tick RNG). */
export function maybeSpawnWeather(sim, rand) {
  if (rand() >= 0.34) return null;
  const month = tickMonth(sim.tick);
  const busy = new Set(sim.weather.filter((e) => e.tEnd >= sim.tick).map((e) => e.zone));
  const options = [];
  let total = 0;
  zoneList.forEach((zone) => {
    if (busy.has(zone.id)) return;
    Object.entries(zone.hazards).forEach(([type, h]) => {
      const w = h.w * (h.m.includes(month) ? 1 : 0.06);
      options.push([zone, type, w]);
      total += w;
    });
  });
  if (!options.length) return null;
  let x = rand() * total;
  let pick = options[0];
  for (const o of options) { x -= o[2]; if (x <= 0) { pick = o; break; } }
  const [zone, type] = pick;
  const def = WEATHER_TYPES[type];
  const lead = def.lead[0] + Math.floor(rand() * (def.lead[1] - def.lead[0] + 1));
  const dur = def.dur[0] + Math.floor(rand() * (def.dur[1] - def.dur[0] + 1));
  const intensity = 0.3 + 0.7 * rand() ** 1.6;
  return addWeatherEvent(sim, {
    type, zone: zone.id, tAnn: sim.tick, tStart: sim.tick + lead, tEnd: sim.tick + lead + dur - 1,
    intensity, conf0: 0.5 + rand() * 0.25, bend: rand() * 2 - 1,
  });
}

export function addWeatherEvent(sim, e) {
  const zone = ZONE_BY_ID[e.zone];
  const ev = { id: `wx${(sim.weatherSeq += 1)}`, iso3: zone.iso3, ...e };
  sim.weather.push(ev);
  sim.weatherLog.push(ev);
  return ev;
}

/**
 * Effects of all forecast/active events for the tick being simulated.
 * Commodities move from announcement (markets price forecasts ahead);
 * sectors, inflation and logistics are hit while the event is under way.
 */
export function weatherEffects(sim, tick) {
  const commodity = {};
  const country = {};
  const forIso = (iso) => {
    if (!country[iso]) country[iso] = { sectors: {}, inflation: 0, supply: 0, sentiment: 0 };
    return country[iso];
  };
  sim.weather.forEach((ev) => {
    if (tick < ev.tAnn || tick > ev.tEnd) return;
    const imp = assessImpact(ev);
    const active = tick >= ev.tStart;
    const priceDays = ev.tEnd - ev.tAnn + 1;
    const dur = ev.tEnd - ev.tStart + 1;
    imp.items.forEach((it) => {
      if (it.kind === 'commodity') {
        commodity[it.id] = (commodity[it.id] || 0) + (it.dir * it.mid) / 100 / priceDays;
      }
      if (!active) return;
      const c = forIso(ev.iso3);
      if (it.kind === 'sector') c.sectors[it.id] = (c.sectors[it.id] || 0) + (it.dir * it.mid * 0.25) / dur;
      if (it.kind === 'price') c.inflation += it.mid / dur;
      if (it.kind === 'logistics') c.supply += (it.mid * 2.2) / dur;
    });
    if (active && imp.score === 'Severe') forIso(ev.iso3).sentiment -= 0.025;
  });
  return { commodity, country };
}

/** Drop finished events from the live list and old ones from the history log. */
export function pruneWeather(sim, oldestTick) {
  sim.weather = sim.weather.filter((e) => e.tEnd >= sim.tick);
  sim.weatherLog = sim.weatherLog.filter((e) => e.tEnd >= oldestTick - 1);
}

/* ------------------------------ forecasts ------------------------------ */

const noise = (key) => (hashString(key) % 10_000) / 10_000;

/** Simulated daily weather for a zone (current conditions or forecast), including known events. */
export function zoneWeather(zone, tick, events = []) {
  const month = tickMonth(tick);
  const peak = zone.lat >= 0 ? 7 : 1;
  const tNorm = zone.tAvg + zone.tAmp * Math.cos((2 * Math.PI * (month - peak)) / 12);
  const n1 = noise(`${zone.id}:t:${tick}`);
  const n2 = noise(`${zone.id}:r:${tick}`);
  const n3 = noise(`${zone.id}:a:${tick}`);
  let tMax = tNorm + 4 + (n1 - 0.5) * 4;
  let tMin = tNorm - 4 + (n3 - 0.5) * 3;
  const wet = zone.wet.includes(month);
  let rain = n2 < (wet ? 0.6 : 0.2) ? (wet ? zone.rainWet : zone.rainDry * 3) * (0.3 + 1.6 * n3) : 0;
  let wind = 8 + n1 * 18;
  let snow = 0;
  let event = null;

  events.forEach((ev) => {
    if (ev.zone !== zone.id || tick < ev.tStart || tick > ev.tEnd) return;
    const I = ev.intensity;
    event = ev;
    switch (ev.type) {
      case 'heatwave': tMax += 5 + 6 * I; tMin += 3 + 2 * I; rain = 0; break;
      case 'drought': tMax += 2 + 2 * I; rain = 0; break;
      case 'flood': rain = 60 + 140 * I * (0.6 + n2 * 0.8); break;
      case 'cyclone': rain = 90 + 160 * I; wind = 110 + 110 * I; break;
      case 'storm': rain = 20 + 35 * I; wind = 65 + 45 * I; break;
      case 'snow':
        if (zone.hazards.snow?.label === 'Frost') { tMin = Math.min(tMin, -1 - 3 * I); tMax -= 6 * I; } else {
          tMax = Math.min(tMax - 7 * I, 2); tMin -= 8 * I; snow = rain > 0 || n2 < 0.5 ? 8 + 30 * I : 0; rain = 0;
        }
        break;
      default:
    }
  });

  let icon = n1 > 0.55 ? '☀️' : '⛅';
  let condition = n1 > 0.55 ? 'Sunny' : 'Partly cloudy';
  if (rain > 2) { icon = '🌦️'; condition = 'Showers'; }
  if (rain > 15) { icon = '🌧️'; condition = 'Heavy rain'; }
  if (tMax > 36) { icon = '☀️'; condition = 'Hot'; }
  if (event) {
    if (event.type === 'cyclone') { icon = '🌀'; condition = eventLabel(event); }
    else if (event.type === 'storm') { icon = '⛈️'; condition = eventLabel(event); }
    else if (event.type === 'snow') { icon = snow > 0 ? '❄️' : '🥶'; condition = eventLabel(event); }
    else if (event.type === 'heatwave') { icon = '🔥'; condition = 'Heatwave'; }
    else if (event.type === 'drought') { icon = '🏜️'; condition = 'Dry & hot'; }
    else if (event.type === 'flood') { icon = '🌊'; condition = eventLabel(event); }
  }
  return {
    tick,
    tMax: Math.round(tMax),
    tMin: Math.round(Math.min(tMin, tMax - 2)),
    rain: Math.round(rain),
    snow: Math.round(snow),
    wind: Math.round(wind),
    icon,
    condition,
    eventId: event?.id || null,
  };
}

/** Today + next `days` days for a zone, using only events already announced at `tick`. */
export function zoneForecast(zone, tick, events, days = 7) {
  const known = events.filter((e) => e.tAnn <= tick);
  return Array.from({ length: days + 1 }, (_, k) => zoneWeather(zone, tick + k, known));
}

/** Plain-language explanation shown on event cards and in alerts. */
export function explainEvent(ev, tick, fmtDate) {
  const zone = ZONE_BY_ID[ev.zone];
  const imp = assessImpact(ev);
  const status = eventStatus(ev, tick);
  const label = eventLabel(ev);
  const conf = Math.round(eventConfidence(ev, tick) * 100);
  const when = status === 'active'
    ? `is affecting ${zone.name} now, until ${fmtDate(ev.tEnd)}`
    : status === 'ended'
      ? `hit ${zone.name} from ${fmtDate(ev.tStart)} to ${fmtDate(ev.tEnd)}`
      : `is forecast for ${zone.name} from ${fmtDate(ev.tStart)} to ${fmtDate(ev.tEnd)} (${conf}% confidence)`;
  const word = intensityWord(ev.intensity);
  const lead = `${/^[AEIOU]/.test(word) ? 'An' : 'A'} ${word.toLowerCase()} ${label.toLowerCase()} ${when}.`;
  const why = [...new Set(imp.items.map((i) => i.why))].slice(0, 3).join(' ');
  return `${lead} ${why}`;
}

/** Short "Expect …" phrase built from the biggest impacts. */
export function expectPhrase(ev) {
  const { items } = assessImpact(ev);
  // Biggest effect, plus the consumer-price effect if there is one (e.g. "an import cost spike").
  const first = items[0];
  const second = items.find((i) => i !== first && i.kind === 'price') || items.find((i) => i !== first && i.phrase !== first?.phrase);
  const phrases = [first, second].filter(Boolean).map((i) => i.phrase);
  return phrases.length ? `Expect ${phrases.join(' and ')}.` : '';
}

export function countryName(iso3) {
  return COUNTRY_BY_ISO3[iso3]?.name || iso3;
}

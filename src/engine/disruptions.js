/**
 * Logistics disruptions + "avoid zones".
 *
 * Non-weather disruptions (port congestion, strikes, road closures, border delays and
 * conflict zones) are part of the deterministic simulation, like weather, so browsers and
 * the alert server agree. `routeConditions()` merges them with weather events into one
 * list of conditions, each with a time window and per-mode effects that the route planner
 * applies when a route would pass through.
 */
import { NODES, NODE_BY_ID, ROAD, CONFLICT_REGIONS, DISRUPTION_TYPES } from '../data/logistics';
import { ZONE_BY_ID } from '../data/weather';
import { eventLabel } from './weather';

const PORTS = NODES.filter((n) => n.port && !n.wp);
const BORDERS = NODES.filter((n) => n.border);
const STRIKE_COUNTRIES = ['PAK', 'IND', 'DEU', 'FRA', 'GBR', 'USA', 'KOR', 'ZAF', 'NGA', 'ARG'];
const REGION_BY_ID = Object.fromEntries(CONFLICT_REGIONS.map((r) => [r.id, r]));
const TYPE_WEIGHTS = [['congestion', 3], ['strike', 2], ['closure', 2], ['border', 2], ['conflict', 1]];
const DUR = { congestion: [4, 12], strike: [2, 6], closure: [1, 4], border: [2, 8], conflict: [10, 30] };

export const levelOf = (s) => (s >= 0.75 ? 'critical' : s >= 0.5 ? 'warning' : 'watch');
export const LEVEL_COLOR = { watch: '#eab308', warning: '#f97316', critical: '#ef4444' };
export const LEVEL_RANK = { watch: 1, warning: 2, critical: 3 };

const pick = (arr, rand) => arr[Math.floor(rand() * arr.length)];
function weighted(list, rand) {
  const total = list.reduce((a, [, w]) => a + w, 0);
  let x = rand() * total;
  for (const [v, w] of list) { x -= w; if (x <= 0) return v; }
  return list[0][0];
}

/** Fill in the descriptive fields a disruption needs (location, name, affected modes). */
export function describeDisruption(d) {
  const out = { ...d };
  if (d.nodeId) {
    const n = NODE_BY_ID[d.nodeId];
    Object.assign(out, { lat: n.lat, lng: n.lng, radiusKm: 0, name: n.name, iso3: n.iso3, iso2: n.iso2 });
  } else if (d.edge) {
    const a = NODE_BY_ID[d.edge[0]];
    const b = NODE_BY_ID[d.edge[1]];
    const road = ROAD.find(([x, y]) => (x === d.edge[0] && y === d.edge[1]) || (x === d.edge[1] && y === d.edge[0]));
    Object.assign(out, { lat: (a.lat + b.lat) / 2, lng: (a.lng + b.lng) / 2, radiusKm: 0, name: `${road?.[2] || 'Road'} (${a.name}–${b.name})`, iso3: a.iso3, iso2: a.iso2 });
  } else if (d.regionId) {
    const r = REGION_BY_ID[d.regionId];
    Object.assign(out, { lat: r.lat, lng: r.lng, radiusKm: r.radiusKm, name: r.name, iso3: '', iso2: '' });
  } else if (d.iso3) {
    out.name = `${d.iso3} ${d.modes.join(' & ')} network`;
  }
  if (!out.modes?.length) {
    out.modes = { congestion: ['sea'], strike: ['sea'], closure: ['road'], border: ['road', 'rail'], conflict: ['sea', 'air'] }[d.type];
  }
  return out;
}

export function addDisruption(sim, d) {
  const dz = describeDisruption({ id: `dz${(sim.disruptionSeq += 1)}`, ...d });
  sim.disruptions.push(dz);
  sim.disruptionLog.push(dz);
  return dz;
}

/** Maybe start a new disruption this tick (uses the simulator's tick RNG). */
export function maybeSpawnDisruption(sim, rand) {
  if (rand() >= 0.22) return null;
  const type = weighted(TYPE_WEIGHTS, rand);
  const severity = 0.3 + 0.7 * rand() ** 1.3;
  const [lo, hi] = DUR[type];
  const dur = lo + Math.floor(rand() * (hi - lo + 1));
  const lead = type === 'strike' ? 1 : 0;
  const base = { type, severity, tAnn: sim.tick, tStart: sim.tick + lead, tEnd: sim.tick + lead + dur - 1 };
  const busy = new Set(sim.disruptions.filter((d) => d.tEnd >= sim.tick).map((d) => d.nodeId || d.regionId || d.edge?.join('-') || d.iso3));
  let target;
  switch (type) {
    case 'congestion': target = { nodeId: pick(PORTS, rand).id }; break;
    case 'strike':
      target = rand() < 0.6 ? { nodeId: pick(PORTS, rand).id, modes: ['sea'] } : { iso3: pick(STRIKE_COUNTRIES, rand), modes: rand() < 0.5 ? ['rail'] : ['road', 'rail'] };
      break;
    case 'closure': { const e = pick(ROAD, rand); target = { edge: [e[0], e[1]] }; break; }
    case 'border': target = { nodeId: pick(BORDERS, rand).id }; break;
    case 'conflict': target = { regionId: weighted(CONFLICT_REGIONS.map((r) => [r.id, r.w]), rand) }; break;
    default: return null;
  }
  const key = target.nodeId || target.regionId || target.edge?.join('-') || target.iso3;
  if (busy.has(key)) return null;
  return addDisruption(sim, { ...base, ...target });
}

export function pruneDisruptions(sim, oldestTick) {
  sim.disruptions = sim.disruptions.filter((d) => d.tEnd >= sim.tick);
  sim.disruptionLog = sim.disruptionLog.filter((d) => d.tEnd >= oldestTick - 1);
}

export function encodeDisruption(d) {
  return [d.id, d.type, d.nodeId || '', d.edge?.[0] || '', d.edge?.[1] || '', d.regionId || '', d.nodeId || d.edge || d.regionId ? '' : d.iso3 || '', (d.modes || []).join('|'), d.severity, d.tAnn, d.tStart, d.tEnd];
}

export function decodeDisruption([id, type, nodeId, ea, eb, regionId, iso3, modes, severity, tAnn, tStart, tEnd]) {
  return describeDisruption({
    id, type, nodeId: nodeId || undefined, edge: ea ? [ea, eb] : undefined, regionId: regionId || undefined,
    iso3: iso3 || undefined, modes: modes ? modes.split('|') : [], severity, tAnn, tStart, tEnd,
  });
}

/* ------------------------------ effects ------------------------------ */

/** Per-mode effect of a disruption: extra hours, delay risk, surcharge ($/FEU), closed. */
function disruptionEffects(d) {
  const s = d.severity;
  const fx = {};
  const set = (mode, e) => { if (d.modes.includes(mode)) fx[mode] = e; };
  switch (d.type) {
    case 'congestion':
      set('sea', { hours: 12 + 84 * s, risk: 0.1 + 0.25 * s, surcharge: 100 + 400 * s });
      set('air', { hours: 2 + 6 * s, risk: 0.1 + 0.2 * s });
      break;
    case 'strike':
      set('sea', { hours: 24 + 96 * s, risk: 0.25 + 0.35 * s, surcharge: 150 + 300 * s, closed: s > 0.9 });
      set('rail', { hours: 12 + 36 * s, risk: 0.2 + 0.3 * s });
      set('road', { hours: 6 + 18 * s, risk: 0.15 + 0.2 * s });
      break;
    case 'closure': set('road', { hours: 10 + 30 * s, risk: 0.3 + 0.4 * s, closed: s > 0.6 }); break;
    case 'border':
      set('road', { hours: 12 + 60 * s, risk: 0.1 + 0.3 * s });
      set('rail', { hours: 10 + 48 * s, risk: 0.1 + 0.25 * s });
      break;
    case 'conflict':
      // Above ~0.75 carriers stop transiting (they reroute, e.g. around the Cape).
      set('sea', { hours: 30 + 70 * s, risk: 0.3 + 0.45 * s, surcharge: 300 + 1500 * s, closed: s >= 0.75 });
      set('air', { hours: 2 + 3 * s, risk: 0.05 + 0.1 * s, surcharge: 0 });
      break;
    default:
  }
  return fx;
}

const REASON = {
  congestion: (d) => `Ships are waiting about ${Math.round((12 + 84 * d.severity) / 24 * 10) / 10} days to berth at ${d.name}.`,
  strike: (d) => (d.nodeId ? `Dock workers at ${d.name} are on strike.` : `A ${d.modes.join(' and ')} strike is slowing freight in ${d.iso3}.`),
  closure: (d) => `${d.name} is ${d.severity > 0.6 ? 'closed' : 'partly closed'} (landslide, protest or accident).`,
  border: (d) => `Long queues at ${d.name}: inspections and paperwork are slow.`,
  conflict: (d) => `Security risk in the ${d.name}: ships face naval escorts, rerouting and war-risk insurance.`,
};

/** Weather events as route conditions (cyclones, storms, floods, snow, extreme heat). */
function weatherCondition(ev) {
  const zone = ZONE_BY_ID[ev.zone];
  const I = ev.intensity;
  let type;
  let effects;
  let radius = zone.radiusKm * 1.3;
  switch (ev.type) {
    case 'cyclone':
      type = 'storm'; radius = zone.radiusKm * 2.2;
      effects = { sea: { hours: 36 + 48 * I, risk: 0.35 + 0.3 * I, surcharge: 200, closed: false }, air: { hours: 8 + 8 * I, risk: 0.2 }, road: { hours: 16 + 24 * I, risk: 0.25 }, rail: { hours: 12 + 18 * I, risk: 0.2 } };
      break;
    case 'storm':
      type = 'storm';
      effects = { sea: { hours: 8 + 14 * I, risk: 0.15 + 0.2 * I }, air: { hours: 3 + 6 * I, risk: 0.1 + 0.1 * I }, road: { hours: 3 + 6 * I, risk: 0.1 } };
      break;
    case 'flood':
      type = 'flood';
      effects = { road: { hours: 18 + 36 * I, risk: 0.3 + 0.3 * I, closed: I > 0.8 }, rail: { hours: 16 + 30 * I, risk: 0.25 + 0.3 * I, closed: I > 0.88 }, sea: { hours: 6 + 12 * I, risk: 0.1 } };
      break;
    case 'snow':
      if (zone.hazards.snow?.label === 'Frost') return null;
      type = 'snow';
      effects = { road: { hours: 8 + 20 * I, risk: 0.2 + 0.25 * I }, rail: { hours: 6 + 14 * I, risk: 0.15 + 0.2 * I }, air: { hours: 4 + 8 * I, risk: 0.15 + 0.15 * I } };
      break;
    case 'heatwave':
      type = 'heat';
      effects = { rail: { hours: 2 + 6 * I, risk: 0.05 + 0.1 * I }, road: { hours: 1 + 4 * I, risk: 0.05 + 0.05 * I }, air: { hours: 1 + 2 * I, risk: 0.05 } };
      break;
    default:
      return null;
  }
  const severity = Math.min(1, I * (ev.type === 'cyclone' ? 1.05 : ev.type === 'heatwave' ? 0.8 : 0.95));
  return {
    id: `cw-${ev.id}`,
    source: 'weather',
    eventId: ev.id,
    type,
    name: zone.name,
    label: eventLabel(ev),
    iso3: ev.iso3,
    iso2: '',
    lat: zone.lat,
    lng: zone.lng,
    radiusKm: radius,
    modes: Object.keys(effects),
    severity,
    level: levelOf(severity),
    tAnn: ev.tAnn,
    tStart: ev.tStart,
    tEnd: ev.tEnd,
    effects,
    reason: `${eventLabel(ev)} near ${zone.name}.`,
  };
}

const condCache = { key: '', list: [] };

/** All conditions (weather + disruptions) announced by `tick` that haven't ended. */
export function routeConditions(sim, tick) {
  const key = `${tick}:${sim.weatherSeq}:${sim.disruptionSeq}:${sim.weatherLog.length}:${sim.disruptionLog.length}`;
  if (condCache.key === key && condCache.sim === sim) return condCache.list;
  const list = [];
  sim.weatherLog.forEach((ev) => {
    if (ev.tAnn > tick || ev.tEnd < tick) return;
    const c = weatherCondition(ev);
    if (c) list.push(c);
  });
  sim.disruptionLog.forEach((d) => {
    if (d.tAnn > tick || d.tEnd < tick) return;
    list.push({
      ...d,
      id: `cd-${d.id}`,
      source: 'disruption',
      disruptionId: d.id,
      label: DISRUPTION_TYPES[d.type].label,
      level: levelOf(d.severity),
      effects: disruptionEffects(d),
      reason: REASON[d.type](d),
    });
  });
  condCache.key = key;
  condCache.sim = sim;
  condCache.list = list;
  return list;
}

/** Avoid-zone list for the map, filtered by mode and minimum level. */
export function avoidZones(sim, tick, { mode = 'all', minLevel = 'watch' } = {}) {
  return routeConditions(sim, tick).filter((c) => (mode === 'all' || c.modes.includes(mode)) && LEVEL_RANK[c.level] >= LEVEL_RANK[minLevel]);
}

/** Market side effects of active disruptions for the tick being simulated. */
export function disruptionMarketEffects(sim, tick) {
  const country = {};
  const commodity = {};
  sim.disruptions.forEach((d) => {
    if (tick < d.tStart || tick > d.tEnd) return;
    const s = d.severity;
    if ((d.type === 'congestion' || d.type === 'strike' || d.type === 'border') && d.iso3) {
      country[d.iso3] = (country[d.iso3] || 0) + 2.5 * s;
    }
    if (d.type === 'congestion' || (d.type === 'strike' && d.nodeId)) commodity.freight = (commodity.freight || 0) + 0.0015 * s;
    if (d.type === 'conflict') {
      commodity.freight = (commodity.freight || 0) + 0.006 * s;
      if (d.regionId === 'hormuz' || d.regionId === 'redsea') commodity.oil = (commodity.oil || 0) + 0.004 * s;
      if (d.regionId === 'blacksea') commodity.wheat = (commodity.wheat || 0) + 0.003 * s;
    }
  });
  return { country, commodity };
}

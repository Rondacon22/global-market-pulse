/**
 * Smart route planner.
 *
 * Builds a per-mode network (road / rail / sea / air) with first- and last-mile road
 * access, then finds the fastest routes with time-dependent conditions: a storm, strike
 * or closure only counts if the shipment would pass through while it is happening.
 * Yen's algorithm gives the recommended route plus up to two alternatives; the best
 * routes under normal conditions that are now disrupted become "routes to avoid".
 */
import { NODES, NODE_BY_ID, ROAD, RAIL, SEA, CANALS, AIR_HUBS, CHOKE_PRIORITY } from '../data/logistics';
import { WEATHER_ZONES, ZONE_BY_ID } from '../data/weather';
import { routeConditions } from './disruptions';
import { zoneWeather } from './weather';

const R = 6371;
const rad = (d) => (d * Math.PI) / 180;
export function haversine(a, b) {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const SPEED = { road: 70, rail: 42, sea: 33, air: 820 };
const FACTOR = { road: 1.25, rail: 1.2, sea: 1.06, air: 1.0, access: 1.3 };
const BASE_RISK = { road: 0.04, rail: 0.05, sea: 0.06, air: 0.03 };
const ACCESS_KM = 1300;

function samples(a, b, dist) {
  const n = Math.max(1, Math.ceil(dist / 250));
  let bl = b.lng;
  if (bl - a.lng > 180) bl -= 360;
  if (a.lng - bl > 180) bl += 360;
  return Array.from({ length: n + 1 }, (_, i) => {
    let lng = a.lng + ((bl - a.lng) * i) / n;
    if (lng > 180) lng -= 360;
    if (lng < -180) lng += 360;
    return { lat: a.lat + ((b.lat - a.lat) * i) / n, lng };
  });
}

const FAST_ROAD = /motorway|expressway|M-\d|I-\d|A\d|E\d|G\d|N\d|Hwy|Highway \d|Autobahn/i;
const roadSpeed = (name) => (/GT Road|Khyber|Makran|via Cambodia|Balkan/i.test(name) ? 52 : FAST_ROAD.test(name) ? 80 : 62);

function makeEdge(mode, a, b, name, factor = 1, kind = mode) {
  const A = NODE_BY_ID[a];
  const B = NODE_BY_ID[b];
  const dist = haversine(A, B) * FACTOR[kind] * factor;
  return {
    id: `${kind}:${a}:${b}`, mode: kind === 'access' ? 'road' : mode, access: kind === 'access', a, b, name, dist,
    speed: mode === 'road' ? roadSpeed(name) : SPEED[mode], pts: samples(A, B, dist),
  };
}

/** Road distances (and geometry) from a place to every place reachable by road within `maxKm`. */
function roadReach(start, maxKm) {
  const roads = baseEdges('road');
  const dist = new Map([[start, 0]]);
  const prev = new Map();
  const done = new Set();
  for (;;) {
    let u = null;
    let best = Infinity;
    dist.forEach((d, k) => { if (!done.has(k) && d < best) { best = d; u = k; } });
    if (u == null || best > maxKm) break;
    done.add(u);
    roads.forEach((e) => {
      if (e.a !== u && e.b !== u) return;
      const v = e.a === u ? e.b : e.a;
      const nd = best + e.dist;
      if (nd < (dist.get(v) ?? Infinity)) { dist.set(v, nd); prev.set(v, { u, e }); }
    });
  }
  const out = [];
  done.forEach((v) => {
    if (v === start) return;
    const chain = [];
    let cur = v;
    while (cur !== start) { const p = prev.get(cur); chain.unshift(p.e); cur = p.u; }
    out.push({ id: v, dist: dist.get(v), chain });
  });
  return out;
}

const BASE = {};
function baseEdges(mode) {
  if (BASE[mode]) return BASE[mode];
  let list = [];
  if (mode === 'road') list = ROAD.map(([a, b, n, f]) => makeEdge('road', a, b, n, f || 1));
  if (mode === 'rail') list = RAIL.map(([a, b, n]) => makeEdge('rail', a, b, n));
  if (mode === 'sea') list = SEA.map(([a, b]) => makeEdge('sea', a, b, 'Shipping lane'));
  if (mode === 'air') {
    const ap = NODES.filter((n) => n.air);
    for (let i = 0; i < ap.length; i += 1) {
      for (let j = i + 1; j < ap.length; j += 1) {
        if (haversine(ap[i], ap[j]) <= 9500) list.push(makeEdge('air', ap[i].id, ap[j].id, 'Air cargo'));
      }
    }
  }
  BASE[mode] = list;
  return list;
}

const capable = (n, mode) => (mode === 'road' ? !n.wp && !n.choke : mode === 'sea' ? n.port : mode === 'air' ? n.air : n.rail);

const graphCache = new Map();
/** Network for a mode plus road access from the origin / to the destination. */
export function buildGraph(mode, from, to) {
  const key = `${mode}:${from}:${to}`;
  if (graphCache.has(key)) return graphCache.get(key);
  const edges = baseEdges(mode).slice();
  if (mode !== 'road') {
    [from, to].forEach((end) => {
      // First/last mile by road: any distance if the place can't use this mode itself,
      // otherwise only short hops (e.g. Dubai ↔ Fujairah, Rotterdam ↔ Antwerp).
      const limit = capable(NODE_BY_ID[end], mode) ? 250 : ACCESS_KM;
      roadReach(end, limit).forEach(({ id, dist, chain }) => {
        if (!capable(NODE_BY_ID[id], mode)) return;
        const e = makeEdge('road', end, id, `Road to ${NODE_BY_ID[id].name}`, 1, 'access');
        e.dist = dist;
        e.pts = chain.flatMap((c) => c.pts);
        e.speed = Math.min(...chain.map((c) => c.speed));
        edges.push(e);
      });
    });
  }
  const adj = new Map();
  const add = (u, v, e) => { if (!adj.has(u)) adj.set(u, []); adj.get(u).push({ to: v, e }); };
  edges.forEach((e) => { add(e.a, e.b, e); add(e.b, e.a, e); });
  const g = { mode, from, to, edges, adj, byId: new Map(edges.map((e) => [e.id, e])) };
  graphCache.set(key, g);
  if (graphCache.size > 60) graphCache.delete(graphCache.keys().next().value);
  return g;
}

/* ------------------------------ costs ------------------------------ */

export function priceFactors(sim) {
  const oil = sim.commodities?.oil?.cur || 74;
  const freight = sim.commodities?.freight?.cur || 2600;
  return { fuel: Math.sqrt(oil / 74), freight: freight / 2600 };
}

function edgeBase(e, pf) {
  const m = e.mode;
  const time = m === 'air' ? e.dist / SPEED.air + 2.5 : e.dist / (e.speed || SPEED[m]);
  const cost = m === 'road' ? e.dist * 1.65 * pf.fuel : m === 'rail' ? e.dist * 0.95 : m === 'sea' ? e.dist * 0.11 * pf.freight * pf.fuel : e.dist * 10;
  return { time, cost };
}

/** Extra time/cost for passing through a node (port calls, canals, borders). */
function nodePass(nodeId, mode, isEnd) {
  const n = NODE_BY_ID[nodeId];
  if (CANALS[nodeId]) return { time: CANALS[nodeId].hours, cost: CANALS[nodeId].fee };
  if (mode === 'sea' && n.port && !isEnd) return { time: 10, cost: 250 };
  if ((mode === 'road' || mode === 'rail') && n.border) return { time: 6, cost: 150 };
  if (mode === 'air' && !isEnd) return AIR_HUBS.has(nodeId) ? { time: 3, cost: 400 } : { time: 9, cost: 700 };
  return { time: 0, cost: 0 };
}

const within = (pts, c) => pts.some((p) => haversine(p, c) <= c.radiusKm);

/** Effects of active conditions on traversing edge e (from `fromId`) at hour `h` after departure. */
function conditionsOn(e, fromId, toId, h, conds, nowTick, edgeTime, applied) {
  const passTick = nowTick + Math.floor((h + edgeTime / 2) / 24);
  let hours = 0;
  let surcharge = 0;
  let closed = false;
  let pOk = 1;
  const hits = [];
  conds.forEach((c) => {
    // Weather has forecast time windows; strikes, congestion, closures and conflicts have no
    // known end, so a planner assumes they continue for the whole trip.
    const end = c.source === 'disruption' ? Infinity : c.tEnd;
    if (passTick < c.tStart || passTick > end) return;
    const fx = c.effects[e.mode];
    if (!fx) return;
    let hit = false;
    if (c.nodeId) hit = c.nodeId === toId || (c.nodeId === fromId && h === 0);
    else if (c.edge) hit = (c.edge[0] === e.a && c.edge[1] === e.b) || (c.edge[0] === e.b && c.edge[1] === e.a);
    else if (c.radiusKm) hit = within(e.pts, c);
    else if (c.iso3) hit = NODE_BY_ID[e.a].iso3 === c.iso3 && NODE_BY_ID[e.b].iso3 === c.iso3;
    if (!hit) return;
    if (applied) {
      if (applied.has(c.id)) { if (fx.closed) closed = true; return; }
      applied.add(c.id);
    }
    hours += fx.hours || 0;
    surcharge += fx.surcharge || 0;
    pOk *= 1 - (fx.risk || 0);
    if (fx.closed) closed = true;
    hits.push(c);
  });
  return { hours, surcharge, risk: 1 - pOk, closed, hits };
}

/* ------------------------------ search ------------------------------ */

function dijkstra(g, from, to, { conds, nowTick, pf, bannedEdges, bannedNodes, start = 0 }) {
  const dist = new Map([[from, start]]);
  const prev = new Map();
  const done = new Set();
  const isEnd = (id) => id === from || id === to;
  for (;;) {
    let u = null;
    let best = Infinity;
    dist.forEach((d, k) => { if (!done.has(k) && d < best) { best = d; u = k; } });
    if (u == null || u === to) break;
    done.add(u);
    (g.adj.get(u) || []).forEach(({ to: v, e }) => {
      if (done.has(v) || bannedNodes?.has(v) || bannedEdges?.has(e.id)) return;
      if (NODE_BY_ID[v].wp && v === to) return;
      const base = edgeBase(e, pf);
      const pass = nodePass(v, e.mode, isEnd(v));
      let t = base.time + pass.time;
      if (conds) {
        const c = conditionsOn(e, u, v, best, conds, nowTick, base.time);
        if (c.closed) return;
        t += c.hours;
      }
      const nd = best + t;
      if (nd < (dist.get(v) ?? Infinity)) { dist.set(v, nd); prev.set(v, { u, e }); }
    });
  }
  if (!prev.has(to) && from !== to) return null;
  const path = [];
  let cur = to;
  while (cur !== from) { const p = prev.get(cur); path.unshift({ ...p, v: cur }); cur = p.u; }
  return path; // [{u, v, e}]
}

const pathKey = (path) => path.map((s) => s.e.id).join('>');

/** Yen's k-shortest loopless paths. */
function yen(g, from, to, k, opts) {
  const first = dijkstra(g, from, to, opts);
  if (!first) return [];
  const A = [first];
  const B = [];
  const timeOf = (p) => evaluateTime(p, from, opts);
  for (let i = 1; i < k; i += 1) {
    const last = A[i - 1];
    for (let j = 0; j < last.length; j += 1) {
      const spur = j === 0 ? from : last[j - 1].v;
      const root = last.slice(0, j);
      const bannedEdges = new Set();
      A.forEach((p) => { if (p.length > j && pathKey(p.slice(0, j)) === pathKey(root)) bannedEdges.add(p[j].e.id); });
      const bannedNodes = new Set([from, ...root.map((s) => s.v)]);
      bannedNodes.delete(spur);
      const startT = root.length ? evaluateTime(root, from, opts) : 0;
      const tail = dijkstra(g, spur, to, { ...opts, bannedEdges, bannedNodes, start: startT });
      if (!tail) continue;
      const cand = [...root, ...tail];
      const key = pathKey(cand);
      if (!A.some((p) => pathKey(p) === key) && !B.some((b) => b.key === key)) B.push({ key, path: cand, t: timeOf(cand) });
    }
    if (!B.length) break;
    B.sort((a, b) => a.t - b.t);
    A.push(B.shift().path);
  }
  return A;
}

function evaluateTime(path, from, opts) {
  let h = 0;
  const applied = new Set();
  path.forEach((s) => {
    const base = edgeBase(s.e, opts.pf);
    let t = base.time + nodePass(s.v, s.e.mode, false).time;
    if (opts.conds) t += conditionsOn(s.e, s.u, s.v, h, opts.conds, opts.nowTick, base.time, applied).hours;
    h += t;
  });
  return h;
}

/* ------------------------------ evaluation ------------------------------ */

const fmtCurrency = (v) => `$${Math.round(v).toLocaleString('en-US')}`;

/** Full metrics for a path: time (with conditions), normal time, distance, cost, risk, legs, checkpoints, weather. */
export function evaluatePath(sim, g, path, { conds, nowTick, pf }) {
  const { mode, from, to } = g;
  let h = 0;
  let hNormal = 0;
  let dist = 0;
  let cost = 0;
  let surcharge = 0;
  let pOk = 1 - BASE_RISK[mode];
  let closed = false;
  let drive = 0;
  const reasons = new Map();
  const applied = new Set();
  const nodeTimes = [{ id: from, h: 0 }];
  const legs = [];
  path.forEach((s) => {
    const base = edgeBase(s.e, pf);
    const pass = nodePass(s.v, s.e.mode, s.v === to);
    const c = conditionsOn(s.e, s.u, s.v, h, conds || [], nowTick, base.time, applied);
    if (s.e.mode === 'road') drive += base.time;
    h += base.time + pass.time + c.hours;
    hNormal += base.time + pass.time;
    dist += s.e.dist;
    cost += base.cost + pass.cost;
    surcharge += c.surcharge;
    pOk *= 1 - c.risk;
    if (c.closed) closed = true;
    c.hits.forEach((x) => reasons.set(x.id, x));
    nodeTimes.push({ id: s.v, h });
    const last = legs[legs.length - 1];
    const legMode = s.e.access ? 'road' : s.e.mode;
    if (last && last.mode === legMode && last.name === s.e.name) { last.to = s.v; last.dist += s.e.dist; } else legs.push({ mode: legMode, name: s.e.name, from: s.u, to: s.v, dist: s.e.dist });
  });

  // Route-level extras: rest stops for drivers, terminal and port handling at the ends.
  const rest = Math.floor(drive / 9) * 10;
  let ends = 0;
  if (mode === 'sea') ends = 36;
  if (mode === 'rail') ends = 12;
  if (mode === 'air') ends = 8;
  h += rest + ends;
  hNormal += rest + ends;
  cost += mode === 'sea' ? 700 : mode === 'rail' ? 600 : mode === 'air' ? 1600 : 120;
  cost += surcharge;

  const checkpoints = nodeTimes.slice(1, -1).map((x) => NODE_BY_ID[x.id]).filter((n) => !n.wp || n.choke);
  const chokes = checkpoints.filter((n) => n.choke).sort((a, b) => CHOKE_PRIORITY.indexOf(a.id) - CHOKE_PRIORITY.indexOf(b.id));
  const longestRoad = mode === 'road' ? legs.slice().sort((x, y) => y.dist - x.dist)[0] : null;
  const via = (longestRoad && { name: longestRoad.name }) || chokes[0] || checkpoints.find((n) => n.border) || checkpoints.find((n) => n.port) || checkpoints[Math.floor(checkpoints.length / 2)] || null;

  // Weather along the route at the time it passes each zone.
  const weather = [];
  WEATHER_ZONES.forEach((zone) => {
    for (let i = 0; i < path.length; i += 1) {
      const s = path[i];
      if (s.e.pts.some((p) => haversine(p, zone) <= zone.radiusKm)) {
        const passTick = nowTick + Math.floor(nodeTimes[i].h / 24);
        const known = sim.weatherLog.filter((e) => e.tAnn <= nowTick);
        weather.push({ zone, w: zoneWeather(zone, passTick, known), passTick });
        break;
      }
    }
  });

  return {
    key: pathKey(path),
    mode,
    path,
    nodes: nodeTimes.map((x) => x.id),
    hours: h,
    normalHours: hNormal,
    delayHours: Math.max(0, h - hNormal),
    dist,
    cost,
    costLabel: fmtCurrency(cost),
    risk: Math.min(0.99, 1 - pOk),
    closed,
    reasons: [...reasons.values()],
    legs,
    checkpoints,
    via,
    weather,
  };
}

/** What makes two routes meaningfully different: chokepoints/borders/hubs, or road names. */
function signature(r) {
  if (r.mode === 'road') return r.legs.map((l) => l.name).join('|');
  const keyNodes = r.nodes.filter((id) => { const n = NODE_BY_ID[id]; return n.choke || n.border || (r.mode === 'air' && n.air); });
  return `${keyNodes.join('|')}#${r.legs.filter((l) => l.mode === 'road').map((l) => l.to).join('|')}`;
}

function distinct(routes, n) {
  const seen = new Set();
  const out = [];
  routes.forEach((r) => {
    const sig = signature(r);
    if (seen.has(sig) || out.length >= n) return;
    seen.add(sig);
    out.push(r);
  });
  return out;
}

/** Plan routes: recommended + up to 2 alternatives + up to 2 routes to avoid. */
export function planRoutes(sim, { from, to, mode }, nowTick = sim.tick) {
  if (!from || !to || from === to || !NODE_BY_ID[from] || !NODE_BY_ID[to]) return null;
  const g = buildGraph(mode, from, to);
  const pf = priceFactors(sim);
  const conds = routeConditions(sim, nowTick);
  const ctx = { conds, nowTick, pf };
  const current = distinct(yen(g, from, to, 7, ctx).map((p) => evaluatePath(sim, g, p, ctx)).filter((r) => !r.closed).sort((a, b) => a.hours - b.hours), 3);
  const normal = distinct(yen(g, from, to, 6, { nowTick, pf }).map((p) => evaluatePath(sim, g, p, ctx)), 3);
  // A backup that is badly disrupted (high risk or a day+ of delay) is a route to avoid, not an alternative.
  const risky = (r) => r.reasons.length && (r.closed || r.risk >= 0.35 || r.delayHours >= 24);
  const fastest = current[0] || null;
  const usable = current.filter((r, i) => i === 0 || !risky(r));
  const keys = new Set(usable.map((r) => r.key));
  const avoidSigs = new Set();
  const avoid = [...current.filter((r, i) => i > 0 && risky(r)), ...normal.filter((r) => !keys.has(r.key) && (risky(r) || (r.reasons.length && fastest && r.hours > fastest.hours + 6)))]
    .filter((r) => { const sig = signature(r); if (avoidSigs.has(sig) || keys.has(r.key)) return false; avoidSigs.add(sig); return true; })
    .slice(0, 2)
    .map((r) => ({ ...r, avoid: true }));
  const routes = usable.map((r, i) => ({ ...r, role: i === 0 ? 'recommended' : 'alternative' }));
  const ranked = routes.length ? {
    fastest: routes.reduce((a, b) => (b.hours < a.hours ? b : a)).key,
    cheapest: routes.reduce((a, b) => (b.cost < a.cost ? b : a)).key,
    safest: routes.reduce((a, b) => (b.risk < a.risk ? b : a)).key,
  } : {};
  return { from, to, mode, routes, avoid: avoid.map((r) => ({ ...r, role: 'avoid' })), ranked, nowTick };
}

/** Just the fastest open route under current conditions (cheap; used for live re-routing checks). */
export function bestRoute(sim, { from, to, mode }, nowTick = sim.tick, { normal = false } = {}) {
  if (!NODE_BY_ID[from] || !NODE_BY_ID[to] || from === to) return null;
  const g = buildGraph(mode, from, to);
  const conds = routeConditions(sim, nowTick);
  const ctx = { conds: normal ? null : conds, nowTick, pf: priceFactors(sim) };
  const path = dijkstra(g, from, to, ctx);
  if (!path) return null;
  const r = evaluatePath(sim, g, path, { ...ctx, conds });
  return r.closed && !normal ? null : r;
}

/** Re-evaluate a stored path (by edge ids) under current conditions. */
export function reevaluate(sim, { from, to, mode, edgeIds }, nowTick = sim.tick) {
  const g = buildGraph(mode, from, to);
  const path = [];
  let cur = from;
  for (const id of edgeIds) {
    const e = g.byId.get(id);
    if (!e) return null;
    const v = e.a === cur ? e.b : e.a;
    path.push({ u: cur, v, e });
    cur = v;
  }
  const pf = priceFactors(sim);
  return evaluatePath(sim, g, path, { conds: routeConditions(sim, nowTick), nowTick, pf });
}

export function fmtHours(h) {
  if (!Number.isFinite(h)) return '—';
  if (h < 48) return `${Math.round(h)} h`;
  const d = Math.floor(h / 24);
  const r = Math.round(h - d * 24);
  return r ? `${d} d ${r} h` : `${d} d`;
}

export function routeName({ from, to, mode }) {
  return `${NODE_BY_ID[from]?.name || from} → ${NODE_BY_ID[to]?.name || to}`;
}

export { ZONE_BY_ID };

/** Status of a lane: on time, delayed, rerouted or blocked (for saved routes and KPIs). */
export function laneStatus(sim, q, nowTick = sim.tick) {
  const best = bestRoute(sim, q, nowTick);
  const normal = bestRoute(sim, q, nowTick, { normal: true });
  if (!best) return { status: 'blocked', best, normal };
  const rerouted = normal && best.key !== normal.key && (normal.closed || best.hours - normal.normalHours >= 6);
  if (rerouted) return { status: 'rerouted', best, normal, extra: best.hours - normal.normalHours };
  if (best.delayHours >= 12) return { status: 'delayed', best, normal, extra: best.delayHours };
  return { status: 'ok', best, normal, extra: 0 };
}

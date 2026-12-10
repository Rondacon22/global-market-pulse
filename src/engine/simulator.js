/**
 * MarketSimulator — generates realistic, live-updating market data.
 *
 * Each country carries daily series (one value per simulated trading day)
 * for: growth, inflation, consumer spending, stock index level, FX strength,
 * consumer confidence, news sentiment, supply-chain stress and growth per sector.
 * Series are mean-reverting random walks with occasional "shocks"
 * (crashes, inflation spikes, devaluations...) that ripple across metrics
 * and trigger alerts. One live tick == one new trading day appended.
 *
 * Determinism: ticks are aligned to a shared wall clock (EPOCH + n * TICK_MS) and
 * every tick draws from its own seeded RNG. Given the same starting checkpoint,
 * the browser and the alert server compute identical markets, so the phone and the
 * push server always agree on what is happening.
 */
import { COUNTRIES } from '../data/countries';
import { CITIES } from '../data/cities';
import { SECTORS, SECTOR_TILTS } from '../data/sectors';
import { TRENDING_CATALOG } from '../data/trending';
import { mulberry32, gaussian, clamp } from './rng';
import { COMMODITIES, ZONE_BY_ID } from '../data/weather';
import { maybeSpawnWeather, weatherEffects, pruneWeather, addWeatherEvent } from './weather';
import { maybeSpawnDisruption, pruneDisruptions, addDisruption, encodeDisruption, decodeDisruption, disruptionMarketEffects } from './disruptions';
import { ROUTE_SCENARIOS } from '../data/logistics';

export const HISTORY_DAYS = 365;
/** Simulated trading session length in real time. */
export const TICK_MS = 60_000;
/** Shared clock origin for tick numbers. */
export const EPOCH = Date.UTC(2026, 0, 1);
/** Ticks replayed from a checkpoint to rebuild a full year of history (+ burn-in). */
export const WARMUP = HISTORY_DAYS + 40;
export const SEED = 20261128;
/** Bump when the checkpoint format or simulation rules change (server re-bootstraps). */
export const CHECKPOINT_VERSION = 3;
export const wallTick = (now = Date.now()) => Math.floor((now - EPOCH) / TICK_MS);
export const tickStartMs = (tick) => EPOCH + tick * TICK_MS;

export const SHOCK_TYPES = {
  crash: { label: 'Equity sell-off', negative: true },
  rally: { label: 'Equity rally', negative: false },
  inflation: { label: 'Inflation spike', negative: true },
  devaluation: { label: 'Currency devaluation', negative: true },
  confidence: { label: 'Confidence slump', negative: true },
  supply: { label: 'Supply-chain disruption', negative: true },
  sentiment: { label: 'Negative news cycle', negative: true },
  sectorBoom: { label: 'Sector boom', negative: false },
  sectorBust: { label: 'Sector downturn', negative: true },
};
const SHOCK_KEYS = Object.keys(SHOCK_TYPES);
const SHOCK_WEIGHTS = { crash: 3, rally: 2, inflation: 2, devaluation: 2, confidence: 2, supply: 2, sentiment: 2, sectorBoom: 2, sectorBust: 2 };

const SERIES_KEYS = ['growth', 'inflation', 'spending', 'stock', 'fx', 'confidence', 'sentiment', 'supply'];

function pushCapped(arr, v, cap) {
  arr.push(v);
  if (arr.length > cap) arr.shift();
}

const tickRng = (seed, t) => mulberry32((seed ^ Math.imul(t + 1, 2654435761)) >>> 0);

export class MarketSimulator {
  /**
   * @param {object} o
   * @param {number} [o.tick]        tick to simulate up to (default: current wall-clock tick)
   * @param {object} [o.checkpoint]  start from this checkpoint instead of a fresh baseline
   * @param {number} [o.historyCap]  how many ticks of history to keep (server keeps fewer)
   * @param {number} [o.baselineTick] start from fresh conditions at this tick (default: tick − WARMUP)
   */
  constructor({ seed = SEED, shockRate = 0.3, tick = wallTick(), checkpoint = null, historyCap = HISTORY_DAYS, baselineTick = null, defer = false } = {}) {
    this.seed = seed;
    this.shockRate = shockRate;
    this.historyCap = historyCap;
    this.countries = {};
    this.cities = {};
    this.trending = {};
    this.shocks = [];
    this.shockSeq = 0;
    this.tick = 0;
    this.tickCount = 0;
    this.lastUpdated = Date.now();
    this.listeners = new Set();
    this.rand = tickRng(seed, 0);
    this.buildStructures();
    // defer: empty shell to fill later (baseline/restore + advanceToAsync, or adopt()).
    if (defer) { this.tick = tick; this.weather = []; this.weatherLog = []; this.disruptions = []; this.disruptionLog = []; return; }
    if (checkpoint) this.restore(checkpoint);
    else this.baseline(baselineTick ?? tick - WARMUP);
    this.advanceTo(tick);
  }

  n() {
    return gaussian(this.rand);
  }

  buildStructures() {
    COUNTRIES.forEach((meta) => {
      const emerging = meta.gdpPerCapita < 20000;
      this.countries[meta.iso3] = {
        meta,
        vol: emerging ? 0.0125 : 0.0085,
        fxVol: emerging ? 0.0045 : 0.0028,
        cur: null,
        hist: Object.fromEntries(SERIES_KEYS.map((k) => [k, []])),
        sectorHist: Object.fromEntries(SECTORS.map((s) => [s.id, []])),
        lastRet: 0,
      };
    });
    CITIES.forEach((city) => { this.cities[city.id] = { meta: city, cur: 100, hist: [] }; });
    TRENDING_CATALOG.forEach((t) => { this.trending[t.id] = { meta: t, cur: t.base, hist: [] }; });
    this.commodities = {};
    COMMODITIES.forEach((c) => { this.commodities[c.id] = { meta: c, cur: c.base, hist: [] }; });
    this.weather = []; // forecast + active weather events
    this.weatherLog = []; // every event still inside the history window (for replay & charts)
    this.weatherSeq = 0;
    this.disruptions = []; // active + announced logistics disruptions
    this.disruptionLog = [];
    this.disruptionSeq = 0;
  }

  clearHistory() {
    Object.values(this.countries).forEach((c) => {
      SERIES_KEYS.forEach((k) => { c.hist[k].length = 0; });
      SECTORS.forEach((s) => { c.sectorHist[s.id].length = 0; });
    });
    Object.values(this.cities).forEach((c) => { c.hist.length = 0; });
    Object.values(this.trending).forEach((t) => { t.hist.length = 0; });
    Object.values(this.commodities).forEach((c) => { c.hist.length = 0; });
  }

  /** Fresh starting conditions at tick `t` (deterministic). */
  baseline(t) {
    const rand = tickRng(this.seed ^ 0x5eed, t);
    Object.values(this.countries).forEach((c) => {
      const { meta } = c;
      const sectors = {};
      SECTORS.forEach((s) => { sectors[s.id] = meta.baseGrowth + s.bias + (SECTOR_TILTS[meta.iso3]?.[s.id] || 0); });
      c.cur = {
        growth: meta.baseGrowth,
        inflation: meta.baseInflation,
        spending: meta.baseGrowth * 0.9 + Math.min(meta.baseInflation, 15) * 0.6 + 0.5,
        stock: 1000 + rand() * 9000,
        fx: 100,
        confidence: 50 + 4 * (meta.baseGrowth - 2) - 0.4 * (Math.min(meta.baseInflation, 30) - 3),
        sentiment: 0.05,
        supply: 28,
        sectors,
      };
      c.lastRet = 0;
    });
    Object.values(this.cities).forEach((c) => { c.cur = 100; });
    Object.values(this.trending).forEach((x) => { x.cur = x.meta.base; });
    Object.values(this.commodities).forEach((x) => { x.cur = x.meta.base * (0.92 + 0.16 * rand()); });
    this.shocks = [];
    this.shockSeq = 0;
    this.weather = [];
    this.weatherLog = [];
    this.weatherSeq = 0;
    this.disruptions = [];
    this.disruptionLog = [];
    this.disruptionSeq = 0;
    this.tick = t;
    this.clearHistory();
  }

  /** Compact, JSON-safe snapshot of the current state (no history). */
  checkpoint() {
    const c = {};
    Object.values(this.countries).forEach((x) => {
      c[x.meta.iso3] = [...SERIES_KEYS.map((k) => x.cur[k]), ...SECTORS.map((s) => x.cur.sectors[s.id]), x.lastRet];
    });
    return {
      t: this.tick,
      q: this.shockSeq,
      s: this.shocks.map((k) => [k.id, k.type, k.iso3, k.sector, k.days, k.total, k.mag]),
      c,
      y: Object.values(this.cities).map((x) => x.cur),
      r: Object.values(this.trending).map((x) => x.cur),
      v: CHECKPOINT_VERSION,
      k: Object.values(this.commodities).map((x) => x.cur),
      wq: this.weatherSeq,
      w: this.weather.map((e) => [e.id, e.type, e.zone, e.tAnn, e.tStart, e.tEnd, e.intensity, e.conf0, e.bend]),
      dq: this.disruptionSeq,
      dz: this.disruptions.map(encodeDisruption),
    };
  }

  /** Load a checkpoint's state. History is cleared; call advanceTo() to rebuild it. */
  restore(cp) {
    Object.values(this.countries).forEach((x) => {
      const row = cp.c[x.meta.iso3];
      const cur = { sectors: {} };
      SERIES_KEYS.forEach((k, i) => { cur[k] = row[i]; });
      SECTORS.forEach((s, i) => { cur.sectors[s.id] = row[SERIES_KEYS.length + i]; });
      x.cur = cur;
      x.lastRet = row[SERIES_KEYS.length + SECTORS.length];
    });
    Object.values(this.cities).forEach((x, i) => { x.cur = cp.y[i]; });
    Object.values(this.trending).forEach((x, i) => { x.cur = cp.r[i]; });
    this.shocks = cp.s.map(([id, type, iso3, sector, days, total, mag]) => ({ id, type, iso3, sector, days, total, mag }));
    this.shockSeq = cp.q;
    this.restoreWeather(cp);
    this.weatherLog = this.weather.slice();
    this.disruptionLog = this.disruptions.slice();
    this.tick = cp.t;
    this.clearHistory();
  }

  restoreWeather(cp) {
    if (cp.k) Object.values(this.commodities).forEach((x, i) => { x.cur = cp.k[i]; });
    this.weatherSeq = cp.wq || 0;
    this.disruptionSeq = cp.dq || 0;
    this.disruptions = (cp.dz || []).map(decodeDisruption);
    this.weather = (cp.w || []).map(([id, type, zone, tAnn, tStart, tEnd, intensity, conf0, bend]) => ({
      id, type, zone, iso3: ZONE_BY_ID[zone]?.iso3, tAnn, tStart, tEnd, intensity, conf0, bend,
    }));
  }

  /**
   * Rebuild state + history directly from consecutive checkpoints (oldest first)
   * without re-simulating. Used by the server after a cold start.
   */
  loadFromCheckpoints(rows) {
    this.clearHistory();
    rows.forEach((cp) => { this.restoreValuesOnly(cp); this.recordHistory(); });
    const last = rows[rows.length - 1];
    const seen = new Map();
    const seenD = new Map();
    rows.forEach((cp) => {
      this.restoreWeather(cp);
      this.weather.forEach((e) => seen.set(e.id, e));
      this.disruptions.forEach((d) => seenD.set(d.id, d));
    });
    this.restoreWeather(last);
    this.weatherLog = [...seen.values()];
    this.disruptionLog = [...seenD.values()];
    this.shocks = last.s.map(([id, type, iso3, sector, days, total, mag]) => ({ id, type, iso3, sector, days, total, mag }));
  }

  restoreValuesOnly(cp) {
    Object.values(this.countries).forEach((x) => {
      const row = cp.c[x.meta.iso3];
      const cur = x.cur || { sectors: {} };
      SERIES_KEYS.forEach((k, i) => { cur[k] = row[i]; });
      cur.sectors = cur.sectors || {};
      SECTORS.forEach((s, i) => { cur.sectors[s.id] = row[SERIES_KEYS.length + i]; });
      x.cur = cur;
      x.lastRet = row[SERIES_KEYS.length + SECTORS.length];
    });
    Object.values(this.cities).forEach((x, i) => { x.cur = cp.y[i]; });
    Object.values(this.trending).forEach((x, i) => { x.cur = cp.r[i]; });
    if (cp.k) Object.values(this.commodities).forEach((x, i) => { x.cur = cp.k[i]; });
    this.tick = cp.t;
    this.shockSeq = cp.q;
  }

  recordHistory() {
    const cap = this.historyCap;
    Object.values(this.countries).forEach((c) => {
      SECTORS.forEach((s) => pushCapped(c.sectorHist[s.id], c.cur.sectors[s.id], cap));
      SERIES_KEYS.forEach((k) => pushCapped(c.hist[k], c.cur[k], cap));
    });
    Object.values(this.cities).forEach((c) => pushCapped(c.hist, c.cur, cap));
    Object.values(this.trending).forEach((t) => pushCapped(t.hist, t.cur, cap));
    Object.values(this.commodities).forEach((c) => pushCapped(c.hist, c.cur, cap));
  }

  /**
   * Same as advanceTo(), in slices of about `sliceMs`, giving the browser a turn in
   * between so a phone stays responsive while a year of history is built.
   */
  async advanceToAsync(target, sliceMs = 12) {
    const yieldNow = () => new Promise((r) => {
      if (typeof globalThis.scheduler?.yield === 'function') globalThis.scheduler.yield().then(r);
      else setTimeout(r, 0);
    });
    while (this.tick < target) {
      const end = performance.now() + sliceMs;
      while (this.tick < target && performance.now() < end) this.step();
      // eslint-disable-next-line no-await-in-loop
      if (this.tick < target) await yieldNow();
    }
  }

  /** Take over another simulator's state in one go (so the UI never sees a half-built market). */
  adopt(other) {
    Object.keys(other).forEach((k) => { if (k !== 'listeners') this[k] = other[k]; });
  }

  /** Step forward until `target` tick. `onTick(sim)` runs after each step. */
  advanceTo(target, onTick) {
    while (this.tick < target) {
      this.step();
      if (onTick) onTick(this);
    }
  }

  pickWeightedShock() {
    const total = SHOCK_KEYS.reduce((a, k) => a + SHOCK_WEIGHTS[k], 0);
    let r = this.rand() * total;
    for (const k of SHOCK_KEYS) {
      r -= SHOCK_WEIGHTS[k];
      if (r <= 0) return k;
    }
    return 'crash';
  }

  spawnShock(type = this.pickWeightedShock(), iso3) {
    const isos = Object.keys(this.countries);
    const target = iso3 || isos[Math.floor(this.rand() * isos.length)];
    const sector = SECTORS[Math.floor(this.rand() * SECTORS.length)].id;
    const days = 3 + Math.floor(this.rand() * 4);
    const shock = {
      id: `shk${(this.shockSeq += 1)}`,
      type,
      iso3: target,
      sector,
      days,
      total: days,
      mag: 0.7 + this.rand() * 0.8,
    };
    this.shocks.push(shock);
    return shock;
  }

  shockEffects(iso3) {
    const fx = { growth: 0, inflation: 0, spending: 0, stock: 0, fx: 0, confidence: 0, sentiment: 0, supply: 0, sectors: {} };
    this.shocks.forEach((s) => {
      if (s.iso3 !== iso3 || s.days <= 0) return;
      const m = s.mag;
      switch (s.type) {
        case 'crash':
          fx.stock -= 0.022 * m; fx.sentiment -= 0.06 * m; fx.confidence -= 0.8 * m; fx.sectors.finance = (fx.sectors.finance || 0) - 0.25 * m;
          break;
        case 'rally':
          fx.stock += 0.018 * m; fx.sentiment += 0.05 * m; fx.confidence += 0.4 * m;
          break;
        case 'inflation':
          fx.inflation += 0.55 * m; fx.confidence -= 0.6 * m; fx.spending -= 0.15 * m; fx.sectors.retail = (fx.sectors.retail || 0) - 0.15 * m;
          break;
        case 'devaluation':
          fx.fx -= 0.022 * m; fx.inflation += 0.12 * m; fx.stock -= 0.006 * m; fx.sentiment -= 0.04 * m;
          break;
        case 'confidence':
          fx.confidence -= 2.6 * m; fx.spending -= 0.2 * m; fx.sectors.retail = (fx.sectors.retail || 0) - 0.2 * m;
          break;
        case 'supply':
          fx.supply += 7 * m; fx.inflation += 0.08 * m; fx.sectors.fmcg = (fx.sectors.fmcg || 0) - 0.25 * m; fx.sectors.retail = (fx.sectors.retail || 0) - 0.2 * m;
          break;
        case 'sentiment':
          fx.sentiment -= 0.16 * m; fx.stock -= 0.004 * m; fx.confidence -= 0.5 * m;
          break;
        case 'sectorBoom':
          fx.sectors[s.sector] = (fx.sectors[s.sector] || 0) + 0.55 * m; fx.sentiment += 0.02 * m;
          break;
        case 'sectorBust':
          fx.sectors[s.sector] = (fx.sectors[s.sector] || 0) - 0.55 * m; fx.sentiment -= 0.02 * m;
          break;
        default:
      }
    });
    return fx;
  }

  step(shockRate = this.shockRate) {
    this.tick += 1;
    this.rand = tickRng(this.seed, this.tick);
    if (this.rand() < shockRate) this.spawnShock();
    const wx = weatherEffects(this, this.tick);
    const dx = disruptionMarketEffects(this, this.tick);
    Object.entries(dx.commodity).forEach(([k, v]) => { wx.commodity[k] = (wx.commodity[k] || 0) + v; });
    Object.entries(dx.country).forEach(([iso, v]) => {
      if (!wx.country[iso]) wx.country[iso] = { sectors: {}, inflation: 0, supply: 0, sentiment: 0 };
      wx.country[iso].supply += v;
    });

    Object.values(this.countries).forEach((c) => {
      const { meta, cur } = c;
      const sh = this.shockEffects(meta.iso3);
      const w = wx.country[meta.iso3];
      if (w) {
        sh.inflation += w.inflation;
        sh.supply += w.supply;
        sh.sentiment += w.sentiment;
        Object.entries(w.sectors).forEach(([k, v]) => { sh.sectors[k] = (sh.sectors[k] || 0) + v; });
      }
      const n = () => this.n();

      cur.growth += 0.04 * (meta.baseGrowth - cur.growth) + 0.05 * n() + sh.growth + 0.02 * cur.sentiment;
      cur.inflation += 0.035 * (meta.baseInflation - cur.inflation) + 0.025 * Math.sqrt(meta.baseInflation + 1) * n() + sh.inflation;
      cur.inflation = Math.max(-1.5, cur.inflation);
      const spendTarget = cur.growth * 0.9 + Math.min(cur.inflation, 15) * 0.6 + 0.5 + (cur.confidence - 50) * 0.04;
      cur.spending += 0.07 * (spendTarget - cur.spending) + 0.1 * n() + sh.spending;

      const drift = 0.00025 + 0.00012 * (cur.growth - 2) + 0.0012 * cur.sentiment;
      const ret = clamp(drift + c.vol * n() + sh.stock, -0.12, 0.12);
      cur.stock *= 1 + ret;
      c.lastRet = ret;

      cur.fx *= Math.exp(c.fxVol * n() - 0.00004 * (Math.min(cur.inflation, 60) - 2) + sh.fx + 0.0003 * (100 - cur.fx) / 100);

      const confTarget = 50 + 4 * (cur.growth - 2) - 0.4 * (Math.min(cur.inflation, 30) - 3) + 18 * cur.sentiment;
      cur.confidence = clamp(cur.confidence + 0.05 * (confTarget - cur.confidence) + 0.45 * n() + sh.confidence, 5, 95);
      cur.sentiment = clamp(cur.sentiment + 0.09 * (0.05 - cur.sentiment) + 0.035 * n() + sh.sentiment + 0.8 * ret, -1, 1);
      cur.supply = clamp(cur.supply + 0.08 * (28 - cur.supply) + 1.1 * n() + sh.supply, 0, 100);

      SECTORS.forEach((s) => {
        const target = cur.growth + s.bias + (SECTOR_TILTS[meta.iso3]?.[s.id] || 0);
        let supplyDrag = 0;
        if (s.id === 'retail' || s.id === 'fmcg') supplyDrag = -(cur.supply - 28) * 0.003;
        cur.sectors[s.id] += 0.05 * (target - cur.sectors[s.id]) + s.vol * n() + (sh.sectors[s.id] || 0) + supplyDrag;
      });
    });

    Object.values(this.cities).forEach((city) => {
      const parent = this.countries[city.meta.iso3];
      city.cur *= 1 + 0.75 * parent.lastRet + 0.004 * this.n();
    });

    Object.values(this.trending).forEach((t) => {
      t.cur += 0.06 * (t.meta.base - t.cur) + 1.6 * this.n();
    });

    Object.values(this.commodities).forEach((c) => {
      const drift = 0.03 * Math.log(c.meta.base / c.cur) + (wx.commodity[c.meta.id] || 0);
      c.cur *= Math.exp(clamp(drift + c.meta.vol * this.n(), -0.15, 0.15));
    });
    maybeSpawnWeather(this, this.rand);
    maybeSpawnDisruption(this, this.rand);
    this.recordHistory();
    pruneWeather(this, this.tick - this.historyCap);
    pruneDisruptions(this, this.tick - this.historyCap);

    this.shocks.forEach((s) => { s.days -= 1; });
    this.shocks = this.shocks.filter((s) => s.days > -10); // keep briefly for "recent shocks" display
    this.tickCount += 1;
    this.lastUpdated = Date.now();
  }

  /** Advance one live tick and notify subscribers. */
  tick() {
    this.step();
    this.listeners.forEach((fn) => fn(this));
  }

  /** Inject a weather scenario: announced now, starting in 3 days (Scenario lab). */
  injectWeather({ zone, type, intensity = 0.85, lead = 3, duration = 5 }) {
    return addWeatherEvent(this, {
      type, zone, tAnn: this.tick, tStart: this.tick + lead, tEnd: this.tick + lead + duration - 1,
      intensity, conf0: 0.72, bend: 0.4,
    });
  }

  /** Inject a logistics disruption scenario (Scenario lab). Starts now. */
  injectDisruption(scenarioId) {
    const sc = ROUTE_SCENARIOS.find((x) => x.id === scenarioId);
    if (!sc) return null;
    const { id, label, duration, ...rest } = sc;
    return addDisruption(this, { ...rest, regionId: sc.region, tAnn: this.tick, tStart: this.tick, tEnd: this.tick + duration - 1 });
  }

  /** Manually inject a shock (used by the "simulate shock" demo button). */
  injectShock(type, iso3) {
    const s = this.spawnShock(type, iso3);
    s.mag = 1.3;
    return s;
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  get length() {
    return this.countries.USA.hist.growth.length;
  }

  get oldestTick() {
    return this.tick - this.length + 1;
  }
}

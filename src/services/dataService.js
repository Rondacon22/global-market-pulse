/**
 * DataService — single entry point the UI talks to.
 *
 * The UI only depends on the MarketStore shape exposed by MarketSimulator
 * (countries[iso3].hist / sectorHist / meta, cities, trending) plus
 * `tick()` and `subscribe()`. Any provider that fills that shape can be
 * plugged in. Today:
 *   - 'simulated': fully synthetic data (default)
 *   - 'hybrid':    simulated markets, with reference data hydrated from
 *                  World Bank + IMF, and (if keys exist) live index quotes
 *                  from Finnhub and news sentiment from News API, blended
 *                  into the latest data point on each refresh.
 */
import { MarketSimulator, wallTick, HISTORY_DAYS, WARMUP } from '../engine/simulator';
import { DATA_CONFIG } from './config';
import { fetchDemographics } from './adapters/worldBank';
import { fetchImfSeries, IMF_SERIES } from './adapters/imf';
import { finnhubQuote, INDEX_PROXIES } from './adapters/markets';
import { countrySentiment } from './adapters/news';

export function createDataService() {
  // Starts empty; start() fills it once, from the alert server or locally.
  const sim = new MarketSimulator({ defer: true });
  const status = { source: DATA_CONFIG.source, hydrated: [], errors: [] };
  const server = DATA_CONFIG.alertServer;
  let offset = 0; // server tick − local wall tick (corrects clock skew)
  let vapidPublicKey = null;

  /** Load the authoritative market from the alert server (same seeds, same clock). */
  async function sync() {
    if (!server) throw new Error('No alert server configured');
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch(`${server}/api/sync`, { signal: ctrl.signal, cache: 'no-store' });
      if (!res.ok) throw new Error(`sync ${res.status}`);
      const data = await res.json();
      clearTimeout(timer);
      // Build into a fresh simulator, in slices, then swap it in whole.
      const fresh = new MarketSimulator({ defer: true });
      fresh.historyCap = HISTORY_DAYS;
      fresh.restore(data.checkpoint);
      await fresh.advanceToAsync(data.tick);
      sim.adopt(fresh);
      offset = data.tick - wallTick();
      vapidPublicKey = data.vapidPublicKey || null;
      return data;
    } finally {
      clearTimeout(timer);
    }
  }

  /** Browser-only market (no server, or it can't be reached). */
  async function buildLocal() {
    const now = wallTick();
    const fresh = new MarketSimulator({ defer: true });
    fresh.baseline(now - WARMUP);
    await fresh.advanceToAsync(now);
    sim.adopt(fresh);
    offset = 0;
  }

  /** Fill the market for the first time. Resolves to 'synced' or 'local'. */
  async function start() {
    if (server) {
      try { await sync(); return 'synced'; } catch (e) { console.warn('[sync] falling back to local simulation:', e.message); }
    }
    await buildLocal();
    return 'local';
  }

  async function hydrateReferenceData() {
    const isos = Object.keys(sim.countries);
    try {
      const wb = await fetchDemographics(isos);
      Object.entries(wb).forEach(([iso, fields]) => {
        if (sim.countries[iso]) Object.assign(sim.countries[iso].meta, fields);
      });
      status.hydrated.push('World Bank');
    } catch (e) {
      status.errors.push(`World Bank: ${e.message}`);
    }
    try {
      const inf = await fetchImfSeries(IMF_SERIES.inflation, isos);
      Object.entries(inf).forEach(([iso, v]) => {
        if (v != null && sim.countries[iso]) sim.countries[iso].meta.baseInflation = v;
      });
      status.hydrated.push('IMF');
    } catch (e) {
      status.errors.push(`IMF: ${e.message}`);
    }
  }

  async function blendLiveQuotes() {
    const { keys } = DATA_CONFIG;
    const tasks = [];
    if (keys.finnhub) {
      Object.entries(INDEX_PROXIES).slice(0, 25).forEach(([iso, sym]) => {
        tasks.push(finnhubQuote(sym).then((q) => {
          const c = sim.countries[iso];
          if (!c || q.changePct == null) return;
          const h = c.hist.stock;
          h[h.length - 1] = h[h.length - 2] * (1 + q.changePct / 100);
        }).catch(() => {}));
      });
    }
    if (keys.newsApi) {
      ['US', 'GB', 'IN', 'DE', 'JP'].forEach((iso2) => {
        tasks.push(countrySentiment(iso2).then((s) => {
          const c = Object.values(sim.countries).find((x) => x.meta.iso2 === iso2);
          if (c) c.hist.sentiment[c.hist.sentiment.length - 1] = s;
        }).catch(() => {}));
      });
    }
    await Promise.all(tasks);
  }

  return {
    sim,
    status,
    server,
    sync,
    start,
    get vapidPublicKey() { return vapidPublicKey; },
    targetTick: () => wallTick() + offset,
    async init() {
      if (DATA_CONFIG.source === 'hybrid') await hydrateReferenceData();
    },
    async refresh() {
      sim.step();
      if (DATA_CONFIG.source === 'hybrid') await blendLiveQuotes();
    },
  };
}

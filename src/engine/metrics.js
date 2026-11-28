/** Metric definitions + accessors over simulator history. */
import { SECTORS } from '../data/sectors';
import { COUNTRIES } from '../data/countries';
import { clamp } from './rng';

export const RANGES = [
  { id: '30d', label: '30D', days: 30 },
  { id: '6m', label: '6M', days: 180 },
  { id: '1y', label: '1Y', days: 365 },
];

export const METRICS = {
  growth: {
    id: 'growth', label: 'Market growth', short: 'Growth', unit: '%',
    desc: 'Annualised real market growth rate',
    scale: { type: 'diverging', min: -2, mid: 2, max: 7 },
    goodHigh: true,
  },
  spending: {
    id: 'spending', label: 'Consumer spending', short: 'Spending', unit: '% YoY',
    desc: 'Nominal consumer spending growth, year on year',
    scale: { type: 'diverging', min: -2, mid: 3, max: 10 },
    goodHigh: true,
  },
  stock: {
    id: 'stock', label: 'Stock index performance', short: 'Stocks', unit: '%',
    desc: 'Benchmark index return since the start of the selected window',
    scale: { type: 'diverging', min: -12, mid: 0, max: 12 },
    goodHigh: true,
  },
  inflation: {
    id: 'inflation', label: 'Inflation', short: 'Inflation', unit: '%',
    desc: 'Consumer price inflation, year on year',
    scale: { type: 'diverging', min: 0, mid: 3, max: 15 },
    goodHigh: false,
  },
  demand: {
    id: 'demand', label: 'Sector demand', short: 'Demand', unit: 'idx',
    desc: 'Composite demand index (0–100) for the selected sector',
    scale: { type: 'sequential', min: 25, max: 80 },
    goodHigh: true,
  },
};
export const METRIC_LIST = Object.values(METRICS);

export function stockScaleFor(rangeDays) {
  if (rangeDays <= 30) return { type: 'diverging', min: -8, mid: 0, max: 8 };
  if (rangeDays <= 180) return { type: 'diverging', min: -18, mid: 0, max: 18 };
  return { type: 'diverging', min: -30, mid: 0, max: 30 };
}

export const pctChange = (arr, idx, lag) => {
  const a = arr[Math.max(0, idx - lag)];
  const b = arr[idx];
  return a ? ((b - a) / a) * 100 : 0;
};
export const diff = (arr, idx, lag) => arr[idx] - arr[Math.max(0, idx - lag)];

export function demandIndex(c, idx, sector = 'all') {
  const conf = c.hist.confidence[idx];
  const sent = c.hist.sentiment[idx];
  const g = sector === 'all'
    ? SECTORS.reduce((a, s) => a + c.sectorHist[s.id][idx], 0) / SECTORS.length
    : c.sectorHist[sector][idx];
  return clamp(50 + 4.2 * (g - 2) + (conf - 50) * 0.5 + sent * 12, 0, 100);
}

/**
 * Value of a metric for a country at history index `idx`.
 * `windowStart` is the first index of the selected time window (for stock performance).
 */
export function metricValue(sim, iso3, metric, idx, { windowStart = 0, sector = 'all' } = {}) {
  const c = sim.countries[iso3];
  if (!c) return null;
  switch (metric) {
    case 'growth':
      return sector === 'all' ? c.hist.growth[idx] : c.sectorHist[sector][idx];
    case 'spending':
      return c.hist.spending[idx];
    case 'inflation':
      return c.hist.inflation[idx];
    case 'stock': {
      const a = c.hist.stock[windowStart];
      return ((c.hist.stock[idx] - a) / a) * 100;
    }
    case 'demand':
      return demandIndex(c, idx, sector);
    default:
      return null;
  }
}

export function formatMetric(metric, v, { sign = true } = {}) {
  if (v == null || Number.isNaN(v)) return '—';
  if (metric === 'demand') return v.toFixed(0);
  const s = sign && v > 0 && metric !== 'inflation' ? '+' : '';
  return `${s}${v.toFixed(1)}%`;
}

/** True when a country's trend is moving sharply right now. Returns -1, 0 or 1. */
export function fastMoveDirection(sim, iso3, idx) {
  const c = sim.countries[iso3];
  const s5 = pctChange(c.hist.stock, idx, 5);
  const fx7 = pctChange(c.hist.fx, idx, 7);
  const inf = diff(c.hist.inflation, idx, 14);
  const sent = diff(c.hist.sentiment, idx, 5);
  if (s5 <= -4 || fx7 <= -3.5 || inf >= 1.4 || sent <= -0.3) return -1;
  if (s5 >= 4 || sent >= 0.3) return 1;
  return 0;
}

export function cityFastMove(sim, cityId, idx) {
  const city = sim.cities[cityId];
  const ch = pctChange(city.hist, idx, 5);
  const parent = fastMoveDirection(sim, city.meta.iso3, idx);
  if (ch <= -3.5) return -1;
  if (ch >= 3.5) return 1;
  return parent;
}

/** Composite 0-100 sentiment score for a set of countries (population-weighted by GDP proxy). */
export function sentimentScore(sim, idx, isoList) {
  let wsum = 0;
  let acc = 0;
  isoList.forEach((iso) => {
    const c = sim.countries[iso];
    const w = Math.sqrt(c.meta.populationM * c.meta.gdpPerCapita);
    const s5 = pctChange(c.hist.stock, idx, 5);
    const score = 50 + c.hist.sentiment[idx] * 30 + (c.hist.confidence[idx] - 50) * 0.5 + clamp(s5, -10, 10) * 1.5;
    acc += w * clamp(score, 0, 100);
    wsum += w;
  });
  return wsum ? acc / wsum : 50;
}

export function gdpWeight(meta) {
  return meta.populationM * meta.gdpPerCapita;
}

/** Weighted average of a metric across a region or list. */
export function aggregate(sim, isoList, fn) {
  let w = 0;
  let a = 0;
  isoList.forEach((iso) => {
    const meta = sim.countries[iso].meta;
    const wt = gdpWeight(meta);
    const v = fn(iso);
    if (v == null || Number.isNaN(v)) return;
    a += v * wt;
    w += wt;
  });
  return w ? a / w : 0;
}

export function isoListFor(region) {
  return COUNTRIES.filter((c) => region === 'all' || c.region === region).map((c) => c.iso3);
}

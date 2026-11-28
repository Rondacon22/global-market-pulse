/**
 * Market quote adapters — Alpha Vantage and Finnhub.
 * Benchmark indices are mapped to liquid ETF proxies because free tiers
 * rarely expose index levels directly.
 */
import { getJson } from './http';
import { DATA_CONFIG } from '../config';

export const INDEX_PROXIES = {
  USA: 'SPY', CAN: 'EWC', MEX: 'EWW', BRA: 'EWZ', ARG: 'ARGT', CHL: 'ECH', COL: 'GXG', PER: 'EPU',
  GBR: 'EWU', DEU: 'EWG', FRA: 'EWQ', ITA: 'EWI', ESP: 'EWP', NLD: 'EWN', CHE: 'EWL', SWE: 'EWD',
  POL: 'EPOL', TUR: 'TUR', SAU: 'KSA', ARE: 'UAE', ISR: 'EIS', QAT: 'QAT', EGY: 'EGPT', NGA: 'NGE',
  ZAF: 'EZA', IND: 'INDA', PAK: 'PAK', CHN: 'MCHI', JPN: 'EWJ', KOR: 'EWY', IDN: 'EIDO', VNM: 'VNM',
  THA: 'THD', MYS: 'EWM', PHL: 'EPHE', SGP: 'EWS', AUS: 'EWA', NZL: 'ENZL',
};

/** Alpha Vantage daily closes → [{date, close}] oldest first. */
export async function alphaVantageDaily(symbol) {
  const key = DATA_CONFIG.keys.alphaVantage;
  if (!key) throw new Error('Missing VITE_ALPHA_VANTAGE_KEY');
  const json = await getJson(`https://www.alphavantage.co/query?function=TIME_SERIES_DAILY&symbol=${symbol}&outputsize=full&apikey=${key}`);
  const series = json['Time Series (Daily)'] || {};
  return Object.entries(series)
    .map(([date, v]) => ({ date, close: Number(v['4. close']) }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Finnhub real-time quote → { price, changePct }. */
export async function finnhubQuote(symbol) {
  const key = DATA_CONFIG.keys.finnhub;
  if (!key) throw new Error('Missing VITE_FINNHUB_KEY');
  const q = await getJson(`https://finnhub.io/api/v1/quote?symbol=${symbol}&token=${key}`);
  return { price: q.c, changePct: q.dp };
}

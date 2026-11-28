/**
 * Data-source configuration. Set these in a `.env.local` file, e.g.
 *
 *   VITE_DATA_SOURCE=hybrid            # 'simulated' (default) | 'hybrid'
 *   VITE_ALPHA_VANTAGE_KEY=xxxx
 *   VITE_FINNHUB_KEY=xxxx
 *   VITE_NEWS_API_KEY=xxxx
 *   VITE_ALERT_SERVER=https://gmp-alerts.<you>.workers.dev
 *
 * World Bank and IMF endpoints are public and need no key.
 * NOTE: keys in VITE_* variables are shipped to the browser. For production,
 * route paid APIs through your own backend proxy and set VITE_API_PROXY.
 */
const env = import.meta.env || {};

export const DATA_CONFIG = {
  source: env.VITE_DATA_SOURCE || 'simulated',
  refreshMs: 60_000,
  proxy: env.VITE_API_PROXY || '',
  /** Alert server (Cloudflare Worker): shared market clock + push notifications. */
  alertServer: (env.VITE_ALERT_SERVER || '').replace(/\/$/, ''),
  keys: {
    alphaVantage: env.VITE_ALPHA_VANTAGE_KEY || '',
    finnhub: env.VITE_FINNHUB_KEY || '',
    newsApi: env.VITE_NEWS_API_KEY || '',
  },
};

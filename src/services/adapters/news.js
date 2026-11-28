/**
 * News API adapter for sentiment. Headlines are scored with a tiny lexicon;
 * swap `scoreHeadline` for a proper NLP / LLM sentiment service in production.
 */
import { getJson } from './http';
import { DATA_CONFIG } from '../config';

const POS = ['surge', 'growth', 'record', 'rally', 'boom', 'gain', 'beat', 'strong', 'upgrade', 'rise', 'expands'];
const NEG = ['crash', 'slump', 'crisis', 'fall', 'drop', 'default', 'recession', 'strike', 'downgrade', 'shortage', 'protest', 'inflation'];

export function scoreHeadline(text) {
  const t = text.toLowerCase();
  const p = POS.filter((w) => t.includes(w)).length;
  const n = NEG.filter((w) => t.includes(w)).length;
  return p + n === 0 ? 0 : (p - n) / (p + n);
}

/** Average sentiment (-1..1) of recent business headlines for a country (ISO2). */
export async function countrySentiment(iso2) {
  const key = DATA_CONFIG.keys.newsApi;
  if (!key) throw new Error('Missing VITE_NEWS_API_KEY');
  const json = await getJson(`https://newsapi.org/v2/top-headlines?country=${iso2.toLowerCase()}&category=business&pageSize=50&apiKey=${key}`);
  const scores = (json.articles || []).map((a) => scoreHeadline(`${a.title} ${a.description || ''}`));
  return scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : 0;
}

import { DATA_CONFIG } from '../config';

/** fetch JSON with timeout; optionally routed through a backend proxy. */
export async function getJson(url, { timeout = 10_000 } = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeout);
  const target = DATA_CONFIG.proxy ? `${DATA_CONFIG.proxy}?url=${encodeURIComponent(url)}` : url;
  try {
    const res = await fetch(target, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

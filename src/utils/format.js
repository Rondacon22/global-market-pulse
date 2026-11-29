export const fmtPct = (v, d = 1) => (v == null || Number.isNaN(v) ? '—' : `${v > 0 ? '+' : ''}${v.toFixed(d)}%`);
export const fmtNum = (v, d = 1) => (v == null ? '—' : v.toFixed(d));
export function fmtPop(m) {
  if (m >= 1000) return `${(m / 1000).toFixed(2)}B`;
  if (m >= 1) return `${m.toFixed(m >= 100 ? 0 : 1)}M`;
  return `${(m * 1000).toFixed(0)}K`;
}
export const fmtUsd = (v) => (v >= 1000 ? `$${(v / 1000).toFixed(1)}k` : `$${v.toFixed(0)}`);
export function timeAgo(t, now = Date.now()) {
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  return `${h}h ago`;
}
export const clockTime = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/** Label for history index i (latest = today). */
export function dayLabel(i, n, style = 'short') {
  const d = new Date();
  d.setDate(d.getDate() - (n - 1 - i));
  if (style === 'month') return d.toLocaleDateString([], { month: 'short', year: '2-digit' });
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

/** Calendar date for a simulation tick (1 tick = 1 day), relative to the latest tick. */
export function tickDate(tick, nowTick, style = 'short') {
  const d = new Date();
  d.setDate(d.getDate() + (tick - nowTick));
  if (style === 'weekday') return d.toLocaleDateString([], { weekday: 'short' });
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

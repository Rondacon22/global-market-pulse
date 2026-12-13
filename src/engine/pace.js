/**
 * Keeps notifications calm. Used by the browser and by the alert server, so
 * both follow the same rules.
 *
 * "calm" (the default): your own alert rules, saved-route alerts and critical
 * alerts always come through. Everything else comes at most once every
 * CALM_GAP_MIN minutes. "every": everything that matches the settings.
 */
export const CALM_GAP_MIN = 15;

const mustSend = (a) => a.custom || a.routeId || a.severity === 'critical';

export function paceAlerts(list, { pace = 'calm', lastAt = 0, now = Date.now() } = {}) {
  if (!list.length) return { list, lastAt };
  if (pace === 'every') return { list, lastAt: now };
  const out = now - lastAt >= CALM_GAP_MIN * 60e3 ? list : list.filter(mustSend);
  return { list: out, lastAt: out.length ? now : lastAt };
}

/** In calm mode, more than one alert at a time becomes a single summary. */
export const summaryAfter = (pace) => (pace === 'every' ? 3 : 1);

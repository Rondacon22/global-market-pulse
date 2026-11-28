/**
 * Phone / desktop notifications via the Web Notifications API + service worker.
 *
 * Works while the dashboard is open, including when its tab or installed app is in the
 * background. Alerts are computed in the browser, so nothing is sent while the app is
 * fully closed. True push-while-closed would need a backend that runs the alert engine
 * and sends Web Push messages (VAPID); `showViaServiceWorker` is already the display path
 * such a push handler would use (see public/sw.js).
 */
import { COUNTRY_BY_ISO3, flagEmoji } from '../data/countries';
import { fmtChange, SEVERITY } from '../engine/alertEngine';

export const DEFAULT_NOTIFY_PREFS = {
  enabled: false,
  minSeverity: 'warning', // 'watch' | 'warning' | 'critical'
  watchedOnly: false,
  custom: true, // always notify for the user's own rules
  vibrate: true,
};

export function isSupported() {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function permission() {
  return isSupported() ? Notification.permission : 'unsupported';
}

export function isIOS() {
  const ua = navigator.userAgent || '';
  return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

export function isStandalone() {
  return window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

export async function requestPermission() {
  if (!isSupported()) return 'unsupported';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

async function registration() {
  if (!('serviceWorker' in navigator)) return null;
  try {
    return await Promise.race([
      navigator.serviceWorker.ready,
      new Promise((resolve) => { setTimeout(() => resolve(null), 3000); }),
    ]);
  } catch {
    return null;
  }
}

const iconUrl = () => new URL('icons/icon-192.png', document.baseURI).href;
const badgeUrl = () => new URL('icons/badge-96.png', document.baseURI).href;

async function show(title, options) {
  const opts = { icon: iconUrl(), badge: badgeUrl(), ...options };
  const reg = await registration();
  if (reg?.showNotification) {
    await reg.showNotification(title, opts);
    return true;
  }
  // Fallback (desktop browsers without a service worker). Mobile browsers require the SW path.
  try {
    const n = new Notification(title, opts);
    n.onclick = () => {
      window.focus();
      if (opts.data?.iso3) window.dispatchEvent(new CustomEvent('gmp:open-country', { detail: opts.data.iso3 }));
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}

export function filterForNotify(alerts, prefs, watchlist) {
  const min = SEVERITY[prefs.minSeverity].rank;
  return alerts.filter((a) => {
    if (a.custom) return prefs.custom;
    if (SEVERITY[a.severity].rank < min) return false;
    if (prefs.watchedOnly && !watchlist.countries.includes(a.iso3)) return false;
    return true;
  });
}

/** Show notifications for a batch of new alerts. More than 3 collapse into one summary. */
export async function notifyAlerts(alerts, prefs) {
  if (!alerts.length || permission() !== 'granted') return;
  const vibrate = prefs.vibrate ? [180, 80, 180] : undefined;
  const rank = (a) => SEVERITY[a.severity].rank + (a.custom ? 10 : 0);
  const sorted = alerts.slice().sort((a, b) => rank(b) - rank(a));

  if (sorted.length > 3) {
    const top = sorted[0];
    const places = [...new Set(sorted.map((a) => a.location))];
    await show(`${SEVERITY[top.severity].emoji} ${sorted.length} new market alerts`, {
      body: `${places.slice(0, 4).join(', ')}${places.length > 4 ? ` +${places.length - 4} more` : ''}. Top: ${top.location} ${top.metric} ${fmtChange(top.change, top.unit)}.`,
      tag: 'gmp-summary',
      renotify: true,
      requireInteraction: top.severity === 'critical',
      vibrate,
      data: { iso3: top.iso3, tab: 'alerts' },
    });
    return;
  }

  for (const a of sorted) {
    const meta = COUNTRY_BY_ISO3[a.iso3];
    const sev = SEVERITY[a.severity];
    // eslint-disable-next-line no-await-in-loop
    await show(`${sev.emoji} ${sev.label}: ${meta ? `${flagEmoji(meta.iso2)} ` : ''}${a.location}`, {
      body: `${a.metric} ${fmtChange(a.change, a.unit)}${a.window !== 'now' ? ` in ${a.window}` : ''}. ${a.message}`,
      tag: a.key,
      renotify: true,
      requireInteraction: a.severity === 'critical',
      vibrate,
      timestamp: a.time,
      data: { iso3: a.iso3 },
    });
  }
}

export function sendTestNotification(prefs) {
  return show('🟢 Global Market Pulse', {
    body: 'Phone alerts are on. You will be notified when a market crosses a risk threshold.',
    tag: 'gmp-test',
    vibrate: prefs.vibrate ? [120] : undefined,
    data: { tab: 'alerts' },
  });
}

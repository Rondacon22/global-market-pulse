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
import { paceAlerts, summaryAfter } from '../engine/pace';

export const DEFAULT_NOTIFY_PREFS = {
  enabled: false,
  minSeverity: 'warning', // 'watch' | 'warning' | 'critical'
  watchedOnly: false,
  custom: true, // always notify for the user's own rules
  vibrate: true,
  pace: 'calm', // 'calm' | 'every' (see engine/pace.js)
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
      new Promise((resolve) => { setTimeout(() => resolve(null), 10000); }),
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
export async function notifyAlerts(all, prefs) {
  if (!all.length || permission() !== 'granted') return;
  let lastAt = 0;
  try { lastAt = Number(localStorage.getItem('gmp:lastNotify')) || 0; } catch { /* ignore */ }
  const paced = paceAlerts(all, { pace: prefs.pace, lastAt });
  try { localStorage.setItem('gmp:lastNotify', String(paced.lastAt)); } catch { /* ignore */ }
  const alerts = paced.list;
  if (!alerts.length) return;
  const vibrate = prefs.vibrate ? [180, 80, 180] : undefined;
  const rank = (a) => SEVERITY[a.severity].rank + (a.custom ? 10 : 0);
  const sorted = alerts.slice().sort((a, b) => rank(b) - rank(a));

  if (sorted.length > summaryAfter(prefs.pace)) {
    const top = sorted[0];
    const places = [...new Set(sorted.map((a) => a.location))];
    await show(`${SEVERITY[top.severity].emoji} ${sorted.length} new market alerts`, {
      body: `${places.slice(0, 4).join(', ')}${places.length > 4 ? ` +${places.length - 4} more` : ''}. Top: ${top.location} ${top.metric} ${fmtChange(top.change, top.unit)}.`,
      tag: 'gmp-summary',
      renotify: true,
      requireInteraction: top.severity === 'critical',
      vibrate,
      data: top.category === 'route' ? { tab: 'routes' } : { iso3: top.iso3, tab: 'alerts' },
    });
    return;
  }

  for (const a of sorted) {
    const meta = COUNTRY_BY_ISO3[a.iso3];
    const sev = SEVERITY[a.severity];
    const flag = a.flag || (meta ? flagEmoji(meta.iso2) : '');
    // eslint-disable-next-line no-await-in-loop
    await show(`${sev.emoji} ${sev.label}: ${flag ? `${flag} ` : ''}${a.location}`, {
      body: a.weather || a.category === 'route' ? a.message : `${a.metric} ${fmtChange(a.change, a.unit)}${a.window !== 'now' ? ` in ${a.window}` : ''}. ${a.message}`,
      tag: a.key,
      renotify: true,
      requireInteraction: a.severity === 'critical',
      vibrate,
      timestamp: a.time,
      data: a.category === 'route' ? { tab: 'routes' } : { iso3: a.iso3 },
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

/* ------------------------------------------------------------------ */
/* Web Push via the alert server: notifications even when app closed  */
/* ------------------------------------------------------------------ */

export function pushSupported() {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window;
}

export function b64urlToBytes(b64) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function sameKey(buf, b64) {
  // Safari may not expose the key a subscription was made with; trust it rather than churn.
  if (!buf) return true;
  const a = new Uint8Array(buf);
  const b = b64urlToBytes(b64);
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

async function postJson(url, body) {
  return fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
}

/** Remember how to re-register, so the service worker can renew an expired subscription on its own. */
async function rememberPushConfig(config) {
  try {
    const cache = await caches.open('gmp-config');
    await cache.put('push-config', new Response(JSON.stringify(config), { headers: { 'content-type': 'application/json' } }));
  } catch { /* ignore */ }
}

/**
 * Make the server's copy of this device match the user's settings.
 * Returns 'active' | 'off' | 'error' | 'unavailable'. The reason for a failure is in `lastPushError`.
 */
export let lastPushError = '';
export async function syncPushSubscription({ server, vapidPublicKey, enabled, prefs, watchlist, rules, routes = [] }) {
  lastPushError = '';
  if (!server) { lastPushError = 'No alert server is configured.'; return 'unavailable'; }
  if (!pushSupported()) { lastPushError = 'This browser does not support push messages.'; return 'unavailable'; }
  if (!vapidPublicKey) { lastPushError = 'Could not reach the alert server.'; return 'error'; }
  const reg = await registration();
  if (!reg?.pushManager) { lastPushError = 'The background service worker is not ready yet. Reload the page.'; return 'error'; }
  let sub = null;
  try { sub = await reg.pushManager.getSubscription(); } catch { /* ignore */ }

  if (!enabled || permission() !== 'granted') {
    if (sub) {
      try { await postJson(`${server}/api/unsubscribe`, { endpoint: sub.endpoint }); } catch { /* ignore */ }
      // The site owner may use the same browser address for new-message notifications
      // (turned on in the inbox); keep it alive in that case.
      let ownerAlerts = false;
      try { ownerAlerts = localStorage.getItem('gmp:ownerAlerts') === '1'; } catch { /* private mode */ }
      if (!ownerAlerts) { try { await sub.unsubscribe(); } catch { /* ignore */ } }
    }
    await rememberPushConfig(null);
    return 'off';
  }

  try {
    if (sub && !sameKey(sub.options?.applicationServerKey, vapidPublicKey)) {
      // (Same server key is used for owner notifications, so this only happens after a key change.)
      await sub.unsubscribe();
      sub = null;
    }
    if (!sub) {
      sub = await Promise.race([
        reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64urlToBytes(vapidPublicKey) }),
        new Promise((_, reject) => { setTimeout(() => reject(new Error('timeout')), 20_000); }),
      ]);
    }
    const settings = {
      prefs: { minSeverity: prefs.minSeverity, watchedOnly: prefs.watchedOnly, custom: prefs.custom, vibrate: prefs.vibrate },
      watchlist: watchlist.countries,
      rules: rules.filter((r) => r.enabled).map(({ id, name, iso3, metric, op, threshold, severity }) => ({ id, name, iso3, metric, op, threshold, severity })),
      routes: routes.slice(0, 5).map(({ id, from, to, mode }) => ({ id, from, to, mode })),
    };
    const res = await postJson(`${server}/api/subscribe`, { subscription: sub.toJSON(), ...settings });
    if (!res.ok) {
      let detail = '';
      try { detail = (await res.json()).error || ''; } catch { /* ignore */ }
      lastPushError = `The alert server refused the subscription (${res.status}${detail ? `: ${detail}` : ''}).`;
      return 'error';
    }
    await rememberPushConfig({ server, vapidPublicKey, ...settings });
    return 'active';
  } catch (e) {
    console.warn('[push] subscription failed', e);
    lastPushError = e?.message === 'timeout'
      ? "Couldn't reach your browser's push service. Check your internet connection, then reopen the app."
      : e?.name === 'NotAllowedError' || /permission/i.test(e?.message || '')
        ? 'The browser blocked push for this site. Allow notifications in site settings, then reload.'
        : `Push setup failed: ${e?.message || e}`;
    return 'error';
  }
}

/** Ask the server to push a test notification to this device. */
export async function sendServerTest(server) {
  const reg = await registration();
  const sub = await reg?.pushManager?.getSubscription();
  if (!sub) return false;
  try {
    const res = await postJson(`${server}/api/test`, { endpoint: sub.endpoint });
    return res.ok;
  } catch {
    return false;
  }
}

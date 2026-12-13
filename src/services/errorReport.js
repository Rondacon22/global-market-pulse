/**
 * Sends a short note to the owner's private inbox when the site breaks in a
 * visitor's browser. Holds no personal data: the error text, the first lines
 * of where it happened in our code, the page path and the browser family.
 * At most 5 reports per page visit; the same problem is sent only once.
 */
import { DATA_CONFIG } from './config';

const sent = new Set();
let budget = 5;

// Noise that isn't a bug in this site: browser extensions, cross-origin
// scripts we can't see, a known harmless layout warning, and lost connections.
const IGNORE = [/^Script error\.?$/i, /ResizeObserver loop/i, /Failed to fetch|NetworkError|Load failed|network error/i, /AbortError|The user aborted/i];

function browserFamily() {
  const ua = navigator.userAgent;
  const name = /Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox\//.test(ua) ? 'Firefox'
    : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Other';
  return `${name} · ${/Mobi|Android|iPhone|iPad/.test(ua) ? 'phone/tablet' : 'computer'}`;
}

/** Only lines from our own files, without the site address. */
function ourStack(stack = '') {
  const origin = window.location.origin;
  return String(stack).split('\n')
    .filter((l) => l.includes(origin) || !/https?:\/\//.test(l))
    .map((l) => l.replaceAll(origin, '').trim())
    .filter((l) => !/extension:\/\//.test(l))
    .slice(0, 6)
    .join('\n');
}

export function reportError(err, where = '') {
  try {
    if (!DATA_CONFIG.alertServer || !import.meta.env.PROD || budget <= 0) return;
    const message = `${where ? `${where}: ` : ''}${err?.message || String(err)}`.slice(0, 300);
    if (!message || IGNORE.some((re) => re.test(err?.message || String(err)))) return;
    const stack = ourStack(err?.stack);
    if (/extension:\/\//.test(String(err?.stack || ''))) return;
    const key = `${message}|${stack.split('\n')[0]}`;
    if (sent.has(key)) return;
    sent.add(key);
    budget -= 1;
    const page = window.location.pathname.replace(import.meta.env.BASE_URL.replace(/\/$/, ''), '') || '/';
    fetch(`${DATA_CONFIG.alertServer}/api/errors`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ message, stack, page, browser: browserFamily() }),
      keepalive: true,
    }).catch(() => {});
  } catch { /* reporting must never cause problems itself */ }
}

export function startErrorReporting() {
  window.addEventListener('error', (e) => { if (e.error || e.message) reportError(e.error || { message: e.message }); });
  window.addEventListener('unhandledrejection', (e) => reportError(e.reason, 'Unhandled'));
}

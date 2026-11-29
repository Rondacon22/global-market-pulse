/**
 * A tiny history-API router. URLs are clean (/features, /app/routes) under the
 * deploy base (e.g. /global-market-pulse/). GitHub Pages serves a prerendered
 * index.html at each path, so deep links and refreshes work.
 */
import { useSyncExternalStore } from 'react';
import { metaFor, SITE_URL } from './meta';

const BASE = import.meta.env.BASE_URL.replace(/\/$/, ''); // '' locally, '/global-market-pulse' on Pages

// Trailing slash: GitHub Pages serves each page as folder/index.html and redirects /page to /page/.
export const href = (to) => `${BASE}${to === '/' ? '/' : `${to.replace(/\/$/, '')}/`}`;

function currentPath() {
  let p = window.location.pathname;
  if (BASE && p.startsWith(BASE)) p = p.slice(BASE.length);
  p = p.replace(/\/index\.html$/, '').replace(/\/+$/, '');
  return p || '/';
}

const listeners = new Set();
const notify = () => listeners.forEach((fn) => fn());
window.addEventListener('popstate', notify);

function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function usePath() {
  return useSyncExternalStore(subscribe, currentPath);
}

export function scrollToHash(hash, tries = 30) {
  if (!hash) { window.scrollTo({ top: 0 }); return; }
  requestAnimationFrame(() => {
    const el = document.getElementById(decodeURIComponent(hash.slice(1)));
    // The target page may still be rendering; try again for a short while.
    if (!el) { if (tries > 0) scrollToHash(hash, tries - 1); return; }
    if (el.tagName === 'DETAILS') el.open = true;
    el.scrollIntoView({ block: 'start' });
    if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
    el.focus({ preventScroll: true });
  });
}

/** Go to `to` ("/about#faq" works). `replace` swaps the history entry instead of adding one. */
export function navigate(to, { replace = false, scroll = true } = {}) {
  const [p, h = ''] = to.split('#');
  const target = `${href(p || currentPath())}${h ? `#${h}` : ''}`;
  if (`${window.location.pathname}${window.location.hash}` !== target) {
    window.history[replace ? 'replaceState' : 'pushState'](null, '', target);
    notify();
  }
  if (scroll) scrollToHash(h ? `#${h}` : '');
}

/** Same-origin link that navigates without a page load (falls back to a normal link). */
export function Link({ to, onClick, children, ...rest }) {
  return (
    <a
      href={href(to.split('#')[0]) + (to.includes('#') ? `#${to.split('#')[1]}` : '')}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || rest.target) return;
        e.preventDefault();
        navigate(to);
      }}
      {...rest}
    >
      {children}
    </a>
  );
}

/** Title, description, canonical and robots for the current page. */
export function applyMeta(path) {
  const m = metaFor(path);
  document.title = m.title;
  const set = (sel, attr, val, make) => {
    let el = document.head.querySelector(sel);
    if (!el && make) { el = document.createElement(make.tag); Object.entries(make.attrs).forEach(([k, v]) => el.setAttribute(k, v)); document.head.appendChild(el); }
    if (el) { if (val == null) el.remove(); else el.setAttribute(attr, val); }
  };
  set('meta[name="description"]', 'content', m.description, { tag: 'meta', attrs: { name: 'description' } });
  set('link[rel="canonical"]', 'href', m.noindex ? null : `${SITE_URL}${path === '/' ? '/' : `${path}/`}`, { tag: 'link', attrs: { rel: 'canonical' } });
  set('meta[name="robots"]', 'content', m.noindex ? 'noindex' : null, m.noindex ? { tag: 'meta', attrs: { name: 'robots' } } : null);
  set('meta[property="og:title"]', 'content', m.title);
  set('meta[property="og:description"]', 'content', m.description);
}

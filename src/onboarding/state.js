/**
 * Onboarding progress, saved in this browser (localStorage). The site has no
 * accounts, so progress is per device. Everything is skippable and resumable:
 * a tour closed half-way (e.g. by reloading) picks up at the same step.
 *
 * Reset for testing: add ?onboarding=reset to any dashboard URL, or run
 * gmpResetOnboarding() in the browser console.
 */
import { useSyncExternalStore } from 'react';
import { CHECKLIST } from './content';

const KEY = 'gmp.onboarding.v1';
const FRESH = { welcome: 'pending', tour: 'idle', tourStep: 0, done: {}, checklistHidden: false, celebrated: false, siteWelcome: 'pending', siteTour: 'idle', siteTourStep: 0 };

function read() {
  try { return { ...FRESH, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { ...FRESH }; }
}
let state = read();
const listeners = new Set();

function write(patch) {
  state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) };
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode: keep in memory */ }
  listeners.forEach((fn) => fn());
}

export function useOnboarding() {
  return useSyncExternalStore((fn) => { listeners.add(fn); return () => listeners.delete(fn); }, () => state);
}

/* ---------- welcome ---------- */
export const finishWelcome = (startTour) => write({ welcome: 'done', ...(startTour ? { tour: 'running', tourStep: 0 } : {}) });
export const showWelcome = () => write({ welcome: 'pending' });

/* ---------- tour ---------- */
export const startTour = () => write({ tour: 'running', tourStep: 0, welcome: 'done' });
export const setTourStep = (i) => write({ tourStep: i });
export const endTour = (how) => write({ tour: how, tourStep: 0 }); // 'done' | 'skipped'

/* ---------- website tour (the pages outside the dashboard) ---------- */
export const finishSiteWelcome = (startIt) => write({ siteWelcome: 'done', ...(startIt ? { siteTour: 'running', siteTourStep: 0 } : {}) });
export const startSiteTour = () => write({ siteWelcome: 'done', siteTour: 'running', siteTourStep: 0 });
export const setSiteTourStep = (i) => write({ siteTourStep: i });
export const endSiteTour = (how) => write({ siteTour: how, siteTourStep: 0 });

/* ---------- checklist ---------- */
export const TOTAL = CHECKLIST.items.length;
export function markDone(id) {
  if (state.done[id]) return;
  write((s) => ({ done: { ...s.done, [id]: Date.now() } }));
}
export const hideChecklist = (hidden = true) => write({ checklistHidden: hidden });
export const setCelebrated = () => write({ celebrated: true });

/* ---------- reset (testing) ---------- */
export function resetOnboarding() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  state = { ...FRESH };
  listeners.forEach((fn) => fn());
}
if (typeof window !== 'undefined') {
  window.gmpResetOnboarding = resetOnboarding;
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.get('onboarding') === 'reset') {
      resetOnboarding();
      url.searchParams.delete('onboarding');
      window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    }
  } catch { /* ignore */ }
}
